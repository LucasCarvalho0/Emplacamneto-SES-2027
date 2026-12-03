'use client';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { fmtDateTime } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { Empty, Table, Td, Th } from '@/components/ui/table';
import { ErrorNote, PageTitle } from '@/components/page-title';

export default function TrackingPage() {
  const q = useQuery({ queryKey: ['tracking'], queryFn: () => api<any[]>('/dashboard/tracking'), refetchInterval: 8_000 });
  return (
    <>
      <PageTitle title="Acompanhamento Operacional" subtitle="Atualização automática a cada 8 segundos" />
      <ErrorNote error={q.error} />
      <Card>
        {q.data?.length ? (
          <Table><thead><tr><Th>Operador</Th><Th>Matrícula</Th><Th>OS</Th><Th>Categoria</Th><Th>Lote</Th><Th>Atribuídos</Th><Th>Separação de placas</Th><Th>Placas não localizadas</Th><Th>Concluídos</Th><Th>Pendentes</Th><Th>Fora de vaga</Th><Th>Motivo do encerramento</Th><Th>%</Th><Th>Início</Th><Th>Última atividade</Th></tr></thead>
            <tbody>{q.data.map((r) => (
              <tr key={r.assignmentId}><Td className="font-semibold">{r.operator}{r.closed && <span className="ml-2 rounded bg-slate-200 px-1 text-[10px]">ENCERRADO</span>}</Td><Td>{r.registration}</Td><Td>{r.workOrder}</Td><Td>{r.category}</Td><Td>{r.batchNumber}</Td><Td>{r.assigned}</Td>
                <Td className={r.platePreparationClosedAt ? 'font-semibold text-emerald-700' : 'text-amber-700'}>{r.platePreparationClosedAt ? 'Concluída' : `${r.platesFound}/${r.platesAssigned} encontradas`}</Td>
                <Td>{r.notFoundPlates.length ? <div className="space-y-1">{r.notFoundPlates.map((p: any) => <div key={p.plate} className="font-semibold text-red-700" title={`Chassi ${p.vin} · vaga ${p.location}`}>{p.plate}</div>)}</div> : '—'}</Td>
                <Td>{r.completed}</Td><Td>{r.pending}</Td><Td className={r.outOfSlot ? 'font-bold text-orange-600' : ''}>{r.outOfSlot}</Td><Td className="max-w-xs whitespace-normal text-xs">{r.closeReason ?? '—'}</Td>
                <Td><div className="h-2 w-24 rounded bg-muted"><div className="h-2 rounded bg-brand" style={{ width: `${r.percent}%` }} /></div><span className="text-xs">{r.percent}%</span></Td><Td>{fmtDateTime(r.startedAt)}</Td><Td>{fmtDateTime(r.lastActivity)}</Td></tr>
            ))}</tbody></Table>
        ) : <Empty>Nenhuma atribuição em OS abertas.</Empty>}
      </Card>
    </>
  );
}
