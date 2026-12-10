'use client';
import { Fragment, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { fmtDateTime, formatWorkOrderLabel } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Empty, Table, Td, Th } from '@/components/ui/table';
import { ErrorNote, PageTitle } from '@/components/page-title';
import { ChevronDown, ChevronRight, Clock3, History, X } from 'lucide-react';

const hourFormatter = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });

export default function TrackingPage() {
  const q = useQuery({ queryKey: ['tracking'], queryFn: () => api<any[]>('/dashboard/tracking'), refetchInterval: 30_000, refetchIntervalInBackground: false });
  const operators = useQuery({ queryKey: ['operators-history-index'], queryFn: () => api<any[]>('/users?role=OPERATOR'), staleTime: 60_000 });
  const [expandedAssignment, setExpandedAssignment] = useState<string | null>(null);
  const [historyOperator, setHistoryOperator] = useState<any>(null);
  const [operatorSearch, setOperatorSearch] = useState('');
  const history = useQuery({
    queryKey: ['operator-history', historyOperator?.id],
    queryFn: () => api<any>(`/users/${historyOperator.id}/history`),
    enabled: !!historyOperator?.id,
  });
  const filteredOperators = useMemo(() => (operators.data ?? []).filter((operator) =>
    `${operator.name} ${operator.registrationNumber ?? ''}`.toLocaleLowerCase('pt-BR').includes(operatorSearch.trim().toLocaleLowerCase('pt-BR')),
  ), [operators.data, operatorSearch]);
  const closeHistory = () => setHistoryOperator(null);

  return (
    <>
      <PageTitle title="Acompanhamento Operacional" subtitle="Produção hora a hora nas OS abertas; o histórico completo fica disponível por operador abaixo." />
      <ErrorNote error={q.error} />
      <Card>
        {q.data?.length ? (
          <Table><thead><tr><Th>Operador</Th><Th>Matrícula</Th><Th>OS</Th><Th>Categoria</Th><Th>Lote</Th><Th>Atribuídos</Th><Th>Separação de placas</Th><Th>Placas não localizadas</Th><Th>Concluídos</Th><Th>Pendentes</Th><Th>Fora de vaga</Th><Th>Motivo do encerramento</Th><Th>%</Th><Th>Início</Th><Th>Última atividade</Th></tr></thead>
            <tbody>{q.data.map((r) => (
              <Fragment key={r.assignmentId}>
                <tr><Td className="font-semibold"><div className="flex flex-wrap items-center gap-2"><button type="button" aria-expanded={expandedAssignment === r.assignmentId} onClick={() => setExpandedAssignment((current) => current === r.assignmentId ? null : r.assignmentId)} className="inline-flex items-center gap-1.5 rounded text-left text-brand underline decoration-dotted underline-offset-4 hover:text-brand-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"><span>{r.operator}</span>{expandedAssignment === r.assignmentId ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}<span className="sr-only">Ver produção hora a hora</span></button>{r.operatorId && <Button type="button" size="sm" variant="outline" className="h-8 px-2 text-xs" onClick={() => setHistoryOperator({ id: r.operatorId, name: r.operator, registrationNumber: r.registration })}><History className="h-3.5 w-3.5" />Histórico</Button>}{r.closed && <span className="rounded bg-slate-200 px-1 text-[10px]">ENCERRADO</span>}</div></Td><Td>{r.registration}</Td><Td>{formatWorkOrderLabel(r.workOrder)}</Td><Td>{r.category}</Td><Td>{r.batchNumber}</Td><Td>{r.assigned}</Td>
                  <Td className={r.platePreparationClosedAt ? 'font-semibold text-emerald-700' : 'text-amber-700'}>{r.platePreparationClosedAt ? 'Concluída' : `${r.platesFound}/${r.platesAssigned} encontradas`}</Td>
                  <Td>{r.notFoundPlates.length ? <div className="space-y-1">{r.notFoundPlates.map((p: any) => <div key={p.plate} className="font-semibold text-red-700" title={`Chassi ${p.vin} · vaga ${p.location}`}>{p.plate}</div>)}</div> : '—'}</Td>
                  <Td>{r.completed}</Td><Td>{r.pending}</Td><Td className={r.outOfSlot ? 'font-bold text-orange-600' : ''}>{r.outOfSlot}</Td><Td className="max-w-xs whitespace-normal text-xs">{r.closeReason ?? '—'}</Td>
                  <Td><div className="h-2 w-24 rounded bg-muted"><div className="h-2 rounded bg-brand" style={{ width: `${r.percent}%` }} /></div><span className="text-xs">{r.percent}%</span></Td><Td>{fmtDateTime(r.startedAt)}</Td><Td>{fmtDateTime(r.lastActivity)}</Td></tr>
                {expandedAssignment === r.assignmentId && <tr><Td colSpan={15} className="bg-slate-50 p-4"><section className="rounded-xl border border-blue-100 bg-white p-4 shadow-sm"><div className="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h3 className="flex items-center gap-2 font-bold text-slate-900"><Clock3 className="h-5 w-5 text-brand" />Produção hora a hora</h3><p className="mt-1 text-sm text-muted-foreground">{r.operator} · OS {formatWorkOrderLabel(r.workOrder)} · {r.category} · lote {r.batchNumber}</p><p className="mt-1 text-xs text-slate-500">Faixas do expediente: 07:00–15:40 · horário de Brasília</p></div><div className="text-right text-xs text-muted-foreground"><p>Início da contagem: <b className="text-slate-700">{fmtDateTime(r.startedAt)}</b></p><p>Última atividade: <b className="text-slate-700">{fmtDateTime(r.lastActivity)}</b></p></div></div>{r.hourlyProduction?.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{r.hourlyProduction.map((hour: any) => <div key={hour.from} className="rounded-lg border border-slate-200 bg-slate-50 p-3"><p className="text-xs font-semibold text-muted-foreground">{hourFormatter.format(new Date(hour.from))} – {hourFormatter.format(new Date(hour.to))}</p><p className="mt-1 text-2xl font-black text-brand">{hour.completed}</p><p className="text-xs text-muted-foreground">{hour.completed === 1 ? 'veículo concluído' : 'veículos concluídos'}</p></div>)}</div> : <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-800">A contagem por hora começa quando o operador inicia o primeiro veículo.</p>}</section></Td></tr>}
              </Fragment>
            ))}</tbody></Table>
        ) : <Empty>Nenhuma atribuição operacional encontrada.</Empty>}
      </Card>

      <Card className="mt-5">
        <CardHeader>Histórico completo por operador</CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-slate-600">Consulte veículos concluídos, leituras iniciadas sem conclusão e os encerramentos de lote. O histórico fica disponível mesmo quando a OS já foi encerrada ou o operador está inativo.</p>
          <input aria-label="Filtrar operadores" value={operatorSearch} onChange={(event) => setOperatorSearch(event.target.value)} placeholder="Buscar operador por nome ou matrícula" className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-brand sm:max-w-md" />
          <ErrorNote error={operators.error} />
          {operators.isLoading ? <p className="py-4 text-center text-sm text-muted-foreground">Carregando operadores…</p> : filteredOperators.length ? (
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {filteredOperators.map((operator: any) => <article key={operator.id} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3"><div className="min-w-0"><p className="truncate font-bold text-slate-900">{operator.name}</p><p className="text-xs text-slate-500">Matrícula {operator.registrationNumber ?? 'não informada'}{!operator.active && ' · inativo'}</p></div><Button type="button" size="sm" variant="outline" className="shrink-0" onClick={() => setHistoryOperator(operator)}><History className="h-4 w-4" />Histórico</Button></article>)}
            </div>
          ) : <Empty>Nenhum operador encontrado.</Empty>}
        </CardContent>
      </Card>

      {historyOperator && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm sm:p-6" role="dialog" aria-modal="true" aria-labelledby="operator-history-title">
        <section className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-6xl min-h-0 flex-col overflow-hidden rounded-2xl bg-slate-50 shadow-2xl ring-1 ring-white/20">
          <header className="relative shrink-0 overflow-hidden bg-gradient-to-r from-slate-950 via-blue-950 to-brand px-4 py-5 text-white sm:px-7 sm:py-6">
            <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-cyan-200">Acompanhamento operacional</p><h2 id="operator-history-title" className="mt-1 text-xl font-black sm:text-2xl">Histórico do operador</h2><p className="mt-1 break-words text-2xl font-black sm:text-3xl">{historyOperator.name}</p><p className="mt-1 text-sm text-blue-100/80">Matrícula {historyOperator.registrationNumber ?? 'não informada'}</p></div><Button type="button" variant="outline" size="icon" aria-label="Fechar histórico" className="shrink-0 border-white/30 bg-white/10 text-white hover:bg-white/20" onClick={closeHistory}><X className="h-5 w-5" /></Button></div>
          </header>
          {history.isLoading ? <p className="p-8 text-center text-sm text-muted-foreground">Carregando histórico…</p> : history.error ? <div className="p-5"><ErrorNote error={history.error} /></div> : history.data && <>
            <div className="grid shrink-0 grid-cols-2 gap-3 border-b border-slate-200 bg-white p-4 sm:grid-cols-4 sm:px-7">
              <div className="rounded-xl bg-blue-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-blue-700">Veículos atendidos</p><p className="mt-1 text-2xl font-black text-slate-900">{history.data.services.length}</p></div>
              <div className="rounded-xl bg-emerald-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">Concluídos</p><p className="mt-1 text-2xl font-black text-slate-900">{history.data.services.filter((service: any) => service.status === 'COMPLETED').length}</p></div>
              <div className="rounded-xl bg-amber-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-amber-800">Bipados, pendentes</p><p className="mt-1 text-2xl font-black text-slate-900">{history.data.services.filter((service: any) => service.status === 'IN_PROGRESS').length}</p></div>
              <div className="rounded-xl bg-violet-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-violet-800">Lotes encerrados</p><p className="mt-1 text-2xl font-black text-slate-900">{history.data.closures.length}</p></div>
            </div>
            <div className="min-h-0 space-y-5 overflow-y-auto p-4 sm:p-7">
              <section><div className="mb-3 flex items-center justify-between gap-3"><div><h3 className="font-bold text-slate-900">Veículos bipados</h3><p className="text-xs text-muted-foreground">Os registros pendentes são leituras iniciadas sem conclusão.</p></div><span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800">{history.data.services.length} registros</span></div>
                {history.data.services.length ? <div className="space-y-2">{history.data.services.map((service: any) => {
                  const statusLabel = service.status === 'COMPLETED' ? 'Concluído' : service.status === 'IN_PROGRESS' ? 'Pendente · bipado, falta concluir' : 'Encerrado sem conclusão';
                  const statusClass = service.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-800' : service.status === 'IN_PROGRESS' ? 'bg-amber-100 text-amber-900' : 'bg-slate-200 text-slate-700';
                  return <article key={service.id} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:grid-cols-[1fr_auto] sm:items-center sm:p-4"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-bold text-slate-700">{formatWorkOrderLabel(service.workOrderVehicle.workOrder.code)}</span><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${statusClass}`}>{statusLabel}</span></div><p className="mt-2 break-all font-mono text-xs text-slate-600">{service.workOrderVehicle.vehicle.vin}</p><p className="mt-1 text-sm font-bold text-slate-900">Placa {service.workOrderVehicle.plate} · Vaga {service.workOrderVehicle.currentLocation}</p></div><div className="grid grid-cols-2 gap-3 text-xs sm:min-w-48 sm:grid-cols-1 sm:text-right"><p><span className="block text-slate-400">Início</span><b>{fmtDateTime(service.startedAt)}</b></p><p><span className="block text-slate-400">Conclusão</span><b>{fmtDateTime(service.completedAt)}</b></p></div></article>;
                })}</div> : <Empty>Nenhuma leitura de veículo registrada para este operador.</Empty>}
              </section>
              <section><div className="mb-3 flex items-center justify-between gap-3"><div><h3 className="font-bold text-slate-900">Lotes encerrados</h3><p className="text-xs text-muted-foreground">Veículos concluídos e saldo que ficou pendente no encerramento.</p></div><span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-bold text-violet-800">{history.data.closures.length} registros</span></div>
                {history.data.closures.length ? <div className="space-y-2">{history.data.closures.map((closure: any) => <article key={closure.id} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex flex-wrap items-center gap-2"><span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-bold text-slate-700">{formatWorkOrderLabel(closure.workOrder.code)}</span><span className="rounded-md bg-violet-50 px-2 py-1 text-xs font-bold text-violet-800">{closure.category}</span></div><span className="text-xs font-semibold text-slate-500">{fmtDateTime(closure.closedAt)}</span></div><p className="mt-3 text-sm font-semibold text-slate-800">{closure.totalCompleted} concluídos de {closure.totalAssigned} atendidos · {Math.max(0, closure.totalAssigned - closure.totalCompleted)} pendentes</p>{closure.closeReason && <p className="mt-2 rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-950"><b>Justificativa:</b> {closure.closeReason}</p>}</article>)}</div> : <Empty>Nenhum lote encerrado registrado.</Empty>}
              </section>
            </div>
          </>}
          <footer className="flex shrink-0 justify-end border-t border-slate-200 bg-white p-3 sm:px-7"><Button type="button" onClick={closeHistory}>Fechar histórico</Button></footer>
        </section>
      </div>}
    </>
  );
}
