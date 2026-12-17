import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { BreakRecord, BreakRule, PaginatedResponse, Profile, Shift, TimeEntry } from '../types/models';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000';
const TOKEN_KEY = 'orderking_jwt_token';

type UnauthorizedListener = () => void;
let onUnauthorized: UnauthorizedListener | null = null;

export function setOnUnauthorized(listener: UnauthorizedListener | null) {
  onUnauthorized = listener;
}

export class ApiError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function decodeJwtExpMs(token: string): number | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const json = atob(padded);
    const payload = JSON.parse(json) as { exp?: number };
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

async function readTokenRaw(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return typeof window !== 'undefined' ? window.localStorage.getItem(TOKEN_KEY) : null;
  }
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function getStoredToken(): Promise<string | null> {
  const token = await readTokenRaw();
  if (!token) return null;
  const expMs = decodeJwtExpMs(token);
  if (expMs !== null && Date.now() >= expMs) {
    await clearStoredToken();
    return null;
  }
  return token;
}

export async function saveStoredToken(token: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') window.localStorage.setItem(TOKEN_KEY, token);
    return;
  }
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function clearStoredToken(): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') window.localStorage.removeItem(TOKEN_KEY);
    return;
  }
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  requiresAuth = true
): Promise<T> {
  const headers = new Headers(init.headers);
  if (requiresAuth) {
    const token = await getStoredToken();
    if (!token) {
      onUnauthorized?.();
      throw new ApiError(401, 'Session expired. Please log in again.');
    }
    headers.set('Authorization', `Bearer ${token}`);
  }

  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_URL}${path}`, { ...init, headers });
  if (res.status === 401 && requiresAuth) {
    await clearStoredToken();
    onUnauthorized?.();
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({ message: res.statusText }));
    throw new ApiError(res.status, errBody.message || 'Request failed');
  }

  return res.json() as Promise<T>;
}

export const api = {
  login: (email: string, password: string) =>
    request<{
      access_token: string;
      expires_at: number | null;
      user: Profile;
    }>(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
      false
    ),

  register: (name: string, email: string, password: string) =>
    request<{
      user: Profile;
      access_token: string | null;
      message: string;
    }>(
      '/auth/register',
      {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      },
      false
    ),

  forgotPassword: (email: string) =>
    request<{ ok: boolean; message: string }>(
      '/auth/forgot-password',
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      },
      false
    ),

  getMe: () => request<{ user: Profile }>('/auth/me'),

  uploadAvatar: async (uri: string, mimeType: string) => {
    const form = new FormData();
    const ext = mimeType === 'image/png' ? 'png' : 'jpg';
    if (Platform.OS === 'web') {
      const blob = await fetch(uri).then((r) => r.blob());
      form.append('file', blob, `avatar.${ext}`);
    } else {
      form.append('file', {
        uri,
        name: `avatar.${ext}`,
        type: mimeType,
      } as unknown as Blob);
    }

    return request<{ avatar_url: string }>('/auth/avatar', {
      method: 'POST',
      body: form,
    });
  },

  getMyShifts: (from?: string, to?: string) => {
    const qs = new URLSearchParams();
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ data: Shift[] }>(`/shifts/my${suffix}`);
  },

  getMyEntries: (page = 1, limit = 20) =>
    request<PaginatedResponse<TimeEntry>>(`/time-entries/my?page=${page}&limit=${limit}`),

  getBreakRules: () => request<{ data: BreakRule[] }>('/break-rules'),

  clockIn: (shiftId?: string) =>
    request<{ data: TimeEntry }>('/time-entries/clock-in', {
      method: 'POST',
      body: JSON.stringify(shiftId ? { shift_id: shiftId } : {}),
    }),

  clockOut: () =>
    request<{
      data: TimeEntry;
      break_evaluation: {
        met: boolean;
        requiredMinutes: number;
        actualMinutes: number;
        warning: string | null;
      };
    }>('/time-entries/clock-out', {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  startBreak: (timeEntryId: string) =>
    request<{ data: BreakRecord }>(`/time-entries/${timeEntryId}/breaks`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  endBreak: (breakId: string) =>
    request<{ data: BreakRecord }>(`/breaks/${breakId}/end`, {
      method: 'PATCH',
      body: JSON.stringify({}),
    }),
};
