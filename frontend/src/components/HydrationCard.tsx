'use client';

import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { GlassWater, Loader2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/cn';
import { hydrationLevel } from '@/lib/types';

const SCALE = 2; // litres affichés sur la jauge (repères à 1 L et 1,5 L)
const toInput = (l: number | null) => (l === null ? '' : String(l).replace('.', ','));
const fmtL = (l: number) => `${l.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} L`;
const TONE = {
  ok: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
  warn: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
  bad: 'text-rose-400 bg-rose-500/10 border-rose-500/30',
};

// Hydratation du jour. `day` fourni : le patient la saisit (pensé pour la fin de journée, modifiable) ;
// sans `day` : lecture seule (fiche de Clara).
// `className` : surcharge de l'habillage (ex. sans carte dans le panneau « + » du journal).
export default function HydrationCard({
  liters,
  day,
  onChange,
  className,
}: {
  liters: number | null;
  day?: string;
  onChange?: (l: number | null) => void;
  className?: string;
}) {
  const [draft, setDraft] = useState(toInput(liters));
  const [saving, setSaving] = useState(false);
  const level = hydrationLevel(liters);
  const editable = Boolean(day && onChange);

  useEffect(() => setDraft(toInput(liters)), [liters]);

  const save = async (next: number | null) => {
    if (!day || !onChange) return;
    if (next !== null && !(next >= 0 && next <= 10)) return toast.error('Quantité d’eau invalide (0 à 10 L).');
    setSaving(true);
    try {
      const res = await apiFetch<{ water: number | null }>(`/api/logs/${day}/water`, { method: 'PUT', body: { liters: next } });
      onChange(res.water);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const commitDraft = () => {
    const raw = draft.trim();
    const next = raw === '' ? null : parseFloat(raw.replace(',', '.'));
    if (next === liters || (next !== null && !Number.isFinite(next))) return setDraft(toInput(liters));
    save(next);
  };

  const fill = Math.min((liters ?? 0) / SCALE, 1) * 100;

  return (
    <section className={cn('bg-slate-900 p-5 rounded-xl border border-slate-800', className)}>
      <div className="flex flex-wrap items-center gap-5">
        {/* Verre qui se remplit, repères à 1 L et 1,5 L */}
        <div className="relative w-12 h-20 rounded-b-xl rounded-t-sm border-2 border-sky-300/60 overflow-hidden shrink-0" aria-hidden>
          <div className="absolute inset-x-0 bottom-0 bg-blue-500/70 transition-all duration-500" style={{ height: `${fill}%` }} />
          <div className="absolute inset-x-0 border-t border-dashed border-slate-300/50" style={{ bottom: `${(1 / SCALE) * 100}%` }} />
          <div className="absolute inset-x-0 border-t border-dashed border-slate-300/50" style={{ bottom: `${(1.5 / SCALE) * 100}%` }} />
        </div>

        <div className="flex-1 min-w-[10rem]">
          <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
            <GlassWater className="w-5 h-5 text-emerald-400" /> Hydratation
          </h2>
          <p className="text-2xl font-bold text-slate-100 mt-1">{liters === null ? '—' : fmtL(liters)}</p>
          {level ? (
            <span className={`inline-block text-xs font-semibold border rounded-full px-2.5 py-0.5 mt-1 ${TONE[level.tone]}`}>{level.label}</span>
          ) : (
            <p className="text-xs text-slate-500 mt-1">{editable ? 'Pas encore renseignée aujourd’hui.' : 'Non renseignée.'}</p>
          )}
          <p className="text-[11px] text-slate-500 mt-1">Repères : &lt; 1 L insuffisant · 1 L correct · 1,5 L satisfaisant</p>
        </div>

        {editable && (
          <div className="flex flex-col gap-2 w-full sm:w-auto">
            <div className="flex gap-2">
              {[0.25, 0.5].map((step) => (
                <button
                  key={step}
                  disabled={saving}
                  onClick={() => save(Math.round(((liters ?? 0) + step) * 100) / 100)}
                  className="flex-1 whitespace-nowrap bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-slate-700 rounded-lg px-3 py-1.5 text-sm disabled:opacity-50"
                >
                  + {step.toLocaleString('fr-FR')} L
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                commitDraft();
              }}
              className="flex items-center gap-2"
            >
              <label className="text-xs text-slate-400" htmlFor="water-input">
                Total bu
              </label>
              <input
                id="water-input"
                inputMode="decimal"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commitDraft}
                placeholder="ex : 1,5"
                className="w-20 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-sm text-slate-100 focus:border-emerald-500 outline-none text-right"
              />
              <span className="text-xs text-slate-400">L</span>
              {saving && <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />}
            </form>
          </div>
        )}
      </div>
    </section>
  );
}
