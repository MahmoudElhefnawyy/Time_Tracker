export type UserRole = 'employee' | 'admin' | 'manager';

export type EntryStatus = 'pending' | 'approved' | 'corrected';

export type ShiftStatus = 'scheduled' | 'cancelled';

export interface Profile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  weekly_target_hours: number;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface Shift {
  id: string;
  user_id: string;
  planned_start: string;
  planned_end: string;
  location: string;
  status: ShiftStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
  profiles?: Pick<Profile, 'id' | 'name' | 'email' | 'avatar_url'> | null;
}

export interface BreakRecord {
  id: string;
  time_entry_id: string;
  start_at: string;
  end_at: string | null;
  created_at: string;
}

export interface BreakRule {
  id: string;
  min_work_minutes: number;
  required_break_minutes: number;
  description: string | null;
  is_active: boolean;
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
  created_at: string;
  updated_at: string;
  breaks?: BreakRecord[];
  shifts?: Pick<Shift, 'id' | 'planned_start' | 'planned_end' | 'location' | 'status'> | null;
  profiles?: Pick<Profile, 'id' | 'name' | 'email' | 'avatar_url' | 'weekly_target_hours'> | null;
}

export interface EnrichedTimeEntry extends TimeEntry {
  gross_minutes: number;
  break_minutes: number;
  worked_minutes: number;
  overtime_minutes: number;
  is_late: boolean;
  late_minutes: number;
}
