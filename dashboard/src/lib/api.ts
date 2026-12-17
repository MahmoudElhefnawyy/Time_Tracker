import { supabase } from './supabase';
import type {
  PaginatedResponse,
  Profile,
  ReportPeriod,
  ReportSummaryResponse,
  Shift,
  ShiftStatus,
  TimeEntry,
} from '../types';

const API_URL = (import.meta.env.VITE_API_URL as string) || 'http://localhost:4000';

export class ApiError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

async function getAccessToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new ApiError(401, 'Session expired. Please sign in again.');
  }
  return token;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_URL}${path}`, { ...init, headers });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({ message: res.statusText }));
    throw new ApiError(res.status, errBody.message || 'Request failed');
  }
  return res.json() as Promise<T>;
}

export const api = {
  getMe: () => request<{ user: Profile }>('/auth/me'),

  getEmployees: () => request<{ data: Profile[] }>('/employees'),

  getTimeEntries: (params: {
    employeeId?: string;
    date?: string;
    from?: string;
    to?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    return request<PaginatedResponse<TimeEntry>>(`/time-entries?${qs.toString()}`);
  },

  correctTimeEntry: (
    id: string,
    payload: { clock_in?: string; clock_out?: string | null; correction_note: string }
  ) =>
    request<{ data: TimeEntry }>(`/time-entries/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  approveTimeEntry: (id: string) =>
    request<{ data: TimeEntry }>(`/time-entries/${id}/approve`, {
      method: 'PATCH',
    }),

  getShifts: (params: { week?: string; employeeId?: string; includeCancelled?: boolean }) => {
    const qs = new URLSearchParams();
    if (params.week) qs.set('week', params.week);
    if (params.employeeId) qs.set('employeeId', params.employeeId);
    if (params.includeCancelled) qs.set('includeCancelled', 'true');
    return request<{ data: Shift[] }>(`/shifts?${qs.toString()}`);
  },

  createShift: (payload: {
    user_id: string;
    planned_start: string;
    planned_end: string;
    location: string;
    notes?: string;
  }) =>
    request<{ data: Shift }>('/shifts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateShift: (
    id: string,
    payload: {
      user_id?: string;
      planned_start?: string;
      planned_end?: string;
      location?: string;
      status?: ShiftStatus;
      notes?: string | null;
    }
  ) =>
    request<{ data: Shift }>(`/shifts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getReportSummary: (params: {
    period: ReportPeriod;
    from?: string;
    to?: string;
    employeeId?: string;
  }) => {
    const qs = new URLSearchParams({ period: params.period });
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    if (params.employeeId) qs.set('employeeId', params.employeeId);
    return request<ReportSummaryResponse>(`/reports/summary?${qs.toString()}`);
  },

  exportReportCsv: async (params: {
    period: ReportPeriod;
    from?: string;
    to?: string;
    employeeId?: string;
  }): Promise<{ blob: Blob; filename: string; storagePath: string | null }> => {
    const token = await getAccessToken();
    const qs = new URLSearchParams({ period: params.period });
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    if (params.employeeId) qs.set('employeeId', params.employeeId);

    const res = await fetch(`${API_URL}/reports/export?${qs.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({ message: res.statusText }));
      throw new ApiError(res.status, errBody.message || 'Failed to export CSV');
    }

    const disposition = res.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/);
    const filename = match?.[1] || 'time-report.csv';
    const storagePath = res.headers.get('X-Storage-Path');
    const blob = await res.blob();
    return { blob, filename, storagePath };
  },
};
