'use client';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { api } from '@/lib/api';
import { formatWorkOrderLabel } from '@/lib/utils';
import { CATEGORIES, CATEGORY_LABEL, type Category } from '@sese/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StatusBadge } from '@/components/ui/badge';
import { Table, Td, Th } from '@/components/ui/table';
import { ErrorNote, PageTitle } from '@/components/page-title';

export default function WorkOrderDetail() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['work-order', id], queryFn: () => api<any>(`/work-orders/${id}`), refetchInterval: 30_000, refetchIntervalInBackground: false });
  const [edit, setEdit] = useState<{ id: string; loc: string; reason: string } | null>(null);
  const [closing, setClosing] = useState(false);
  const [closeReason, setCloseReason] = useState('');
  const [closeDone, setCloseDone] = useState<string | null>(null);
  const change = useMutation({
    mutationFn: () => api(`/work-order-vehicles/${edit!.id}/location`, { method: 'POST', json: { newLocation: edit!.loc, reason: edit!.reason } }),
    onSuccess: () => { setEdit(null); qc.invalidateQueries({ queryKey: ['work-order', id] }); },
  });
  const closeOrder = useMutation({
    mutationFn: () => api<{ completed: number; removed: number }>(`/work-orders/${id}/close`, { method: 'POST', json: { reason: closeReason.trim() } }),
    onSuccess: (result) => {
      setClosing(false);
      setCloseDone(`OS encerrada. ${result.completed} veículo(s) emplacado(s) mantidos; ${result.removed} não concluído(s) retirados da OS.`);
      setCloseReason('');
      void qc.invalidateQueries({ queryKey: ['work-order', id] });
      void qc.invalidateQueries({ queryKey: ['work-orders'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      void qc.invalidateQueries({ queryKey: ['tracking'] });
      void qc.invalidateQueries({ queryKey: ['rep-operators'] });
      void qc.invalidateQueries({ queryKey: ['rep-general'] });
    },
  });
  const wo = q.data;
  return (
    <>
      <div className="mb-4"><Button variant="outline" asChild><Link href="/admin/work-orders">Voltar às ordens importadas</Link></Button></div>
      <PageTitle title={wo ? formatWorkOrderLabel(wo.code) : 'OS'} subtitle="Veículos na ordem de rota (pátio interno → áreas externas)" />
      <ErrorNote error={q.error} />
      {closeDone && <div className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900" role="status"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />{closeDone}</div>}
      {wo && (
        <>
        <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Resumo da OS</p>
              <div className="mt-2 flex flex-wrap gap-2 text-sm">
                <span className="rounded-lg bg-emerald-50 px-3 py-2 font-semibold text-emerald-800">Emplacados: {wo.completedCount}</span>
                <span className="rounded-lg bg-amber-50 px-3 py-2 font-semibold text-amber-900">Em aberto: {wo.pendingCount}</span>
                {!!wo.removedCount && <span className="rounded-lg bg-slate-100 px-3 py-2 font-semibold text-slate-700">Retirados: {wo.removedCount}</span>}
              </div>
            </div>
            {wo.status === 'OPEN' && <Button type="button" variant="danger" className="w-full sm:w-auto" onClick={() => { setCloseReason(''); closeOrder.reset(); setClosing(true); }}><AlertTriangle className="h-4 w-4" /> Encerrar OS</Button>}
          </div>
          {wo.status === 'CLOSED' && <div className="mt-3 border-t pt-3 text-sm">
            <p className="font-semibold text-slate-800">Encerrada{wo.closedBy?.name ? ` por ${wo.closedBy.name}` : ''}{wo.closedAt ? ` em ${new Date(wo.closedAt).toLocaleString('pt-BR')}` : ''}.</p>
            {wo.closeReason && <p className="mt-1 text-slate-700"><b>Justificativa:</b> {wo.closeReason}</p>}
            <p className="mt-1 text-xs text-muted-foreground">Os não concluídos foram retirados desta OS; o histórico de leituras e a justificativa ficam preservados.</p>
          </div>}
          <ErrorNote error={closeOrder.error} />
        </div>
        <Card>
          <Table><thead><tr><Th>#</Th><Th>Chassi</Th><Th>Placa</Th><Th>Modelo / Cor</Th><Th>Cliente</Th><Th>Categoria</Th><Th>Vaga</Th><Th>Operador</Th><Th>Situação</Th><Th /></tr></thead>
            <tbody>{CATEGORIES.filter((category) => wo.vehicles.some((vehicle: any) => vehicle.category === category)).flatMap((category) => {
              const vehicles = wo.vehicles.filter((vehicle: any) => vehicle.category === category);
              return [
                <tr key={`category-${category}`}><Td colSpan={10} className="bg-muted font-bold">{CATEGORY_LABEL[category]} ({vehicles.length} veículos)</Td></tr>,
                ...vehicles.map((v: any, i: number) => (
              <tr key={v.id}><Td>{i + 1}</Td><Td className="font-mono text-xs">{v.vin}</Td><Td className="font-mono font-bold">{v.plate}</Td><Td>{v.model} · {v.color}</Td><Td>{v.client}</Td><Td>{CATEGORY_LABEL[v.category as Category]}</Td>
                <Td className="font-semibold">{edit && edit.id === v.id ? <Input className="h-8 w-24" value={edit.loc} onChange={(e) => setEdit({ ...edit, loc: e.target.value })} /> : v.location}</Td>
                <Td>{v.operator ? `${v.operator.name} (${v.operator.registrationNumber})` : '—'}</Td><Td><StatusBadge status={v.status} /></Td>
                <Td>{!['COMPLETED', 'CANCELLED'].includes(v.status) && (edit && edit.id === v.id ? (
                  <div className="flex gap-1"><Input className="h-8 w-40" placeholder="Motivo" value={edit.reason} onChange={(e) => setEdit({ ...edit, reason: e.target.value })} /><Button size="sm" disabled={change.isPending || edit.reason.length < 3} onClick={() => change.mutate()}>Salvar</Button><Button size="sm" variant="ghost" onClick={() => setEdit(null)}>×</Button></div>
                ) : <Button size="sm" variant="outline" onClick={() => setEdit({ id: v.id, loc: v.location, reason: '' })}>Alterar vaga</Button>)}</Td></tr>
                )),
              ];
            })}</tbody></Table>
          <ErrorNote error={change.error} />
        </Card>
        </>
      )}
      {closing && wo && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="close-work-order-title">
        <div className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
          <div className="flex items-start gap-3"><AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-red-600" /><div><h2 id="close-work-order-title" className="text-xl font-black text-slate-900">Encerrar {formatWorkOrderLabel(wo.code)}?</h2><p className="mt-1 text-sm text-slate-600">Esta ação encerra também os lotes dos operadores.</p></div></div>
          <div className="rounded-xl bg-amber-50 p-3 text-sm leading-relaxed text-amber-950">
            <p><b>{wo.completedCount} emplacado(s)</b> permanecerão na OS e no histórico.</p>
            <p className="mt-1"><b>{wo.pendingCount} não concluído(s)</b>{wo.inProgressCount ? `, incluindo ${wo.inProgressCount} em andamento,` : ''} serão retirados da OS e poderão entrar em uma nova importação.</p>
          </div>
          <label className="block text-sm font-semibold text-slate-800" htmlFor="work-order-close-reason">Justificativa obrigatória</label>
          <textarea id="work-order-close-reason" autoFocus required minLength={3} maxLength={1000} value={closeReason} onChange={(event) => setCloseReason(event.target.value)} placeholder="Ex.: chuva impediu a conclusão do serviço." className="min-h-28 w-full rounded-xl border border-slate-300 px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-brand" />
          <ErrorNote error={closeOrder.error} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" disabled={closeOrder.isPending} onClick={() => setClosing(false)}>Voltar</Button>
            <Button type="button" variant="danger" disabled={closeOrder.isPending || closeReason.trim().length < 3} onClick={() => closeOrder.mutate()}>{closeOrder.isPending ? 'Encerrando OS…' : 'Confirmar encerramento'}</Button>
          </div>
        </div>
      </div>}
    </>
  );
}
