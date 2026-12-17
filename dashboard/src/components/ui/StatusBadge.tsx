import type { EntryStatus } from '../../types';

export function EntryStatusBadge({ status }: { status: EntryStatus }) {
  const config: Record<EntryStatus, { dot: string; text: string; bg: string }> = {
    pending: {
      dot: 'bg-amber-500',
      text: 'text-amber-700 dark:text-amber-400',
      bg: 'bg-amber-500/10 border-amber-500/20',
    },
    approved: {
      dot: 'bg-emerald-500',
      text: 'text-emerald-700 dark:text-emerald-400',
      bg: 'bg-emerald-500/10 border-emerald-500/20',
    },
    corrected: {
      dot: 'bg-blue-500',
      text: 'text-blue-700 dark:text-blue-400',
      bg: 'bg-blue-500/10 border-blue-500/20',
    },
  };

  const c = config[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium capitalize ${c.bg} ${c.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${c.dot}`} />
      {status}
    </span>
  );
}
