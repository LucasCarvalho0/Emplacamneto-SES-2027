'use client';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, X } from 'lucide-react';
import { z } from 'zod';
import { createUserSchema, resetPasswordSchema, updateUserSchema, type CreateUserInput } from '@sese/shared';
import { api } from '@/lib/api';
import { fmtDateTime } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { FieldError, Input, Label } from '@/components/ui/input';
import { Table, Td, Th } from '@/components/ui/table';
import { ErrorNote, PageTitle } from '@/components/page-title';

const resetFormSchema = resetPasswordSchema.extend({ confirmation: z.string().min(1, 'Confirme a nova senha') })
  .refine((v) => v.password === v.confirmation, { path: ['confirmation'], message: 'As senhas não conferem' });
type UpdateUserInput = z.infer<typeof updateUserSchema>;
type ResetFormInput = z.infer<typeof resetFormSchema>;

export default function OperatorsPage() {
  const qc = useQueryClient();
  const users = useQuery({ queryKey: ['users'], queryFn: () => api<any[]>('/users') });
  const { register, handleSubmit, reset, watch, formState: { errors } } = useForm<CreateUserInput>({ resolver: zodResolver(createUserSchema), defaultValues: { role: 'OPERATOR' } });
  const editForm = useForm<UpdateUserInput>({ resolver: zodResolver(updateUserSchema) });
  const resetForm = useForm<ResetFormInput>({ resolver: zodResolver(resetFormSchema) });
  const role = watch('role');
  const [editing, setEditing] = useState<any>(null);
  const [resetting, setResetting] = useState<any>(null);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [showResetConfirmation, setShowResetConfirmation] = useState(false);
  const create = useMutation({ mutationFn: (v: CreateUserInput) => api('/users', { method: 'POST', json: v }), onSuccess: () => { reset({ role: 'OPERATOR' } as any); qc.invalidateQueries({ queryKey: ['users'] }); } });
  const toggle = useMutation({ mutationFn: (u: any) => api(`/users/${u.id}`, { method: 'PATCH', json: { active: !u.active } }), onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }) });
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
    editForm.reset({ name: u.name, ...(u.role === 'OPERATOR' ? { registrationNumber: u.registrationNumber ?? '' } : { email: u.email ?? '' }) });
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
      <div className="grid gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader>Novo cadastro</CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={handleSubmit((v) => create.mutate(v))} noValidate>
              <div><Label>Perfil</Label><select className="h-10 w-full rounded-md border px-3 text-sm" {...register('role')}><option value="OPERATOR">Operador (login por matrícula)</option><option value="ADMIN">Administrativo (login por e-mail)</option></select></div>
              <div><Label>Nome completo</Label><Input {...register('name')} /><FieldError msg={errors.name?.message} /></div>
              {role === 'OPERATOR' ? <div><Label>Matrícula</Label><Input {...register('registrationNumber')} /><FieldError msg={errors.registrationNumber?.message} /></div>
                : <div><Label>E-mail</Label><Input type="email" {...register('email')} /><FieldError msg={errors.email?.message} /></div>}
              <div>
                <Label htmlFor="initial-password">Senha inicial</Label>
                <div className="relative">
                  <Input id="initial-password" type={showInitialPassword ? 'text' : 'password'} autoComplete="new-password" className="pr-11" {...register('password')} />
                  <button
                    type="button"
                    onClick={() => setShowInitialPassword((visible) => !visible)}
                    aria-label={showInitialPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    aria-pressed={showInitialPassword}
                    aria-controls="initial-password"
                    className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
                  >
                    {showInitialPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
                <FieldError msg={errors.password?.message} />
              </div>
              <Button type="submit" disabled={create.isPending}>Cadastrar</Button>
              <ErrorNote error={create.error} />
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
                <p className="mt-1 text-xs text-muted-foreground">&Uacute;ltimo acesso: {fmtDateTime(u.lastLoginAt)}</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button size="sm" variant="outline" className="w-full px-2 text-xs" onClick={() => openEdit(u)}>Editar</Button>
                  <Button size="sm" variant="outline" className="w-full px-2 text-xs" onClick={() => toggle.mutate(u)}>{u.active ? 'Desativar' : 'Reativar'}</Button>
                  <Button size="sm" variant="outline" className="w-full px-2 text-xs" onClick={() => openReset(u)}>Redefinir senha</Button>
                  {u.role === 'OPERATOR' && <Button size="sm" variant="ghost" className="w-full px-2 text-xs" onClick={() => showHist.mutate(u)}>Hist&oacute;rico</Button>}
                </div>
              </article>
            ))}
            {users.data?.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Nenhum usu&aacute;rio cadastrado.</p>}
          </div>
          <div className="hidden md:block">
            <Table><thead><tr><Th>Nome</Th><Th>Perfil</Th><Th>Matrícula / e-mail</Th><Th>&Uacute;ltimo acesso</Th><Th>Situação</Th><Th /></tr></thead>
              <tbody>{(users.data ?? []).map((u) => (
                <tr key={u.id}><Td>{u.name}</Td><Td>{u.role === 'ADMIN' ? 'Administrativo' : 'Operador'}</Td><Td>{u.registrationNumber ?? u.email}</Td><Td>{fmtDateTime(u.lastLoginAt)}</Td><Td>{u.active ? 'Ativo' : 'Inativo'}</Td>
                  <Td><div className="flex flex-wrap gap-1"><Button size="sm" variant="outline" onClick={() => openEdit(u)}>Editar</Button><Button size="sm" variant="outline" onClick={() => toggle.mutate(u)}>{u.active ? 'Desativar' : 'Reativar'}</Button><Button size="sm" variant="outline" onClick={() => openReset(u)}>Redefinir senha</Button>{u.role === 'OPERATOR' && <Button size="sm" variant="ghost" onClick={() => showHist.mutate(u)}>Hist&oacute;rico</Button>}</div></Td></tr>
              ))}</tbody></Table>
          </div>
          <ErrorNote error={toggle.error ?? showHist.error} />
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
                ? <div><Label htmlFor="edit-user-registration">Matrícula</Label><Input id="edit-user-registration" {...editForm.register('registrationNumber')} /><FieldError msg={editForm.formState.errors.registrationNumber?.message} /></div>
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
        <Card className="mt-4 min-w-0 overflow-hidden">
          <CardHeader className="flex items-start justify-between gap-3"><span className="min-w-0 break-words">Hist&oacute;rico &mdash; {hist.u.name}</span><button className="shrink-0 text-sm" onClick={() => setHist(null)}>Fechar</button></CardHeader>
          <div className="space-y-3 p-3 md:hidden">
            {hist.h.services.map((s: any) => (
              <article key={s.id} className="min-w-0 rounded-lg border border-border p-3 text-sm">
                <p><span className="text-xs text-muted-foreground">OS</span><br /><b>{s.workOrderVehicle.workOrder.code}</b></p>
                <p className="mt-2 break-all font-mono text-xs">{s.workOrderVehicle.vehicle.vin}</p>
                <p className="mt-1">Placa: <b>{s.workOrderVehicle.plate}</b></p>
                <p className="mt-2 text-xs text-muted-foreground">In&iacute;cio: {fmtDateTime(s.startedAt)}</p>
                <p className="text-xs text-muted-foreground">Conclus&atilde;o: {fmtDateTime(s.completedAt)}</p>
              </article>
            ))}
            {hist.h.services.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Nenhum servi&ccedil;o no hist&oacute;rico.</p>}
          </div>
          <div className="hidden md:block">
            <Table><thead><tr><Th>OS</Th><Th>Chassi</Th><Th>Placa</Th><Th>In&iacute;cio</Th><Th>Conclus&atilde;o</Th></tr></thead>
              <tbody>{hist.h.services.map((s: any) => <tr key={s.id}><Td>{s.workOrderVehicle.workOrder.code}</Td><Td className="break-all font-mono text-xs">{s.workOrderVehicle.vehicle.vin}</Td><Td>{s.workOrderVehicle.plate}</Td><Td>{fmtDateTime(s.startedAt)}</Td><Td>{fmtDateTime(s.completedAt)}</Td></tr>)}</tbody></Table>
          </div>
        </Card>
      )}
    </>
  );
}
