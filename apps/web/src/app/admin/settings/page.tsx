'use client';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { classifyLocation, sortByRoute } from '@sese/shared';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { ErrorNote, PageTitle } from '@/components/page-title';

interface Rule { pattern: string; zone: 'INTERNAL' | 'EXTERNAL'; priority: number; description?: string | null }

export default function SettingsPage() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['rules'], queryFn: () => api<Rule[]>('/settings/location-rules') });
  const [rules, setRules] = useState<Rule[]>([]);
  const [sample, setSample] = useState('BL127, A02, BL10, C127, B01, BL01, BL20, A01');
  useEffect(() => { if (q.data) setRules(q.data.map(({ pattern, zone, priority, description }) => ({ pattern, zone, priority, description }))); }, [q.data]);
  const save = useMutation({ mutationFn: () => api('/settings/location-rules', { method: 'PUT', json: { rules: rules.map((r) => ({ ...r, description: r.description ?? undefined })) } }), onSuccess: () => qc.invalidateQueries({ queryKey: ['rules'] }) });
  const locs = sample.split(/[,\s]+/).filter(Boolean);
  const sorted = sortByRoute(locs, (l) => l, rules);
  const upd = (i: number, p: Partial<Rule>) => setRules(rules.map((r, k) => (k === i ? { ...r, ...p } : r)));

  return (
    <>
      <PageTitle title="Configurações" subtitle="Regras de classificação das vagas (pátio interno x áreas externas). Nada é presumido sem regra cadastrada." />
      <Card className="mb-4">
        <CardHeader>Regras de localização (expressão regular aplicada à vaga em maiúsculas; menor prioridade vence)</CardHeader>
        <CardContent className="space-y-2">
          {rules.map((r, i) => (
            <div key={i} className="grid gap-2 md:grid-cols-[2fr_1fr_1fr_2fr_auto]">
              <Input value={r.pattern} onChange={(e) => upd(i, { pattern: e.target.value })} aria-label="Regex" className="font-mono" />
              <select className="h-10 rounded-md border px-3 text-sm" value={r.zone} onChange={(e) => upd(i, { zone: e.target.value as Rule['zone'] })}><option value="INTERNAL">Pátio interno</option><option value="EXTERNAL">Área externa</option></select>
              <Input type="number" value={r.priority} onChange={(e) => upd(i, { priority: Number(e.target.value) })} aria-label="Prioridade" />
              <Input value={r.description ?? ''} placeholder="Descrição" onChange={(e) => upd(i, { description: e.target.value })} />
              <Button variant="ghost" onClick={() => setRules(rules.filter((_, k) => k !== i))}>Remover</Button>
            </div>
          ))}
          <div className="flex gap-2"><Button variant="outline" onClick={() => setRules([...rules, { pattern: '^$', zone: 'INTERNAL', priority: (rules.at(-1)?.priority ?? 0) + 10 }])}>Adicionar regra</Button><Button disabled={save.isPending} onClick={() => save.mutate()}>Salvar regras</Button></div>
          <ErrorNote error={save.error} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>Teste de ordenação</CardHeader>
        <CardContent className="space-y-3">
          <div><Label>Vagas de exemplo</Label><Input value={sample} onChange={(e) => setSample(e.target.value)} /></div>
          <p className="text-sm">Ordem de rota: {sorted.map((l) => <span key={l} className="mr-2 rounded bg-brand-light px-2 py-0.5 font-mono text-xs">{l} <i className="text-[10px] text-muted-foreground">{classifyLocation(l, rules)}</i></span>)}</p>
        </CardContent>
      </Card>
    </>
  );
}
