import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetUser = vi.fn();
const mockFrom = vi.fn();

vi.mock('../src/lib/supabase', () => {
  return {
    supabaseAdmin: {
      auth: {
        getUser: (...args: unknown[]) => mockGetUser(...args),
      },
      from: (...args: unknown[]) => mockFrom(...args),
      storage: {
        from: () => ({
          upload: vi.fn().mockResolvedValue({ error: null }),
          getPublicUrl: () => ({ data: { publicUrl: 'https://example.com/avatar.png' } }),
        }),
      },
    },
    supabaseAnon: {
      auth: {
        signUp: vi.fn(),
        signInWithPassword: vi.fn(),
        resetPasswordForEmail: vi.fn(),
      },
    },
    createUserClient: () => ({
      from: (...args: unknown[]) => mockFrom(...args),
    }),
  };
});

import { buildApp } from '../src/app';

describe('Backend API routes & error contract', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('GET /health returns ok', async () => {
    const app = buildApp();
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json().status).toBe('ok');
  });

  it('returns consistent 404 format on unknown route', async () => {
    const app = buildApp();
    const res = await app.inject({ method: 'GET', url: '/does-not-exist' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({
      statusCode: 404,
      error: 'Not Found',
    });
  });

  it('returns 400 with consistent format on Zod validation failure', async () => {
    const app = buildApp();
    const res = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'not-an-email', password: '' },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({
      statusCode: 400,
      error: 'Bad Request',
    });
  });

  it('returns 401 when missing Authorization header on protected route', async () => {
    const app = buildApp();
    const res = await app.inject({ method: 'GET', url: '/auth/me' });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toMatchObject({
      statusCode: 401,
      error: 'Unauthorized',
    });
  });

  it('returns 403 when an employee accesses an admin-only route', async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: 'emp-1', email: 'employee@orderking.dev' } },
      error: null,
    });
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: async () => ({
            data: {
              id: 'emp-1',
              name: 'Mahmoud Adel',
              email: 'employee@orderking.dev',
              role: 'employee',
              weekly_target_hours: 40,
              avatar_url: null,
            },
            error: null,
          }),
        }),
      }),
    });

    const app = buildApp();
    const res = await app.inject({
      method: 'GET',
      url: '/reports/summary',
      headers: { Authorization: 'Bearer valid-employee-token' },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({
      statusCode: 403,
      error: 'Forbidden',
    });
  });

  it('returns 200 on /auth/me for authenticated user', async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: 'admin-1', email: 'admin@orderking.dev' } },
      error: null,
    });
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: async () => ({
            data: {
              id: 'admin-1',
              name: 'Shaimaa Hassan',
              email: 'admin@orderking.dev',
              role: 'admin',
              weekly_target_hours: 40,
              avatar_url: null,
            },
            error: null,
          }),
        }),
      }),
    });

    const app = buildApp();
    const res = await app.inject({
      method: 'GET',
      url: '/auth/me',
      headers: { Authorization: 'Bearer valid-admin-token' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().user.role).toBe('admin');
  });
});
