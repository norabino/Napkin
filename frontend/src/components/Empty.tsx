import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

// État vide (inspiré de « Empty » de cnippet-dev sur 21st.dev) : icône sur trois tuiles en éventail,
// titre, texte d'aide et actions facultatives. `compact` pour l'intérieur d'une carte.
export default function Empty({
  icon: Icon,
  title,
  children,
  action,
  compact = false,
  className,
}: {
  icon: LucideIcon;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
  compact?: boolean;
  className?: string;
}) {
  const tile = 'flex items-center justify-center size-10 rounded-lg border border-slate-700 bg-slate-800';
  return (
    <div className={cn('flex flex-col items-center justify-center text-center text-balance px-6', compact ? 'py-6 gap-3' : 'py-12 gap-5', className)}>
      <div className="relative" aria-hidden="true">
        <div className={cn(tile, 'absolute bottom-px origin-bottom-left -translate-x-0.5 -rotate-[10deg] scale-[.84] bg-slate-800/60')} />
        <div className={cn(tile, 'absolute bottom-px origin-bottom-right translate-x-0.5 rotate-[10deg] scale-[.84] bg-slate-800/60')} />
        <div className={cn(tile, 'relative shadow-lg text-emerald-400')}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
      <div className="max-w-sm space-y-1">
        <p className={cn('font-semibold text-slate-100', compact ? 'text-base' : 'text-lg')}>{title}</p>
        {children && <div className="text-sm text-slate-400 [&_a]:text-emerald-400 [&_a:hover]:underline">{children}</div>}
      </div>
      {action && <div className="flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}
