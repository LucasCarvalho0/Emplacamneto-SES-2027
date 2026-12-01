'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, ClipboardList, FileSpreadsheet, History, LayoutDashboard, LogOut, MapPinOff, Menu, Search, Settings, Share2, Users } from 'lucide-react';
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
  const [leaving, setLeaving] = useState(false);
  const me = useQuery({ queryKey: ['me'], queryFn: () => api<{ user: { name: string; role: string } }>('/auth/me') });
  useEffect(() => { if (me.data && me.data.user.role !== 'ADMIN') router.replace('/operator'); }, [me.data, router]);
  useEffect(() => setOpen(false), [path]);
  if (!me.data || me.data.user.role !== 'ADMIN') return <p className="p-8 text-sm text-muted-foreground">Carregando…</p>;

  const logout = async () => {
    if (leaving) return;
    setLeaving(true);
    try { await api('/auth/logout', { method: 'POST' }); }
    finally { router.replace('/'); }
  };
  return (
    <div className="min-h-screen bg-muted lg:flex">
      <header className="flex items-center justify-between bg-white p-3 shadow lg:hidden">
        <button onClick={() => setOpen(!open)} aria-label="Menu" className="rounded p-2 hover:bg-muted"><Menu /></button>
        <span className="font-plate text-lg font-black tracking-widest text-brand">EMPLACAMENTO SESÉ</span>
      </header>
      <aside className={cn('w-72 shrink-0 flex-col border-r border-border bg-white p-4 lg:sticky lg:top-0 lg:flex lg:h-screen', open ? 'flex' : 'hidden')}>
        <PlateBanner compact className="mb-4 border-4" />
        <nav className="flex-1 space-y-1 overflow-y-auto">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className={cn('flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium hover:bg-brand-light', (href === '/admin' ? path === href : path.startsWith(href)) && 'bg-brand text-white hover:bg-brand')}>
              <Icon className="h-4 w-4" /> {label}
            </Link>
          ))}
        </nav>
        <div className="mt-4 border-t border-border pt-3 text-sm">
          <p className="font-semibold">{me.data.user.name}</p>
          <Button type="button" variant="danger" className="mt-3 w-full" disabled={leaving} onClick={logout}>
            <LogOut className="h-4 w-4" /> {leaving ? 'Saindo…' : 'Sair'}
          </Button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 lg:p-8">{children}</main>
    </div>
  );
}
