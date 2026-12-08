'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { api, qs } from '@/lib/api';
import { CATEGORY_LABEL } from '@sese/shared';
import { fmtDate, fmtDateTime, fmtDuration } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { StatusBadge } from '@/components/ui/badge';
import { Empty } from '@/components/ui/table';
import { ErrorNote } from '@/components/page-title';

const EMPTY = { vin: '', plate: '', operator: '', registration: '', workOrder: '', category: '', from: '', to: '' };

export function HistorySearch({ compact = false }: { compact?: boolean }) {
  const [f, setF] = useState(EMPTY);
  const [applied, setApplied] = useState<typeof EMPTY | null>(null);
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ['history', applied, page], enabled: !!applied, queryFn: () => api<any>(`/history${qs({ ...applied!, page: String(page) })}`) });
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const submit = (e: React.FormEvent) => { e.preventDefault(); setPage(1); setApplied({ ...f }); };

  return (
    <>
      <form onSubmit={submit} className="mb-4 grid gap-3 rounded-lg border bg-white p-4 md:grid-cols-4">
        <div><Label>Chassi</Label><Input value={f.vin} onChange={set('vin')} placeholder="Chassi completo ou parte" /></div>
        <div><Label>Placa</Label><Input value={f.plate} onChange={set('plate')} /></div>
        <div><Label>Operador</Label><Input value={f.operator} onChange={set('operator')} /></div>
        <div><Label>Matrícula</Label><Input value={f.registration} onChange={set('registration')} /></div>
        {!compact && (<>
          <div><Label>OS</Label><Input value={f.workOrder} onChange={set('workOrder')} placeholder="OS-20260301-001" /></div>
          <div><Label>Categoria</Label><select className="h-10 w-full rounded-md border px-3 text-sm" value={f.category} onChange={set('category')}><option value="">Todas</option><option value="RETIRA_CHAVE">RETIRA CHAVE</option><option value="NAO_RETIRA_CHAVE">NÃO RETIRA CHAVE</option><option value="TAG_SEM_PARAR_QR_CODE">TAG SEM PARAR + QR CODE (RETIRA CHAVE)</option></select></div>
          <div><Label>Data inicial</Label><Input type="date" value={f.from} onChange={set('from')} /></div>
          <div><Label>Data final</Label><Input type="date" value={f.to} onChange={set('to')} /></div>
        </>)}
        <div className="flex items-end gap-2 md:col-span-4"><Button type="submit"><Search className="h-4 w-4" /> Pesquisar</Button><Button type="button" variant="ghost" onClick={() => { setF(EMPTY); setApplied(null); }}>Limpar</Button></div>
      </form>
      <ErrorNote error={q.error} />
      {applied && q.data && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{q.data.total} registro(s)</p>
          {q.data.items.length === 0 && <Card><Empty /></Card>}
          {q.data.items.map((r: any) => (
            <Card key={r.id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><p className="font-mono text-sm font-bold">{r.vin}</p><p className="text-lg font-black tracking-widest text-brand">{r.plate}</p></div>
                <div className="text-right"><StatusBadge status={r.status} /><p className="mt-1 text-xs text-muted-foreground">{r.workOrder} · {fmtDate(r.serviceDate)} · {CATEGORY_LABEL[r.category as keyof typeof CATEGORY_LABEL]}</p></div>
              </div>
              <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm md:grid-cols-3">
                <div><dt className="inline text-muted-foreground">Modelo/Cor: </dt><dd className="inline">{r.model} · {r.color}</dd></div>
                <div><dt className="inline text-muted-foreground">Cliente: </dt><dd className="inline">{r.client}</dd></div>
                <div><dt className="inline text-muted-foreground">Vaga: </dt><dd className="inline">{r.originalLocation}{r.currentLocation !== r.originalLocation && ` → ${r.currentLocation}`}</dd></div>
                <div><dt className="inline text-muted-foreground">Operador: </dt><dd className="inline">{r.operator ? `${r.operator.name} (${r.operator.registrationNumber})` : '—'}</dd></div>
                <div><dt className="inline text-muted-foreground">Início: </dt><dd className="inline">{fmtDateTime(r.startedAt)}</dd></div>
                <div><dt className="inline text-muted-foreground">Conclusão: </dt><dd className="inline">{fmtDateTime(r.completedAt)} ({fmtDuration(r.durationSeconds)})</dd></div>
              </dl>
              {(r.occurrences.length > 0 || r.locationChanges.length > 0) && (
                <div className="mt-3 rounded bg-muted p-2 text-xs">
                  {r.occurrences.map((o: any) => <p key={o.id}>⚠ Fora de vaga em {fmtDateTime(o.reportedAt)} (vaga {o.originalLocation}) por {o.operator?.name ?? 'colaborador excluído'} — {o.status === 'RESOLVED' ? `resolvida${o.newLocation ? ` → ${o.newLocation}` : ''}` : 'aberta'}</p>)}
                  {r.locationChanges.map((l: any) => <p key={l.id}>📍 {l.previousLocation} → {l.newLocation} em {fmtDateTime(l.changedAt)} por {l.changedBy?.name ?? 'colaborador excluído'}: {l.reason}</p>)}
                </div>
              )}
            </Card>
          ))}
          <div className="flex items-center gap-2"><Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</Button><span className="text-sm">Página {page}</span><Button variant="outline" size="sm" disabled={page * q.data.pageSize >= q.data.total} onClick={() => setPage(page + 1)}>Próxima</Button></div>
        </div>
      )}
    </>
  );
}
