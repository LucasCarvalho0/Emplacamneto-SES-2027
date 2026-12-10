'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, qs } from '@/lib/api';
import { fmtDateTime } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StatusBadge } from '@/components/ui/badge';
import { Empty, Table, Td, Th } from '@/components/ui/table';
import { ErrorNote, PageTitle } from '@/components/page-title';

export default function OutOfSlotPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<'OPEN' | 'RESOLVED' | ''>('OPEN');
  const [text, setText] = useState('');
  const q = useQuery({ queryKey: ['occurrences', status, text], queryFn: () => api<any[]>(`/occurrences${qs({ status, q: text })}`), refetchInterval: 30_000, refetchIntervalInBackground: false });
  const [row, setRow] = useState<{ id: string; loc: string; note: string } | null>(null);
  const resolve = useMutation({
    mutationFn: () => api(`/occurrences/${row!.id}/resolve`, { method: 'POST', json: { newLocation: row!.loc || undefined, note: row!.note || undefined } }),
    onSuccess: () => { setRow(null); qc.invalidateQueries({ queryKey: ['occurrences'] }); },
  });
  return (
    <>
      <PageTitle title="Veículos fora de vaga" subtitle="Consulte a localização no sistema Nissan, informe a nova vaga e encerre. A ocorrência original é mantida no histórico." />
      <div className="mb-4 flex flex-wrap gap-2">
        <select className="h-10 rounded-md border px-3 text-sm" value={status} onChange={(e) => setStatus(e.target.value as any)}><option value="OPEN">Abertas</option><option value="RESOLVED">Encerradas</option><option value="">Todas</option></select>
        <Input className="max-w-xs" placeholder="Chassi, placa ou operador" value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      <ErrorNote error={q.error ?? resolve.error} />
      <Card>
        {q.data?.length ? (
          <Table><thead><tr><Th>Chassi</Th><Th>Placa</Th><Th>Operador</Th><Th>OS</Th><Th>Vaga original</Th><Th>Reportado em</Th><Th>Situação</Th><Th>Nova vaga / observação</Th><Th /></tr></thead>
            <tbody>{q.data.map((o) => (
              <tr key={o.id}><Td className="font-mono text-xs">{o.vehicle.vin}</Td><Td className="font-bold">{o.workOrderVehicle.plate}</Td><Td>{o.operator ? `${o.operator.name} (${o.operator.registrationNumber})` : 'Colaborador excluído'}</Td><Td>{o.workOrder.code}</Td><Td className="font-semibold">{o.originalLocation}</Td><Td>{fmtDateTime(o.reportedAt)}</Td><Td><StatusBadge status={o.status} /></Td>
                <Td>{row && row.id === o.id ? (<div className="flex flex-wrap gap-1"><Input className="h-8 w-24" placeholder="Nova vaga" value={row.loc} onChange={(e) => setRow({ ...row, loc: e.target.value })} /><Input className="h-8 w-44" placeholder="Observação" value={row.note} onChange={(e) => setRow({ ...row, note: e.target.value })} /></div>) : <>{o.newLocation && <b>{o.newLocation} </b>}<span className="text-xs text-muted-foreground">{o.adminNote}</span></>}</Td>
                <Td>{o.status === 'OPEN' && (row && row.id === o.id ? <div className="flex gap-1"><Button size="sm" variant="success" disabled={resolve.isPending} onClick={() => resolve.mutate()}>Atualizar e encerrar</Button><Button size="sm" variant="ghost" onClick={() => setRow(null)}>×</Button></div> : <Button size="sm" variant="outline" onClick={() => setRow({ id: o.id, loc: '', note: '' })}>Tratar</Button>)}</Td></tr>
            ))}</tbody></Table>
        ) : <Empty />}
      </Card>
    </>
  );
}
