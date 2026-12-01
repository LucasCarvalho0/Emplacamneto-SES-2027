export const PageTitle = ({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
    <div><h1 className="text-2xl font-bold text-brand">{title}</h1>{subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}</div>
    {children}
  </div>
);
export const ErrorNote = ({ error }: { error: unknown }) => (error ? <p role="alert" className="rounded-md bg-red-50 p-2 text-sm font-medium text-red-700">{(error as Error).message}</p> : null);
