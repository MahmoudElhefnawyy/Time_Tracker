import {
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  MapPin,
  Plus,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Skeleton, TableSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../contexts/ToastContext';
import { api } from '../lib/api';
import { formatTime, getMondayOfWeek, toIsoDateString } from '../lib/format';
import type { Profile, ReportPeriod, ReportSummaryResponse, Shift, ShiftStatus } from '../types';

export function ShiftsReportsPage() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<'planner' | 'reports'>('planner');
  const [employees, setEmployees] = useState<Profile[]>([]);

  // Shift planner state
  const [weekStart, setWeekStart] = useState<Date>(() => getMondayOfWeek(new Date()));
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [plannerLoading, setPlannerLoading] = useState(true);
  const [plannerEmployeeId, setPlannerEmployeeId] = useState('');

  // Shift slide-over drawer state
  const [shiftDrawerOpen, setShiftDrawerOpen] = useState(false);
  const [editingShift, setEditingShift] = useState<Shift | null>(null);
  const [shiftUserId, setShiftUserId] = useState('');
  const [shiftDate, setShiftDate] = useState('');
  const [shiftStartTime, setShiftStartTime] = useState('09:00');
  const [shiftEndTime, setShiftEndTime] = useState('17:00');
  const [shiftLocation, setShiftLocation] = useState('Cairo HQ');
  const [shiftStatus, setShiftStatus] = useState<ShiftStatus>('scheduled');
  const [shiftTimeError, setShiftTimeError] = useState<string | null>(null);
  const [savingShift, setSavingShift] = useState(false);

  // Reports state
  const [period, setPeriod] = useState<ReportPeriod>('week');
  const [reportFrom, setReportFrom] = useState(() =>
    toIsoDateString(new Date(Date.now() - 21 * 86400000))
  );
  const [reportTo, setReportTo] = useState(() => toIsoDateString(new Date()));
  const [reportEmployeeId, setReportEmployeeId] = useState('');
  const [report, setReport] = useState<ReportSummaryResponse | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    api
      .getEmployees()
      .then((res) => setEmployees(res.data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!shiftDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShiftDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shiftDrawerOpen]);

  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }).map((_, idx) => {
      const d = new Date(weekStart.getTime() + idx * 86400000);
      return {
        date: d,
        iso: toIsoDateString(d),
        label: d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }),
      };
    });
  }, [weekStart]);

  const loadShifts = useCallback(async () => {
    setPlannerLoading(true);
    try {
      const res = await api.getShifts({
        week: toIsoDateString(weekStart),
        employeeId: plannerEmployeeId || undefined,
        includeCancelled: true,
      });
      setShifts(res.data);
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Failed to load shifts',
        description: err instanceof Error ? err.message : 'Unexpected error',
      });
    } finally {
      setPlannerLoading(false);
    }
  }, [weekStart, plannerEmployeeId, toast]);

  const loadReport = useCallback(async () => {
    setReportLoading(true);
    try {
      const res = await api.getReportSummary({
        period,
        from: reportFrom,
        to: reportTo,
        employeeId: reportEmployeeId || undefined,
      });
      setReport(res);
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Failed to load report',
        description: err instanceof Error ? err.message : 'Unexpected error',
      });
    } finally {
      setReportLoading(false);
    }
  }, [period, reportFrom, reportTo, reportEmployeeId, toast]);

  useEffect(() => {
    loadShifts();
  }, [loadShifts]);

  useEffect(() => {
    if (activeTab === 'reports') {
      loadReport();
    }
  }, [activeTab, loadReport]);

  const openNewShiftDrawer = (presetUserId?: string, presetDate?: string) => {
    const staffList = employees.filter((e) => e.role === 'employee');
    setEditingShift(null);
    setShiftUserId(presetUserId || staffList[0]?.id || '');
    setShiftDate(presetDate || toIsoDateString(new Date()));
    setShiftStartTime('09:00');
    setShiftEndTime('17:00');
    setShiftLocation('Cairo HQ');
    setShiftStatus('scheduled');
    setShiftTimeError(null);
    setShiftDrawerOpen(true);
  };

  const openEditShiftDrawer = (shift: Shift) => {
    setEditingShift(shift);
    setShiftUserId(shift.user_id);
    const start = new Date(shift.planned_start);
    const end = new Date(shift.planned_end);
    const pad = (n: number) => n.toString().padStart(2, '0');
    setShiftDate(toIsoDateString(start));
    setShiftStartTime(`${pad(start.getHours())}:${pad(start.getMinutes())}`);
    setShiftEndTime(`${pad(end.getHours())}:${pad(end.getMinutes())}`);
    setShiftLocation(shift.location);
    setShiftStatus(shift.status);
    setShiftTimeError(null);
    setShiftDrawerOpen(true);
  };

  const handleSaveShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shiftUserId || !shiftDate) return;

    const plannedStart = new Date(`${shiftDate}T${shiftStartTime}:00`).toISOString();
    const plannedEnd = new Date(`${shiftDate}T${shiftEndTime}:00`).toISOString();

    if (new Date(plannedEnd).getTime() <= new Date(plannedStart).getTime()) {
      setShiftTimeError('End time must be after start time.');
      return;
    }

    setShiftTimeError(null);
    setSavingShift(true);
    try {
      if (editingShift) {
        await api.updateShift(editingShift.id, {
          user_id: shiftUserId,
          planned_start: plannedStart,
          planned_end: plannedEnd,
          location: shiftLocation.trim(),
          status: shiftStatus,
        });
        toast({ variant: 'success', title: 'Shift updated' });
      } else {
        await api.createShift({
          user_id: shiftUserId,
          planned_start: plannedStart,
          planned_end: plannedEnd,
          location: shiftLocation.trim(),
        });
        toast({ variant: 'success', title: 'Shift scheduled' });
      }
      setShiftDrawerOpen(false);
      loadShifts();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Could not save shift',
        description: err instanceof Error ? err.message : 'Unexpected error',
      });
    } finally {
      setSavingShift(false);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const { blob, filename, storagePath } = await api.exportReportCsv({
        period,
        from: reportFrom,
        to: reportTo,
        employeeId: reportEmployeeId || undefined,
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      toast({
        variant: 'success',
        title: 'CSV exported',
        description: storagePath
          ? `Downloaded ${filename} & archived to Storage.`
          : `Downloaded ${filename}.`,
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Export failed',
        description: err instanceof Error ? err.message : 'Unexpected error',
      });
    } finally {
      setExporting(false);
    }
  };

  const staffEmployees = employees.filter((e) =>
    plannerEmployeeId ? e.id === plannerEmployeeId : e.role === 'employee'
  );

  const maxChartHours = Math.max(8, ...(report?.buckets.map((b) => b.total_hours) ?? [8]));

  return (
    <div className="space-y-4">
      {/* Header + Segmented View Switch */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            Shifts &amp; Reports
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Weekly shift allocation, overtime &amp; late arrival analytics, and CSV exports.
          </p>
        </div>

        <div className="inline-flex rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-900 p-0.5 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('planner')}
            className={`inline-flex h-7 items-center gap-1.5 rounded-sm px-3 text-xs font-medium transition-colors ${
              activeTab === 'planner'
                ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            <Calendar className="h-3.5 w-3.5" />
            Weekly Planner
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('reports')}
            className={`inline-flex h-7 items-center gap-1.5 rounded-sm px-3 text-xs font-medium transition-colors ${
              activeTab === 'reports'
                ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Reports &amp; Export
          </button>
        </div>
      </div>

      {activeTab === 'planner' ? (
        <div className="space-y-3">
          {/* Unified Planner Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] px-3.5 py-2.5 shadow-xs">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setWeekStart(new Date(weekStart.getTime() - 7 * 86400000))}
                className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setWeekStart(getMondayOfWeek(new Date()))}
                className="h-7 rounded-md border border-zinc-200 dark:border-zinc-800 px-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                This Week
              </button>
              <button
                type="button"
                onClick={() => setWeekStart(new Date(weekStart.getTime() + 7 * 86400000))}
                className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <span className="ml-2 text-xs font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                {weekDays[0].label} – {weekDays[6].label}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={plannerEmployeeId}
                onChange={(e) => setPlannerEmployeeId(e.target.value)}
                className="h-8 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-2.5 text-xs text-zinc-900 dark:text-zinc-100"
              >
                <option value="">All Staff</option>
                {employees
                  .filter((e) => e.role === 'employee')
                  .map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name}
                    </option>
                  ))}
              </select>

              <button
                type="button"
                onClick={() => openNewShiftDrawer()}
                className="inline-flex h-8 items-center gap-1 rounded-md bg-blue-600 px-3 text-xs font-medium text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Shift
              </button>
            </div>
          </div>

          {/* Weekly Planner Grid */}
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] shadow-xs overflow-hidden">
            {plannerLoading ? (
              <TableSkeleton rows={5} cols={7} />
            ) : staffEmployees.length === 0 ? (
              <div className="py-12 text-center text-xs text-zinc-500 dark:text-zinc-400">
                No employees found to display on the schedule.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      <th className="px-3 py-2.5 text-left w-44">Employee</th>
                      {weekDays.map((day) => (
                        <th
                          key={day.iso}
                          className="px-2.5 py-2.5 text-left border-l border-zinc-200/80 dark:border-zinc-800 tabular-nums"
                        >
                          {day.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200/80 dark:divide-zinc-800">
                    {staffEmployees.map((emp) => (
                      <tr key={emp.id}>
                        <td className="px-3 py-2.5 align-top">
                          <p className="text-[13px] font-medium text-zinc-950 dark:text-zinc-50">
                            {emp.name}
                          </p>
                          <p className="text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                            Target: {emp.weekly_target_hours}h/wk
                          </p>
                        </td>
                        {weekDays.map((day) => {
                          const dayShifts = shifts.filter(
                            (s) =>
                              s.user_id === emp.id &&
                              toIsoDateString(new Date(s.planned_start)) === day.iso
                          );
                          return (
                            <td
                              key={day.iso}
                              className="p-1.5 align-top border-l border-zinc-100 dark:border-zinc-800/80 min-h-[76px]"
                            >
                              <div className="space-y-1">
                                {dayShifts.map((s) => (
                                  <button
                                    key={s.id}
                                    type="button"
                                    onClick={() => openEditShiftDrawer(s)}
                                    className={`w-full text-left rounded-md border px-2 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                                      s.status === 'cancelled'
                                        ? 'border-rose-200 bg-rose-50/70 text-rose-700 line-through opacity-75 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-400'
                                        : 'border-zinc-200 bg-zinc-50 text-zinc-900 hover:border-blue-400 hover:bg-blue-50/40 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-100 dark:hover:border-blue-600'
                                    }`}
                                  >
                                    <p className="font-mono text-[11px] font-semibold tabular-nums">
                                      {formatTime(s.planned_start)}–{formatTime(s.planned_end)}
                                    </p>
                                    <p className="mt-0.5 flex items-center gap-1 truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                                      <MapPin className="h-2.5 w-2.5 shrink-0" />
                                      {s.location}
                                    </p>
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  onClick={() => openNewShiftDrawer(emp.id, day.iso)}
                                  className="w-full rounded-md border border-dashed border-zinc-200 dark:border-zinc-800 py-1 text-[10px] font-medium text-zinc-400 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                                >
                                  + Shift
                                </button>
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Reports Toolbar */}
          <div className="flex flex-wrap items-end justify-between gap-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] px-3.5 py-3 shadow-xs">
            <div className="flex flex-wrap items-end gap-2.5">
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Group By
                </label>
                <div className="inline-flex rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-100/70 dark:bg-zinc-900 p-0.5">
                  {(['day', 'week', 'month'] as ReportPeriod[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPeriod(p)}
                      className={`h-7 rounded-sm px-2.5 text-xs font-medium capitalize ${
                        period === p
                          ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-xs'
                          : 'text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  From
                </label>
                <input
                  type="date"
                  value={reportFrom}
                  onChange={(e) => setReportFrom(e.target.value)}
                  className="h-8 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-2.5 text-xs tabular-nums text-zinc-950 dark:text-zinc-50"
                />
              </div>

              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  To
                </label>
                <input
                  type="date"
                  value={reportTo}
                  onChange={(e) => setReportTo(e.target.value)}
                  className="h-8 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-2.5 text-xs tabular-nums text-zinc-950 dark:text-zinc-50"
                />
              </div>

              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Employee
                </label>
                <select
                  value={reportEmployeeId}
                  onChange={(e) => setReportEmployeeId(e.target.value)}
                  className="h-8 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-2.5 text-xs text-zinc-950 dark:text-zinc-50"
                >
                  <option value="">All Employees</option>
                  {employees
                    .filter((e) => e.role === 'employee')
                    .map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={exporting}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-900 dark:bg-zinc-100 px-3 text-xs font-medium text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Download className="h-3.5 w-3.5" />
              {exporting ? 'Exporting...' : 'Export CSV'}
            </button>
          </div>

          {reportLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-64 w-full" />
            </div>
          ) : report ? (
            <>
              {/* Report KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] shadow-xs">
                <div className="px-4 py-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Total Worked
                  </p>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
                    {report.totals.total_hours.toFixed(1)}h
                  </p>
                </div>
                <div className="px-4 py-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Overtime
                  </p>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                    {report.totals.overtime_hours.toFixed(1)}h
                  </p>
                </div>
                <div className="px-4 py-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Break Time
                  </p>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
                    {report.totals.break_hours.toFixed(1)}h
                  </p>
                </div>
                <div className="px-4 py-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Late Arrivals
                  </p>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                    {report.totals.late_arrivals}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {/* Period Breakdown */}
                <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] shadow-xs">
                  <div className="border-b border-zinc-200 dark:border-zinc-800 px-4 py-3 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                      Hours per {period}
                    </h2>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                      {report.buckets.length} periods
                    </span>
                  </div>
                  <div className="p-4">
                    {report.buckets.length === 0 ? (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 py-8 text-center">
                        No entries in selected date range.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {report.buckets.map((b) => {
                          const regular = Math.max(0, b.total_hours - b.overtime_hours);
                          const regPct = Math.min(100, (regular / maxChartHours) * 100);
                          const otPct = Math.min(
                            100 - regPct,
                            (b.overtime_hours / maxChartHours) * 100
                          );
                          return (
                            <div key={b.period_key} className="space-y-1">
                              <div className="flex justify-between text-xs">
                                <span className="font-medium tabular-nums text-zinc-800 dark:text-zinc-200">
                                  {b.period_key}
                                </span>
                                <span className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                                  {b.total_hours.toFixed(1)}h · {b.entries_count} shifts ·{' '}
                                  {b.late_arrivals} late
                                </span>
                              </div>
                              <div className="flex h-2 w-full overflow-hidden rounded-sm bg-zinc-100 dark:bg-zinc-800">
                                <div className="bg-blue-600" style={{ width: `${regPct}%` }} />
                                {otPct > 0 && (
                                  <div className="bg-amber-500" style={{ width: `${otPct}%` }} />
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Employee Summary Table */}
                <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] shadow-xs overflow-hidden">
                  <div className="border-b border-zinc-200 dark:border-zinc-800 px-4 py-3">
                    <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                      Summary by Employee
                    </h2>
                  </div>
                  {report.employees.length === 0 ? (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 py-8 text-center">
                      No employee activity in selected date range.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            <th className="px-4 py-2.5">Employee</th>
                            <th className="px-4 py-2.5 text-right">Shifts</th>
                            <th className="px-4 py-2.5 text-right">Hours</th>
                            <th className="px-4 py-2.5 text-right">Overtime</th>
                            <th className="px-4 py-2.5 text-right">Late</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-[13px]">
                          {report.employees.map((emp) => (
                            <tr
                              key={emp.user_id}
                              className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40"
                            >
                              <td className="px-4 py-2.5 font-medium text-zinc-950 dark:text-zinc-50">
                                {emp.name}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                                {emp.entries_count}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
                                {emp.total_hours.toFixed(1)}h
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-amber-600 dark:text-amber-400">
                                {emp.overtime_hours.toFixed(1)}h
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-rose-600 dark:text-rose-400">
                                {emp.late_arrivals}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* Right-Hand Slide-Over Drawer for Create / Edit Shift */}
      {shiftDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-zinc-950/35"
            onClick={() => setShiftDrawerOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                  {editingShift ? 'Edit Planned Shift' : 'Create Planned Shift'}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Assign date, shift window, and site location
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShiftDrawerOpen(false)}
                className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveShift} className="flex flex-1 flex-col justify-between p-5">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Employee
                  </label>
                  <select
                    required
                    value={shiftUserId}
                    onChange={(e) => setShiftUserId(e.target.value)}
                    className="h-9 w-full rounded-md border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-zinc-950 px-3 text-[13px] text-zinc-950 dark:text-zinc-50 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    {employees
                      .filter((e) => e.role === 'employee')
                      .map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={shiftDate}
                    onChange={(e) => setShiftDate(e.target.value)}
                    className="h-9 w-full rounded-md border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-zinc-950 px-3 text-[13px] tabular-nums text-zinc-950 dark:text-zinc-50 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Start Time
                    </label>
                    <input
                      type="time"
                      required
                      value={shiftStartTime}
                      onChange={(e) => {
                        setShiftStartTime(e.target.value);
                        setShiftTimeError(null);
                      }}
                      className="h-9 w-full rounded-md border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-zinc-950 px-3 text-[13px] tabular-nums text-zinc-950 dark:text-zinc-50 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                      End Time
                    </label>
                    <input
                      type="time"
                      required
                      value={shiftEndTime}
                      onChange={(e) => {
                        setShiftEndTime(e.target.value);
                        setShiftTimeError(null);
                      }}
                      className="h-9 w-full rounded-md border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-zinc-950 px-3 text-[13px] tabular-nums text-zinc-950 dark:text-zinc-50 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                </div>
                {shiftTimeError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400">{shiftTimeError}</p>
                )}

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Location
                  </label>
                  <input
                    type="text"
                    required
                    value={shiftLocation}
                    onChange={(e) => setShiftLocation(e.target.value)}
                    placeholder="Cairo HQ"
                    className="h-9 w-full rounded-md border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-zinc-950 px-3 text-[13px] text-zinc-950 dark:text-zinc-50 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                {editingShift && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Status
                    </label>
                    <select
                      value={shiftStatus}
                      onChange={(e) => setShiftStatus(e.target.value as ShiftStatus)}
                      className="h-9 w-full rounded-md border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-zinc-950 px-3 text-[13px] text-zinc-950 dark:text-zinc-50 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    >
                      <option value="scheduled">Scheduled</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-zinc-200 dark:border-zinc-800 pt-4">
                <button
                  type="button"
                  onClick={() => setShiftDrawerOpen(false)}
                  className="h-8 rounded-md border border-zinc-200 dark:border-zinc-700 px-3 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingShift}
                  className="h-8 rounded-md bg-blue-600 px-3.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  {savingShift ? 'Saving...' : editingShift ? 'Update Shift' : 'Create Shift'}
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}
    </div>
  );
}
