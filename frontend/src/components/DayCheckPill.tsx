import { cn } from '@/lib/cn';
import type { DayCheck } from '@/lib/types';

const DOT = { ok: 'bg-emerald-500', alert: 'bg-rose-500', none: 'bg-slate-600' };
const LABEL = { ok: 'Journal d’hier complet', alert: 'Journal d’hier à revoir', none: 'Pas encore de journal à vérifier' };

// Pastille du journal de la veille (Clara) : verte = complet, rouge = à revoir, grise = rien à vérifier.
// `withReasons` : affiche sous la pastille les motifs d'une pastille rouge.
export default function DayCheckPill({ check, withReasons = false, className }: { check: DayCheck; withReasons?: boolean; className?: string }) {
  const title = check.status === 'alert' ? `${LABEL.alert} : ${check.reasons.join(' ')}` : LABEL[check.status];
  return (
    <span className={cn('inline-flex flex-col gap-0.5', className)}>
      <span className="inline-flex items-center gap-1.5 text-xs" title={title}>
        <span className={cn('w-2.5 h-2.5 rounded-full shrink-0 ring-2 ring-slate-950', DOT[check.status])} aria-hidden />
        <span className={check.status === 'alert' ? 'text-rose-300' : check.status === 'ok' ? 'text-emerald-300' : 'text-slate-500'}>{LABEL[check.status]}</span>
      </span>
      {withReasons && check.status === 'alert' && (
        <span className="text-xs text-rose-300/80 pl-4">{check.reasons.join(' ')}</span>
      )}
    </span>
  );
}
