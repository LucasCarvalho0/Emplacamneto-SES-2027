import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...i: ClassValue[]) => twMerge(clsx(i));
export const formatWorkOrderLabel = (code: string) => (/^OS(?:[-\s]|$)/i.test(code) ? code : `OS ${code}`);
export const fmtDate = (v?: string | Date | null) => (v ? new Date(v).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '—');
export const fmtDateTime = (v?: string | Date | null) => (v ? new Date(v).toLocaleString('pt-BR') : '—');
export const fmtDuration = (s?: number | null) => (s == null ? '—' : `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m ${String(s % 60).padStart(2, '0')}s`);
export const STATUS_LABEL: Record<string, string> = {
  IMPORTED: 'Importado', PENDING: 'Pendente', ASSIGNED: 'Distribuído', IN_PROGRESS: 'Em andamento',
  OUT_OF_SLOT: 'Fora de vaga', COMPLETED: 'Emplacado', CANCELLED: 'Cancelado', BLOCKED: 'Bloqueado',
};
