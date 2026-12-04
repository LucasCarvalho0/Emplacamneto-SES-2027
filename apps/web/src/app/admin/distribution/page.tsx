'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Label } from '@/components/ui/input';
import { Table, Td, Th } from '@/components/ui/table';
import { ErrorNote, PageTitle } from '@/components/page-title';
import { comparePlatesAlphabetically } from '@sese/shared';

type Cat = 'RETIRA_CHAVE' | 'NAO_RETIRA_CHAVE';
type Selection = { operatorId: string; category: Cat; quantity: number; locations: string[] };
const CAT_LABEL: Record<Cat, string> = { RETIRA_CHAVE: 'RETIRA CHAVE', NAO_RETIRA_CHAVE: 'NÃO RETIRA CHAVE' };
const KEY = (operatorId: string, category: Cat) => `${operatorId}|${category}`;

export default function DistributionPage() {
  const qc = useQueryClient();
  const orders = useQuery({ queryKey: ['work-orders'], queryFn: () => api<any[]>('/work-orders') });
  const operators = useQuery({ queryKey: ['operators-active'], queryFn: () => api<any[]>('/users?role=OPERATOR&active=true') });
  const [woId, setWoId] = useState('');
  const [selected, setSelected] = useState<Record<string, Selection>>({});
  const [plan, setPlan] = useState<any>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const detail = useQuery({ queryKey: ['work-order-distribution', woId], queryFn: () => api<any>(`/work-orders/${woId}`), enabled: !!woId });
  const selections = Object.values(selected);
  const pending = (detail.data?.vehicles ?? []).filter((v: any) => v.status === 'PENDING');
  const availableLocations = (category: Cat): string[] => [...new Set<string>(pending.filter((v: any) => v.category === category).map((v: any) => String(v.location)))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
  const allocationBySelection = new Map<string, { total: number; byLocation: Map<string, number> }>();
  for (const category of ['RETIRA_CHAVE', 'NAO_RETIRA_CHAVE'] as Cat[]) {
    let available = pending.filter((vehicle: any) => vehicle.category === category).sort(comparePlatesAlphabetically);
    for (const selection of selections.filter((item) => item.category === category)) {
      const allowedLocations = selection.locations.length
        ? new Set(selection.locations.map((location) => location.trim().toUpperCase()))
        : null;
      const eligible = available.filter((vehicle: any) => !allowedLocations || allowedLocations.has(String(vehicle.location).trim().toUpperCase()));
      const picked = eligible.slice(0, selection.quantity);
      const byLocation = new Map<string, number>();
      for (const vehicle of picked) byLocation.set(String(vehicle.location), (byLocation.get(String(vehicle.location)) ?? 0) + 1);
      allocationBySelection.set(KEY(selection.operatorId, category), { total: picked.length, byLocation });
      const pickedIds = new Set(picked.map((vehicle: any) => vehicle.id));
      available = available.filter((vehicle: any) => !pickedIds.has(vehicle.id));
    }
  }
  const allocationByOperator = new Map<string, { total: number; byLocation: Map<string, number> }>();
  for (const selection of selections) {
    const allocation = allocationBySelection.get(KEY(selection.operatorId, selection.category));
    if (!allocation) continue;
    const current = allocationByOperator.get(selection.operatorId) ?? { total: 0, byLocation: new Map<string, number>() };
    current.total += allocation.total;
    allocation.byLocation.forEach((total, location) => current.byLocation.set(location, (current.byLocation.get(location) ?? 0) + total));
    allocationByOperator.set(selection.operatorId, current);
  }
  const toggle = (operatorId: string, category: Cat) => {
    setPlan(null);
    const key = KEY(operatorId, category);
    setSelected((current) => {
      const next = { ...current };
      if (next[key]) delete next[key];
      else next[key] = { operatorId, category, quantity: 30, locations: [] };
      return next;
    });
  };
  const updateSelection = (selection: Selection, changes: Partial<Selection>) => {
    setPlan(null);
    setSelected((current) => ({ ...current, [KEY(selection.operatorId, selection.category)]: { ...selection, ...changes } }));
  };
  const preview = useMutation({ mutationFn: () => api('/assignments/preview', { method: 'POST', json: { workOrderId: woId, selections } }), onSuccess: (p) => { setPlan(p); setMsg(null); } });
  const confirm = useMutation({
    mutationFn: () => api<any>('/assignments/confirm', { method: 'POST', json: { workOrderId: woId, selections } }),
    onSuccess: (r) => { setMsg(`${r.assigned} veículos distribuídos em novos lotes.`); setPlan(null); setSelected({}); void detail.refetch(); qc.invalidateQueries(); },
  });
  const open = (orders.data ?? []).filter((o) => o.status === 'OPEN');

  return (
    <>
      <PageTitle title="Distribuição de Veículos" subtitle="Monte lotes de 30 a 35 veículos por operador. Cada lote fica separado por OS e categoria, e pode ser seguido por outro lote da mesma OS." />
      {msg && <p className="mb-4 rounded-md bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{msg}</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>1. Ordem de serviço, operadores e lotes</CardHeader>
          <CardContent className="space-y-4">
            <div><Label>OS aberta</Label>
              <select className="h-10 w-full rounded-md border px-3 text-sm" value={woId} onChange={(e) => { setWoId(e.target.value); setSelected({}); setPlan(null); }}>
                <option value="">Selecione…</option>
                {open.map((o) => <option key={o.id} value={o.id}>{o.code} — {o.total} veículos ({o.byStatus.PENDING ?? 0} pendentes)</option>)}
              </select></div>
            {detail.isLoading && woId && <p className="text-sm text-muted-foreground">Carregando vagas pendentes…</p>}
            <div className="space-y-3">
              {(operators.data ?? []).map((operator) => (
                <section key={operator.id} className="rounded-lg border p-3">
                  <h3 className="font-semibold">{operator.name} <span className="text-xs text-muted-foreground">{operator.registrationNumber}</span></h3>
                  {allocationByOperator.has(operator.id) && <p className="mt-1 rounded bg-slate-100 px-2 py-1 text-xs font-semibold" aria-live="polite">Total deste operador: {allocationByOperator.get(operator.id)?.total ?? 0} placas{allocationByOperator.get(operator.id)?.byLocation.size ? ` · ${[...allocationByOperator.get(operator.id)!.byLocation].map(([location, total]) => `${location}: ${total}`).join(' · ')}` : ''}</p>}
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    {(['RETIRA_CHAVE', 'NAO_RETIRA_CHAVE'] as Cat[]).map((category) => {
                      const selection = selected[KEY(operator.id, category)];
                      const locations = availableLocations(category);
                      const count = pending.filter((v: any) => v.category === category).length;
                      const allocation = allocationBySelection.get(KEY(operator.id, category));
                      return <div key={category} className="min-w-0 rounded border p-2">
                        <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" className="h-5 w-5" checked={!!selection} onChange={() => toggle(operator.id, category)} aria-label={`${operator.name} ${CAT_LABEL[category]}`} />{CAT_LABEL[category]} <span className="text-xs text-muted-foreground">({count} pendentes)</span></label>
                        {selection && <div className="mt-2 space-y-2">
                          <label className="block text-xs font-medium">Quantidade do lote (30 a 35; saldo final pode ser menor)
                            <input type="number" min={count < 30 ? 1 : 30} max={35} value={selection.quantity} onChange={(e) => updateSelection(selection, { quantity: Math.min(35, Math.max(count < 30 ? 1 : 30, Number(e.target.value) || (count < 30 ? 1 : 30))) })} className="mt-1 h-9 w-full rounded border px-2 text-sm" />
                          </label>
                          <div className="rounded-md border border-brand/20 bg-blue-50 p-2" aria-live="polite">
                            <p className="text-sm font-bold text-brand">Este lote: {allocation?.total ?? 0} de {selection.quantity} placas</p>
                            {allocation?.byLocation.size ? <p className="mt-1 text-xs leading-relaxed text-slate-700">Por vaga: {[...allocation.byLocation].map(([location, total]) => `${location}: ${total}`).join(' · ')}</p> : <p className="mt-1 text-xs text-slate-600">Selecione as vagas para ver a divisão do lote.</p>}
                          </div>
                          <fieldset className="block text-xs font-medium"><legend>Vagas específicas (opcional; vazio = todas)</legend>
                            <div className="mt-1 max-h-32 space-y-1 overflow-y-auto rounded border p-2">
                              {locations.map((location) => <label key={location} className="flex items-center gap-2 py-0.5 font-normal"><input type="checkbox" className="h-4 w-4 shrink-0" checked={selection.locations.includes(location)} onChange={(e) => updateSelection(selection, { locations: e.target.checked ? [...selection.locations, location] : selection.locations.filter((value) => value !== location) })} /><span className="flex-1">{location}</span><span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold" aria-label={`${allocation?.byLocation.get(location) ?? 0} placas previstas nesta vaga`}>{allocation?.byLocation.get(location) ?? 0}</span></label>)}
                              {!locations.length && <span className="text-muted-foreground">Nenhuma vaga pendente nesta categoria.</span>}
                            </div>
                            <span className="mt-1 block font-normal text-muted-foreground">Os veículos selecionados entram em ordem alfabética de placa.</span>
                          </fieldset>
                        </div>}
                      </div>;
                    })}
                  </div>
                </section>
              ))}
            </div>
            <Button disabled={!woId || selections.length === 0 || preview.isPending || detail.isLoading} onClick={() => preview.mutate()}>Pré-visualizar lotes</Button>
            <ErrorNote error={preview.error} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>2. Pré-visualização</CardHeader>
          <CardContent className="space-y-3">
            {!plan ? <p className="text-sm text-muted-foreground">Nenhuma pré-visualização gerada.</p> : <>
              <p className="text-sm">Veículos pendentes: <b>{plan.pendingTotal}</b></p>
              <Table><thead><tr><Th>Operador</Th><Th>Categoria</Th><Th>Qtd</Th><Th>Vagas (pela ordem alfabética da placa)</Th></tr></thead>
                <tbody>{plan.plan.map((p: any, i: number) => <tr key={i}><Td>{p.operatorName} ({p.registrationNumber})</Td><Td>{CAT_LABEL[p.category as Cat]}</Td><Td className="font-bold">{p.count}</Td><Td>{p.firstLocation ?? '—'} → {p.lastLocation ?? '—'}</Td></tr>)}</tbody></Table>
              {plan.warnings.map((w: string, i: number) => <p key={i} className="rounded bg-amber-50 p-2 text-sm text-amber-800">{w}</p>)}
              <Button variant="success" disabled={confirm.isPending || plan.plan.length === 0} onClick={() => confirm.mutate()}>{confirm.isPending ? 'Distribuindo…' : 'Confirmar distribuição'}</Button>
              <ErrorNote error={confirm.error} />
            </>}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
