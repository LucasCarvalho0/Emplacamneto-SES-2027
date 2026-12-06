import * as React from 'react';
import { cn } from '@/lib/utils';

export const Table = ({ className, ...p }: React.TableHTMLAttributes<HTMLTableElement>) => (
  <div className="w-full min-w-0 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm"><table className={cn('w-full min-w-max text-left text-sm sm:min-w-full [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-blue-50/50', className)} {...p} /></div>
);
export const Th = ({ className, ...p }: React.ThHTMLAttributes<HTMLTableCellElement>) => <th className={cn('border-b border-blue-100 bg-gradient-to-r from-blue-50 to-slate-50 px-3 py-3 text-xs font-bold uppercase tracking-wide text-slate-600', className)} {...p} />;
export const Td = ({ className, ...p }: React.TdHTMLAttributes<HTMLTableCellElement>) => <td className={cn('border-b border-slate-100 px-3 py-2.5 align-top text-slate-700', className)} {...p} />;
export const Empty = ({ children = 'Nenhum registro.' }: { children?: React.ReactNode }) => <p className="p-6 text-center text-sm text-muted-foreground">{children}</p>;
