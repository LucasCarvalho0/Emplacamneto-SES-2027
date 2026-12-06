'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema } from '@sese/shared';
import type { z } from 'zod';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { PlateBanner } from '@/components/plate-banner';
import { PwaInstallButton } from '@/components/pwa-install-button';
import { Button } from '@/components/ui/button';
import { FieldError, Input, Label } from '@/components/ui/input';
import { api } from '@/lib/api';

type Form = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (v: Form) => {
    setError(null);
    try {
      const r = await api<{ redirectTo: string }>('/auth/login', { method: 'POST', json: v });
      router.replace(r.redirectTo); // destino definido pelo SERVIDOR conforme o tipo de credencial
    } catch (e: any) { setError(e.message); }
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_20%_0%,#dbeafe_0%,transparent_42%),linear-gradient(145deg,#f8fbff_0%,#edf3fc_55%,#f8fafc_100%)] p-4 sm:p-6">
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-blue-200/30 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-sky-200/30 blur-3xl" />
      <div className="relative w-full max-w-lg animate-rise space-y-6">
        <PlateBanner />
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 rounded-2xl border border-white/80 bg-white/90 p-6 shadow-xl shadow-blue-950/[0.08] backdrop-blur-sm sm:p-8" noValidate>
          <div>
            <Label htmlFor="identifier">E-mail ou matrícula</Label>
            <Input id="identifier" autoComplete="username" autoCapitalize="none" placeholder="admin@empresa.com ou 12345" {...register('identifier')} />
            <FieldError msg={errors.identifier?.message} />
          </div>
          <div>
            <Label htmlFor="password">Senha</Label>
            <div className="relative">
              <Input id="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" className="pr-11" {...register('password')} />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                aria-pressed={showPassword}
                aria-controls="password"
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
              >
                {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
              </button>
            </div>
            <FieldError msg={errors.password?.message} />
          </div>
          {error && <p role="alert" className="rounded-md bg-red-50 p-2 text-sm font-medium text-red-700">{error}</p>}
          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}><LogIn className="h-5 w-5" /> {isSubmitting ? 'Entrando…' : 'Entrar'}</Button>
          <div className="flex justify-center border-t border-border pt-4">
            <PwaInstallButton />
          </div>
          <p className="text-center text-xs text-muted-foreground">Administrativo entra com e-mail. Operador entra com matrícula.</p>
        </form>
      </div>
    </main>
  );
}
