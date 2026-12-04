export const PageTitle = ({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) => (
  <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
    <div className="min-w-0"><h1 className="break-words text-xl font-bold text-brand sm:text-2xl">{title}</h1>{subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}</div>
    {children}
  </div>
);
export const ErrorNote = ({ error }: { error: unknown }) => (error ? <p role="alert" className="rounded-md bg-red-50 p-2 text-sm font-medium text-red-700">{(error as Error).message}</p> : null);
