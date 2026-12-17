import type { FastifyInstance } from 'fastify';
import { BadRequestError } from '../lib/errors';
import { authenticate, requireAdmin } from '../plugins/auth';
import type { BreakRule, Profile } from '../types/models';

export async function employeeRoutes(app: FastifyInstance): Promise<void> {
  app.get('/employees', { preHandler: [requireAdmin] }, async (request, reply) => {
    const supabase = request.userSupabase!;

    const { data, error } = await supabase
      .from('profiles')
      .select('id, name, email, role, weekly_target_hours, avatar_url, created_at, updated_at')
      .order('name', { ascending: true })
      .returns<Profile[]>();

    if (error) {
      throw new BadRequestError(error.message);
    }

    return reply.send({
      data: (data ?? []).map((p) => ({
        ...p,
        weekly_target_hours: Number(p.weekly_target_hours),
      })),
    });
  });

  app.get('/break-rules', { preHandler: [authenticate] }, async (request, reply) => {
    const supabase = request.userSupabase!;

    const { data, error } = await supabase
      .from('break_rules')
      .select('id, min_work_minutes, required_break_minutes, description, is_active')
      .eq('is_active', true)
      .order('min_work_minutes', { ascending: true })
      .returns<BreakRule[]>();

    if (error) {
      throw new BadRequestError(error.message);
    }

    return reply.send({ data: data ?? [] });
  });
}
