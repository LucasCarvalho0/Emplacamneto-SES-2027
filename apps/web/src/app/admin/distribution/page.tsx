'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Label } from '@/components/ui/input';
import { Table, Td, Th } from '@/components/ui/table';
import { ErrorNote, PageTitle } from '@/components/page-title';

type Cat = 'RETIRA_CHAVE' | 'NAO_RETIRA_CHAVE';
const CAT_LABEL: Record<Cat, string> = { RETIRA_CHAVE: 'RETIRA CHAVE', NAO_RETIRA_CHAVE: 'NÃO RETIRA CHAVE' };

export default function DistributionPage() {
  const qc = useQueryClient();
  const orders = useQuery({ queryKey: ['work-orders'], queryFn: () => api<any[]>('/work-orders') });
  const operators = useQuery({ queryKey: ['operators-active'], queryFn: () => api<any[]>('/users?role=OPERATOR&active=true') });
  const [woId, setWoId] = useState('');
  const [sel, setSel] = useState<Record<string, Cat[]>>({});
  const [plan, setPlan] = useState<any>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const selections = Object.entries(sel).flatMap(([operatorId, cats]) => cats.map((category) => ({ operatorId, category })));
  const toggle = (op: string, c: Cat) => { setPlan(null); setSel((s) => ({ ...s, [op]: s[op]?.includes(c) ? s[op].filter((x) => x !== c) : [...(s[op] ?? []), c] })); };
  const preview = useMutation({ mutationFn: () => api('/assignments/preview', { method: 'POST', json: { workOrderId: woId, selections } }), onSuccess: (p) => { setPlan(p); setMsg(null); } });
  const confirm = useMutation({
    mutationFn: () => api<any>('/assignments/confirm', { method: 'POST', json: { workOrderId: woId, selections } }),
    onSuccess: (r) => { setMsg(`${r.assigned} veículos distribuídos.`); setPlan(null); qc.invalidateQueries(); },
  });
  const open = (orders.data ?? []).filter((o) => o.status === 'OPEN');

  return (
    <>
      <PageTitle title="Distribuição de Veículos" subtitle="Selecione os operadores do dia por categoria. A divisão é equilibrada e preserva a rota." />
      {msg && <p className="mb-4 rounded-md bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{msg}</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>1. Ordem de serviço e operadores</CardHeader>
          <CardContent className="space-y-4">
            <div><Label>OS aberta</Label>
              <select className="h-10 w-full rounded-md border px-3 text-sm" value={woId} onChange={(e) => { setWoId(e.target.value); setPlan(null); }}>
                <option value="">Selecione…</option>
                {open.map((o) => <option key={o.id} value={o.id}>{o.code} — {o.total} veículos ({o.byStatus.PENDING ?? 0} pendentes)</option>)}
              </select></div>
            <Table><thead><tr><Th>Operador</Th><Th>Matrícula</Th><Th>{CAT_LABEL.RETIRA_CHAVE}</Th><Th>{CAT_LABEL.NAO_RETIRA_CHAVE}</Th></tr></thead>
              <tbody>{(operators.data ?? []).map((o) => (
                <tr key={o.id}><Td>{o.name}</Td><Td>{o.registrationNumber}</Td>
                  {(['RETIRA_CHAVE', 'NAO_RETIRA_CHAVE'] as Cat[]).map((c) => <Td key={c}><input type="checkbox" className="h-5 w-5" checked={sel[o.id]?.includes(c) ?? false} onChange={() => toggle(o.id, c)} aria-label={`${o.name} ${c}`} /></Td>)}</tr>
              ))}</tbody></Table>
            <Button disabled={!woId || selections.length === 0 || preview.isPending} onClick={() => preview.mutate()}>Pré-visualizar distribuição</Button>
            <ErrorNote error={preview.error} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>2. Pré-visualização</CardHeader>
          <CardContent className="space-y-3">
            {!plan ? <p className="text-sm text-muted-foreground">Nenhuma pré-visualização gerada.</p> : (
              <>
                <p className="text-sm">Veículos pendentes: <b>{plan.pendingTotal}</b></p>
                <Table><thead><tr><Th>Operador</Th><Th>Categoria</Th><Th>Qtd</Th><Th>Faixa de vagas</Th></tr></thead>
                  <tbody>{plan.plan.map((p: any, i: number) => <tr key={i}><Td>{p.operatorName} ({p.registrationNumber})</Td><Td>{CAT_LABEL[p.category as Cat]}</Td><Td className="font-bold">{p.count}</Td><Td>{p.firstLocation ?? '—'} → {p.lastLocation ?? '—'}</Td></tr>)}</tbody></Table>
                {plan.warnings.map((w: string, i: number) => <p key={i} className="rounded bg-amber-50 p-2 text-sm text-amber-800">{w}</p>)}
                <Button variant="success" disabled={confirm.isPending || plan.plan.length === 0} onClick={() => confirm.mutate()}>{confirm.isPending ? 'Distribuindo…' : 'Confirmar distribuição'}</Button>
                <ErrorNote error={confirm.error} />
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
