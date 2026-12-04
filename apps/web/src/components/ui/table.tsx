import * as React from 'react';
import { cn } from '@/lib/utils';

export const Table = ({ className, ...p }: React.TableHTMLAttributes<HTMLTableElement>) => (
  <div className="w-full min-w-0 overflow-x-auto"><table className={cn('w-full min-w-max text-left text-sm sm:min-w-full', className)} {...p} /></div>
);
export const Th = ({ className, ...p }: React.ThHTMLAttributes<HTMLTableCellElement>) => <th className={cn('border-b border-border bg-muted px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground', className)} {...p} />;
export const Td = ({ className, ...p }: React.TdHTMLAttributes<HTMLTableCellElement>) => <td className={cn('border-b border-border px-3 py-2 align-top', className)} {...p} />;
export const Empty = ({ children = 'Nenhum registro.' }: { children?: React.ReactNode }) => <p className="p-6 text-center text-sm text-muted-foreground">{children}</p>;
