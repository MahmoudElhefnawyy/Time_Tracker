import type {
  BreakRecord,
  BreakRule,
  EnrichedTimeEntry,
  TimeEntry,
} from '../types/models';

export const LATE_GRACE_MINUTES = 5;
export const DAILY_STANDARD_MINUTES = 480; // 8 hours

export function minutesBetween(startIso: string, endIso: string): number {
  const startMs = new Date(startIso).getTime();
  const endMs = new Date(endIso).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    return 0;
  }
  return Math.round((endMs - startMs) / 60000);
}

export function computeBreakMinutes(
  breaks: BreakRecord[] | undefined,
  referenceEndIso: string
): number {
  if (!breaks || breaks.length === 0) return 0;
  return breaks.reduce((sum, item) => {
    const endIso = item.end_at ?? referenceEndIso;
    return sum + minutesBetween(item.start_at, endIso);
  }, 0);
}

export interface BreakEvaluation {
  met: boolean;
  requiredMinutes: number;
  actualMinutes: number;
  warning: string | null;
}

export function evaluateBreakRules(
  workedMinutes: number,
  actualBreakMinutes: number,
  rules: BreakRule[]
): BreakEvaluation {
  const activeRules = rules
    .filter((r) => r.is_active && workedMinutes >= r.min_work_minutes)
    .sort((a, b) => b.required_break_minutes - a.required_break_minutes);

  if (activeRules.length === 0) {
    return {
      met: true,
      requiredMinutes: 0,
      actualMinutes: actualBreakMinutes,
      warning: null,
    };
  }

  const strictest = activeRules[0];
  if (actualBreakMinutes >= strictest.required_break_minutes) {
    return {
      met: true,
      requiredMinutes: strictest.required_break_minutes,
      actualMinutes: actualBreakMinutes,
      warning: null,
    };
  }

  const minHours = (strictest.min_work_minutes / 60).toFixed(1).replace(/\.0$/, '');
  return {
    met: false,
    requiredMinutes: strictest.required_break_minutes,
    actualMinutes: actualBreakMinutes,
    warning: `Break rule not met: ${strictest.required_break_minutes} min break required after ${minHours}h work (took ${actualBreakMinutes} min).`,
  };
}

export function computeLateArrival(
  clockInIso: string,
  shift: TimeEntry['shifts'] | undefined
): { is_late: boolean; late_minutes: number } {
  if (!shift || shift.status === 'cancelled') {
    return { is_late: false, late_minutes: 0 };
  }
  const diff = minutesBetween(shift.planned_start, clockInIso);
  if (diff > LATE_GRACE_MINUTES) {
    return { is_late: true, late_minutes: diff };
  }
  return { is_late: false, late_minutes: 0 };
}

export function enrichTimeEntry(
  entry: TimeEntry,
  nowIso: string = new Date().toISOString()
): EnrichedTimeEntry {
  const endRef = entry.clock_out ?? nowIso;
  const grossMinutes = minutesBetween(entry.clock_in, endRef);
  const breakMinutes = computeBreakMinutes(entry.breaks, endRef);
  const workedMinutes = Math.max(0, grossMinutes - breakMinutes);
  const overtimeMinutes = Math.max(0, workedMinutes - DAILY_STANDARD_MINUTES);
  const late = computeLateArrival(entry.clock_in, entry.shifts);

  return {
    ...entry,
    gross_minutes: grossMinutes,
    break_minutes: breakMinutes,
    worked_minutes: workedMinutes,
    overtime_minutes: overtimeMinutes,
    is_late: late.is_late,
    late_minutes: late.late_minutes,
  };
}

export type ReportPeriod = 'day' | 'week' | 'month';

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

export interface ReportSummary {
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
}

