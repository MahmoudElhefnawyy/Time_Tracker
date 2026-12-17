import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  RotateCcw,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { TableSkeleton } from '../components/ui/Skeleton';
import { EntryStatusBadge } from '../components/ui/StatusBadge';
import { useToast } from '../contexts/ToastContext';
import { api } from '../lib/api';
import {
  formatDate,
  formatDurationMinutes,
  formatTime,
  toDatetimeLocalValue,
} from '../lib/format';
import type { EntryStatus, Profile, TimeEntry } from '../types';

export function TimeEntriesPage({ realtimeTick }: { realtimeTick: number }) {
  const { toast } = useToast();
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [employees, setEmployees] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Filters
  const [employeeId, setEmployeeId] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | EntryStatus>('');

  // Drawer state
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [editingEntry, setEditingEntry] = useState<TimeEntry | null>(null);
  const [editClockIn, setEditClockIn] = useState('');
  const [editClockOut, setEditClockOut] = useState('');
  const [correctionNote, setCorrectionNote] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [savingCorrection, setSavingCorrection] = useState(false);

  useEffect(() => {
    api
      .getEmployees()
      .then((res) => setEmployees(res.data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!editingEntry) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditingEntry(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editingEntry]);

  const loadEntries = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getTimeEntries({
        employeeId: employeeId || undefined,
        date: dateFilter || undefined,
        status: statusFilter || undefined,
        page,
        limit: 15,
      });
      setEntries(res.data);
      setTotalPages(res.pagination.totalPages);
      setTotalCount(res.pagination.total);
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Could not load time entries',
        description: err instanceof Error ? err.message : 'Unexpected error',
      });
    } finally {
      setLoading(false);
    }
  }, [employeeId, dateFilter, statusFilter, page, toast]);

  useEffect(() => {
    loadEntries();
  }, [loadEntries, realtimeTick]);

  const handleApprove = async (entry: TimeEntry) => {
    setApprovingId(entry.id);
    try {
      await api.approveTimeEntry(entry.id);
      toast({
        variant: 'success',
        title: 'Entry approved',
        description: `${entry.profiles?.name ?? 'Employee'} shift approved.`,
      });
      loadEntries();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Failed to approve',
        description: err instanceof Error ? err.message : 'Unexpected error',
      });
    } finally {
      setApprovingId(null);
    }
  };

  const openCorrectionDrawer = (entry: TimeEntry) => {
    setEditingEntry(entry);
    setEditClockIn(toDatetimeLocalValue(entry.clock_in));
    setEditClockOut(toDatetimeLocalValue(entry.clock_out));
    setCorrectionNote(entry.correction_note ?? '');
    setNoteError(null);
  };

  const handleSaveCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry) return;
    if (correctionNote.trim().length < 3) {
      setNoteError('Enter at least 3 characters explaining the adjustment.');
      return;
    }

    setNoteError(null);
    setSavingCorrection(true);
    try {
      await api.correctTimeEntry(editingEntry.id, {
        clock_in: editClockIn ? new Date(editClockIn).toISOString() : undefined,
        clock_out: editClockOut ? new Date(editClockOut).toISOString() : null,
        correction_note: correctionNote.trim(),
      });
      toast({
        variant: 'success',
        title: 'Time entry corrected',
        description: 'Worked hours and break rules recalculated.',
      });
      setEditingEntry(null);
      loadEntries();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Correction failed',
        description: err instanceof Error ? err.message : 'Unexpected error',
      });
    } finally {
      setSavingCorrection(false);
    }
  };

  const clearFilters = () => {
    setEmployeeId('');
    setDateFilter('');
    setStatusFilter('');
    setPage(1);
  };

  const hasFilters = Boolean(employeeId || dateFilter || statusFilter);

  return (
    <div className="space-y-4">
      {/* Header + Unified Filter Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            Time Entries
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Audit logged shifts, verify break compliance, adjust timestamps, and approve hours.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by employee"
            value={employeeId}
            onChange={(e) => {
              setEmployeeId(e.target.value);
              setPage(1);
            }}
            className="h-8 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] px-2.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            <option value="">All Employees</option>
            {employees
              .filter((emp) => emp.role === 'employee')
              .map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name}
                </option>
              ))}
          </select>

          <input
            type="date"
            aria-label="Filter by date"
            value={dateFilter}
            onChange={(e) => {
              setDateFilter(e.target.value);
              setPage(1);
            }}
            className="h-8 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] px-2.5 text-xs tabular-nums text-zinc-900 dark:text-zinc-100 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as '' | EntryStatus);
              setPage(1);
            }}
            className="h-8 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] px-2.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            <option value="">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="corrected">Corrected</option>
          </select>

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] px-2.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Dense Entries Table */}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] shadow-xs overflow-hidden">
        {loading ? (
          <TableSkeleton rows={8} cols={7} />
        ) : entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center px-4">
            <Clock className="h-8 w-8 text-zinc-300 dark:text-zinc-700 mb-2" />
            <p className="text-[13px] font-medium text-zinc-800 dark:text-zinc-200">
              No time entries match your filters
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Adjust the employee, date, or status filter to view more records.
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-3 h-8 rounded-md border border-zinc-200 dark:border-zinc-700 px-3 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  <th className="px-4 py-2.5">Employee</th>
                  <th className="px-4 py-2.5">Date &amp; Location</th>
                  <th className="px-4 py-2.5">Clock In / Out</th>
                  <th className="px-4 py-2.5 text-right">Worked</th>
                  <th className="px-4 py-2.5 text-right">Break</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-[13px]">
                {entries.map((entry) => (
                  <tr
                    key={entry.id}
                    className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors"
                  >
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-zinc-950 dark:text-zinc-50">
                        {entry.profiles?.name ?? 'Unknown'}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {entry.profiles?.email}
                      </p>
                    </td>

                    <td className="px-4 py-2.5">
                      <p className="tabular-nums text-zinc-800 dark:text-zinc-200">
                        {formatDate(entry.clock_in)}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {entry.shifts?.location ?? 'Unscheduled'}
                      </p>
                    </td>

                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2 font-mono text-xs tabular-nums text-zinc-800 dark:text-zinc-200">
                        <span>
                          {formatTime(entry.clock_in)} &rarr;{' '}
                          {entry.clock_out ? (
                            formatTime(entry.clock_out)
                          ) : (
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                              Active
                            </span>
                          )}
                        </span>
                        {entry.is_late && (
                          <span className="rounded-sm bg-rose-500/10 px-1.5 py-0.5 text-[10px] font-medium text-rose-700 dark:text-rose-400">
                            +{entry.late_minutes}m late
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">
                      <span className="font-semibold text-zinc-950 dark:text-zinc-50">
                        {formatDurationMinutes(entry.worked_minutes)}
                      </span>
                      {entry.overtime_minutes > 0 && (
                        <span className="block text-[11px] text-amber-600 dark:text-amber-400">
                          +{formatDurationMinutes(entry.overtime_minutes)} OT
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-zinc-600 dark:text-zinc-300">
                      <span>{entry.break_minutes}m</span>
                      {!entry.break_rule_met && (
                        <span
                          title={entry.break_warning ?? 'Break rule not met'}
                          className="mt-0.5 flex items-center justify-end gap-1 font-sans text-[11px] font-medium text-amber-600 dark:text-amber-400"
                        >
                          <AlertCircle className="h-3 w-3" />
                          Short
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-2.5">
                      <EntryStatusBadge status={entry.status} />
                      {entry.correction_note && (
                        <p
                          title={entry.correction_note}
                          className="mt-0.5 max-w-[170px] truncate text-[11px] text-zinc-500 dark:text-zinc-400"
                        >
                          {entry.correction_note}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openCorrectionDrawer(entry)}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200 dark:border-zinc-700/80 px-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                        >
                          <Edit3 className="h-3 w-3" />
                          Correct
                        </button>
                        {entry.clock_out && entry.status !== 'approved' && (
                          <button
                            type="button"
                            disabled={approvingId === entry.id}
                            onClick={() => handleApprove(entry)}
                            className="inline-flex h-7 items-center gap-1 rounded-md bg-emerald-600 px-2.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                          >
                            <Check className="h-3 w-3" />
                            {approvingId === entry.id ? '...' : 'Approve'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-zinc-200 dark:border-zinc-800 px-4 py-2.5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
            <span>
              Page {page} of {totalPages} · {totalCount} entries
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-md border border-zinc-200 dark:border-zinc-800 p-1 disabled:opacity-40 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-md border border-zinc-200 dark:border-zinc-800 p-1 disabled:opacity-40 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Right-Hand Slide-Over Drawer for Corrections */}
      {editingEntry && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-zinc-950/35"
            onClick={() => setEditingEntry(null)}
          />
          <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                  Correct Time Entry
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {editingEntry.profiles?.name} · {formatDate(editingEntry.clock_in)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingEntry(null)}
                className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCorrection} className="flex flex-1 flex-col justify-between p-5">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Clock In
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={editClockIn}
                    onChange={(e) => setEditClockIn(e.target.value)}
                    className="h-9 w-full rounded-md border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-zinc-950 px-3 text-[13px] tabular-nums text-zinc-950 dark:text-zinc-50 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Clock Out
                  </label>
                  <input
                    type="datetime-local"
                    value={editClockOut}
                    onChange={(e) => setEditClockOut(e.target.value)}
                    className="h-9 w-full rounded-md border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-zinc-950 px-3 text-[13px] tabular-nums text-zinc-950 dark:text-zinc-50 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Correction Audit Note <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={correctionNote}
                    onChange={(e) => {
                      setCorrectionNote(e.target.value);
                      if (noteError) setNoteError(null);
                    }}
                    placeholder="Reason for adjusting timestamps..."
                    className="w-full rounded-md border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-zinc-950 px-3 py-2 text-[13px] text-zinc-950 dark:text-zinc-50 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  {noteError && (
                    <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{noteError}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-zinc-200 dark:border-zinc-800 pt-4">
                <button
                  type="button"
                  onClick={() => setEditingEntry(null)}
                  className="h-8 rounded-md border border-zinc-200 dark:border-zinc-700 px-3 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCorrection}
                  className="h-8 rounded-md bg-blue-600 px-3.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  {savingCorrection ? 'Saving...' : 'Save Correction'}
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}
    </div>
  );
}
