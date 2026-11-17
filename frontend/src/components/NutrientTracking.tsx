'use client';

import { AlertTriangle, CheckCircle2, Microscope } from 'lucide-react';
import { nutrientIntake, type MealItem, type NutrientTarget } from '@/lib/types';
import { gaugeStyle, useGaugePop } from '@/lib/gauge';

const fmt = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: n < 10 ? 1 : 0 });

// Suivi des nutriments activés par les étiquettes de Clara (même composant côté patient et côté Clara).
// "max" : plafond à ne pas dépasser ; "min" : apport à atteindre. L'état est toujours écrit
// en toutes lettres à côté de la jauge, jamais signalé par la couleur seule.
export default function NutrientTracking({
  targets,
  items,
  title = 'Suivi spécifique',
  subtitle = 'Nutriments suivis à la demande de votre diététicienne, pour la journée.',
  showSource = false,
}: {
  targets: NutrientTarget[];
  items: MealItem[];
  title?: string;
  subtitle?: string;
  // Clara : étiquette ou repère à l'origine du suivi (jamais montré au patient)
  showSource?: boolean;
}) {
  if (targets.length === 0) return null;

  return (
    <section id="suivi-specifique" className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-4 scroll-mt-24">
      <div>
        <h2 className="text-lg font-semibold flex items-center gap-2 text-slate-100">
          <Microscope className="w-5 h-5 text-emerald-400" /> {title}
        </h2>
        <p className="text-xs text-slate-500 mt-1">{subtitle}</p>
      </div>

      <ul className="grid gap-4 sm:grid-cols-2">
        {targets.map((t) => (
          <NutrientRow key={t.key} target={t} items={items} showSource={showSource} />
        ))}
      </ul>
    </section>
  );
}

function NutrientRow({ target: t, items, showSource }: { target: NutrientTarget; items: MealItem[]; showSource: boolean }) {
  const { total, missing } = nutrientIntake(items, t.key);
  const ratio = t.target > 0 ? total / t.target : 0;

  let status: { text: string; tone: 'ok' | 'warn' | 'bad'; Icon: typeof CheckCircle2 | null };
  if (t.kind === 'max') {
    if (ratio > 1) status = { text: `Dépassé de ${fmt(total - t.target)} ${t.unit}`, tone: 'bad', Icon: AlertTriangle };
    else if (ratio >= 0.9) status = { text: 'Proche du plafond', tone: 'warn', Icon: AlertTriangle };
    else status = { text: `Encore ${fmt(t.target - total)} ${t.unit} possibles`, tone: 'ok', Icon: null };
  } else {
    if (ratio >= 1) status = { text: 'Objectif atteint', tone: 'ok', Icon: CheckCircle2 };
    else status = { text: `Il manque ${fmt(t.target - total)} ${t.unit}`, tone: 'warn', Icon: null };
  }

  const bar = { ok: 'bg-emerald-500', warn: 'bg-amber-500', bad: 'bg-rose-500' }[status.tone];
  const text = { ok: 'text-emerald-400', warn: 'text-amber-400', bad: 'text-rose-400' }[status.tone];
  // Jauge remplie : la bulle prend toute sa couleur (« pop » au moment où elle se remplit)
  const full = t.target > 0 && ratio >= 1;
  const { pop, onAnimationEnd } = useGaugePop(full);
  const ink = (normal: string, filled = 'text-slate-950') => (full ? filled : normal);

  return (
    <li
      style={gaugeStyle({ ok: 'emerald-500', warn: 'amber-500', bad: 'rose-500' }[status.tone])}
      onAnimationEnd={onAnimationEnd}
      className={`bg-slate-950/60 border border-slate-800/80 rounded-lg p-3 space-y-2 ${full ? 'gauge-full' : ''} ${pop ? 'gauge-pop' : ''}`}
    >
      <div className="flex justify-between items-baseline gap-2">
        <span className={`text-sm font-medium ${ink('text-slate-200')}`}>{t.label}</span>
        <span className={`text-sm font-semibold whitespace-nowrap ${ink('text-slate-100')}`}>
          {fmt(total)} <span className={`text-xs font-normal ${ink('text-slate-400', 'text-slate-950/80')}`}>/ {t.kind === 'max' ? '≤' : '≥'} {fmt(t.target)} {t.unit}</span>
        </span>
      </div>
      <div className={`w-full h-2 rounded-full overflow-hidden ${ink('bg-slate-800', 'bg-slate-950/25')}`} role="presentation">
        <div className={`h-full rounded-full ${ink(bar, 'bg-slate-950/60')} transition-all duration-300`} style={{ width: `${Math.min(ratio, 1) * 100}%` }} />
      </div>
      <p className={`text-xs flex items-center gap-1 ${ink(text, 'text-slate-950 font-semibold')}`}>
        {status.Icon && <status.Icon className="w-3.5 h-3.5" />} {status.text}
      </p>
      <p className={`text-[11px] ${ink('text-slate-500', 'text-slate-950/70')}`} title={t.reference}>
        {[
          t.overridden && <span key="o" className={ink('text-amber-400', 'font-semibold')}>Repère personnalisé</span>,
          showSource && (t.tags.length > 0 ? t.tags.join(' · ') : 'Repère posé sans étiquette'),
          missing > 0 && `${missing} aliment${missing > 1 ? 's' : ''} sans donnée`,
        ]
          .filter(Boolean)
          .flatMap((part, i) => (i === 0 ? [part] : [' · ', part]))}
      </p>
    </li>
  );
}
