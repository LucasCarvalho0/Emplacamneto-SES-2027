import { cn, STATUS_LABEL } from '@/lib/utils';

const COLORS: Record<string, string> = {
  PENDING: 'bg-slate-100 text-slate-700', ASSIGNED: 'bg-blue-100 text-blue-800', IN_PROGRESS: 'bg-amber-100 text-amber-800',
  OUT_OF_SLOT: 'bg-orange-100 text-orange-800', COMPLETED: 'bg-emerald-100 text-emerald-800', CANCELLED: 'bg-slate-200 text-slate-600',
  BLOCKED: 'bg-red-100 text-red-800', IMPORTED: 'bg-slate-100 text-slate-700', OPEN: 'bg-orange-100 text-orange-800', RESOLVED: 'bg-emerald-100 text-emerald-800', CLOSED: 'bg-slate-200 text-slate-700',
};
export const StatusBadge = ({ status }: { status: string }) => (
  <span className={cn('inline-block rounded-full px-2 py-0.5 text-xs font-semibold', COLORS[status] ?? 'bg-slate-100')}>{STATUS_LABEL[status] ?? status}</span>
);
