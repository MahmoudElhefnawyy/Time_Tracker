import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { BadRequestError } from '../lib/errors';
import { supabaseAdmin } from '../lib/supabase';
import { parseQuery } from '../lib/validation';
import { requireAdmin } from '../plugins/auth';
import {
  buildReportSummary,
  enrichTimeEntry,
  generateEntriesCsv,
} from '../services/calculations';
import type { TimeEntry } from '../types/models';

const reportQuerySchema = z.object({
  period: z.enum(['day', 'week', 'month']).default('week'),
  from: z.string().optional(),
  to: z.string().optional(),
  employeeId: z.string().uuid().optional(),
});

const REPORT_SELECT = `
  id, user_id, shift_id, clock_in, clock_out, status, corrected_by, correction_note,
  break_rule_met, break_warning, created_at, updated_at,
  breaks(id, time_entry_id, start_at, end_at, created_at),
  shifts(id, planned_start, planned_end, location, status),
  profiles!time_entries_user_id_fkey(id, name, email, avatar_url, weekly_target_hours)
`;

function normalizeBound(value: string | undefined, fallback: Date, endOfDay: boolean): string {
  if (!value) return fallback.toISOString();
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return endOfDay ? `${value}T23:59:59.999Z` : `${value}T00:00:00.000Z`;
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    throw new BadRequestError(`Invalid date: ${value}`);
  }
  return d.toISOString();
}

export async function reportRoutes(app: FastifyInstance): Promise<void> {
  app.get('/reports/summary', { preHandler: [requireAdmin] }, async (request, reply) => {
    const query = parseQuery(reportQuerySchema, request);
    const supabase = request.userSupabase!;

    const now = new Date();
    const defaultFrom = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
    const fromIso = normalizeBound(query.from, defaultFrom, false);
    const toIso = normalizeBound(query.to, now, true);

    let builder = supabase
      .from('time_entries')
      .select(REPORT_SELECT)
      .gte('clock_in', fromIso)
      .lte('clock_in', toIso)
      .order('clock_in', { ascending: true });

    if (query.employeeId) {
      builder = builder.eq('user_id', query.employeeId);
    }

    const { data, error } = await builder.returns<TimeEntry[]>();
    if (error) {
      throw new BadRequestError(error.message);
    }

    const nowIso = now.toISOString();
    const enriched = (data ?? []).map((e) => enrichTimeEntry(e, nowIso));
    const summary = buildReportSummary(enriched, query.period);

    const { count: clockedInNow } = await supabase
      .from('time_entries')
      .select('id', { count: 'exact', head: true })
      .is('clock_out', null);

    const todayKey = nowIso.slice(0, 10);
    const lateArrivalsToday = enriched.filter(
      (e) => e.clock_in.slice(0, 10) === todayKey && e.is_late
    ).length;

    return reply.send({
      ...summary,
      range: { from: fromIso, to: toIso },
      live_kpis: {
        clocked_in_now: clockedInNow ?? 0,
        late_arrivals_today: lateArrivalsToday,
      },
    });
  });

  app.get('/reports/export', { preHandler: [requireAdmin] }, async (request, reply) => {
    const query = parseQuery(reportQuerySchema, request);
    const supabase = request.userSupabase!;

    const now = new Date();
    const defaultFrom = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
    const fromIso = normalizeBound(query.from, defaultFrom, false);
    const toIso = normalizeBound(query.to, now, true);

    let builder = supabase
      .from('time_entries')
      .select(REPORT_SELECT)
      .gte('clock_in', fromIso)
      .lte('clock_in', toIso)
      .order('clock_in', { ascending: true });

    if (query.employeeId) {
      builder = builder.eq('user_id', query.employeeId);
    }

    const { data, error } = await builder.returns<TimeEntry[]>();
    if (error) {
      throw new BadRequestError(error.message);
    }

    const nowIso = now.toISOString();
    const enriched = (data ?? []).map((e) => enrichTimeEntry(e, nowIso));
    const csv = generateEntriesCsv(enriched);

    const filename = `time-report-${fromIso.slice(0, 10)}-to-${toIso.slice(0, 10)}.csv`;
    const storagePath = `reports/${Date.now()}-${filename}`;

    // Store generated CSV export in Supabase Storage (best-effort if bucket exists, fails cleanly on config error)
    const { error: uploadError } = await supabaseAdmin.storage
      .from('exports')
      .upload(storagePath, Buffer.from(csv, 'utf-8'), {
        contentType: 'text/csv; charset=utf-8',
        upsert: false,
      });

    if (!uploadError) {
      reply.header('X-Storage-Path', storagePath);
    }

    reply.header('Content-Type', 'text/csv; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="${filename}"`);
    return reply.send(csv);
  });
}
