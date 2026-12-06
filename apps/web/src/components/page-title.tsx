export const PageTitle = ({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) => (
  <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-100/80 bg-white/90 px-4 py-4 shadow-sm shadow-blue-950/[0.035] sm:mb-6 sm:px-6 sm:py-5">
    <div className="flex min-w-0 items-start gap-3 sm:gap-4"><span aria-hidden="true" className="mt-1 h-9 w-1 shrink-0 rounded-full bg-gradient-to-b from-blue-400 to-brand sm:h-10" /><div className="min-w-0"><h1 className="break-words text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">{title}</h1>{subtitle && <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-500">{subtitle}</p>}</div></div>
    {children}
  </div>
);
export const ErrorNote = ({ error }: { error: unknown }) => (error ? <p role="alert" className="rounded-md bg-red-50 p-2 text-sm font-medium text-red-700">{(error as Error).message}</p> : null);
