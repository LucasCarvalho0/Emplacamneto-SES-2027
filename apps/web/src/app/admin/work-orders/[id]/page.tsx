'use client';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { CATEGORY_LABEL } from '@sese/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StatusBadge } from '@/components/ui/badge';
import { Table, Td, Th } from '@/components/ui/table';
import { ErrorNote, PageTitle } from '@/components/page-title';

export default function WorkOrderDetail() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['work-order', id], queryFn: () => api<any>(`/work-orders/${id}`), refetchInterval: 15_000 });
  const [edit, setEdit] = useState<{ id: string; loc: string; reason: string } | null>(null);
  const change = useMutation({
    mutationFn: () => api(`/work-order-vehicles/${edit!.id}/location`, { method: 'POST', json: { newLocation: edit!.loc, reason: edit!.reason } }),
    onSuccess: () => { setEdit(null); qc.invalidateQueries({ queryKey: ['work-order', id] }); },
  });
  const wo = q.data;
  return (
    <>
      <div className="mb-4"><Button variant="outline" asChild><Link href="/admin/work-orders">Voltar às ordens importadas</Link></Button></div>
      <PageTitle title={wo ? `OS ${wo.code}` : 'OS'} subtitle="Veículos na ordem de rota (pátio interno → áreas externas)" />
      <ErrorNote error={q.error} />
      {wo && (
        <Card>
          <Table><thead><tr><Th>#</Th><Th>Chassi</Th><Th>Placa</Th><Th>Modelo / Cor</Th><Th>Cliente</Th><Th>Categoria</Th><Th>Vaga</Th><Th>Operador</Th><Th>Situação</Th><Th /></tr></thead>
            <tbody>{(['RETIRA_CHAVE', 'NAO_RETIRA_CHAVE'] as const).flatMap((category) => {
              const vehicles = wo.vehicles.filter((vehicle: any) => vehicle.category === category);
              return [
                <tr key={`category-${category}`}><Td colSpan={10} className="bg-muted font-bold">{CATEGORY_LABEL[category]} ({vehicles.length} veículos)</Td></tr>,
                ...vehicles.map((v: any, i: number) => (
              <tr key={v.id}><Td>{i + 1}</Td><Td className="font-mono text-xs">{v.vin}</Td><Td className="font-mono font-bold">{v.plate}</Td><Td>{v.model} · {v.color}</Td><Td>{v.client}</Td><Td>{CATEGORY_LABEL[v.category as 'RETIRA_CHAVE']}</Td>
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
      )}
    </>
  );
}