export function getIsoWeekStart(dateInput: Date): string {
  const d = new Date(Date.UTC(dateInput.getUTCFullYear(), dateInput.getUTCMonth(), dateInput.getUTCDate()));
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day; // Monday start
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

export function getPeriodKey(isoDate: string, period: ReportPeriod): string {
  const d = new Date(isoDate);
  if (period === 'day') {
    return d.toISOString().slice(0, 10);
  }
  if (period === 'week') {
    return getIsoWeekStart(d);
  }
  return d.toISOString().slice(0, 7);
}

function roundHours(minutes: number): number {
  return Math.round((minutes / 60) * 100) / 100;
}

export function buildReportSummary(
  entries: EnrichedTimeEntry[],
  period: ReportPeriod
): ReportSummary {
  const bucketMap = new Map<string, PeriodBucket>();
  const empMap = new Map<string, EmployeeReportRow>();

  let totalMinutes = 0;
  let totalBreakMinutes = 0;
  let totalOvertimeMinutes = 0;
  let totalLateArrivals = 0;

  for (const entry of entries) {
    const key = getPeriodKey(entry.clock_in, period);
    const existing = bucketMap.get(key) ?? {
      period_key: key,
      total_minutes: 0,
      total_hours: 0,
      break_minutes: 0,
      overtime_minutes: 0,
      overtime_hours: 0,
      late_arrivals: 0,
      entries_count: 0,
    };

    existing.total_minutes += entry.worked_minutes;
    existing.break_minutes += entry.break_minutes;
    existing.overtime_minutes += entry.overtime_minutes;
    existing.late_arrivals += entry.is_late ? 1 : 0;
    existing.entries_count += 1;
    existing.total_hours = roundHours(existing.total_minutes);
    existing.overtime_hours = roundHours(existing.overtime_minutes);
    bucketMap.set(key, existing);

    const emp = empMap.get(entry.user_id) ?? {
      user_id: entry.user_id,
      name: entry.profiles?.name ?? 'Unknown',
      email: entry.profiles?.email ?? '',
      weekly_target_hours: Number(entry.profiles?.weekly_target_hours ?? 40),
      total_minutes: 0,
      total_hours: 0,
      break_minutes: 0,
      overtime_minutes: 0,
      overtime_hours: 0,
      late_arrivals: 0,
      entries_count: 0,
    };

    emp.total_minutes += entry.worked_minutes;
    emp.break_minutes += entry.break_minutes;
    emp.overtime_minutes += entry.overtime_minutes;
    emp.late_arrivals += entry.is_late ? 1 : 0;
    emp.entries_count += 1;
    emp.total_hours = roundHours(emp.total_minutes);
    emp.overtime_hours = roundHours(emp.overtime_minutes);
    empMap.set(entry.user_id, emp);

    totalMinutes += entry.worked_minutes;
    totalBreakMinutes += entry.break_minutes;
    totalOvertimeMinutes += entry.overtime_minutes;
    totalLateArrivals += entry.is_late ? 1 : 0;
  }

  const buckets = Array.from(bucketMap.values()).sort((a, b) =>
    a.period_key.localeCompare(b.period_key)
  );
  const employees = Array.from(empMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  return {
    period,
    totals: {
      total_hours: roundHours(totalMinutes),
      overtime_hours: roundHours(totalOvertimeMinutes),
      break_hours: roundHours(totalBreakMinutes),
      late_arrivals: totalLateArrivals,
      entries_count: entries.length,
    },
    buckets,
    employees,
  };
}

export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function generateEntriesCsv(entries: EnrichedTimeEntry[]): string {
  const headers = [
    'Entry ID',
    'Employee',
    'Email',
    'Clock In',
    'Clock Out',
    'Worked Hours',
    'Break Minutes',
    'Overtime Hours',
    'Late Arrival',
    'Late Minutes',
    'Break Rule Met',
    'Status',
    'Correction Note',
  ];

  const rows = entries.map((e) => [
    e.id,
    e.profiles?.name ?? 'Unknown',
    e.profiles?.email ?? '',
    e.clock_in,
    e.clock_out ?? 'Open',
    roundHours(e.worked_minutes),
    e.break_minutes,
    roundHours(e.overtime_minutes),
    e.is_late ? 'Yes' : 'No',
    e.late_minutes,
    e.break_rule_met ? 'Yes' : 'No',
    e.status,
    e.correction_note ?? '',
  ]);

  return [headers, ...rows]
    .map((row) => row.map((cell) => escapeCsvCell(cell)).join(','))
    .join('\r\n');
}
