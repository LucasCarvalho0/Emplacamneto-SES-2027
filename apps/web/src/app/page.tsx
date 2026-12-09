'use client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema } from '@sese/shared';
import type { z } from 'zod';
import { Check, Eye, EyeOff, LogIn } from 'lucide-react';
import { PlateBanner } from '@/components/plate-banner';
import { PwaInstallButton } from '@/components/pwa-install-button';
import { Button } from '@/components/ui/button';
import { FieldError, Input, Label } from '@/components/ui/input';
import { api } from '@/lib/api';

type Form = z.infer<typeof loginSchema>;
type AuthAnimationState = 'idle' | 'error' | 'success';
type PasswordParticle = { id: number; character: string; delay: string; x: string; y: string; rotate: string };

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [authState, setAuthState] = useState<AuthAnimationState>('idle');
  const [particles, setParticles] = useState<PasswordParticle[]>([]);
  const [showApproval, setShowApproval] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(loginSchema) });
  const password = watch('password', '');

  useEffect(() => () => {
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
  }, []);

  const onSubmit = async (v: Form) => {
    setError(null);
    setAuthState('idle');
    setParticles([]);
    setShowApproval(false);
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    try {
      const r = await api<{ redirectTo: string }>('/auth/login', { method: 'POST', json: v });
      setAuthState('success');
      setParticles(Array.from(password, (character, id) => ({
        id,
        character: showPassword ? character : '•',
        x: `${70 + Math.round(Math.random() * 70)}px`,
        y: `${-Math.round(Math.random() * 18)}px`,
        rotate: `${Math.round(Math.random() * 50 - 25)}deg`,
        delay: `${Math.min(id * 24, 300)}ms`,
      })));
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      await new Promise((resolve) => window.setTimeout(resolve, reducedMotion ? 140 : 800));
      setParticles([]);
      setShowApproval(true);
      await new Promise((resolve) => window.setTimeout(resolve, reducedMotion ? 80 : 500));
      setIsLeaving(true);
      await new Promise((resolve) => window.setTimeout(resolve, reducedMotion ? 80 : 220));
      router.replace(r.redirectTo); // destino definido pelo SERVIDOR conforme o tipo de credencial
    } catch (e: any) {
      setError(e.message);
      setAuthState('error');
      setParticles(Array.from(password, (character, id) => ({
        id,
        character: showPassword ? character : '•',
        x: `${Math.round(Math.random() * 420 - 210)}px`,
        y: `${420 + Math.round(Math.random() * 240)}px`,
        rotate: `${Math.round(Math.random() * 300 - 150)}deg`,
        delay: `${Math.min(id * 80, 800)}ms`,
      })));
      setValue('password', '');
      feedbackTimer.current = setTimeout(() => {
        setAuthState('idle');
        setParticles([]);
        feedbackTimer.current = null;
      }, 4500);
    }
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_20%_0%,#dbeafe_0%,transparent_42%),linear-gradient(145deg,#f8fbff_0%,#edf3fc_55%,#f8fafc_100%)] p-4 sm:p-6">
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-blue-200/30 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-sky-200/30 blur-3xl" />
      <div className={`relative w-full max-w-lg animate-rise space-y-6 ${isLeaving ? 'auth-panel-exit' : ''}`}>
        <PlateBanner />
        <form onSubmit={handleSubmit(onSubmit)} data-auth-state={authState} className="relative space-y-4 rounded-2xl border border-white/80 bg-white/90 p-6 shadow-xl shadow-blue-950/[0.08] backdrop-blur-sm sm:p-8" noValidate>
          {particles.length > 0 && <div aria-hidden="true" className="auth-password-particles">{particles.map((particle) => <span key={particle.id} className="auth-password-particle" style={{ '--particle-x': particle.x, '--particle-y': particle.y, '--particle-rotate': particle.rotate, '--particle-delay': particle.delay } as CSSProperties}>{particle.character}</span>)}</div>}
          <div>
            <Label htmlFor="identifier">E-mail ou matrícula</Label>
            <Input id="identifier" autoComplete="username" autoCapitalize="none" placeholder="admin@empresa.com ou 12345" {...register('identifier')} />
            <FieldError msg={errors.identifier?.message} />
          </div>
          <div>
            <Label htmlFor="password">Senha</Label>
            <div className="relative">
              <Input id="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" className={`pr-11 ${authState === 'error' ? 'auth-password-error' : authState === 'success' ? 'auth-password-success' : ''} ${particles.length > 0 ? 'auth-password-animating' : ''}`} {...register('password')} />
              {authState === 'success' && particles.length === 0 && !showApproval && <span aria-hidden="true" className="auth-password-check"><Check className="h-5 w-5" strokeWidth={3} /></span>}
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
          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting || authState === 'success'}><LogIn className="h-5 w-5" /> {isSubmitting ? 'Entrando…' : 'Entrar'}</Button>
          <div className="flex justify-center border-t border-border pt-4">
            <PwaInstallButton />
          </div>
          <p className="text-center text-xs text-muted-foreground">Administrativo entra com e-mail. Operador entra com matrícula.</p>
          {showApproval && <div role="status" className="auth-approval"><span className="auth-approval-icon"><Check className="h-7 w-7" strokeWidth={3} /></span><strong>Acesso aprovado</strong><span>Entrando no painel…</span></div>}
        </form>
      </div>
    </main>
  );
}
