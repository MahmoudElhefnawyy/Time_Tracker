import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../lib/errors';
import { parseBody, parseParams, parseQuery, uuidParamSchema } from '../lib/validation';
import { authenticate, requireAdmin } from '../plugins/auth';
import {
  computeBreakMinutes,
  enrichTimeEntry,
  evaluateBreakRules,
  minutesBetween,
} from '../services/calculations';
import type { BreakRecord, BreakRule, Shift, TimeEntry } from '../types/models';

const clockInSchema = z
  .object({
    shift_id: z.string().uuid().optional(),
  })
  .optional();

const myEntriesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const adminEntriesQuerySchema = z.object({
  employeeId: z.string().uuid().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD').optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  status: z.enum(['pending', 'approved', 'corrected']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

const correctEntrySchema = z.object({
  clock_in: z.string().datetime({ offset: true }).optional(),
  clock_out: z.string().datetime({ offset: true }).nullable().optional(),
  correction_note: z
    .string()
    .trim()
    .min(3, 'A correction note (at least 3 characters) is mandatory')
    .max(500),
});

const ENTRY_SELECT = `
  id, user_id, shift_id, clock_in, clock_out, status, corrected_by, correction_note,
  break_rule_met, break_warning, created_at, updated_at,
  breaks(id, time_entry_id, start_at, end_at, created_at),
  shifts(id, planned_start, planned_end, location, status),
  profiles!time_entries_user_id_fkey(id, name, email, avatar_url, weekly_target_hours)
`;

async function findTodaysShift(
  userId: string,
  now: Date,
  supabase: NonNullable<import('fastify').FastifyRequest['userSupabase']>
): Promise<string | null> {
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0));
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);

  const { data } = await supabase
    .from('shifts')
    .select('id, planned_start')
    .eq('user_id', userId)
    .eq('status', 'scheduled')
    .gte('planned_start', dayStart.toISOString())
    .lt('planned_start', dayEnd.toISOString())
    .order('planned_start', { ascending: true })
    .limit(1)
    .returns<Pick<Shift, 'id' | 'planned_start'>[]>();

  return data && data.length > 0 ? data[0].id : null;
}

