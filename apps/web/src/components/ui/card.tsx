import * as React from 'react';
import { cn } from '@/lib/utils';

export const Card = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => <div className={cn('rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-900/[0.035] transition-shadow duration-200 hover:shadow-md hover:shadow-slate-900/[0.07]', className)} {...p} />;
export const CardHeader = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => <div className={cn('border-b border-slate-100 bg-gradient-to-r from-blue-50/70 to-white px-4 py-3.5 font-semibold text-slate-800 sm:px-5', className)} {...p} />;
export const CardContent = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => <div className={cn('p-4 sm:p-5', className)} {...p} />;
