import * as React from 'react';
import { cn } from '@/lib/utils';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input ref={ref} className={cn('flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm shadow-sm shadow-slate-900/[0.025] transition duration-150 placeholder:text-slate-400 hover:border-slate-300 focus-visible:border-blue-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-100 disabled:opacity-50', className)} {...p} />
));
Input.displayName = 'Input';

export const Label = ({ className, ...p }: React.LabelHTMLAttributes<HTMLLabelElement>) => <label className={cn('mb-1.5 block text-xs font-bold uppercase tracking-[0.08em] text-slate-600', className)} {...p} />;
export const FieldError = ({ msg }: { msg?: string }) => (msg ? <p className="mt-1 text-xs text-red-600">{msg}</p> : null);
