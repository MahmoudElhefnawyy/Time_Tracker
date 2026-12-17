import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { env } from '../config/env';
import { BadRequestError, ConflictError, UnauthorizedError } from '../lib/errors';
import { supabaseAdmin, supabaseAnon } from '../lib/supabase';
import { parseBody } from '../lib/validation';
import { authenticate } from '../plugins/auth';
import type { Profile } from '../types/models';

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
});

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/auth/register', async (request, reply) => {
    const body = parseBody(registerSchema, request);

    const { data, error } = await supabaseAnon.auth.signUp({
      email: body.email,
      password: body.password,
      options: {
        data: { name: body.name },
      },
    });

    if (error) {
      if (error.message.toLowerCase().includes('already registered')) {
        throw new ConflictError('An account with this email already exists');
      }
      throw new BadRequestError(error.message);
    }

    if (!data.user) {
      throw new BadRequestError('Could not register user');
    }

    // Ensure profile name matches in case trigger raced or existed
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .upsert(
        {
          id: data.user.id,
          name: body.name,
          email: body.email,
          role: 'employee',
        },
        { onConflict: 'id' }
      )
      .select('id, name, email, role, weekly_target_hours, avatar_url, created_at, updated_at')
      .single<Profile>();

    return reply.status(201).send({
      user: profile ?? {
        id: data.user.id,
        name: body.name,
        email: body.email,
        role: 'employee',
        weekly_target_hours: 40,
        avatar_url: null,
      },
      access_token: data.session?.access_token ?? null,
      refresh_token: data.session?.refresh_token ?? null,
      expires_at: data.session?.expires_at ?? null,
      message: data.session
        ? 'Registered successfully'
        : 'Registered successfully. Please check your email to confirm your account.',
    });
  });

  app.post('/auth/login', async (request, reply) => {
    const body = parseBody(loginSchema, request);

    const { data, error } = await supabaseAnon.auth.signInWithPassword({
      email: body.email,
      password: body.password,
    });

    if (error || !data.session || !data.user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('id, name, email, role, weekly_target_hours, avatar_url, created_at, updated_at')
      .eq('id', data.user.id)
      .single<Profile>();

    if (profileError || !profile) {
      throw new UnauthorizedError('User profile not found');
    }

    return reply.send({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_at: data.session.expires_at ?? null,
      user: {
        ...profile,
        weekly_target_hours: Number(profile.weekly_target_hours),
      },
    });
  });

  app.post('/auth/forgot-password', async (request, reply) => {
    const body = parseBody(forgotPasswordSchema, request);

    const { error } = await supabaseAnon.auth.resetPasswordForEmail(
      body.email,
      env.PASSWORD_RESET_REDIRECT_URL
        ? { redirectTo: env.PASSWORD_RESET_REDIRECT_URL }
        : undefined
    );

    if (error) {
      throw new BadRequestError(error.message);
    }

    return reply.send({
      ok: true,
      message: 'If an account exists for that email, a password reset link has been sent.',
    });
  });

  app.get('/auth/me', { preHandler: [authenticate] }, async (request, reply) => {
    const user = request.authUser!;
    return reply.send({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        weekly_target_hours: user.weekly_target_hours,
        avatar_url: user.avatar_url,
      },
    });
  });

  app.post('/auth/avatar', { preHandler: [authenticate] }, async (request, reply) => {
    const file = await request.file();
    if (!file) {
      throw new BadRequestError('Avatar image file is required');
    }
    if (!ALLOWED_IMAGE_MIME.has(file.mimetype)) {
      throw new BadRequestError('Only JPEG, PNG, or WebP images are supported');
    }

    const buffer = await file.toBuffer();
    if (buffer.length > 5 * 1024 * 1024) {
      throw new BadRequestError('Avatar image must be 5MB or smaller');
    }

    const ext = file.mimetype === 'image/png' ? 'png' : file.mimetype === 'image/webp' ? 'webp' : 'jpg';
    const path = `${request.authUser!.id}/avatar-${Date.now()}.${ext}`;

    const { error: uploadError } = await supabaseAdmin.storage
      .from('avatars')
      .upload(path, buffer, {
        contentType: file.mimetype,
        upsert: true,
      });

    if (uploadError) {
      throw new BadRequestError(`Failed to upload avatar: ${uploadError.message}`);
    }

    const { data: publicUrlData } = supabaseAdmin.storage.from('avatars').getPublicUrl(path);
    const avatarUrl = publicUrlData.publicUrl;

    const { error: updateError } = await supabaseAdmin
      .from('profiles')
      .update({ avatar_url: avatarUrl })
      .eq('id', request.authUser!.id);

    if (updateError) {
      throw new BadRequestError(`Failed to save avatar URL: ${updateError.message}`);
    }

    return reply.send({ avatar_url: avatarUrl });
  });
}
