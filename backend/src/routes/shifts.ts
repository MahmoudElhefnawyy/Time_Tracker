import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { BadRequestError, NotFoundError } from '../lib/errors';
import { parseBody, parseParams, parseQuery, uuidParamSchema } from '../lib/validation';
import { authenticate, requireAdmin } from '../plugins/auth';
import type { Shift } from '../types/models';

const myShiftsQuerySchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
});

const adminShiftsQuerySchema = z.object({
  employeeId: z.string().uuid().optional(),
  week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'week must be YYYY-MM-DD').optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  includeCancelled: z.enum(['true', 'false']).optional(),
});

const createShiftSchema = z
  .object({
    user_id: z.string().uuid(),
    planned_start: z.string().datetime({ offset: true }),
    planned_end: z.string().datetime({ offset: true }),
    location: z.string().trim().min(2, 'Location is required').max(120),
    notes: z.string().trim().max(500).optional(),
  })
  .refine(
    (data) => new Date(data.planned_end).getTime() > new Date(data.planned_start).getTime(),
    { message: 'planned_end must be after planned_start', path: ['planned_end'] }
  );

const updateShiftSchema = z.object({
  user_id: z.string().uuid().optional(),
  planned_start: z.string().datetime({ offset: true }).optional(),
  planned_end: z.string().datetime({ offset: true }).optional(),
  location: z.string().trim().min(2).max(120).optional(),
  status: z.enum(['scheduled', 'cancelled']).optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

function normalizeDateBound(input: string, endOfDay: boolean): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    return endOfDay ? `${input}T23:59:59.999Z` : `${input}T00:00:00.000Z`;
  }
  const parsed = new Date(input);
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestError(`Invalid date filter: ${input}`);
  }
  return parsed.toISOString();
}

export async function shiftRoutes(app: FastifyInstance): Promise<void> {
  app.get('/shifts/my', { preHandler: [authenticate] }, async (request, reply) => {
    const query = parseQuery(myShiftsQuerySchema, request);
    const supabase = request.userSupabase!;

    let builder = supabase
      .from('shifts')
      .select('id, user_id, planned_start, planned_end, location, status, notes, created_at, updated_at')
      .eq('user_id', request.authUser!.id)
      .order('planned_start', { ascending: true });

    if (query.from) {
      builder = builder.gte('planned_start', normalizeDateBound(query.from, false));
    }
    if (query.to) {
      builder = builder.lte('planned_start', normalizeDateBound(query.to, true));
    }

    const { data, error } = await builder.returns<Shift[]>();
    if (error) {
      throw new BadRequestError(error.message);
    }

    return reply.send({ data: data ?? [] });
  });

  app.get('/shifts', { preHandler: [requireAdmin] }, async (request, reply) => {
    const query = parseQuery(adminShiftsQuerySchema, request);
    const supabase = request.userSupabase!;

    let builder = supabase
      .from('shifts')
      .select(
        'id, user_id, planned_start, planned_end, location, status, notes, created_at, updated_at, profiles(id, name, email, avatar_url)'
      )
      .order('planned_start', { ascending: true });

    if (query.employeeId) {
      builder = builder.eq('user_id', query.employeeId);
    }

    if (query.includeCancelled !== 'true') {
      builder = builder.eq('status', 'scheduled');
    }

    if (query.week) {
      const start = new Date(`${query.week}T00:00:00.000Z`);
      const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
      builder = builder
        .gte('planned_start', start.toISOString())
        .lt('planned_start', end.toISOString());
    } else {
      if (query.from) {
        builder = builder.gte('planned_start', normalizeDateBound(query.from, false));
      }
      if (query.to) {
        builder = builder.lte('planned_start', normalizeDateBound(query.to, true));
      }
    }

    const { data, error } = await builder.returns<Shift[]>();
    if (error) {
      throw new BadRequestError(error.message);
    }

    return reply.send({ data: data ?? [] });
  });

  app.post('/shifts', { preHandler: [requireAdmin] }, async (request, reply) => {
    const body = parseBody(createShiftSchema, request);
    const supabase = request.userSupabase!;

    const { data, error } = await supabase
      .from('shifts')
      .insert({
        user_id: body.user_id,
        planned_start: body.planned_start,
        planned_end: body.planned_end,
        location: body.location,
        notes: body.notes ?? null,
        status: 'scheduled',
      })
      .select(
        'id, user_id, planned_start, planned_end, location, status, notes, created_at, updated_at, profiles(id, name, email, avatar_url)'
      )
      .single<Shift>();

    if (error) {
      throw new BadRequestError(error.message);
    }

    return reply.status(201).send({ data });
  });

  app.patch('/shifts/:id', { preHandler: [requireAdmin] }, async (request, reply) => {
    const params = parseParams(uuidParamSchema, request);
    const body = parseBody(updateShiftSchema, request);
    const supabase = request.userSupabase!;

    if (Object.keys(body).length === 0) {
      throw new BadRequestError('At least one field must be provided to update');
    }

    const { data: existing, error: fetchError } = await supabase
      .from('shifts')
      .select('id, planned_start, planned_end')
      .eq('id', params.id)
      .single<{ id: string; planned_start: string; planned_end: string }>();

    if (fetchError || !existing) {
      throw new NotFoundError('Shift not found');
    }

    const nextStart = body.planned_start ?? existing.planned_start;
    const nextEnd = body.planned_end ?? existing.planned_end;
    if (new Date(nextEnd).getTime() <= new Date(nextStart).getTime()) {
      throw new BadRequestError('planned_end must be after planned_start');
    }

    const { data, error } = await supabase
      .from('shifts')
      .update(body)
      .eq('id', params.id)
      .select(
        'id, user_id, planned_start, planned_end, location, status, notes, created_at, updated_at, profiles(id, name, email, avatar_url)'
      )
      .single<Shift>();

    if (error) {
      throw new BadRequestError(error.message);
    }

    return reply.send({ data });
  });
}
