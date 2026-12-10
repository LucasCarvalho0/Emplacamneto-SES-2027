'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, LogOut, MapPinOff, RefreshCw, ScanLine, Search } from 'lucide-react';
import { CATEGORY_LABEL, comparePlatesAlphabetically, compareYardLocations, normalizeVin } from '@sese/shared';
import { api, ApiError } from '@/lib/api';
import { cn, fmtDate, fmtDateTime, formatWorkOrderLabel } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { StatusBadge } from '@/components/ui/badge';
import { ErrorNote } from '@/components/page-title';
import { PwaInstallButton } from '@/components/pwa-install-button';

interface Vehicle { id: string; vin: string; plate: string; model: string; color: string; client: string; location: string; category: string; status: string; workOrderId: string; workOrder: string; operatorAssignmentId?: string; platePreparationStatus: 'PENDING' | 'FOUND' | 'NOT_FOUND'; platePreparedAt?: string | null; resolvedOutOfSlot?: { originalLocation: string; newLocation: string | null; adminNote: string | null } | null }
interface ScanRes { ok: boolean; code: string; message: string; action?: string; vehicle?: Vehicle; info?: { completedAt?: string; operatorName?: string; operationId?: string }; pendencies?: any[] }
type Pending = { kind: 'scan'; vin: string; operationId: string } | { kind: 'start' | 'complete'; id: string; operationId: string } | null;
type CloseRequest = { assignment: any; step: 'confirm' | 'reason'; reason: string; error?: string };

