'use client';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '@/lib/api';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageTitle, ErrorNote } from '@/components/page-title';

interface Data { totalImported: number; pending: number; distributed: number; inProgress: number; completed: number; outOfSlot: number; activeOperators: number; openWorkOrders: number; closedWorkOrders: number; dailyCompleted: { day: string; total: number }[]; todayByOperator: { name: string; total: number }[] }

export default function Dashboard() {
  const q = useQuery({ queryKey: ['dashboard'], queryFn: () => api<Data>('/dashboard'), refetchInterval: 30_000, refetchIntervalInBackground: false });
  const d = q.data;
  const cards: [string, number | undefined][] = d ? [
    ['Veículos importados (OS abertas)', d.totalImported], ['Pendentes', d.pending], ['Distribuídos', d.distributed], ['Em andamento', d.inProgress],
    ['Emplacados', d.completed], ['Fora de vaga', d.outOfSlot], ['Operadores ativos', d.activeOperators], ['OS abertas', d.openWorkOrders], ['OS finalizadas', d.closedWorkOrders],
  ] : [];
  return (
    <>
      <PageTitle title="Dashboard" subtitle="Indicadores calculados a partir dos registros do banco (atualiza a cada 15 s)" />
      <ErrorNote error={q.error} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {cards.map(([label, v]) => (
          <Card key={label}><CardContent><p className="text-xs font-semibold uppercase text-muted-foreground">{label}</p><p className="mt-1 text-3xl font-black text-brand">{v}</p></CardContent></Card>
        ))}
      </div>
      {d && (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <Card><CardHeader>Emplacados por dia (14 dias)</CardHeader><CardContent className="h-64">
            {d.dailyCompleted.length === 0 ? <p className="text-sm text-muted-foreground">Sem emplacamentos no período.</p> : (
              <ResponsiveContainer><BarChart data={d.dailyCompleted}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="day" tick={{ fontSize: 11 }} /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="total" fill="#0B3D91" /></BarChart></ResponsiveContainer>)}
          </CardContent></Card>
          <Card><CardHeader>Produtividade de hoje por operador</CardHeader><CardContent className="h-64">
            {d.todayByOperator.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum emplacamento hoje.</p> : (
              <ResponsiveContainer><BarChart data={d.todayByOperator} layout="vertical"><CartesianGrid strokeDasharray="3 3" /><XAxis type="number" allowDecimals={false} /><YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11 }} /><Tooltip /><Bar dataKey="total" fill="#0B3D91" /></BarChart></ResponsiveContainer>)}
          </CardContent></Card>
        </div>
      )}
    </>
  );
}
