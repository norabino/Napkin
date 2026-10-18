'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { Activity, Loader2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { TRANSIT_LEVELS } from '@/lib/types';

const TONE = {
  ok: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
  warn: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
  bad: 'text-rose-400 bg-rose-500/10 border-rose-500/30',
  none: 'text-slate-300 bg-slate-800 border-slate-700',
};

// Transit du jour (échelle de Bristol). `day` fourni : le patient le saisit (un clic, re-clic pour effacer) ;
// sans `day` : lecture seule (fiche de Clara).
export default function TransitCard({ transit, day, onChange }: { transit: number | null; day?: string; onChange?: (t: number | null) => void }) {
  const [saving, setSaving] = useState(false);
  const editable = Boolean(day && onChange);
  const current = TRANSIT_LEVELS.find((l) => l.value === transit) ?? null;

  const save = async (next: number | null) => {
    if (!day || !onChange) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ transit: number | null }>(`/api/logs/${day}/transit`, { method: 'PUT', body: { transit: next } });
      onChange(res.transit);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="bg-slate-900 p-5 rounded-xl border border-slate-800 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
          <Activity className="w-5 h-5 text-emerald-400" /> Transit
          {saving && <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />}
        </h2>
        {current ? (
          <span className={`text-xs font-semibold border rounded-full px-2.5 py-0.5 ${TONE[current.tone]}`}>
            {current.value > 0 && `${current.short} · `}
            {current.label}
          </span>
        ) : (
          <span className="text-xs text-slate-500">{editable ? 'Pas encore renseigné aujourd’hui.' : 'Non renseigné.'}</span>
        )}
      </div>

      {editable && (
        <>
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5" role="radiogroup" aria-label="Transit du jour (échelle de Bristol)">
            {TRANSIT_LEVELS.map((l) => {
              const active = l.value === transit;
              return (
                <button
                  key={l.value}
                  role="radio"
                  aria-checked={active}
                  title={l.label}
                  disabled={saving}
                  onClick={() => save(active ? null : l.value)}
                  className={`rounded-lg border px-2 py-1.5 text-xs transition-colors disabled:opacity-60 ${
                    active ? TONE[l.tone] : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-600'
                  }`}
                >
                  {l.value === 0 ? 'Aucune' : l.value}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500">
            Échelle de Bristol : 1–2 constipation · 3–4 normal · 5–7 diarrhée. « Aucune » : pas de selles aujourd’hui.
          </p>
        </>
      )}
    </section>
  );
}