export default function OperatorPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const scanRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [vehicleView, setVehicleView] = useState<'distributed' | 'completed' | 'outOfSlot'>('distributed');
  const [scanValue, setScanValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [result, setResult] = useState<ScanRes | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [oos, setOos] = useState<{ v: Vehicle; note: string; operationId: string } | null>(null);
  const [closing, setClosing] = useState<{ pendencies?: any[]; message?: string; ok?: boolean } | null>(null);
  const [closeRequest, setCloseRequest] = useState<CloseRequest | null>(null);
  const [closingBusy, setClosingBusy] = useState(false);

  const me = useQuery({ queryKey: ['me'], queryFn: () => api<{ user: { role: string } }>('/auth/me'), retry: 1 });
  const summary = useQuery({ queryKey: ['op-summary'], queryFn: () => api<any>('/operator/summary'), refetchInterval: 30_000, refetchIntervalInBackground: false, retry: 1, enabled: me.data?.user.role === 'OPERATOR' });
  const vehicles = useQuery({ queryKey: ['op-vehicles', search], queryFn: () => api<Vehicle[]>(`/operator/vehicles?q=${encodeURIComponent(search)}`), refetchInterval: 30_000, refetchIntervalInBackground: false, retry: 1, enabled: me.data?.user.role === 'OPERATOR' });
  const s = summary.data;
  useEffect(() => { if (me.data && me.data.user.role !== 'OPERATOR') router.replace('/admin'); }, [me.data, router]);

  const modalOpen = !!(result || pending || oos || closing || closeRequest);
  const focusScan = useCallback(() => { if (!modalOpen) scanRef.current?.focus(); }, [modalOpen]);
  useEffect(() => {
    if (!modalOpen) return;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    const previousBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = previousHtmlOverflow;
      document.body.style.overflow = previousBodyOverflow;
    };
  }, [modalOpen]);
  useEffect(() => {
    if (!s?.platePreparationComplete || modalOpen) return;
    const focus = () => { if (document.visibilityState === 'visible') scanRef.current?.focus(); };
    focus();
    document.addEventListener('visibilitychange', focus);
    return () => document.removeEventListener('visibilitychange', focus);
  }, [s?.platePreparationComplete, modalOpen]);
  const refresh = () => { qc.invalidateQueries({ queryKey: ['op-summary'] }); qc.invalidateQueries({ queryKey: ['op-vehicles'] }); };
  const plateCheck = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'FOUND' | 'NOT_FOUND' }) => api(`/operator/vehicles/${id}/plate-preparation`, { method: 'POST', json: { status } }),
    onSuccess: refresh,
  });
  const closePlatePreparation = useMutation({
    mutationFn: (a: { assignmentId: string }) => api('/operator/close-plate-preparation', { method: 'POST', json: a }),
    onSuccess: refresh,
  });
  const retryOperatorData = () => { void summary.refetch(); void vehicles.refetch(); };
  const operatorLoadError = summary.error ?? vehicles.error;

  const call = async (p: NonNullable<Pending>) => {
    setBusy(true);
    try {
      const r = p.kind === 'scan'
        ? await api<ScanRes>('/operator/scan', { method: 'POST', json: { vin: p.vin, operationId: p.operationId } })
        : p.kind === 'start'
          ? await api<ScanRes>('/operator/confirm-start', { method: 'POST', json: { workOrderVehicleId: p.id, operationId: p.operationId } })
          : await api<ScanRes>(`/operator/vehicles/${p.id}/complete`, { method: 'POST', json: { operationId: p.operationId } });
      setPending(null);
      refresh();
      if ((p.kind === 'start' && r.code === 'STARTED') || (p.kind === 'complete' && r.code === 'FINISHED')) {
        setResult(null);
        setTimeout(() => scanRef.current?.focus(), 50);
      } else {
        setResult(r);
      }
    } catch (e) {
      const err = e as ApiError;
      if (err.status === 0) setPending(p); // sem confirmação do servidor: NADA foi registrado; reenvio usa a MESMA operationId
      else { setPending(null); setResult({ ok: false, code: 'ERROR', message: err.message.toUpperCase() }); }
    } finally { setBusy(false); }
  };

  const submitScan = (raw: string) => {
    const vin = normalizeVin(raw);
    if (!vin || busy) return;
    setScanValue('');
    scanRef.current?.blur();
    call({ kind: 'scan', vin, operationId: crypto.randomUUID() });
  };
  const reportOos = async () => {
    if (!oos) return;
    try {
      await api(`/operator/vehicles/${oos.v.id}/out-of-slot`, { method: 'POST', json: { operationId: oos.operationId, confirmed: true, note: oos.note || undefined } });
      setOos(null); refresh();
    } catch (e) { setOos(null); setResult({ ok: false, code: 'ERROR', message: (e as Error).message.toUpperCase() }); }
  };

  const closeService = async () => {
    if (!closeRequest) return;
    setClosingBusy(true);
    try {
      const response = await api<any>('/operator/close-service', { method: 'POST', json: { assignmentId: closeRequest.assignment.id, reason: closeRequest.reason.trim() || undefined } });
      const completed = response.closure.totalCompleted;
      const assigned = response.closure.totalAssigned;
      const reasonText = response.closure.closeReason ? ` Motivo registrado: ${response.closure.closeReason}` : '';
      setCloseRequest(null);
      setClosing({ ok: true, message: response.alreadyClosed
        ? `LOTE ${closeRequest.assignment.batchNumber} JÁ ESTAVA ENCERRADO. ${completed} DE ${assigned} CONCLUÍDOS.${reasonText}`
        : `LOTE ${closeRequest.assignment.batchNumber} ENCERRADO. ${completed} DE ${assigned} CONCLUÍDOS; ${response.released} DEVOLVIDOS À FILA.${response.pendingAdmin ? ` ${response.pendingAdmin} AGUARDAM O ADMINISTRATIVO.` : ''}${reasonText}` });
      refresh();
    } catch (e) {
      const err = e as ApiError;
      setCloseRequest((current) => current ? { ...current, step: err.message.toLowerCase().includes('motivo obrigatório') ? 'reason' : current.step, error: err.message } : null);
    } finally { setClosingBusy(false); }
  };
  const requestCloseService = (assignment: any) => {
    setCloseRequest({ assignment, step: 'confirm', reason: '', error: undefined });
  };

  const logout = async () => {
    if (leaving) return;
    setLeaving(true);
    try { await api('/auth/logout', { method: 'POST' }); }
    finally { router.replace('/'); }
  };

  const platePreparationAssignments = (s?.assignments ?? [])
    .filter((a: any) => a.status === 'ACTIVE' && !a.platePreparationClosedAt)
    .sort((a: any, b: any) => a.code.localeCompare(b.code, 'pt-BR', { numeric: true }) || a.category.localeCompare(b.category));
  const preparationOrders = new Map<string, { code: string; workOrderId: string; assignments: any[]; vehicles: Vehicle[] }>();
  for (const assignment of platePreparationAssignments) {
    const group = preparationOrders.get(assignment.workOrderId) ?? { code: assignment.code, workOrderId: assignment.workOrderId, assignments: [] as any[], vehicles: [] as Vehicle[] };
    group.assignments.push(assignment);
    preparationOrders.set(assignment.workOrderId, group);
  }
  const preparationAssignmentIds = new Set(platePreparationAssignments.map((a: any) => a.id));
  for (const vehicle of vehicles.data ?? []) {
    if (!vehicle.operatorAssignmentId || !preparationAssignmentIds.has(vehicle.operatorAssignmentId) || vehicle.status === 'COMPLETED' || vehicle.status === 'CANCELLED' || vehicle.platePreparationStatus === 'FOUND') continue;
    preparationOrders.get(vehicle.workOrderId)?.vehicles.push(vehicle);
  }
  for (const group of preparationOrders.values()) group.vehicles.sort((a, b) => compareYardLocations(a.location, b.location) || comparePlatesAlphabetically(a, b));
  const visibleVehicles = (vehicles.data ?? []).filter((vehicle) => vehicleView === 'completed'
    ? vehicle.status === 'COMPLETED'
    : vehicleView === 'outOfSlot'
      ? vehicle.status === 'OUT_OF_SLOT'
      : !['COMPLETED', 'OUT_OF_SLOT', 'CANCELLED'].includes(vehicle.status));
  const vehiclesByWorkOrder = new Map<string, { code: string; vehicles: Vehicle[] }>();
  for (const vehicle of visibleVehicles) {
    const group = vehiclesByWorkOrder.get(vehicle.workOrderId) ?? { code: vehicle.workOrder, vehicles: [] };
    group.vehicles.push(vehicle);
    vehiclesByWorkOrder.set(vehicle.workOrderId, group);
  }
  for (const group of vehiclesByWorkOrder.values()) group.vehicles.sort((a, b) => compareYardLocations(a.location, b.location) || comparePlatesAlphabetically(a, b));
  const dismiss = () => { setResult(null); setTimeout(() => scanRef.current?.focus(), 50); };
  const tone = result?.ok ? (result.code === 'CONFIRM_FINISH' || result.code === 'CONFIRM_START' ? 'bg-blue-800' : 'bg-emerald-600') : 'bg-red-600';

  return (
    <div className="mx-auto min-h-screen min-h-[100dvh] w-full max-w-2xl bg-white pb-24">
      <header className="relative z-10 border-b border-blue-100 bg-white/95 p-2 shadow-[0_8px_24px_-20px_rgba(8,43,102,0.5)] backdrop-blur-xl sm:sticky sm:top-0 sm:p-3">
        <div className="flex items-center justify-between">
          <div className="min-w-0 pr-2"><p className="truncate text-base font-black leading-tight text-brand sm:text-lg">{s?.operator.name ?? '…'}</p><p className="text-[11px] text-muted-foreground sm:text-xs">Matrícula {s?.operator.registrationNumber} · {fmtDate(s?.date)}</p></div>
          <div className="flex shrink-0 items-center gap-1.5"><PwaInstallButton /><Button type="button" variant="outline" size="sm" className="h-9 shrink-0 border-red-200 px-2 text-red-700 hover:bg-red-50 sm:px-3" disabled={leaving} onClick={logout}><LogOut className="h-4 w-4" />{leaving ? 'Saindo…' : 'Sair'}</Button></div>
        </div>
        {s && (<>
          <div className="mt-1.5 grid grid-cols-4 gap-1 text-center sm:mt-2 sm:gap-2">
            {([['Total', s.total], ['Feitos', s.completed], ['Pendentes', s.pending], ['Fora', s.outOfSlot]] as const).map(([l, v]) => <div key={l} className="rounded-xl border border-blue-100 bg-gradient-to-b from-white to-blue-50/60 px-1 py-1 shadow-sm sm:p-2"><p className="text-[8px] font-bold uppercase tracking-wide text-slate-500 sm:text-[10px]">{l}</p><p className="text-base font-black leading-tight text-slate-900 sm:text-xl">{v}</p></div>)}
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-blue-100 sm:mt-2 sm:h-3"><div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-500 transition-all duration-500" style={{ width: `${s.percent}%` }} /></div>
          <p className="text-right text-[10px] font-semibold leading-tight sm:text-xs">{s.percent}% concluído · {s.assignments.map((a: any) => CATEGORY_LABEL[a.category as keyof typeof CATEGORY_LABEL]).filter((v: string, i: number, arr: string[]) => arr.indexOf(v) === i).join(' / ')}</p>
        </>)}
        {s?.platePreparationComplete ? (
          <div className="mt-2 rounded-2xl border border-blue-100 bg-gradient-to-br from-white via-white to-blue-50/60 p-2 shadow-md shadow-blue-950/[0.04] sm:mt-3 sm:p-4">
            <h2 className="text-sm font-black text-brand sm:text-lg">Consultar chassi do emplacamento</h2>
            <form className="mt-2 flex min-h-11 min-w-0 items-stretch overflow-hidden rounded-xl border-2 border-brand sm:mt-3 sm:min-h-14" onSubmit={(e) => e.preventDefault()}>
              <ScanLine className="mx-2 h-5 w-5 shrink-0 self-center text-brand sm:mx-4 sm:h-6 sm:w-6" />
              <input ref={scanRef} value={scanValue} onChange={(e) => setScanValue(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submitScan(e.currentTarget.value); } }} inputMode="text" autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-label="Ler chassi (VIN)" placeholder="Ler o chassi (VIN)"
                className="min-w-0 flex-1 bg-transparent py-2 text-sm font-semibold tracking-wide outline-none sm:py-3 sm:text-lg sm:tracking-wider" />
              <Button type="button" disabled={busy || !normalizeVin(scanValue)} onClick={() => submitScan(scanValue)} className="h-auto min-h-11 min-w-[5.5rem] shrink-0 items-center justify-center rounded-l-none rounded-r-[0.6rem] px-2 sm:min-h-14 sm:min-w-[8rem] sm:px-6"><Search className="h-5 w-5" /><span>Buscar</span></Button>
            </form>
            <p className="mt-1 text-[10px] leading-tight text-muted-foreground sm:mt-2 sm:text-xs">Bipe o VIN para consultar automaticamente ou digite e toque em Buscar.</p>
          </div>
        ) : s ? (
          <div className="mt-2 rounded-lg bg-amber-50 p-2 text-center text-xs font-semibold text-amber-800 sm:text-sm">Separe e confirme as placas da OS antes de iniciar o emplacamento.</div>
        ) : (
          <div className="mt-2 rounded-lg bg-muted p-2 text-center text-xs text-muted-foreground">Carregando dados das ordens…</div>
        )}
      </header>

      <div className="p-2 sm:p-3">
        {operatorLoadError && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3" role="alert"><ErrorNote error={operatorLoadError} /><Button type="button" variant="outline" size="sm" className="mt-2" onClick={retryOperatorData}>Tentar carregar novamente</Button></div>}
        {summary.isError ? null : s && !s.platePreparationComplete ? (
          <div className="space-y-3 sm:space-y-4">
            <div className="rounded-xl border border-brand/20 bg-blue-50 p-2 sm:p-4">
              <h2 className="text-base font-black text-brand sm:text-lg">1. Separar placas</h2>
              <p className="mt-1 text-xs leading-snug text-slate-700 sm:text-sm">Procure as vagas em ordem alfab&eacute;tica A–Z pelo c&oacute;digo completo da vaga, igual &agrave; classifica&ccedil;&atilde;o da coluna no Excel. Dentro de cada vaga, as placas ficam em ordem alfab&eacute;tica. Marque cada placa como encontrada ou n&atilde;o localizada. As n&atilde;o localizadas ficam pendentes no hist&oacute;rico; depois de classificar todas, conclua a separa&ccedil;&atilde;o e inicie o emplacamento das encontradas.</p>
            </div>
            <Input placeholder="Pesquisar placa, chassi ou vaga" value={search} onChange={(e) => setSearch(e.target.value)} />
            {[...preparationOrders.values()].map((order) => {
              const plates = order.vehicles;
              return (
                <section key={order.workOrderId} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm shadow-slate-900/[0.04] transition-shadow hover:shadow-md">
                  <div className="border-b border-blue-100 bg-gradient-to-r from-blue-50 to-slate-50 p-3">
                    <h3 className="font-bold text-brand">{formatWorkOrderLabel(order.code)}</h3>
                    <div className="mt-2 space-y-2 sm:mt-3 sm:space-y-3">
                      {order.assignments.map((a: any) => (
                        <div key={a.id}>
                          <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-semibold">{CATEGORY_LABEL[a.category as keyof typeof CATEGORY_LABEL]} · LOTE {a.batchNumber}</p><p className="text-xs font-bold">{a.plateFound} de {a.plateTotal} encontradas</p></div>
                          <div className="mt-1 h-2 overflow-hidden rounded bg-white"><div className="h-full bg-emerald-500 transition-all" style={{ width: `${a.plateTotal ? (a.plateFound / a.plateTotal) * 100 : 0}%` }} /></div>
                          {!!a.plateNotFound && <p className="mt-1 text-xs font-semibold text-amber-800">{a.plateNotFound} placa(s) pendente(s), n&atilde;o localizada(s). Voc&ecirc; pode concluir a separa&ccedil;&atilde;o e iniciar as placas encontradas.</p>}
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2 p-2 sm:space-y-3 sm:p-3">
                    <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
                      {plates.map((v, i) => (
                        <li key={v.id} className="flex flex-col gap-1.5 p-2 sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:p-3">
                          <div className="min-w-0"><p className="text-[10px] text-muted-foreground sm:text-[11px]">#{i + 1} &middot; PLACA</p><p className="break-all text-2xl font-black leading-tight tracking-wider text-brand sm:text-3xl">{v.plate}</p><p className="break-all font-mono text-[11px] leading-tight text-muted-foreground sm:text-xs">{v.vin} &middot; Vaga {v.location}</p><p className="text-[10px] uppercase text-muted-foreground sm:text-[11px]">{CATEGORY_LABEL[v.category as keyof typeof CATEGORY_LABEL]}</p>{v.platePreparationStatus === 'NOT_FOUND' && <p className="mt-1 inline-flex rounded-md bg-amber-100 px-2 py-1 text-xs font-bold text-amber-900">PENDENTE · PLACA N&Atilde;O LOCALIZADA</p>}</div>
                          <div className="grid grid-cols-2 gap-1.5 sm:w-auto sm:gap-2">
                            <Button type="button" size="sm" disabled={plateCheck.isPending} onClick={() => plateCheck.mutate({ id: v.id, status: 'FOUND' })}>{v.platePreparationStatus === 'NOT_FOUND' ? 'ENCONTREI DEPOIS' : 'ENCONTREI A PLACA'}</Button>
                            {v.platePreparationStatus !== 'NOT_FOUND' && <Button type="button" size="sm" variant="outline" disabled={plateCheck.isPending} onClick={() => plateCheck.mutate({ id: v.id, status: 'NOT_FOUND' })}>NAO ENCONTREI</Button>}
                          </div>
                        </li>
                      ))}
                    </ul>
                    {plates.length === 0 && order.assignments.some((a: any) => a.plateRemaining > 0) && <p className="py-4 text-center text-sm text-muted-foreground">Nenhuma placa pendente neste filtro.</p>}
                    {order.assignments.map((a: any) => (
                      <Button key={a.id} type="button" size="sm" variant="success" className="h-auto min-h-9 w-full whitespace-normal px-2 py-2 text-xs leading-tight sm:text-sm" disabled={a.plateRemaining > 0 || closePlatePreparation.isPending} onClick={() => closePlatePreparation.mutate({ assignmentId: a.id })}>
                        {closePlatePreparation.isPending ? 'CONFIRMANDO...' : `CONCLUIR SEPARAÇÃO · LOTE ${a.batchNumber} · ${CATEGORY_LABEL[a.category as keyof typeof CATEGORY_LABEL]}`}
                      </Button>
                    ))}
                    <ErrorNote error={plateCheck.error ?? closePlatePreparation.error} />
                  </div>
                </section>
              );
            })}
            {platePreparationAssignments.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Carregando as placas das suas ordens…</p>}
            {(s?.assignments ?? []).filter((a: any) => a.status === 'ACTIVE' && a.serviceStarted).map((a: any) => (
              <Button key={`close-prep-${a.id}`} type="button" size="sm" variant="outline" className="h-auto min-h-9 w-full whitespace-normal border-red-300 px-2 py-2 text-xs leading-tight text-red-700 sm:text-sm" onClick={() => requestCloseService(a)}>ENCERRAR LOTE {a.batchNumber} — {CATEGORY_LABEL[a.category as keyof typeof CATEGORY_LABEL]}</Button>
            ))}
          </div>
        ) : !s && summary.isLoading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Carregando suas ordens…</p>
        ) : !s ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Não foi possível carregar as ordens. Tente novamente.</p>
        ) : (
          <>
            <div className="mb-3 grid grid-cols-3 gap-1.5" role="tablist" aria-label="Situação dos veículos">
              {([
                ['distributed', 'Distribuídos', (vehicles.data ?? []).filter((v) => !['COMPLETED', 'OUT_OF_SLOT', 'CANCELLED'].includes(v.status)).length, 'border-blue-700 bg-blue-700 text-white'],
                ['completed', 'Feitos', (vehicles.data ?? []).filter((v) => v.status === 'COMPLETED').length, 'border-emerald-700 bg-emerald-700 text-white'],
                ['outOfSlot', 'Fora de vaga', (vehicles.data ?? []).filter((v) => v.status === 'OUT_OF_SLOT').length, 'border-orange-600 bg-orange-600 text-white'],
              ] as const).map(([key, label, count, activeClass]) => (
                <button key={key} type="button" role="tab" aria-selected={vehicleView === key} onClick={() => setVehicleView(key)} className={cn('min-h-12 rounded-xl border-2 px-1 py-1 text-[11px] font-black leading-tight sm:min-h-14 sm:text-sm', vehicleView === key ? activeClass : 'border-slate-200 bg-white text-slate-700')}>
                  <span className="block">{label}</span><span className="mt-0.5 block text-base sm:text-lg">{count}</span>
                </button>
              ))}
            </div>
            <Input placeholder="Pesquisar chassi, placa ou vaga" value={search} onChange={(e) => setSearch(e.target.value)} />
            <p className="mt-2 text-xs font-semibold text-slate-600">{vehicleView === 'distributed' ? 'Veículos distribuídos e pendentes para continuar o processo.' : vehicleView === 'completed' ? 'Histórico dos veículos já emplacados.' : 'Veículos aguardando a correção de vaga pelo administrativo.'}</p>
            <div className="mt-3 space-y-5">
              {[...vehiclesByWorkOrder.values()].map((group) => (
                <section key={group.code} className="space-y-2">
                  <h2 className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-black text-brand">{formatWorkOrderLabel(group.code)} &middot; vagas em ordem alfab&eacute;tica pelo c&oacute;digo completo</h2>
                  <ul className="space-y-2 sm:space-y-3">
                    {group.vehicles.map((v, i) => (
                      <li key={v.id} className={cn('rounded-2xl border p-3 shadow-sm transition-shadow hover:shadow-md sm:p-4', v.status === 'COMPLETED' ? 'border-emerald-200 bg-emerald-50/50' : v.status === 'IN_PROGRESS' ? 'border-amber-300 bg-amber-50' : v.status === 'OUT_OF_SLOT' ? 'border-orange-300 bg-orange-50' : v.resolvedOutOfSlot ? 'border-violet-300 bg-violet-50' : 'border-slate-200 bg-white')}>
                        <div className="flex min-w-0 items-start justify-between gap-2">
                          <div className="min-w-0"><p className="text-[10px] text-muted-foreground sm:text-xs">#{i + 1} &middot; VAGA</p><p className="break-all text-2xl font-black leading-tight text-brand sm:text-3xl">{v.location}</p></div>
                          <div className="shrink-0 text-right"><StatusBadge status={v.status} /><p className="mt-0.5 text-xl font-black leading-tight tracking-wider sm:mt-1 sm:text-2xl sm:tracking-widest">{v.plate}</p></div>
                        </div>
                        <p className="mt-1 break-all font-mono text-xs font-semibold sm:text-sm">{v.vin}</p>
                        <p className="break-words text-sm">{v.model} &middot; {v.color} &middot; {v.client}</p>
                        <p className="text-[10px] uppercase text-muted-foreground sm:text-[11px]">{CATEGORY_LABEL[v.category as keyof typeof CATEGORY_LABEL]}</p>
                        {v.platePreparationStatus === 'NOT_FOUND' && v.status === 'ASSIGNED' && <Button type="button" size="sm" variant="outline" className="mt-2 w-full border-amber-300 text-amber-900 hover:bg-amber-50 sm:w-auto" disabled={plateCheck.isPending} onClick={() => plateCheck.mutate({ id: v.id, status: 'FOUND' })}>ENCONTREI DEPOIS</Button>}
                        {v.resolvedOutOfSlot && <div className="mt-2 rounded-lg border border-violet-200 bg-white/80 p-2 text-xs font-semibold text-violet-900"><span className="font-black">FORA DE VAGA · ADMINISTRATIVO ATUALIZOU</span><p className="mt-1">Você informou <b>{v.resolvedOutOfSlot.originalLocation}</b> · nova vaga <b>{v.resolvedOutOfSlot.newLocation ?? v.location}</b></p>{v.resolvedOutOfSlot.adminNote && <p className="mt-1 break-words font-normal">{v.resolvedOutOfSlot.adminNote}</p>}</div>}
                        {v.status === 'ASSIGNED' && <Button variant="outline" size="lg" className="mt-2 w-full border-orange-500 text-orange-700 hover:bg-orange-50" onClick={() => setOos({ v, note: '', operationId: crypto.randomUUID() })}><MapPinOff className="h-5 w-5" /> INFORMAR FORA DE VAGA</Button>}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              {visibleVehicles.length === 0 && !vehicles.isError && <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-8 text-center text-sm font-medium text-slate-600">{vehicleView === 'completed' ? 'Ainda não há veículos emplacados.' : vehicleView === 'outOfSlot' ? 'Não há veículos fora de vaga aguardando o administrativo.' : 'Nenhum veículo atribuído a você.'}</p>}
            </div>
            {vehicleView === 'distributed' && s.assignments.filter((a: any) => a.status === 'ACTIVE' && a.serviceStarted).map((a: any) => (
              <Button key={a.id} size="sm" variant="success" className="mt-4 h-auto min-h-9 w-full whitespace-normal px-2 py-2 text-xs leading-tight sm:text-sm" onClick={() => requestCloseService(a)}>ENCERRAR LOTE {a.batchNumber} — {CATEGORY_LABEL[a.category as keyof typeof CATEGORY_LABEL]}</Button>
            ))}
          </>
        )}
      </div>

      {/* Resultado da leitura */}
      {result && (
        <div className={cn('fixed inset-0 z-50 flex animate-fade flex-col items-center overflow-y-auto overscroll-contain px-3 py-2 text-center text-white sm:justify-center sm:gap-3 sm:p-6', tone)} role="alertdialog" aria-live="assertive">
          <div className="my-auto flex w-full max-w-md flex-col items-center gap-2 py-1 sm:gap-3">
          {result.ok ? <CheckCircle2 className="h-10 w-10 shrink-0 sm:h-16 sm:w-16" /> : <AlertTriangle className="h-10 w-10 shrink-0 sm:h-16 sm:w-16" />}
          <p className="text-lg font-black leading-tight sm:text-3xl">{result.message}</p>
          {result.vehicle && (
            <div className="w-full rounded-xl bg-white/15 p-3 text-left sm:p-4">
              <p className="text-xs opacity-80 sm:text-sm">VAGA</p><p className="break-all text-2xl font-black sm:text-4xl">{result.vehicle.location}</p>
              <p className="mt-1 text-xs opacity-80 sm:mt-2 sm:text-sm">PLACA ESPERADA</p><p className="break-all text-3xl font-black tracking-wider sm:text-5xl sm:tracking-widest">{result.vehicle.plate}</p>
              <p className="mt-1 break-all font-mono text-xs sm:mt-2 sm:text-sm">{result.vehicle.vin}</p>
              <p className="break-words text-sm font-semibold sm:text-lg">{result.vehicle.model} · {result.vehicle.color}</p>
              <p className="mt-1 break-words text-xs sm:text-sm"><span className="opacity-80">CLIENTE</span> · {result.vehicle.client}</p>
              <p className="break-words text-[10px] uppercase opacity-80 sm:text-xs">{CATEGORY_LABEL[result.vehicle.category as keyof typeof CATEGORY_LABEL]}</p>
            </div>
          )}
          {result.info && <p className="text-sm sm:text-lg">{result.info.completedAt && `Em ${fmtDateTime(result.info.completedAt)}`}{result.info.operatorName && ` por ${result.info.operatorName}`}</p>}
          {result.code === 'CONFIRM_START' && result.vehicle && result.info?.operationId && (
            <Button size="lg" variant="success" className="h-auto min-h-14 w-full whitespace-normal px-3 py-3 text-base font-black leading-tight sm:min-h-16 sm:text-xl" disabled={busy} onClick={() => { const id = result.vehicle!.id; const operationId = result.info!.operationId!; call({ kind: 'start', id, operationId }); }}>{busy ? 'INICIANDO...' : 'OK, INICIAR EMPLACAMENTO'}</Button>
          )}
          {result.code === 'CONFIRM_FINISH' && result.vehicle && (
            <Button size="lg" variant="success" className="h-auto min-h-14 w-full whitespace-normal px-3 py-3 text-base font-black leading-tight sm:min-h-16 sm:text-xl" disabled={busy} onClick={() => { const id = result.vehicle!.id; call({ kind: 'complete', id, operationId: crypto.randomUUID() }); }}>{busy ? 'FINALIZANDO...' : 'FINALIZAR EMPLACAMENTO'}</Button>
          )}
          <Button
            type="button"
            size="lg"
            variant={result.code === 'NOT_ASSIGNED_TO_YOU' ? 'default' : result.code === 'CONFIRM_FINISH' || result.code === 'CONFIRM_START' || result.code === 'STARTED' || result.code === 'FINISHED' || !result.ok ? 'danger' : 'success'}
            className={cn(
              'mt-2 h-auto min-h-14 w-full max-w-md whitespace-normal px-3 py-3 text-sm font-black leading-tight shadow-lg sm:mt-3 sm:min-h-16 sm:px-5 sm:text-xl',
              result.code === 'NOT_ASSIGNED_TO_YOU' ? 'border-2 border-white bg-blue-700 text-white hover:bg-blue-600' : 'border-2 border-white text-white',
            )}
            aria-label={result.code === 'NOT_ASSIGNED_TO_YOU' ? 'Voltar para minhas ordens de serviço' : result.code === 'CONFIRM_FINISH' || result.code === 'CONFIRM_START' ? 'Voltar para a leitura' : 'OK, voltar para a leitura'}
            onClick={dismiss}
          >
            {result.code === 'NOT_ASSIGNED_TO_YOU' ? 'VOLTAR PARA MINHAS OS' : result.code === 'CONFIRM_FINISH' || result.code === 'CONFIRM_START' ? 'VOLTAR' : 'OK — VOLTAR À LEITURA'}
          </Button>
          </div>
        </div>
      )}

      {/* Falha de conexão: nada foi registrado; reenvio seguro com a mesma operationId */}
      {pending && (
        <div className="fixed inset-0 z-50 flex animate-fade flex-col items-center justify-center gap-4 overflow-y-auto bg-slate-800 p-4 text-center text-white sm:p-6" role="alertdialog">
          <AlertTriangle className="h-16 w-16 text-amber-400" />
          <p className="text-xl font-black sm:text-2xl">FALHA DE CONEXÃO. NADA FOI REGISTRADO.</p>
          <p>Verifique o sinal e tente novamente. A leitura será enviada uma única vez.</p>
          <Button size="lg" className="h-16 w-full max-w-sm bg-amber-500 text-xl text-black hover:bg-amber-400" disabled={busy} onClick={() => call(pending)}><RefreshCw className="h-5 w-5" /> TENTAR NOVAMENTE</Button>
          <Button variant="ghost" className="text-white" onClick={() => { setPending(null); focusScan(); }}>Cancelar leitura</Button>
        </div>
      )}

      {oos && (
        <div className="fixed inset-0 z-50 flex animate-fade items-end justify-center bg-slate-950/55 p-3 backdrop-blur-sm sm:items-center" role="dialog">
          <div className="max-h-[90dvh] w-full max-w-md animate-rise space-y-3 overflow-y-auto rounded-2xl border border-white/70 bg-white p-5 shadow-2xl shadow-slate-950/25">
            <h2 className="text-xl font-black text-orange-700">Confirmar veículo fora de vaga</h2>
            <p>Vaga informada na OS: <b className="text-2xl">{oos.v.location}</b></p>
            <p className="font-mono text-sm">{oos.v.vin} · {oos.v.plate}</p>
            <Input placeholder="Observação (opcional)" value={oos.note} onChange={(e) => setOos({ ...oos, note: e.target.value })} maxLength={500} />
            <Button type="button" size="lg" variant="danger" className="w-full text-base sm:text-lg" onClick={reportOos}>FORA DE VAGA</Button>
            <Button type="button" size="lg" className="w-full border-2 border-white bg-brand text-white hover:bg-brand-dark" onClick={() => setOos(null)}>Voltar</Button>
          </div>
        </div>
      )}

      {closeRequest && (
        <div className="fixed inset-0 z-50 flex animate-fade items-center justify-center bg-slate-950/55 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="close-batch-title">
          <div className="max-h-[90dvh] w-full max-w-md animate-rise space-y-3 overflow-y-auto rounded-2xl border border-white/70 bg-white p-5 shadow-2xl shadow-slate-950/25">
            <h2 id="close-batch-title" className="text-xl font-black text-brand">Encerrar lote {closeRequest.assignment.batchNumber}?</h2>
            <p className="text-sm">{formatWorkOrderLabel(closeRequest.assignment.code)} · {CATEGORY_LABEL[closeRequest.assignment.category as keyof typeof CATEGORY_LABEL]}</p>
            {closeRequest.step === 'confirm' && <>
              {closeRequest.assignment.servicePending > 0 ? <>
                <p className="rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-900">Existem {closeRequest.assignment.servicePending} veículo(s) pendente(s). Ao continuar, os veículos ainda não iniciados voltam para a fila da OS.</p>
                <div className="max-h-40 space-y-1 overflow-y-auto rounded border p-2 text-xs">
                  {closeRequest.assignment.servicePendencies.map((p: any) => <p key={p.plate}><b>{p.plate}</b> · {p.location} · {p.status === 'OUT_OF_SLOT' ? 'Aguardando o administrativo' : p.status === 'IN_PROGRESS' ? 'Em andamento' : 'Pendente'}</p>)}
                </div>
              </> : <p className="text-sm">Não há veículos pendentes neste lote. Confirme o encerramento.</p>}
              {closeRequest.assignment.serviceInProgress > 0 && <p className="rounded bg-red-50 p-3 text-sm font-semibold text-red-800">Finalize primeiro o veículo que está em andamento para evitar interromper uma leitura.</p>}
              {closeRequest.error && <p className="rounded bg-red-50 p-2 text-sm text-red-800">{closeRequest.error}</p>}
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button type="button" variant="outline" disabled={closingBusy} onClick={() => setCloseRequest(null)}>Voltar</Button>
                <Button type="button" variant="success" disabled={closingBusy || closeRequest.assignment.serviceInProgress > 0} onClick={() => closeRequest.assignment.servicePending > 0 ? setCloseRequest({ ...closeRequest, step: 'reason', error: undefined }) : closeService()}>
                  {closeRequest.assignment.servicePending > 0 ? 'Sim, continuar' : 'Confirmar encerramento'}
                </Button>
              </div>
            </>}
            {closeRequest.step === 'reason' && <>
              <label className="block text-sm font-semibold" htmlFor="close-reason">Justificativa obrigatória para as pendências</label>
              <textarea id="close-reason" autoFocus required maxLength={1000} value={closeRequest.reason} onChange={(e) => setCloseRequest({ ...closeRequest, reason: e.target.value, error: undefined })} placeholder="Ex.: começou a chover e não foi possível concluir o lote." className="min-h-28 w-full rounded-md border px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-brand" />
              <p className="text-xs text-muted-foreground">O administrativo poderá consultar este motivo no acompanhamento e no relatório.</p>
              {closeRequest.error && <p className="rounded bg-red-50 p-2 text-sm text-red-800">{closeRequest.error}</p>}
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button type="button" variant="outline" disabled={closingBusy} onClick={() => setCloseRequest({ ...closeRequest, step: 'confirm', error: undefined })}>Voltar</Button>
                <Button type="button" variant="danger" disabled={closingBusy || !closeRequest.reason.trim()} onClick={closeService}>{closingBusy ? 'Encerrando…' : 'Finalizar lote e registrar motivo'}</Button>
              </div>
            </>}
          </div>
        </div>
      )}

      {closing && (
        <div className="fixed inset-0 z-50 flex animate-fade items-center justify-center bg-slate-950/55 p-3 backdrop-blur-sm" role="dialog">
          <div className="max-h-[85vh] w-full max-w-md animate-rise space-y-3 overflow-auto rounded-2xl border border-white/70 bg-white p-5 shadow-2xl shadow-slate-950/25">
            <h2 className={cn('text-xl font-black', closing.ok ? 'text-emerald-700' : 'text-red-700')}>{closing.message}</h2>
            {closing.pendencies?.map((p, i) => <div key={i} className="rounded border p-2 text-sm"><b>{p.location}</b> · {p.plate} · <span className="font-mono text-xs">{p.vin}</span><br />{p.reason}</div>)}
            <Button size="lg" className="w-full" onClick={() => setClosing(null)}>OK</Button>
          </div>
        </div>
      )}
    </div>
  );
}
