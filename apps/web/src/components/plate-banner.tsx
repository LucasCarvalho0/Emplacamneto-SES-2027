import { cn } from '@/lib/utils';

/** Composição inspirada em placa Mercosul (fundo branco, faixa azul). Sem brasão, bandeira ou marca oficial. */
export function PlateBanner({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <div className={cn('overflow-hidden rounded-xl border-[6px] border-brand bg-white shadow-xl', className)}>
      <div className="relative flex min-h-8 items-center justify-center bg-brand px-8 py-1.5 text-white">
        <span className="absolute left-3 h-3 w-3 rounded-full border-2 border-white/80" aria-hidden />
        <span className="text-center text-[9px] font-bold uppercase tracking-[0.16em] sm:text-[10px] sm:tracking-[0.3em]">Operação de Emplacamento</span>
        <span className="absolute right-3 h-3 w-3 rounded-full border-2 border-white/80" aria-hidden />
      </div>
      <div className={cn(
        'px-2 text-center font-plate font-black uppercase leading-none text-brand',
        compact
          ? 'py-3 text-xl tracking-[0.04em]'
          : 'py-6 text-[clamp(1.25rem,6.5vw,2.75rem)] tracking-[0.04em]',
      )}>
        EMPLACAMENTO SESÉ
      </div>
      <div className="h-1.5 bg-gradient-to-r from-brand via-brand-light to-brand" />
    </div>
  );
}
