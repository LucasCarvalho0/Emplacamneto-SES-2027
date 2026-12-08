'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Label } from '@/components/ui/input';
import { Table, Td, Th } from '@/components/ui/table';
import { ErrorNote, PageTitle } from '@/components/page-title';
import { CATEGORIES, CATEGORY_LABEL, comparePlatesAlphabetically, compareYardLocations, type Category } from '@sese/shared';
import { Check, ChevronDown, ChevronRight, MapPin } from 'lucide-react';

type Cat = Category;
type Selection = { operatorId: string; category: Cat; quantity: number; locations: string[] };
const CAT_LABEL = CATEGORY_LABEL;
const KEY = (operatorId: string, category: Cat) => `${operatorId}|${category}`;

export default function DistributionPage() {
  const qc = useQueryClient();
  const orders = useQuery({ queryKey: ['work-orders'], queryFn: () => api<any[]>('/work-orders') });
  const operators = useQuery({ queryKey: ['operators-active'], queryFn: () => api<any[]>('/users?role=OPERATOR&active=true') });
  const [woId, setWoId] = useState('');
  const [selected, setSelected] = useState<Record<string, Selection>>({});
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
  const [plan, setPlan] = useState<any>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const detail = useQuery({ queryKey: ['work-order-distribution', woId], queryFn: () => api<any>(`/work-orders/${woId}`), enabled: !!woId });
  const selections: Selection[] = [];
  const pending = (detail.data?.vehicles ?? []).filter((v: any) => v.status === 'PENDING');
  const allocationBySelection = new Map<string, { total: number; byLocation: Map<string, number> }>();
  const remainingBySelection = new Map<string, { total: number; byLocation: Map<string, number> }>();
  for (const category of CATEGORIES) {
    let available = pending.filter((vehicle: any) => vehicle.category === category).sort((a: any, b: any) => compareYardLocations(a.location, b.location) || comparePlatesAlphabetically(a, b));
    for (const operator of operators.data ?? []) {
      const key = KEY(operator.id, category);
      const remainingByLocation = new Map<string, number>();
      for (const vehicle of available) remainingByLocation.set(String(vehicle.location), (remainingByLocation.get(String(vehicle.location)) ?? 0) + 1);
      remainingBySelection.set(key, { total: available.length, byLocation: remainingByLocation });
      const storedSelection = selected[key];
      if (!storedSelection) continue;
      const selectedLocations = storedSelection.locations.filter((location) => remainingByLocation.has(location));
      const usesLocations = selectedLocations.length > 0;
      const selection = usesLocations
        ? { ...storedSelection, locations: selectedLocations, quantity: selectedLocations.reduce((total, location) => total + (remainingByLocation.get(location) ?? 0), 0) }
        : { ...storedSelection, locations: [], quantity: Math.min(storedSelection.quantity, available.length) };
      if (selection.quantity < 1) continue;
      selections.push(selection);
      const allowedLocations = new Set(selection.locations.map((location) => location.trim().toUpperCase()));
      const eligible = usesLocations
        ? available.filter((vehicle: any) => allowedLocations.has(String(vehicle.location).trim().toUpperCase()))
        : available.slice(0, selection.quantity);
      const picked = eligible;
      const byLocation = new Map<string, number>();
      for (const vehicle of picked) byLocation.set(String(vehicle.location), (byLocation.get(String(vehicle.location)) ?? 0) + 1);
      allocationBySelection.set(key, { total: picked.length, byLocation });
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
  const toggleLocation = (operatorId: string, category: Cat, location: string, available: Map<string, number>) => {
    setPlan(null);
    const key = KEY(operatorId, category);
    setSelected((current) => {
      const previous = current[key] ?? { operatorId, category, quantity: 0, locations: [] };
      const locations = previous.locations.includes(location)
        ? previous.locations.filter((value) => value !== location)
        : [...previous.locations, location];
      const next = { ...current };
      if (!locations.length) delete next[key];
      else next[key] = { ...previous, locations, quantity: locations.reduce((total, value) => total + (available.get(value) ?? 0), 0) };
      return next;
    });
  };
  const setQuantity = (operatorId: string, category: Cat, quantity: number) => {
    setPlan(null);
    const key = KEY(operatorId, category);
    setSelected((current) => {
      const next = { ...current };
      if (!Number.isFinite(quantity) || quantity <= 0) delete next[key];
      else next[key] = { operatorId, category, quantity: Math.floor(quantity), locations: [] };
      return next;
    });
  };
  const divideCategoryEvenly = (category: Cat) => {
    const activeOperators = operators.data ?? [];
    const total = pending.filter((vehicle: any) => vehicle.category === category).length;
    if (!activeOperators.length || !total) return;
    setPlan(null);
    setSelected((current) => {
      const next = { ...current };
      for (const key of Object.keys(next)) if (key.endsWith(`|${category}`)) delete next[key];
      const each = Math.floor(total / activeOperators.length);
      const remainder = total % activeOperators.length;
      activeOperators.forEach((operator: any, index: number) => {
        const quantity = each + (index < remainder ? 1 : 0);
        if (quantity > 0) next[KEY(operator.id, category)] = { operatorId: operator.id, category, quantity, locations: [] };
      });
      return next;
    });
  };
  const preview = useMutation({ mutationFn: () => api('/assignments/preview', { method: 'POST', json: { workOrderId: woId, selections } }), onSuccess: (p) => { setPlan(p); setMsg(null); } });
  const confirm = useMutation({
    mutationFn: () => api<any>('/assignments/confirm', { method: 'POST', json: { workOrderId: woId, selections } }),
    onSuccess: (r) => { setMsg(`${r.assigned} veículos distribuídos em novos lotes.`); setPlan(null); setSelected({}); void detail.refetch(); qc.invalidateQueries(); },
  });
  const open = (orders.data ?? []).filter((o) => o.status === 'OPEN');
  const presentCategories = CATEGORIES.filter((category) => (detail.data?.vehicles ?? []).some((vehicle: any) => vehicle.category === category));

  return (
    <>
      <PageTitle title="Distribuição de Veículos" subtitle="Divida as quantidades entre operadores em poucos cliques ou escolha vagas específicas para cada um." />
      {msg && <p className="mb-4 rounded-md bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{msg}</p>}
      <div className="grid grid-cols-1 gap-6">
        <Card>
          <CardHeader>1. Ordem de serviço, operadores e lotes</CardHeader>
          <CardContent className="space-y-4">
            <div><Label>OS aberta</Label>
              <select className="h-10 w-full rounded-md border px-3 text-sm" value={woId} onChange={(e) => { setWoId(e.target.value); setSelected({}); setExpandedCategory(null); setPlan(null); }}>
                <option value="">Selecione…</option>
                {open.map((o) => <option key={o.id} value={o.id}>{o.code} — {o.total} veículos ({o.byStatus.PENDING ?? 0} pendentes)</option>)}
              </select></div>
            {detail.isLoading && woId && <p className="text-sm text-muted-foreground">Carregando vagas pendentes…</p>}
            {!woId && <p className="rounded-md bg-muted p-4 text-sm text-muted-foreground">Selecione uma ordem de serviço para carregar os operadores e as vagas disponíveis.</p>}
            {woId && <div className="space-y-3">
              <p className="text-sm text-muted-foreground">A divisão automática reparte os veículos pendentes de cada categoria entre todos os operadores ativos. Você também pode ajustar as quantidades ou selecionar vagas manualmente.</p>
              {presentCategories.length > 0 && <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{presentCategories.map((category) => {
                const count = pending.filter((vehicle: any) => vehicle.category === category).length;
                return <Button key={`divide-${category}`} type="button" variant="outline" className="h-auto min-h-12 justify-between whitespace-normal px-3 py-2 text-left" disabled={!count || !(operators.data ?? []).length} onClick={() => divideCategoryEvenly(category)}>
                  <span><span className="block font-bold">Dividir igualmente · {CAT_LABEL[category]}</span><span className="block text-xs font-normal text-muted-foreground">{count} pendentes entre {(operators.data ?? []).length} operadores ativos</span></span>
                  <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-1 text-xs font-bold text-emerald-800">{count}</span>
                </Button>;
              })}</div>}
              {(operators.data ?? []).map((operator) => (
                <section key={operator.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-slate-50 px-4 py-4 sm:px-5">
                    <div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand text-base font-bold text-white">{operator.name.split(/\s+/).slice(0, 2).map((part: string) => part[0]).join('').toUpperCase()}</span><div><h3 className="font-bold text-slate-900">{operator.name}</h3><p className="text-xs text-muted-foreground">Matrícula {operator.registrationNumber}</p></div></div>
                    {allocationByOperator.has(operator.id) && <span className="rounded-full bg-emerald-100 px-3 py-1.5 text-sm font-bold text-emerald-800" aria-live="polite">{allocationByOperator.get(operator.id)?.total ?? 0} veículos selecionados</span>}
                  </div>
                  <div className="grid grid-cols-1 gap-4 p-4 sm:p-5">
                    {presentCategories.map((category) => {
                      const key = KEY(operator.id, category);
                      const selection = selected[key];
                      const remaining = remainingBySelection.get(key);
                      const locations = [...(remaining?.byLocation.keys() ?? [])].sort(compareYardLocations);
                      const count = remaining?.total ?? 0;
                      const allocation = allocationBySelection.get(key);
                      const isExpanded = expandedCategory === key;
                      const hasAssignedSlots = Boolean(allocation?.byLocation.size);
                      const selectedSlotCount = allocation?.byLocation.size ?? 0;
                      const selectedTotal = allocation?.total ?? 0;
                      return <div key={category} className="overflow-hidden rounded-xl border bg-white shadow-sm">
                        <button type="button" disabled={count === 0 && !hasAssignedSlots} onClick={() => setExpandedCategory((current) => current === key ? null : key)} aria-expanded={isExpanded} className={`flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand ${hasAssignedSlots ? 'bg-blue-50 text-blue-950' : 'hover:bg-blue-50 hover:text-blue-950'} disabled:cursor-not-allowed disabled:opacity-50`}>
                          <span className="flex min-w-0 items-center gap-3">
                            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${hasAssignedSlots ? 'bg-brand text-white' : 'bg-slate-100 text-slate-600'}`}>{hasAssignedSlots ? <Check className="h-5 w-5" /> : <MapPin className="h-5 w-5" />}</span>
                            <span><span className="block text-base font-bold">{CAT_LABEL[category]}</span><span className="mt-0.5 block text-sm font-normal text-muted-foreground">{count} veículos disponíveis{hasAssignedSlots ? ` · ${selectedSlotCount} vagas incluídas (${selectedTotal} veículos)` : ''}</span></span>
                          </span>
                          <span className="flex shrink-0 items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm font-semibold text-slate-700">{isExpanded ? 'Fechar' : 'Configurar'}{isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</span>
                        </button>
                        {isExpanded && <div className="border-t bg-slate-50/70 p-4 sm:p-5">
                          <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem] sm:items-end">
                            <div><label htmlFor={`quantity-${key}`} className="text-sm font-semibold text-slate-900">Quantidade para este operador</label><p className="mt-1 text-xs text-muted-foreground">Até {count} veículo(s) ainda disponíveis nesta categoria.</p></div>
                            <input id={`quantity-${key}`} type="number" min={0} max={count} inputMode="numeric" value={selection?.locations.length ? 0 : selection?.quantity ?? 0} onChange={(event) => setQuantity(operator.id, category, Number(event.target.value))} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base font-semibold outline-none focus:ring-2 focus:ring-brand" />
                          </div>
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h4 className="font-semibold text-slate-900">Ou escolha por vaga</h4><p className="text-sm text-muted-foreground">Selecione uma vaga para atribuir todos os veículos pendentes dela.</p></div>{selection && <span className="rounded-full bg-blue-100 px-3 py-1 text-sm font-semibold text-blue-800">Selecionados: {selectedTotal} veículo(s)</span>}</div>
                          <div className="grid max-h-[28rem] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 xl:grid-cols-3">
                            {locations.map((location) => {
                              const amount = remaining?.byLocation.get(location) ?? 0;
                              const isSelected = selection?.locations.includes(location) ?? false;
                              return <button key={location} type="button" aria-pressed={isSelected} onClick={() => toggleLocation(operator.id, category, location, remaining?.byLocation ?? new Map())} className={`flex min-h-[4.5rem] items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${isSelected ? 'border-brand bg-blue-100 text-blue-950 shadow-sm' : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-blue-50 hover:shadow-sm'}`}>
                                <span className="flex min-w-0 items-center gap-3"><MapPin className={`h-5 w-5 shrink-0 ${isSelected ? 'text-brand' : 'text-slate-400'}`} /><span className="truncate font-semibold">{location}</span></span>
                                <span className="flex shrink-0 items-center gap-2"> <span className={`rounded-full px-3 py-1 text-sm font-bold ${isSelected ? 'bg-brand text-white' : 'bg-slate-100 text-slate-700'}`}>{amount} {amount === 1 ? 'veículo' : 'veículos'}</span>{isSelected && <span className="flex items-center gap-1 text-xs font-bold text-brand"><Check className="h-4 w-4" />Incluída</span>}</span>
                              </button>;
                            })}
                            {!locations.length && <p className="col-span-full rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Nenhuma vaga pendente nesta categoria.</p>}
                          </div>
                          {allocation && <p className="mt-3 rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">Este operador receberá {allocation.total} veículos{allocation.byLocation.size ? ` destas vagas: ${[...allocation.byLocation.keys()].join(', ')}` : ''}.</p>}
                        </div>}
                      </div>;
                    })}
                  </div>
                </section>
              ))}
            </div>}
            <Button disabled={!woId || selections.length === 0 || preview.isPending || detail.isLoading} onClick={() => preview.mutate()}>Pré-visualizar lotes</Button>
            <ErrorNote error={preview.error} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>2. Pré-visualização</CardHeader>
          <CardContent className="space-y-3">
            {!plan ? <p className="text-sm text-muted-foreground">Nenhuma pré-visualização gerada.</p> : <>
              <p className="text-sm">Veículos pendentes: <b>{plan.pendingTotal}</b></p>
              <Table><thead><tr><Th>Operador</Th><Th>Categoria</Th><Th>Qtd</Th><Th>Vagas incluídas</Th></tr></thead>
                <tbody>{plan.plan.map((p: any, i: number) => <tr key={i}><Td>{p.operatorName} ({p.registrationNumber})</Td><Td>{CAT_LABEL[p.category as Cat]}</Td><Td className="font-bold">{p.count}</Td><Td>{p.locations?.join(', ') || '—'}</Td></tr>)}</tbody></Table>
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
