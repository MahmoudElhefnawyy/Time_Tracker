import { describe, expect, it } from 'vitest';
import {
  buildReportSummary,
  computeLateArrival,
  enrichTimeEntry,
  escapeCsvCell,
  evaluateBreakRules,
  generateEntriesCsv,
} from '../src/services/calculations';
import type { BreakRule, TimeEntry } from '../src/types/models';

const DEFAULT_RULES: BreakRule[] = [
  {
    id: 'rule-1',
    min_work_minutes: 360,
    required_break_minutes: 30,
    description: '30 min break required after 6 hours',
    is_active: true,
  },
];

describe('evaluateBreakRules', () => {
  it('passes when worked time is under 6 hours with no break', () => {
    const res = evaluateBreakRules(300, 0, DEFAULT_RULES);
    expect(res.met).toBe(true);
    expect(res.warning).toBeNull();
  });

  it('fails with warning when worked time >= 6 hours and break < 30 min', () => {
    const res = evaluateBreakRules(390, 15, DEFAULT_RULES);
    expect(res.met).toBe(false);
    expect(res.requiredMinutes).toBe(30);
    expect(res.warning).toContain('30 min break required');
  });

  it('passes when worked time >= 6 hours and break >= 30 min', () => {
    const res = evaluateBreakRules(480, 35, DEFAULT_RULES);
    expect(res.met).toBe(true);
    expect(res.warning).toBeNull();
  });
});

describe('computeLateArrival', () => {
  it('allows up to 5 minutes grace period', () => {
    const res = computeLateArrival('2026-12-10T09:05:00.000Z', {
      id: 's1',
      planned_start: '2026-12-10T09:00:00.000Z',
      planned_end: '2026-12-10T17:00:00.000Z',
      location: 'Cairo HQ',
      status: 'scheduled',
    });
    expect(res).toEqual({ is_late: false, late_minutes: 0 });
  });

  it('flags late arrivals beyond grace period', () => {
    const res = computeLateArrival('2026-12-10T09:22:00.000Z', {
      id: 's1',
      planned_start: '2026-12-10T09:00:00.000Z',
      planned_end: '2026-12-10T17:00:00.000Z',
      location: 'Cairo HQ',
      status: 'scheduled',
    });
    expect(res).toEqual({ is_late: true, late_minutes: 22 });
  });
});

describe('enrichTimeEntry & reports', () => {
  const sampleEntry: TimeEntry = {
    id: 'e1',
    user_id: 'u1',
    shift_id: 's1',
    clock_in: '2026-12-10T09:20:00.000Z',
    clock_out: '2026-12-10T19:00:00.000Z', // 9h 40m gross = 580m
    status: 'approved',
    corrected_by: null,
    correction_note: null,
    break_rule_met: true,
    break_warning: null,
    created_at: '2026-12-10T09:20:00.000Z',
    updated_at: '2026-12-10T19:00:00.000Z',
    breaks: [
      {
        id: 'b1',
        time_entry_id: 'e1',
        start_at: '2026-12-10T13:00:00.000Z',
        end_at: '2026-12-10T13:40:00.000Z', // 40m break
        created_at: '2026-12-10T13:00:00.000Z',
      },
    ],
    shifts: {
      id: 's1',
      planned_start: '2026-12-10T09:00:00.000Z',
      planned_end: '2026-12-10T17:00:00.000Z',
      location: 'Cairo HQ',
      status: 'scheduled',
    },
    profiles: {
      id: 'u1',
      name: 'Mahmoud Adel',
      email: 'employee@orderking.dev',
      avatar_url: null,
      weekly_target_hours: 40,
    },
  };

  it('computes worked, break, overtime, and late minutes accurately', () => {
    const enriched = enrichTimeEntry(sampleEntry);
    expect(enriched.gross_minutes).toBe(580);
    expect(enriched.break_minutes).toBe(40);
    expect(enriched.worked_minutes).toBe(540); // 9 hours
    expect(enriched.overtime_minutes).toBe(60); // 1 hour OT
    expect(enriched.is_late).toBe(true);
    expect(enriched.late_minutes).toBe(20);
  });

  it('builds report summary buckets and employee totals', () => {
    const enriched = enrichTimeEntry(sampleEntry);
    const summary = buildReportSummary([enriched], 'day');
    expect(summary.totals.total_hours).toBe(9);
    expect(summary.totals.overtime_hours).toBe(1);
    expect(summary.totals.late_arrivals).toBe(1);
    expect(summary.buckets[0].period_key).toBe('2026-12-10');
    expect(summary.employees[0].name).toBe('Mahmoud Adel');
  });

  it('protects CSV cells from formula injection', () => {
    expect(escapeCsvCell('=cmd|calc')).toBe("'=cmd|calc");
    expect(escapeCsvCell('Hello, World')).toBe('"Hello, World"');
    const enriched = enrichTimeEntry(sampleEntry);
    const csv = generateEntriesCsv([enriched]);
    expect(csv).toContain('Mahmoud Adel');
    expect(csv).toContain('Entry ID,Employee');
  });
});
