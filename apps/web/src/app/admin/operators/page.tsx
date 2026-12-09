'use client';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BriefcaseBusiness, Eye, EyeOff, History, IdCard, KeyRound, ShieldCheck, Trash2, UserPlus, Users, X } from 'lucide-react';
import { z } from 'zod';
import { createUserSchema, resetPasswordSchema, updateUserSchema, type CreateUserInput } from '@sese/shared';
import { api } from '@/lib/api';
import { fmtDateTime, formatWorkOrderLabel } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { FieldError, Input, Label } from '@/components/ui/input';
import { Table, Td, Th } from '@/components/ui/table';
import { ErrorNote, PageTitle } from '@/components/page-title';

const resetFormSchema = resetPasswordSchema.extend({ confirmation: z.string().min(1, 'Confirme a nova senha') })
  .refine((v) => v.password === v.confirmation, { path: ['confirmation'], message: 'As senhas não conferem' });
type UpdateUserInput = z.infer<typeof updateUserSchema>;
type ResetFormInput = z.infer<typeof resetFormSchema>;
const shiftLabel = (shift?: string | null) => shift === 'FIRST' ? '1º turno' : shift === 'SECOND' ? '2º turno' : '—';

export default function OperatorsPage() {
  const qc = useQueryClient();
  const users = useQuery({ queryKey: ['users'], queryFn: () => api<any[]>('/users') });
  const { register, handleSubmit, reset, watch, formState: { errors } } = useForm<CreateUserInput>({ resolver: zodResolver(createUserSchema), defaultValues: { role: 'OPERATOR', shift: 'FIRST' } });
  const editForm = useForm<UpdateUserInput>({ resolver: zodResolver(updateUserSchema) });
  const resetForm = useForm<ResetFormInput>({ resolver: zodResolver(resetFormSchema) });
  const role = watch('role');
  const [editing, setEditing] = useState<any>(null);
  const [deleting, setDeleting] = useState<any>(null);
  const [resetting, setResetting] = useState<any>(null);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [showResetConfirmation, setShowResetConfirmation] = useState(false);
  const create = useMutation({ mutationFn: (v: CreateUserInput) => api('/users', { method: 'POST', json: v }), onSuccess: () => { reset({ role: 'OPERATOR', shift: 'FIRST' }); qc.invalidateQueries({ queryKey: ['users'] }); } });
  const toggle = useMutation({ mutationFn: (u: any) => api(`/users/${u.id}`, { method: 'PATCH', json: { active: !u.active } }), onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }) });
  const deleteUser = useMutation({ mutationFn: (u: any) => api(`/users/${u.id}`, { method: 'DELETE' }), onSuccess: () => { setDeleting(null); setHist(null); qc.invalidateQueries({ queryKey: ['users'] }); } });
  const edit = useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateUserInput }) => api(`/users/${id}`, { method: 'PATCH', json: data }),
    onSuccess: () => { setEditing(null); qc.invalidateQueries({ queryKey: ['users'] }); },
  });
  const [hist, setHist] = useState<any>(null);
  const [showInitialPassword, setShowInitialPassword] = useState(false);
  const reopen = useMutation({
    mutationFn: ({ id, password }: { id: string; password: string }) => api(`/users/${id}/reset-password`, { method: 'POST', json: { password } }),
    onSuccess: () => { setPasswordSaved(true); resetForm.reset(); qc.invalidateQueries({ queryKey: ['users'] }); },
  });
  const showHist = useMutation({ mutationFn: (u: any) => api<any>(`/users/${u.id}/history`).then((h) => ({ u, h })), onSuccess: setHist });

  const openEdit = (u: any) => {
    setEditing(u);
    editForm.reset({ name: u.name, ...(u.role === 'OPERATOR' ? { registrationNumber: u.registrationNumber ?? '', shift: u.shift ?? 'FIRST' } : { email: u.email ?? '' }) });
  };
  const openReset = (u: any) => {
    setResetting(u);
    setPasswordSaved(false);
    setShowResetPassword(false);
    setShowResetConfirmation(false);
    resetForm.reset({ password: '', confirmation: '' });
  };
  const closeReset = () => { setResetting(null); setPasswordSaved(false); resetForm.reset(); };

  return (
    <>
      <PageTitle title="Usuários e acessos" subtitle="Administradores podem cadastrar outros administradores e operadores. Desativar bloqueia o acesso, mas preserva todo o histórico." />
      <div className="grid gap-5 xl:grid-cols-3">
        <Card className="min-w-0 overflow-hidden border-0 shadow-lg ring-1 ring-slate-200 xl:col-span-1">
          <div className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-blue-950 to-brand px-5 py-6 text-white sm:px-6">
            <div className="absolute -right-10 -top-12 h-40 w-40 rounded-full border-[24px] border-white/5" />
            <div className="absolute -bottom-16 right-16 h-36 w-36 rounded-full bg-cyan-400/10 blur-2xl" />
            <div className="relative flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 shadow-inner"><UserPlus className="h-6 w-6 text-cyan-200" /></div>
              <div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-200">Gestão de acessos</p><h2 className="mt-1 text-2xl font-black tracking-tight">Novo cadastro</h2><p className="mt-1 max-w-sm text-sm leading-relaxed text-blue-100/80">Crie um acesso seguro para integrar um novo colaborador à operação.</p></div>
            </div>
            <div className="relative mt-5 flex flex-wrap gap-2 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5"><ShieldCheck className="h-3.5 w-3.5 text-emerald-300" /> Acesso individual</span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5"><KeyRound className="h-3.5 w-3.5 text-cyan-200" /> Senha inicial</span>
            </div>
          </div>
          <CardContent className="p-5 sm:p-6">
            <form className="space-y-5" onSubmit={handleSubmit((v) => create.mutate(v))} noValidate>
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-800"><BriefcaseBusiness className="h-4 w-4 text-brand" /> Perfil de acesso</div>
                <select aria-label="Perfil de acesso" className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-800 shadow-sm outline-none transition focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15" {...register('role')}>
                  <option value="OPERATOR">Operador · acesso por matrícula</option><option value="ADMIN">Administrativo · acesso por e-mail</option>
                </select>
                <p className="text-xs leading-relaxed text-muted-foreground">{role === 'OPERATOR' ? 'O operador usará sua matrícula para entrar e registrar os emplacamentos.' : 'O administrativo usará seu e-mail para acessar o painel de gestão.'}</p>
                {role === 'OPERATOR' && <div><Label htmlFor="new-user-shift">Turno</Label><select id="new-user-shift" className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-800 outline-none focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15" {...register('shift')}><option value="FIRST">1º turno</option><option value="SECOND">2º turno</option></select><FieldError msg={errors.shift?.message} /></div>}
              </div>
              <div className="h-px bg-slate-100" />
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-800"><Users className="h-4 w-4 text-brand" /> Dados do colaborador</div>
                <div><Label htmlFor="new-user-name">Nome completo</Label><Input id="new-user-name" autoComplete="name" className="h-11 rounded-xl" placeholder="Ex.: Ana Souza" {...register('name')} /><FieldError msg={errors.name?.message} /></div>
                {role === 'OPERATOR'
                  ? <div><Label htmlFor="new-user-registration">Matrícula</Label><div className="relative"><IdCard className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" /><Input id="new-user-registration" className="h-11 rounded-xl pl-10" placeholder="Informe a matrícula" {...register('registrationNumber')} /></div><FieldError msg={errors.registrationNumber?.message} /></div>
                  : <div><Label htmlFor="new-user-email">E-mail corporativo</Label><Input id="new-user-email" type="email" autoComplete="email" className="h-11 rounded-xl" placeholder="nome@empresa.com.br" {...register('email')} /><FieldError msg={errors.email?.message} /></div>}
                <div>
                  <Label htmlFor="initial-password">Senha inicial</Label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <Input id="initial-password" type={showInitialPassword ? 'text' : 'password'} autoComplete="new-password" className="h-11 rounded-xl pl-10 pr-11" placeholder="Crie uma senha segura" {...register('password')} />
                    <button type="button" onClick={() => setShowInitialPassword((visible) => !visible)} aria-label={showInitialPassword ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={showInitialPassword} aria-controls="initial-password" className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand">
                      {showInitialPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                    </button>
                  </div>
                  <p className="mt-1.5 text-[11px] text-muted-foreground">Mínimo de 8 caracteres. O colaborador poderá usar esta senha no primeiro acesso.</p>
                  <FieldError msg={errors.password?.message} />
                </div>
              </div>
              <ErrorNote error={create.error} />
              {create.isSuccess && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">Acesso cadastrado com sucesso. Já está disponível na lista de usuários.</p>}
              <Button type="submit" disabled={create.isPending} className="h-12 w-full rounded-xl text-base shadow-md shadow-brand/20"><UserPlus className="h-4 w-4" />{create.isPending ? 'Criando acesso...' : 'Cadastrar colaborador'}</Button>
            </form>
          </CardContent>
        </Card>
        <Card className="min-w-0 overflow-hidden xl:col-span-2">
          <CardHeader>Cadastros</CardHeader>
          <div className="space-y-3 p-3 md:hidden">
            {(users.data ?? []).map((u) => (
              <article key={u.id} className="min-w-0 rounded-lg border border-border p-3">
                <div className="flex min-w-0 items-start justify-between gap-2">
                  <h3 className="min-w-0 break-words font-semibold">{u.name}</h3>
                  <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${u.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{u.active ? 'Ativo' : 'Inativo'}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{u.role === 'ADMIN' ? 'Administrativo' : 'Operador'} &middot; {u.registrationNumber ? 'Matrícula' : 'E-mail'}</p>
                <p className="break-all text-sm">{u.registrationNumber ?? u.email}</p>
                {u.role === 'OPERATOR' && <p className="mt-1 text-xs font-semibold text-brand">{shiftLabel(u.shift)}</p>}
                <p className="mt-1 text-xs text-muted-foreground">&Uacute;ltimo acesso: {fmtDateTime(u.lastLoginAt)}</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button size="sm" variant="outline" className="w-full px-2 text-xs" onClick={() => openEdit(u)}>Editar</Button>
                  <Button size="sm" variant="outline" className="w-full px-2 text-xs" onClick={() => toggle.mutate(u)}>{u.active ? 'Desativar' : 'Reativar'}</Button>
                  <Button size="sm" variant="outline" className="w-full px-2 text-xs" onClick={() => openReset(u)}>Redefinir senha</Button>
                  <Button size="sm" variant="outline" className="w-full border-red-200 px-2 text-xs text-red-700 hover:bg-red-50" onClick={() => { deleteUser.reset(); setDeleting(u); }}><Trash2 className="h-3.5 w-3.5" />Excluir</Button>
                  {u.role === 'OPERATOR' && <Button type="button" size="sm" variant="outline" className="w-full border-brand/30 px-2 text-xs text-brand hover:bg-blue-50" disabled={showHist.isPending} onClick={() => showHist.mutate(u)}><History className="h-3.5 w-3.5" />{showHist.isPending ? 'Carregando...' : 'Ver histórico'}</Button>}
                </div>
              </article>
            ))}
            {users.data?.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Nenhum usu&aacute;rio cadastrado.</p>}
          </div>
          <div className="hidden md:block">
            <Table><thead><tr><Th>Nome</Th><Th>Perfil</Th><Th>Matrícula / e-mail</Th><Th>Turno</Th><Th>&Uacute;ltimo acesso</Th><Th>Situação</Th><Th>Ações</Th></tr></thead>
              <tbody>{(users.data ?? []).map((u) => (
                <tr key={u.id}><Td>{u.name}</Td><Td>{u.role === 'ADMIN' ? 'Administrativo' : 'Operador'}</Td><Td>{u.registrationNumber ?? u.email}</Td><Td>{u.role === 'OPERATOR' ? shiftLabel(u.shift) : '—'}</Td><Td>{fmtDateTime(u.lastLoginAt)}</Td><Td>{u.active ? 'Ativo' : 'Inativo'}</Td>
                  <Td><div className="flex flex-wrap gap-1"><Button size="sm" variant="outline" onClick={() => openEdit(u)}>Editar</Button><Button size="sm" variant="outline" onClick={() => toggle.mutate(u)}>{u.active ? 'Desativar' : 'Reativar'}</Button><Button size="sm" variant="outline" onClick={() => openReset(u)}>Redefinir senha</Button><Button size="sm" variant="outline" className="border-red-200 text-red-700 hover:bg-red-50" onClick={() => { deleteUser.reset(); setDeleting(u); }}><Trash2 className="h-3.5 w-3.5" />Excluir</Button>{u.role === 'OPERATOR' && <Button type="button" size="sm" variant="outline" className="border-brand/30 text-brand hover:bg-blue-50" disabled={showHist.isPending} onClick={() => showHist.mutate(u)}><History className="h-3.5 w-3.5" />{showHist.isPending ? 'Carregando...' : 'Ver histórico'}</Button>}</div></Td></tr>
              ))}</tbody></Table>
          </div>
          <ErrorNote error={toggle.error ?? showHist.error ?? deleteUser.error} />
        </Card>
      </div>
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-3 sm:p-6">
          <section role="dialog" aria-modal="true" aria-labelledby="edit-user-title" className="w-full max-w-lg rounded-xl bg-white p-5 shadow-xl sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div><h2 id="edit-user-title" className="text-xl font-bold text-brand">Editar usuário</h2><p className="text-sm text-muted-foreground">Atualize os dados de {editing.name}.</p></div>
              <Button type="button" variant="ghost" size="icon" aria-label="Fechar edição" onClick={() => setEditing(null)}><X className="h-5 w-5" /></Button>
            </div>
            <form className="space-y-4" onSubmit={editForm.handleSubmit((data) => edit.mutate({ id: editing.id, data }))} noValidate>
              <div><Label htmlFor="edit-user-name">Nome completo</Label><Input id="edit-user-name" autoFocus {...editForm.register('name')} /><FieldError msg={editForm.formState.errors.name?.message} /></div>
              {editing.role === 'OPERATOR'
                ? <><div><Label htmlFor="edit-user-registration">Matrícula</Label><Input id="edit-user-registration" {...editForm.register('registrationNumber')} /><FieldError msg={editForm.formState.errors.registrationNumber?.message} /></div><div><Label htmlFor="edit-user-shift">Turno</Label><select id="edit-user-shift" className="h-10 w-full rounded-md border px-3 text-sm" {...editForm.register('shift')}><option value="FIRST">1º turno</option><option value="SECOND">2º turno</option></select><FieldError msg={editForm.formState.errors.shift?.message} /></div></>
                : <div><Label htmlFor="edit-user-email">E-mail</Label><Input id="edit-user-email" type="email" autoComplete="email" {...editForm.register('email')} /><FieldError msg={editForm.formState.errors.email?.message} /></div>}
              <ErrorNote error={edit.error} />
              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancelar</Button>
                <Button type="submit" disabled={edit.isPending}>{edit.isPending ? 'Salvando…' : 'Salvar alterações'}</Button>
              </div>
            </form>
          </section>
        </div>
      )}
      {resetting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-3 sm:p-6">
          <section role="dialog" aria-modal="true" aria-labelledby="reset-password-title" className="w-full max-w-lg rounded-xl bg-white p-5 shadow-xl sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div><h2 id="reset-password-title" className="text-xl font-bold text-brand">Redefinir senha</h2><p className="text-sm text-muted-foreground">Defina uma nova senha para {resetting.name}.</p></div>
              <Button type="button" variant="ghost" size="icon" aria-label="Fechar redefinição de senha" onClick={closeReset}><X className="h-5 w-5" /></Button>
            </div>
            {passwordSaved ? (
              <div className="space-y-4">
                <p role="status" className="rounded-md bg-emerald-50 p-3 text-sm font-medium text-emerald-800">Senha redefinida. {resetting.name} já pode entrar com a nova senha.</p>
                <Button type="button" className="w-full sm:w-auto" onClick={closeReset}>Concluir</Button>
              </div>
            ) : (
              <form className="space-y-4" onSubmit={resetForm.handleSubmit(({ password }) => reopen.mutate({ id: resetting.id, password }))} noValidate>
                <div>
                  <Label htmlFor="reset-user-password">Nova senha</Label>
                  <div className="relative">
                    <Input id="reset-user-password" type={showResetPassword ? 'text' : 'password'} autoComplete="new-password" className="pr-11" {...resetForm.register('password')} />
                    <button type="button" onClick={() => setShowResetPassword((visible) => !visible)} aria-label={showResetPassword ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={showResetPassword} aria-controls="reset-user-password" className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand">
                      {showResetPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                    </button>
                  </div>
                  <FieldError msg={resetForm.formState.errors.password?.message} />
                </div>
                <div>
                  <Label htmlFor="reset-user-confirmation">Confirmar nova senha</Label>
                  <div className="relative">
                    <Input id="reset-user-confirmation" type={showResetConfirmation ? 'text' : 'password'} autoComplete="new-password" className="pr-11" {...resetForm.register('confirmation')} />
                    <button type="button" onClick={() => setShowResetConfirmation((visible) => !visible)} aria-label={showResetConfirmation ? 'Ocultar confirmação' : 'Mostrar confirmação'} aria-pressed={showResetConfirmation} aria-controls="reset-user-confirmation" className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand">
                      {showResetConfirmation ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                    </button>
                  </div>
                  <FieldError msg={resetForm.formState.errors.confirmation?.message} />
                </div>
                <p className="text-xs text-muted-foreground">A senha deve ter pelo menos 8 caracteres. A nova senha será usada no próximo acesso.</p>
                <ErrorNote error={reopen.error} />
                <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                  <Button type="button" variant="outline" onClick={closeReset}>Cancelar</Button>
                  <Button type="submit" disabled={reopen.isPending}>{reopen.isPending ? 'Salvando senha…' : 'Salvar nova senha'}</Button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
      {hist && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm sm:p-6" role="dialog" aria-modal="true" aria-labelledby="operator-history-title">
          <section className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-6xl min-h-0 flex-col overflow-hidden rounded-2xl bg-slate-50 shadow-2xl ring-1 ring-white/20">
            <header className="relative shrink-0 overflow-hidden bg-gradient-to-r from-slate-950 via-blue-950 to-brand px-4 py-5 text-white sm:px-7 sm:py-6">
              <div aria-hidden="true" className="pointer-events-none absolute -right-4 -top-16 z-0 h-48 w-48 rounded-full border-[26px] border-white/5" />
              <div className="relative z-10 flex items-start justify-between gap-3 sm:gap-4">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10"><History className="h-5 w-5 text-cyan-200" /></div>
                  <div className="min-w-0 flex-1 pb-1"><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-cyan-200 sm:tracking-[0.2em]">Registro do colaborador</p><h2 id="operator-history-title" className="mt-1 text-lg font-black leading-tight sm:text-2xl">Hist&oacute;rico</h2><p className="mt-2 break-words text-2xl font-black leading-[1.15] sm:mt-1 sm:text-3xl">{hist.u.name}</p><p className="mt-2 break-words text-xs leading-relaxed text-blue-100/80 sm:text-sm">Matr&iacute;cula {hist.u.registrationNumber ?? 'n\u00e3o informada'} &middot; atividades e encerramentos registrados</p></div>
                </div>
                <Button type="button" variant="outline" size="icon" aria-label="Fechar histórico" className="shrink-0 border-white/30 bg-white/10 text-white hover:bg-white/20" onClick={() => setHist(null)}><X className="h-5 w-5" /></Button>
              </div>
            </header>
            <div className="grid shrink-0 grid-cols-2 gap-3 border-b border-slate-200 bg-white p-4 sm:grid-cols-4 sm:px-7">
              <div className="rounded-xl bg-blue-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-blue-700">Veículos atendidos</p><p className="mt-1 text-2xl font-black text-slate-900">{hist.h.services.length}</p></div>
              <div className="rounded-xl bg-emerald-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">Concluídos</p><p className="mt-1 text-2xl font-black text-slate-900">{hist.h.services.filter((s: any) => s.completedAt).length}</p></div>
              <div className="rounded-xl bg-violet-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-violet-700">Lotes encerrados</p><p className="mt-1 text-2xl font-black text-slate-900">{hist.h.closures.length}</p></div>
              <div className="rounded-xl bg-amber-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-amber-700">Pendentes no histórico</p><p className="mt-1 text-2xl font-black text-slate-900">{hist.h.services.filter((s: any) => !s.completedAt).length}</p></div>
            </div>
            <div className="min-h-0 space-y-5 overflow-y-auto p-4 sm:p-7">
              <section>
                <div className="mb-3 flex items-center justify-between gap-3"><div><h3 className="font-bold text-slate-900">Emplacamentos</h3><p className="text-xs text-muted-foreground">Registros mais recentes primeiro</p></div><span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800">{hist.h.services.length} registros</span></div>
                {hist.h.services.length ? <div className="space-y-2">
                  {hist.h.services.map((s: any) => (
                    <article key={s.id} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:grid-cols-[1fr_auto] sm:items-center sm:p-4">
                      <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-bold text-slate-700">{formatWorkOrderLabel(s.workOrderVehicle.workOrder.code)}</span><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${s.completedAt ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{s.completedAt ? 'Concluído' : 'Em andamento'}</span></div><p className="mt-2 break-all font-mono text-xs text-slate-600">{s.workOrderVehicle.vehicle.vin}</p><p className="mt-1 text-sm font-bold text-slate-900">Placa {s.workOrderVehicle.plate}</p></div>
                      <div className="grid grid-cols-2 gap-3 text-xs sm:min-w-48 sm:grid-cols-1 sm:text-right"><p><span className="block text-slate-400">Início</span><b>{fmtDateTime(s.startedAt)}</b></p><p><span className="block text-slate-400">Conclusão</span><b>{fmtDateTime(s.completedAt)}</b></p></div>
                    </article>
                  ))}
                </div> : <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-muted-foreground">Nenhum emplacamento registrado para este funcionário.</p>}
              </section>
              <section>
                <div className="mb-3 flex items-center justify-between gap-3"><div><h3 className="font-bold text-slate-900">Encerramentos de lote</h3><p className="text-xs text-muted-foreground">Resumo dos lotes finalizados pelo operador</p></div><span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-bold text-violet-800">{hist.h.closures.length} registros</span></div>
                {hist.h.closures.length ? <div className="space-y-2">
                  {hist.h.closures.map((c: any) => (
                    <article key={c.id} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex flex-wrap items-center gap-2"><span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-bold text-slate-700">{formatWorkOrderLabel(c.workOrder.code)}</span><span className="rounded-md bg-violet-50 px-2 py-1 text-xs font-bold text-violet-800">{c.category}</span></div><span className="text-xs font-semibold text-slate-500">{fmtDateTime(c.closedAt)}</span></div><p className="mt-3 text-sm font-semibold text-slate-800">{c.totalCompleted} de {c.totalAssigned} veículos concluídos</p>{c.closeReason && <p className="mt-2 rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-950"><b>Justificativa:</b> {c.closeReason}</p>}</article>
                  ))}
                </div> : <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-muted-foreground">Nenhum lote encerrado registrado.</p>}
              </section>
            </div>
            <footer className="flex shrink-0 justify-end border-t border-slate-200 bg-white p-3 sm:px-7"><Button type="button" onClick={() => setHist(null)}>Fechar histórico</Button></footer>
          </section>
        </div>
      )}
      {deleting && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-950/70 p-3 backdrop-blur-sm sm:p-6" role="dialog" aria-modal="true" aria-labelledby="delete-user-title">
          <section className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
            <div><p className="text-xs font-bold uppercase tracking-wide text-red-700">Exclusão permanente</p><h2 id="delete-user-title" className="mt-1 text-xl font-black text-slate-900 sm:text-2xl">Tem certeza que deseja excluir este {deleting.role === 'OPERATOR' ? 'operador' : 'administrativo'}?</h2></div>
            <p className="break-words text-sm leading-relaxed text-slate-700"><b>{deleting.name}</b> perderá o acesso e o cadastro será removido. Os registros operacionais serão mantidos sem vínculo com a conta. Veículos sem emplacamento iniciado voltarão para a fila; ocorrências fora de vaga aguardam o administrativo.</p>
            {deleting.role === 'OPERATOR' && <p className="rounded-lg bg-amber-50 p-3 text-xs font-medium text-amber-900">Finalize ou resolva primeiro qualquer emplacamento que esteja em andamento para este operador.</p>}
            <ErrorNote error={deleteUser.error} />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" className="w-full sm:w-auto" disabled={deleteUser.isPending} onClick={() => setDeleting(null)}>Cancelar</Button>
              <Button type="button" variant="danger" className="w-full sm:w-auto" disabled={deleteUser.isPending} onClick={() => deleteUser.mutate(deleting)}><Trash2 className="h-4 w-4" />{deleteUser.isPending ? 'Excluindo...' : 'Sim, excluir permanentemente'}</Button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
