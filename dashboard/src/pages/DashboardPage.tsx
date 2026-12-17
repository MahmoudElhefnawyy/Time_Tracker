import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  MapPin,
  RefreshCw,
  Timer,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Skeleton } from '../components/ui/Skeleton';
import { EntryStatusBadge } from '../components/ui/StatusBadge';
import { useToast } from '../contexts/ToastContext';
import { api } from '../lib/api';
import {
  formatDate,
  formatDurationMinutes,
  formatElapsedTimer,
  formatTime,
  getInitials,
  getMondayOfWeek,
  toIsoDateString,
} from '../lib/format';
import type { ReportSummaryResponse, TimeEntry } from '../types';

interface DashboardPageProps {
  realtimeTick: number;
  realtimeConnected: boolean;
  onNavigateToEntries: () => void;
}

export function DashboardPage({
  realtimeTick,
  realtimeConnected,
  onNavigateToEntries,
}: DashboardPageProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [summary, setSummary] = useState<ReportSummaryResponse | null>(null);
  const [activeEntries, setActiveEntries] = useState<TimeEntry[]>([]);
  const [pendingEntries, setPendingEntries] = useState<TimeEntry[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [approvingId, setApprovingId] = useState<string | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const loadData = useCallback(
    async (isSilent = false) => {
      if (!isSilent) setLoading(true);
      else setRefreshing(true);

      try {
        const monday = getMondayOfWeek(new Date());
        const weekStart = toIsoDateString(monday);
        const todayEnd = toIsoDateString(new Date(monday.getTime() + 6 * 86400000));

        const [weekSummary, allRecent, pendingResp] = await Promise.all([
          api.getReportSummary({ period: 'day', from: weekStart, to: todayEnd }),
          api.getTimeEntries({ limit: 50, page: 1 }),
          api.getTimeEntries({ status: 'pending', limit: 6, page: 1 }),
        ]);

        setSummary(weekSummary);
        setActiveEntries(allRecent.data.filter((e) => e.clock_out === null));
        setPendingEntries(pendingResp.data.filter((e) => e.clock_out !== null));
      } catch (err) {
        toast({
          variant: 'error',
          title: 'Failed to load dashboard',
          description: err instanceof Error ? err.message : 'Unexpected error',
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  useEffect(() => {
    if (realtimeTick > 0) {
      loadData(true);
    }
  }, [realtimeTick, loadData]);

  const handleQuickApprove = async (id: string) => {
    setApprovingId(id);
    try {
      await api.approveTimeEntry(id);
      toast({ variant: 'success', title: 'Time entry approved' });
      loadData(true);
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Approval failed',
        description: err instanceof Error ? err.message : 'Could not approve entry',
      });
    } finally {
      setApprovingId(null);
    }
  };

  const onBreakCount = activeEntries.filter((e) =>
    (e.breaks ?? []).some((b) => b.end_at === null)
  ).length;

  const maxBucketHours = Math.max(
    8,
    ...(summary?.buckets.map((b) => b.total_hours) ?? [8])
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            Operations Overview
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Live attendance status, weekly labor hours, overtime, and pending sign-offs.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadData(true)}
          disabled={refreshing}
          className="inline-flex h-8 items-center gap-1.5 self-start rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] px-3 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800/80 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Single-Row KPI Metric Strip */}
      <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] shadow-xs overflow-hidden">
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-zinc-800">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="p-4 space-y-2">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-7 w-16" />
                <Skeleton className="h-3 w-32" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-zinc-800">
            <div className="px-4 py-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Clocked In Now
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Live
                </span>
              </div>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-zinc-950 dark:text-zinc-50">
                {activeEntries.length}
              </p>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                {onBreakCount > 0
                  ? `${onBreakCount} currently on break`
                  : 'All active staff working'}
              </p>
            </div>

            <div className="px-4 py-3.5">
              <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Hours This Week
              </span>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-zinc-950 dark:text-zinc-50">
                {summary?.totals.total_hours.toFixed(1) ?? '0.0'}h
              </p>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                Across {summary?.totals.entries_count ?? 0} logged shifts
              </p>
            </div>

            <div className="px-4 py-3.5">
              <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Overtime This Week
              </span>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-amber-600 dark:text-amber-400">
                {summary?.totals.overtime_hours.toFixed(1) ?? '0.0'}h
              </p>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                Above 8.0h daily standard
              </p>
            </div>

            <div className="px-4 py-3.5">
              <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Late Arrivals Today
              </span>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-rose-600 dark:text-rose-400">
                {summary?.live_kpis.late_arrivals_today ?? 0}
              </p>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                {summary?.totals.late_arrivals ?? 0} late this week (&gt;5m grace)
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Split-pane Live Board + Weekly Distribution */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Live Clocked-In Board */}
        <section className="lg:col-span-7 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] shadow-xs flex flex-col">
          <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 px-4 py-3">
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  realtimeConnected ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                Live Clocked-In Board
              </h2>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                · Realtime
              </span>
            </div>
            <span className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2 py-0.5 text-[11px] font-medium tabular-nums text-zinc-700 dark:text-zinc-300">
              {activeEntries.length} active
            </span>
          </div>

          <div className="flex-1">
            {loading ? (
              <div className="p-4 space-y-2.5">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : activeEntries.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                <Timer className="h-8 w-8 text-zinc-300 dark:text-zinc-700 mb-2" />
                <p className="text-[13px] font-medium text-zinc-800 dark:text-zinc-200">
                  No employees currently clocked in
                </p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Active mobile clock-ins appear here immediately via Supabase Realtime.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {activeEntries.map((entry) => {
                  const openBreak = (entry.breaks ?? []).find((b) => b.end_at === null);
                  const empName = entry.profiles?.name ?? 'Employee';
                  return (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-zinc-100 dark:bg-zinc-800 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200">
                          {getInitials(empName)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="truncate text-[13px] font-medium text-zinc-950 dark:text-zinc-50">
                              {empName}
                            </p>
                            {openBreak ? (
                              <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/20 bg-amber-500/10 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-amber-700 dark:text-amber-400">
                                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                                Break {formatElapsedTimer(openBreak.start_at, nowMs)}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                Working
                              </span>
                            )}
                            {entry.is_late && (
                              <span className="rounded-md border border-rose-500/20 bg-rose-500/10 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-rose-700 dark:text-rose-400">
                                +{entry.late_minutes}m late
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center gap-2.5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                            <span>In {formatTime(entry.clock_in)}</span>
                            {entry.shifts?.location && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3" />
                                {entry.shifts.location}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
                          {formatElapsedTimer(entry.clock_in, nowMs)}
                        </p>
                        <p className="text-[11px] text-zinc-400 dark:text-zinc-500">Elapsed</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Weekly Daily Hours Breakdown */}
        <section className="lg:col-span-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] shadow-xs flex flex-col">
          <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 px-4 py-3">
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Daily Hours Breakdown
            </h2>
            <div className="flex items-center gap-3 text-[11px] text-zinc-500 dark:text-zinc-400">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs bg-blue-600" /> Regular
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs bg-amber-500" /> Overtime
              </span>
            </div>
          </div>

          <div className="p-4 flex-1">
            {loading ? (
              <Skeleton className="h-44 w-full" />
            ) : !summary || summary.buckets.length === 0 ? (
              <div className="flex items-center justify-center py-12 text-xs text-zinc-500 dark:text-zinc-400">
                No hours recorded yet this week.
              </div>
            ) : (
              <div className="space-y-3">
                {summary.buckets.map((bucket) => {
                  const regularHours = Math.max(0, bucket.total_hours - bucket.overtime_hours);
                  const regPct = Math.min(100, (regularHours / maxBucketHours) * 100);
                  const otPct = Math.min(
                    100 - regPct,
                    (bucket.overtime_hours / maxBucketHours) * 100
                  );

                  return (
                    <div key={bucket.period_key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-zinc-700 dark:text-zinc-300">
                          {formatDate(bucket.period_key)}
                        </span>
                        <span className="font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                          {bucket.total_hours.toFixed(1)}h
                          {bucket.overtime_hours > 0 && (
                            <span className="ml-1.5 text-amber-600 dark:text-amber-400">
                              (+{bucket.overtime_hours.toFixed(1)}h)
                            </span>
                          )}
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
        </section>
      </div>

      {/* Pending Approvals Table */}
      <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] shadow-xs overflow-hidden">
        <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Pending Approvals
            </h2>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Completed shifts awaiting manager review
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateToEntries}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md px-1.5 py-1"
          >
            View all entries
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {loading ? (
          <div className="p-4">
            <Skeleton className="h-24 w-full" />
          </div>
        ) : pendingEntries.length === 0 ? (
          <div className="flex items-center gap-2 px-4 py-6 text-xs text-zinc-500 dark:text-zinc-400">
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            All completed entries have been reviewed.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  <th className="px-4 py-2.5">Employee</th>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Window</th>
                  <th className="px-4 py-2.5 text-right">Worked</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-[13px]">
                {pendingEntries.map((entry) => (
                  <tr
                    key={entry.id}
                    className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors"
                  >
                    <td className="px-4 py-2.5 font-medium text-zinc-950 dark:text-zinc-50">
                      {entry.profiles?.name ?? 'Employee'}
                    </td>
                    <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-300 tabular-nums">
                      {formatDate(entry.clock_in)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-zinc-600 dark:text-zinc-300 tabular-nums">
                      {formatTime(entry.clock_in)} –{' '}
                      {entry.clock_out ? formatTime(entry.clock_out) : 'Open'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs font-medium text-zinc-950 dark:text-zinc-50 tabular-nums">
                      {formatDurationMinutes(entry.worked_minutes)}
                    </td>
                    <td className="px-4 py-2.5">
                      <EntryStatusBadge status={entry.status} />
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        disabled={approvingId === entry.id}
                        onClick={() => handleQuickApprove(entry.id)}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-emerald-600/20 bg-emerald-600 px-2.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                      >
                        <Check className="h-3 w-3" />
                        {approvingId === entry.id ? 'Saving' : 'Approve'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
