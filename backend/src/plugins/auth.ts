import type { FastifyReply, FastifyRequest } from 'fastify';
import { ForbiddenError, UnauthorizedError } from '../lib/errors';
import { createUserClient, supabaseAdmin } from '../lib/supabase';
import type { Profile, UserRole } from '../types/models';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  weekly_target_hours: number;
  avatar_url: string | null;
  token: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AuthUser;
    userSupabase?: ReturnType<typeof createUserClient>;
  }
}

export async function authenticate(
  request: FastifyRequest,
  _reply: FastifyReply
): Promise<void> {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new UnauthorizedError('Missing or invalid Authorization header');
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    throw new UnauthorizedError('Empty bearer token');
  }

  const { data: userData, error: authError } = await supabaseAdmin.auth.getUser(token);
  if (authError || !userData.user) {
    throw new UnauthorizedError('Invalid or expired access token');
  }

  const userClient = createUserClient(token);
  const { data: profile, error: profileError } = await userClient
    .from('profiles')
    .select('id, name, email, role, weekly_target_hours, avatar_url')
    .eq('id', userData.user.id)
    .single<Pick<Profile, 'id' | 'name' | 'email' | 'role' | 'weekly_target_hours' | 'avatar_url'>>();

  if (profileError || !profile) {
    throw new UnauthorizedError('User profile not found');
  }

  request.authUser = {
    id: profile.id,
    email: profile.email || userData.user.email || '',
    name: profile.name,
    role: profile.role,
    weekly_target_hours: Number(profile.weekly_target_hours),
    avatar_url: profile.avatar_url,
    token,
  };
  request.userSupabase = userClient;
}

export async function requireAdmin(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  await authenticate(request, reply);
  const role = request.authUser?.role;
  if (role !== 'admin' && role !== 'manager') {
    throw new ForbiddenError('Admin or manager privileges required');
  }
}