export async function timeEntryRoutes(app: FastifyInstance): Promise<void> {
  app.post('/time-entries/clock-in', { preHandler: [authenticate] }, async (request, reply) => {
    const body = parseBody(clockInSchema, request);
    const supabase = request.userSupabase!;
    const userId = request.authUser!.id;
    const now = new Date();
    const nowIso = now.toISOString();

    const { data: openEntry } = await supabase
      .from('time_entries')
      .select('id')
      .eq('user_id', userId)
      .is('clock_out', null)
      .maybeSingle<{ id: string }>();

    if (openEntry) {
      throw new ConflictError('You are already clocked in. Please clock out first.');
    }

    let shiftId: string | null = body?.shift_id ?? null;
    if (shiftId) {
      const { data: shift } = await supabase
        .from('shifts')
        .select('id, user_id, status')
        .eq('id', shiftId)
        .single<{ id: string; user_id: string; status: string }>();

      if (!shift || shift.user_id !== userId) {
        throw new NotFoundError('Shift not found for current employee');
      }
      if (shift.status === 'cancelled') {
        throw new BadRequestError('Cannot clock in to a cancelled shift');
      }
    } else {
      shiftId = await findTodaysShift(userId, now, supabase);
    }

    const { data, error } = await supabase
      .from('time_entries')
      .insert({
        user_id: userId,
        shift_id: shiftId,
        clock_in: nowIso,
        status: 'pending',
      })
      .select(ENTRY_SELECT)
      .single<TimeEntry>();

    if (error) {
      if (error.code === '23505') {
        throw new ConflictError('You already have an active open time entry');
      }
      throw new BadRequestError(error.message);
    }

    return reply.status(201).send({ data: enrichTimeEntry(data, nowIso) });
  });

  app.post('/time-entries/clock-out', { preHandler: [authenticate] }, async (request, reply) => {
    const supabase = request.userSupabase!;
    const userId = request.authUser!.id;
    const nowIso = new Date().toISOString();

    const { data: openEntry, error: findError } = await supabase
      .from('time_entries')
      .select('id, clock_in, breaks(id, time_entry_id, start_at, end_at, created_at)')
      .eq('user_id', userId)
      .is('clock_out', null)
      .maybeSingle<Pick<TimeEntry, 'id' | 'clock_in' | 'breaks'>>();

    if (findError) {
      throw new BadRequestError(findError.message);
    }
    if (!openEntry) {
      throw new NotFoundError('No active clock-in entry found');
    }

    // Automatically close any open break when clocking out
    const openBreak = (openEntry.breaks ?? []).find((b) => b.end_at === null);
    if (openBreak) {
      const { error: closeBreakError } = await supabase
        .from('breaks')
        .update({ end_at: nowIso })
        .eq('id', openBreak.id);
      if (closeBreakError) {
        throw new BadRequestError(closeBreakError.message);
      }
      openBreak.end_at = nowIso;
    }

    const { data: rules } = await supabase
      .from('break_rules')
      .select('id, min_work_minutes, required_break_minutes, description, is_active')
      .eq('is_active', true)
      .returns<BreakRule[]>();

    const grossMinutes = minutesBetween(openEntry.clock_in, nowIso);
    const breakMinutes = computeBreakMinutes(openEntry.breaks, nowIso);
    const workedMinutes = Math.max(0, grossMinutes - breakMinutes);
    const evaluation = evaluateBreakRules(workedMinutes, breakMinutes, rules ?? []);

    const { data: updated, error: updateError } = await supabase
      .from('time_entries')
      .update({
        clock_out: nowIso,
        break_rule_met: evaluation.met,
        break_warning: evaluation.warning,
      })
      .eq('id', openEntry.id)
      .select(ENTRY_SELECT)
      .single<TimeEntry>();

    if (updateError) {
      throw new BadRequestError(updateError.message);
    }

    return reply.send({
      data: enrichTimeEntry(updated, nowIso),
      break_evaluation: evaluation,
    });
  });

  app.post('/time-entries/:id/breaks', { preHandler: [authenticate] }, async (request, reply) => {
    const params = parseParams(uuidParamSchema, request);
    const supabase = request.userSupabase!;
    const userId = request.authUser!.id;

    const { data: entry, error: entryError } = await supabase
      .from('time_entries')
      .select('id, user_id, clock_out, breaks(id, end_at)')
      .eq('id', params.id)
      .single<{ id: string; user_id: string; clock_out: string | null; breaks: Pick<BreakRecord, 'id' | 'end_at'>[] }>();

    if (entryError || !entry) {
      throw new NotFoundError('Time entry not found');
    }
    if (entry.user_id !== userId) {
      throw new ForbiddenError('Cannot start a break on another employee time entry');
    }
    if (entry.clock_out !== null) {
      throw new BadRequestError('Cannot start a break after clocking out');
    }
    if ((entry.breaks ?? []).some((b) => b.end_at === null)) {
      throw new ConflictError('A break is already running for this time entry');
    }

    const nowIso = new Date().toISOString();
    const { data: created, error } = await supabase
      .from('breaks')
      .insert({
        time_entry_id: entry.id,
        start_at: nowIso,
      })
      .select('id, time_entry_id, start_at, end_at, created_at')
      .single<BreakRecord>();

    if (error) {
      if (error.code === '23505') {
        throw new ConflictError('A break is already running for this time entry');
      }
      throw new BadRequestError(error.message);
    }

    return reply.status(201).send({ data: created });
  });

  app.patch('/breaks/:id/end', { preHandler: [authenticate] }, async (request, reply) => {
    const params = parseParams(uuidParamSchema, request);
    const supabase = request.userSupabase!;
    const userId = request.authUser!.id;

    const { data: existing, error: fetchError } = await supabase
      .from('breaks')
      .select('id, time_entry_id, start_at, end_at, time_entries!inner(user_id)')
      .eq('id', params.id)
      .single<
        BreakRecord & { time_entries: { user_id: string } }
      >();

    if (fetchError || !existing) {
      throw new NotFoundError('Break record not found');
    }

    const isAdmin = request.authUser!.role === 'admin' || request.authUser!.role === 'manager';
    if (existing.time_entries.user_id !== userId && !isAdmin) {
      throw new ForbiddenError('Cannot end another employee break');
    }
    if (existing.end_at !== null) {
      throw new ConflictError('Break has already ended');
    }

    const nowIso = new Date().toISOString();
    const { data: updated, error } = await supabase
      .from('breaks')
      .update({ end_at: nowIso })
      .eq('id', params.id)
      .select('id, time_entry_id, start_at, end_at, created_at')
      .single<BreakRecord>();

    if (error) {
      throw new BadRequestError(error.message);
    }

    return reply.send({ data: updated });
  });

  app.get('/time-entries/my', { preHandler: [authenticate] }, async (request, reply) => {
    const query = parseQuery(myEntriesQuerySchema, request);
    const supabase = request.userSupabase!;
    const offset = (query.page - 1) * query.limit;

    const { data, count, error } = await supabase
      .from('time_entries')
      .select(ENTRY_SELECT, { count: 'exact' })
      .eq('user_id', request.authUser!.id)
      .order('clock_in', { ascending: false })
      .range(offset, offset + query.limit - 1)
      .returns<TimeEntry[]>();

    if (error) {
      throw new BadRequestError(error.message);
    }

    const nowIso = new Date().toISOString();
    const enriched = (data ?? []).map((entry) => enrichTimeEntry(entry, nowIso));
    const total = count ?? enriched.length;

    return reply.send({
      data: enriched,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    });
  });

  app.get('/time-entries', { preHandler: [requireAdmin] }, async (request, reply) => {
    const query = parseQuery(adminEntriesQuerySchema, request);
    const supabase = request.userSupabase!;
    const offset = (query.page - 1) * query.limit;

    let builder = supabase
      .from('time_entries')
      .select(ENTRY_SELECT, { count: 'exact' })
      .order('clock_in', { ascending: false });

    if (query.employeeId) {
      builder = builder.eq('user_id', query.employeeId);
    }
    if (query.status) {
      builder = builder.eq('status', query.status);
    }
    if (query.date) {
      builder = builder
        .gte('clock_in', `${query.date}T00:00:00.000Z`)
        .lte('clock_in', `${query.date}T23:59:59.999Z`);
    } else {
      if (query.from) {
        const fromIso = /^\d{4}-\d{2}-\d{2}$/.test(query.from)
          ? `${query.from}T00:00:00.000Z`
          : query.from;
        builder = builder.gte('clock_in', fromIso);
      }
      if (query.to) {
        const toIso = /^\d{4}-\d{2}-\d{2}$/.test(query.to)
          ? `${query.to}T23:59:59.999Z`
          : query.to;
        builder = builder.lte('clock_in', toIso);
      }
    }

    const { data, count, error } = await builder
      .range(offset, offset + query.limit - 1)
      .returns<TimeEntry[]>();

    if (error) {
      throw new BadRequestError(error.message);
    }

    const nowIso = new Date().toISOString();
    const enriched = (data ?? []).map((entry) => enrichTimeEntry(entry, nowIso));
    const total = count ?? enriched.length;

    return reply.send({
      data: enriched,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    });
  });

  app.patch('/time-entries/:id', { preHandler: [requireAdmin] }, async (request, reply) => {
    const params = parseParams(uuidParamSchema, request);
    const body = parseBody(correctEntrySchema, request);
    const supabase = request.userSupabase!;

    const { data: existing, error: fetchError } = await supabase
      .from('time_entries')
      .select('id, clock_in, clock_out, breaks(id, time_entry_id, start_at, end_at, created_at)')
      .eq('id', params.id)
      .single<Pick<TimeEntry, 'id' | 'clock_in' | 'clock_out' | 'breaks'>>();

    if (fetchError || !existing) {
      throw new NotFoundError('Time entry not found');
    }

    const nextClockIn = body.clock_in ?? existing.clock_in;
    const nextClockOut = body.clock_out !== undefined ? body.clock_out : existing.clock_out;

    if (nextClockOut && new Date(nextClockOut).getTime() < new Date(nextClockIn).getTime()) {
      throw new BadRequestError('clock_out must be after clock_in');
    }

    let breakRuleMet = true;
    let breakWarning: string | null = null;
    if (nextClockOut) {
      const { data: rules } = await supabase
        .from('break_rules')
        .select('id, min_work_minutes, required_break_minutes, description, is_active')
        .eq('is_active', true)
        .returns<BreakRule[]>();

      const grossMinutes = minutesBetween(nextClockIn, nextClockOut);
      const breakMinutes = computeBreakMinutes(existing.breaks, nextClockOut);
      const workedMinutes = Math.max(0, grossMinutes - breakMinutes);
      const evaluation = evaluateBreakRules(workedMinutes, breakMinutes, rules ?? []);
      breakRuleMet = evaluation.met;
      breakWarning = evaluation.warning;
    }

    const { data: updated, error } = await supabase
      .from('time_entries')
      .update({
        clock_in: nextClockIn,
        clock_out: nextClockOut,
        status: 'corrected',
        corrected_by: request.authUser!.id,
        correction_note: body.correction_note,
        break_rule_met: breakRuleMet,
        break_warning: breakWarning,
      })
      .eq('id', params.id)
      .select(ENTRY_SELECT)
      .single<TimeEntry>();

    if (error) {
      throw new BadRequestError(error.message);
    }

    return reply.send({ data: enrichTimeEntry(updated) });
  });

  app.patch('/time-entries/:id/approve', { preHandler: [requireAdmin] }, async (request, reply) => {
    const params = parseParams(uuidParamSchema, request);
    const supabase = request.userSupabase!;

    const { data: existing, error: fetchError } = await supabase
      .from('time_entries')
      .select('id, clock_out')
      .eq('id', params.id)
      .single<{ id: string; clock_out: string | null }>();

    if (fetchError || !existing) {
      throw new NotFoundError('Time entry not found');
    }
    if (!existing.clock_out) {
      throw new BadRequestError('Cannot approve an active shift before clock-out');
    }

    const { data: updated, error } = await supabase
      .from('time_entries')
      .update({ status: 'approved' })
      .eq('id', params.id)
      .select(ENTRY_SELECT)
      .single<TimeEntry>();

    if (error) {
      throw new BadRequestError(error.message);
    }

    return reply.send({ data: enrichTimeEntry(updated) });
  });
}
