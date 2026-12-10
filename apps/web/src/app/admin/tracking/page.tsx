'use client';
import { Fragment, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { fmtDateTime } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { Empty, Table, Td, Th } from '@/components/ui/table';
import { ErrorNote, PageTitle } from '@/components/page-title';
import { ChevronDown, ChevronRight, Clock3 } from 'lucide-react';

const hourFormatter = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });

export default function TrackingPage() {
  const q = useQuery({ queryKey: ['tracking'], queryFn: () => api<any[]>('/dashboard/tracking'), refetchInterval: 30_000, refetchIntervalInBackground: false });
  const [expandedAssignment, setExpandedAssignment] = useState<string | null>(null);
  return (
    <>
      <PageTitle title="Acompanhamento Operacional" subtitle="Atualização automática a cada 8 segundos" />
      <ErrorNote error={q.error} />
      <Card>
        {q.data?.length ? (
          <Table><thead><tr><Th>Operador</Th><Th>Matrícula</Th><Th>OS</Th><Th>Categoria</Th><Th>Lote</Th><Th>Atribuídos</Th><Th>Separação de placas</Th><Th>Placas não localizadas</Th><Th>Concluídos</Th><Th>Pendentes</Th><Th>Fora de vaga</Th><Th>Motivo do encerramento</Th><Th>%</Th><Th>Início</Th><Th>Última atividade</Th></tr></thead>
            <tbody>{q.data.map((r) => (
              <Fragment key={r.assignmentId}>
                <tr><Td className="font-semibold"><button type="button" aria-expanded={expandedAssignment === r.assignmentId} onClick={() => setExpandedAssignment((current) => current === r.assignmentId ? null : r.assignmentId)} className="inline-flex items-center gap-1.5 rounded text-left text-brand underline decoration-dotted underline-offset-4 hover:text-brand-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"><span>{r.operator}</span>{expandedAssignment === r.assignmentId ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}<span className="sr-only">Ver produção hora a hora</span></button>{r.closed && <span className="ml-2 rounded bg-slate-200 px-1 text-[10px]">ENCERRADO</span>}</Td><Td>{r.registration}</Td><Td>{r.workOrder}</Td><Td>{r.category}</Td><Td>{r.batchNumber}</Td><Td>{r.assigned}</Td>
                  <Td className={r.platePreparationClosedAt ? 'font-semibold text-emerald-700' : 'text-amber-700'}>{r.platePreparationClosedAt ? 'Concluída' : `${r.platesFound}/${r.platesAssigned} encontradas`}</Td>
                  <Td>{r.notFoundPlates.length ? <div className="space-y-1">{r.notFoundPlates.map((p: any) => <div key={p.plate} className="font-semibold text-red-700" title={`Chassi ${p.vin} · vaga ${p.location}`}>{p.plate}</div>)}</div> : '—'}</Td>
                  <Td>{r.completed}</Td><Td>{r.pending}</Td><Td className={r.outOfSlot ? 'font-bold text-orange-600' : ''}>{r.outOfSlot}</Td><Td className="max-w-xs whitespace-normal text-xs">{r.closeReason ?? '—'}</Td>
                  <Td><div className="h-2 w-24 rounded bg-muted"><div className="h-2 rounded bg-brand" style={{ width: `${r.percent}%` }} /></div><span className="text-xs">{r.percent}%</span></Td><Td>{fmtDateTime(r.startedAt)}</Td><Td>{fmtDateTime(r.lastActivity)}</Td></tr>
                {expandedAssignment === r.assignmentId && <tr><Td colSpan={15} className="bg-slate-50 p-4"><section className="rounded-xl border border-blue-100 bg-white p-4 shadow-sm"><div className="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h3 className="flex items-center gap-2 font-bold text-slate-900"><Clock3 className="h-5 w-5 text-brand" />Produção hora a hora</h3><p className="mt-1 text-sm text-muted-foreground">{r.operator} · OS {r.workOrder} · {r.category} · lote {r.batchNumber}</p><p className="mt-1 text-xs text-slate-500">Faixas do expediente: 07:00–15:40 · horário de Brasília</p></div><div className="text-right text-xs text-muted-foreground"><p>Início da contagem: <b className="text-slate-700">{fmtDateTime(r.startedAt)}</b></p><p>Última atividade: <b className="text-slate-700">{fmtDateTime(r.lastActivity)}</b></p></div></div>{r.hourlyProduction?.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{r.hourlyProduction.map((hour: any) => <div key={hour.from} className="rounded-lg border border-slate-200 bg-slate-50 p-3"><p className="text-xs font-semibold text-muted-foreground">{hourFormatter.format(new Date(hour.from))} – {hourFormatter.format(new Date(hour.to))}</p><p className="mt-1 text-2xl font-black text-brand">{hour.completed}</p><p className="text-xs text-muted-foreground">{hour.completed === 1 ? 'veículo concluído' : 'veículos concluídos'}</p></div>)}</div> : <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-800">A contagem por hora começa quando o operador inicia o primeiro veículo.</p>}</section></Td></tr>}
              </Fragment>
            ))}</tbody></Table>
        ) : <Empty>Nenhuma atribuição em OS abertas.</Empty>}
      </Card>
    </>
  );
}
