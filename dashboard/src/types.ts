export type UserRole = 'employee' | 'admin' | 'manager';
export type EntryStatus = 'pending' | 'approved' | 'corrected';
export type ShiftStatus = 'scheduled' | 'cancelled';
export type ReportPeriod = 'day' | 'week' | 'month';

export interface Profile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  weekly_target_hours: number;
  avatar_url: string | null;
}

export interface Shift {
  id: string;
  user_id: string;
  planned_start: string;
  planned_end: string;
  location: string;
  status: ShiftStatus;
  notes: string | null;
  profiles?: Pick<Profile, 'id' | 'name' | 'email' | 'avatar_url'> | null;
}

export interface BreakRecord {
  id: string;
  time_entry_id: string;
  start_at: string;
  end_at: string | null;
}

export interface TimeEntry {
  id: string;
  user_id: string;
  shift_id: string | null;
  clock_in: string;
  clock_out: string | null;
  status: EntryStatus;
  corrected_by: string | null;
  correction_note: string | null;
  break_rule_met: boolean;
  break_warning: string | null;
  breaks?: BreakRecord[];
  shifts?: Pick<Shift, 'id' | 'planned_start' | 'planned_end' | 'location' | 'status'> | null;
  profiles?: Pick<Profile, 'id' | 'name' | 'email' | 'avatar_url' | 'weekly_target_hours'> | null;
  gross_minutes: number;
  break_minutes: number;
  worked_minutes: number;
  overtime_minutes: number;
  is_late: boolean;
  late_minutes: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface PeriodBucket {
  period_key: string;
  total_minutes: number;
  total_hours: number;
  break_minutes: number;
  overtime_minutes: number;
  overtime_hours: number;
  late_arrivals: number;
  entries_count: number;
}

export interface EmployeeReportRow {
  user_id: string;
  name: string;
  email: string;
  weekly_target_hours: number;
  total_minutes: number;
  total_hours: number;
  break_minutes: number;
  overtime_minutes: number;
  overtime_hours: number;
  late_arrivals: number;
  entries_count: number;
}

export interface ReportSummaryResponse {
  period: ReportPeriod;
  totals: {
    total_hours: number;
    overtime_hours: number;
    break_hours: number;
    late_arrivals: number;
    entries_count: number;
  };
  buckets: PeriodBucket[];
  employees: EmployeeReportRow[];
  range: { from: string; to: string };
  live_kpis: {
    clocked_in_now: number;
    late_arrivals_today: number;
  };
}
