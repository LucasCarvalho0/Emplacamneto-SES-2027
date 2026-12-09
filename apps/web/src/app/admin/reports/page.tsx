'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Download } from 'lucide-react';
import { api, qs } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { Empty, Table, Td, Th } from '@/components/ui/table';
import { ErrorNote, PageTitle } from '@/components/page-title';

const today = new Date();
const iso = (d: Date) => d.toISOString().slice(0, 10);
const saoPauloToday = () => {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
};

export default function ReportsPage() {
  const [f, setF] = useState({ from: iso(new Date(today.getFullYear(), today.getMonth(), 1)), to: iso(today), operatorId: '', category: '' });
  const [dailyDate, setDailyDate] = useState(saoPauloToday);
  const [dailyMode, setDailyMode] = useState<'completed' | 'pending' | 'all'>('all');
  const [applied, setApplied] = useState(f);
  const operators = useQuery({ queryKey: ['operators-all'], queryFn: () => api<any[]>('/users?role=OPERATOR') });
  const rep = useQuery({ queryKey: ['rep-operators', applied], queryFn: () => api<any[]>(`/reports/operators${qs(applied)}`) });
  const gen = useQuery({ queryKey: ['rep-general', applied], queryFn: () => api<any>(`/reports/general${qs(applied)}`) });
  const setRange = (kind: 'day' | 'month' | 'year') => {
    const from = kind === 'day' ? iso(today) : kind === 'month' ? iso(new Date(today.getFullYear(), today.getMonth(), 1)) : `${today.getFullYear()}-01-01`;
    setF({ ...f, from, to: iso(today) });
  };
  const exp = (report: string, format: string) => `/api/reports/export${qs({ ...applied, report, format })}`;
  const dailyExp = (format: 'xlsx' | 'pdf') => `/api/reports/export${qs({ report: 'daily-vehicles', day: dailyDate, mode: dailyMode, format })}`;
  const h = (s: number) => `${Math.floor(s / 3600)}h${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m`;

  return (
    <>
      <PageTitle title="Relatórios" subtitle="Somente dados persistidos no banco. Exporte em Excel, CSV ou PDF." />
      <Card className="mb-4"><CardContent className="grid gap-3 md:grid-cols-6">
        <div><Label>De</Label><Input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></div>
        <div><Label>Até</Label><Input type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></div>
        <div><Label>Operador</Label><select className="h-10 w-full rounded-md border px-3 text-sm" value={f.operatorId} onChange={(e) => setF({ ...f, operatorId: e.target.value })}><option value="">Todos</option>{(operators.data ?? []).map((o) => <option key={o.id} value={o.id}>{o.name} ({o.registrationNumber})</option>)}</select></div>
        <div><Label>Categoria</Label><select className="h-10 w-full rounded-md border px-3 text-sm" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}><option value="">Todas</option><option value="RETIRA_CHAVE">RETIRA CHAVE</option><option value="NAO_RETIRA_CHAVE">NÃO RETIRA CHAVE</option><option value="TAG_SEM_PARAR_QR_CODE">TAG SEM PARAR + QR CODE (RETIRA CHAVE)</option></select></div>
        <div className="flex items-end gap-1 md:col-span-2"><Button variant="outline" size="sm" onClick={() => setRange('day')}>Hoje</Button><Button variant="outline" size="sm" onClick={() => setRange('month')}>Mês</Button><Button variant="outline" size="sm" onClick={() => setRange('year')}>Ano</Button><Button onClick={() => setApplied(f)}>Aplicar</Button></div>
      </CardContent></Card>
      <ErrorNote error={rep.error ?? gen.error} />

      <Card className="mb-4">
        <CardHeader>Baixar chassis feitos no dia e pendentes</CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-[10rem_18rem] lg:grid-cols-[10rem_18rem_auto] lg:items-end">
          <div className="w-40 max-w-full"><Label htmlFor="daily-vehicles-date" className="normal-case tracking-normal">{'Dia da produ\u00e7\u00e3o'}</Label><Input id="daily-vehicles-date" type="date" className="w-40 max-w-full px-1.5" value={dailyDate} onClick={(event) => { if (typeof event.currentTarget.showPicker === 'function') event.currentTarget.showPicker(); }} onChange={(e) => setDailyDate(e.target.value)} /></div>
          <div className="w-full max-w-72"><Label htmlFor="daily-vehicles-mode" className="normal-case tracking-normal">{'O que deseja baixar?'}</Label><div className="relative"><select id="daily-vehicles-mode" className="h-11 w-full appearance-none rounded-xl border border-slate-200 bg-white py-0 pl-3.5 pr-10 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-100" value={dailyMode} onChange={(e) => setDailyMode(e.target.value as typeof dailyMode)}><option value="completed">{'Somente feitos na data'}</option><option value="pending">{'Somente pendentes da data'}</option><option value="all">{'Todos: feitos e pendentes'}</option></select><ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-700" /></div></div>
          <div className="grid grid-cols-2 gap-2 sm:col-span-2 lg:col-span-1">
            <Button size="sm" variant="outline" className="w-full" disabled={!dailyDate} onClick={() => window.location.assign(dailyExp('pdf'))}><Download className="h-3 w-3" /> Baixar PDF</Button>
            <Button size="sm" variant="outline" className="w-full" disabled={!dailyDate} onClick={() => window.location.assign(dailyExp('xlsx'))}><Download className="h-3 w-3" /> Baixar Excel</Button>
          </div>
          <p className="text-xs text-muted-foreground sm:col-span-2 lg:col-span-3">{'Feitos = emplacados na data selecionada. Pendentes = saldo atual das OS com essa data.'}</p>
        </CardContent>
      </Card>

      {gen.data && (
        <Card className="mb-4"><CardHeader className="flex items-center justify-between">Relatório geral
          <span className="flex gap-1">{(['xlsx', 'csv', 'pdf'] as const).map((x) => <Button key={x} size="sm" variant="outline" asChild><a href={exp('general', x)}><Download className="h-3 w-3" /> {x.toUpperCase()}</a></Button>)}</span></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{([['Total de veículos', gen.data.total], ['Emplacados', gen.data.completed], ['Pendentes', gen.data.pending], ['Fora de vaga', gen.data.outOfSlot]] as const).map(([l, v]) => <div key={l} className="rounded border p-3"><p className="text-[11px] font-semibold uppercase text-muted-foreground">{l}</p><p className="text-2xl font-black text-brand">{v}</p></div>)}</div>
            <div className="grid gap-4 lg:grid-cols-3">
              <Table><thead><tr><Th>Categoria</Th><Th>Total</Th><Th>Emplac.</Th></tr></thead><tbody>{gen.data.byCategory.map((c: any) => <tr key={c.category}><Td>{c.category}</Td><Td>{c.total}</Td><Td>{c.completed}</Td></tr>)}</tbody></Table>
              <Table><thead><tr><Th>Operador</Th><Th>Atrib.</Th><Th>Emplac.</Th></tr></thead><tbody>{gen.data.byOperator.map((o: any) => <tr key={o.operator}><Td>{o.operator}</Td><Td>{o.assigned}</Td><Td>{o.completed}</Td></tr>)}</tbody></Table>
              <Table><thead><tr><Th>Data</Th><Th>Total</Th><Th>Emplac.</Th></tr></thead><tbody>{gen.data.byPeriod.map((p: any) => <tr key={p.date}><Td>{p.date}</Td><Td>{p.total}</Td><Td>{p.completed}</Td></tr>)}</tbody></Table>
            </div>
          </CardContent></Card>
      )}

      <Card><CardHeader className="flex items-center justify-between">Relatório por operador
        <span className="flex gap-1">{(['xlsx', 'csv', 'pdf'] as const).map((x) => <Button key={x} size="sm" variant="outline" asChild><a href={exp('operators', x)}><Download className="h-3 w-3" /> {x.toUpperCase()}</a></Button>)}</span></CardHeader>
        {rep.data?.length ? (
          <Table><thead><tr><Th>Nome</Th><Th>Matrícula</Th><Th>Data</Th><Th>OS</Th><Th>Categoria</Th><Th>Lote</Th><Th>Atrib.</Th><Th>Concl.</Th><Th>Pend.</Th><Th>Motivo do encerramento</Th><Th>Fora de vaga</Th><Th>Tempo</Th><Th>Veíc./h</Th></tr></thead>
            <tbody>{rep.data.map((r, i) => <tr key={i}><Td>{r.operator}</Td><Td>{r.registration}</Td><Td>{r.serviceDate}</Td><Td>{r.workOrder}</Td><Td>{r.category}</Td><Td>{r.batchNumber}</Td><Td>{r.assigned}</Td><Td>{r.completed}</Td><Td>{r.pending}</Td><Td className="max-w-xs whitespace-normal text-xs">{r.closeReason ?? '—'}</Td><Td>{r.outOfSlot}</Td><Td>{h(r.executionSeconds)}</Td><Td>{r.perHour ?? '—'}</Td></tr>)}</tbody></Table>
        ) : <Empty />}
      </Card>
    </>
  );
}
