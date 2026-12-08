'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, ClipboardList, FileSpreadsheet, History, LayoutDashboard, LogOut, MapPinOff, Menu, Search, Settings, Share2, Users, X } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { PlateBanner } from '@/components/plate-banner';
import { Button } from '@/components/ui/button';

const NAV = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/work-orders', label: 'Ordens de Serviço', icon: FileSpreadsheet },
  { href: '/admin/distribution', label: 'Distribuição de Veículos', icon: Share2 },
  { href: '/admin/operators', label: 'Usuários', icon: Users },
  { href: '/admin/tracking', label: 'Acompanhamento Operacional', icon: ClipboardList },
  { href: '/admin/out-of-slot', label: 'Fora de Vaga', icon: MapPinOff },
  { href: '/admin/history', label: 'Histórico de Emplacamentos', icon: History },
  { href: '/admin/search', label: 'Pesquisa de Veículos', icon: Search },
  { href: '/admin/reports', label: 'Relatórios', icon: BarChart3 },
  { href: '/admin/settings', label: 'Configurações', icon: Settings },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [desktopNavVisible, setDesktopNavVisible] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const me = useQuery({ queryKey: ['me'], queryFn: () => api<{ user: { name: string; role: string } }>('/auth/me') });
  useEffect(() => { if (me.data && me.data.user.role !== 'ADMIN') router.replace('/operator'); }, [me.data, router]);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [open]);
  if (!me.data || me.data.user.role !== 'ADMIN') return <p className="p-8 text-sm text-muted-foreground">Carregando…</p>;

  const logout = async () => {
    if (leaving) return;
    setLeaving(true);
    try { await api('/auth/logout', { method: 'POST' }); }
    finally { router.replace('/'); }
  };
  return (
    <div className="min-h-screen bg-muted lg:flex">
      <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-blue-100/80 bg-white/90 p-2.5 shadow-sm backdrop-blur-xl lg:hidden">
        <button type="button" onClick={() => setOpen(!open)} aria-label={open ? 'Fechar menu' : 'Abrir menu'} aria-expanded={open} aria-controls="admin-navigation" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-brand transition hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">{open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}</button>
        <span className="min-w-0 truncate text-center font-plate text-base font-black tracking-[0.16em] text-brand">EMPLACAMENTO SESÉ</span>
        <span aria-hidden="true" className="h-11 w-11 shrink-0" />
      </header>
      {open && <button type="button" aria-label="Fechar menu" className="fixed inset-0 z-10 bg-slate-950/55 backdrop-blur-sm lg:hidden" onClick={() => setOpen(false)} />}
      <aside id="admin-navigation" role={open ? 'dialog' : undefined} aria-label="Navegação administrativa" aria-modal={open || undefined} className={cn('w-[min(18rem,calc(100vw-1rem))] shrink-0 flex-col border-r border-slate-800 bg-gradient-to-b from-[#0b1d39] to-[#07152b] p-3 text-white sm:p-4', open ? 'fixed inset-y-0 left-0 z-40 flex h-[100dvh] shadow-2xl lg:static lg:z-auto lg:h-screen lg:shadow-none' : 'hidden', desktopNavVisible ? 'lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-72' : 'lg:flex lg:w-14 lg:px-1')}>
        <div className={cn('mb-3 flex items-center', desktopNavVisible || open ? 'justify-between' : 'justify-center')}>
          {(desktopNavVisible || open) && <span className="hidden text-xs font-bold uppercase tracking-[0.16em] text-blue-200/70 lg:block">Navegação</span>}
          <button type="button" onClick={() => setDesktopNavVisible((visible) => !visible)} aria-label={desktopNavVisible ? 'Recolher navegação' : 'Abrir navegação'} aria-expanded={desktopNavVisible} aria-controls="admin-navigation" className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl text-blue-100 transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 lg:flex">{desktopNavVisible ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}</button>
          {open && <button type="button" onClick={() => setOpen(false)} aria-label="Fechar menu" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-blue-100 transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 lg:hidden"><X className="h-6 w-6" /></button>}
        </div>
        {(desktopNavVisible || open) && <>
          <PlateBanner compact className="mb-4 border-4" />
        <nav className="admin-nav-scroll min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} onClick={() => setOpen(false)} className={cn('flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-blue-100/80 transition duration-150 hover:bg-white/[0.08] hover:text-white', (href === '/admin' ? path === href : path.startsWith(href)) && 'bg-blue-600 text-white shadow-lg shadow-blue-950/30 hover:bg-blue-500')}>
              <Icon className="h-4 w-4" /> {label}
            </Link>
          ))}
        </nav>
        <div className="mt-4 border-t border-white/10 pt-4 text-sm">
          <p className="truncate font-semibold text-white">{me.data.user.name}</p>
          <Button type="button" variant="danger" className="mt-3 w-full" disabled={leaving} onClick={logout}>
            <LogOut className="h-4 w-4" /> {leaving ? 'Saindo…' : 'Sair'}
          </Button>
        </div>
        </>}
      </aside>
      <main className="min-w-0 flex-1 bg-slate-50/65 p-3 sm:p-5 lg:p-8">
        {children}
      </main>
    </div>
  );
}
