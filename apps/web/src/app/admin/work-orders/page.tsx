'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Upload } from 'lucide-react';
import { api } from '@/lib/api';
import { fmtDate, fmtDateTime, formatWorkOrderLabel } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { StatusBadge } from '@/components/ui/badge';
import { Empty, Table, Td, Th } from '@/components/ui/table';
import { ErrorNote, PageTitle } from '@/components/page-title';

interface Preview {
  batchId: string; fileName: string; alreadyImportedAs: string | null; issuesTotal: number;
  stats: { totalRecords: number; retiraChave: number; naoRetiraChave: number; tagSemPararQrCode: number; validRecords: number; invalidRecords: number; duplicateRecords: number };
  sheets: { sheet: string; category: string | null; headerRow: number | null; rows: number; emptyRows: number; note?: string }[];
  unknownHeaders: { sheet: string; header: string }[];
  issues: { sheet: string; rowNumber: number; code: string; message: string; severity: string }[];
}

export default function WorkOrdersPage() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ['work-orders'], queryFn: () => api<any[]>('/work-orders') });
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [validOnly, setValidOnly] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const up = useMutation({
    mutationFn: async () => { const fd = new FormData(); fd.append('file', file!); return api<Preview>('/work-orders/import/preview', { method: 'POST', body: fd }); },
    onSuccess: (p) => { setPreview(p); setDone(null); },
  });
  const confirm = useMutation({
    mutationFn: () => api<{ code: string; imported: number; skipped: number }>(`/work-orders/import/${preview!.batchId}/confirm`, { method: 'POST', json: { serviceDate: date, importValidOnly: validOnly } }),
    onSuccess: (r) => { setDone(`${formatWorkOrderLabel(r.code)} importada: ${r.imported} veículos (${r.skipped} ignorados).`); setPreview(null); setFile(null); qc.invalidateQueries({ queryKey: ['work-orders'] }); },
  });
  const discard = useMutation({ mutationFn: () => api(`/work-orders/import/${preview!.batchId}`, { method: 'DELETE' }), onSuccess: () => { setPreview(null); setFile(null); } });

  return (
    <>
      <PageTitle title="Ordens de Serviço" subtitle="Importe a planilha (XLSX/XLSB), revise a validação e só então confirme." />
      {done && <p className="mb-4 rounded-md bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{done}</p>}

      <Card className="mb-6">
        <CardHeader>1. Selecionar arquivo</CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-col items-center gap-3 text-center">
            <Label htmlFor="work-order-file">Planilha (.xlsx / .xlsb)</Label>
            <div className="flex w-full max-w-xl flex-col items-center gap-2">
              <label htmlFor="work-order-file" className="relative flex min-h-11 w-full cursor-pointer items-center justify-center rounded-md border border-brand px-4 py-2 text-sm font-semibold text-brand hover:bg-blue-50">
                Escolher arquivo
                <input id="work-order-file" type="file" accept=".xlsx,.xlsb" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPreview(null); }} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
              </label>
              <span className="text-sm text-muted-foreground">{file?.name ?? 'Nenhum arquivo escolhido'}</span>
            </div>
            <Button disabled={!file || up.isPending} onClick={() => up.mutate()}><Upload className="h-4 w-4" /> {up.isPending ? 'Lendo…' : 'Ler e validar'}</Button>
          </div>
          <p className="text-xs text-muted-foreground">Use as abas RETIRA CHAVE, NAO RETIRA CHAVE e, quando houver, TAG SEM PARAR + QR CODE (retira chave). A prévia bloqueia chassis e placas duplicados ou dados inconsistentes antes de gravar a OS.</p>
          <ErrorNote error={up.error} />
        </CardContent>
      </Card>

      {preview && (
        <Card className="mb-6">
          <CardHeader>2. Pré-visualização — {preview.fileName}</CardHeader>
          <CardContent className="space-y-4">
            {preview.alreadyImportedAs && <p className="rounded bg-amber-50 p-2 text-sm font-medium text-amber-800">Atenção: este mesmo arquivo já foi importado na OS {preview.alreadyImportedAs}.</p>}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {([['Total', preview.stats.totalRecords], ['RETIRA CHAVE', preview.stats.retiraChave], ['NÃO RETIRA CHAVE', preview.stats.naoRetiraChave], ...(preview.stats.tagSemPararQrCode > 0 ? [['TAG SEM PARAR + QR CODE · RETIRA CHAVE', preview.stats.tagSemPararQrCode] as const] : []), ['Válidos', preview.stats.validRecords], ['Com erro', preview.stats.invalidRecords], ['Duplicados', preview.stats.duplicateRecords]] as const).map(([l, v]) => (
                <div key={l} className="rounded-md border p-3"><p className="text-[11px] font-semibold uppercase text-muted-foreground">{l}</p><p className="text-2xl font-black text-brand">{v}</p></div>
              ))}
            </div>
            {preview.sheets.map((s) => <p key={s.sheet} className="text-xs text-muted-foreground">Aba “{s.sheet}”: {s.category ?? 'ignorada'} · cabeçalho na linha {s.headerRow ?? '—'} · {s.rows} registros · {s.emptyRows} linhas vazias {s.note && <b className="text-amber-700">— {s.note}</b>}</p>)}
            {preview.unknownHeaders.length > 0 && <p className="text-xs text-amber-700">Cabeçalhos desconhecidos (ignorados): {preview.unknownHeaders.map((h) => `${h.sheet}:${h.header}`).join(', ')}</p>}

            {preview.issuesTotal > 0 && (
              <div>
                <div className="mb-2 flex items-center justify-between"><h3 className="font-semibold">Inconsistências ({preview.issuesTotal})</h3>
                  <Button variant="outline" size="sm" asChild><a href={`/api/work-orders/import/${preview.batchId}/errors.csv`}><Download className="h-4 w-4" /> Baixar relatório de erros</a></Button></div>
                <div className="max-h-72 overflow-auto rounded border"><Table><thead><tr><Th>Aba</Th><Th>Linha</Th><Th>Tipo</Th><Th>Motivo</Th></tr></thead>
                  <tbody>{preview.issues.map((i, k) => <tr key={k}><Td>{i.sheet}</Td><Td>{i.rowNumber}</Td><Td>{i.code}</Td><Td>{i.message}</Td></tr>)}</tbody></Table></div>
              </div>
            )}

            <div className="flex flex-wrap items-end gap-4 border-t pt-4">
              <div><Label>Data do serviço</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
              {preview.stats.invalidRecords > 0 && (
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={validOnly} onChange={(e) => setValidOnly(e.target.checked)} /> Importar somente os {preview.stats.validRecords} válidos (os com erro ficam de fora)</label>
              )}
              <Button disabled={confirm.isPending || preview.stats.validRecords === 0 || (preview.stats.invalidRecords > 0 && !validOnly)} onClick={() => confirm.mutate()}>{confirm.isPending ? 'Gravando…' : '3. Confirmar importação'}</Button>
              <Button variant="ghost" onClick={() => discard.mutate()}>Descartar</Button>
            </div>
            <ErrorNote error={confirm.error} />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>Ordens importadas</CardHeader>
        {list.data?.length ? (
          <Table><thead><tr><Th>Código</Th><Th>Data</Th><Th>Arquivo</Th><Th>Importada por</Th><Th>Veículos ativos</Th><Th>Concluídos</Th><Th>Retirados</Th><Th>Situação</Th></tr></thead>
            <tbody>{list.data.map((o) => (
              <tr key={o.id}><Td><Button variant="outline" size="sm" asChild><Link href={`/admin/work-orders/${o.id}`}>{o.code}</Link></Button></Td><Td>{fmtDate(o.serviceDate)}</Td><Td>{o.sourceFileName}</Td><Td>{o.importedBy}<br /><span className="text-xs text-muted-foreground">{fmtDateTime(o.importedAt)}</span></Td><Td>{o.total}</Td><Td>{o.byStatus.COMPLETED ?? 0}</Td><Td>{o.removed ?? 0}</Td><Td><StatusBadge status={o.status} /></Td></tr>
            ))}</tbody></Table>
        ) : <Empty />}
      </Card>
    </>
  );
}
