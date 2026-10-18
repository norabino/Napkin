'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { Droplets, Loader2, Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { GLUCOSE_MOMENTS, glucoseLevel, type GlucoseMoment, type GlucoseReading } from '@/lib/types';

const TONE = { ok: 'text-emerald-400', warn: 'text-amber-400', bad: 'text-rose-400' };
const fmtG = (v: number) => v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nowTime = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// Relevés de glycémie du jour (patients avec l'étiquette Diabète).
// `day` fourni : le patient ajoute / supprime ses relevés ; sans `day` : lecture seule (fiche, historique).
export default function GlucoseCard({
  readings,
  day,
  onChange,
}: {
  readings: GlucoseReading[];
  day?: string;
  onChange?: (r: GlucoseReading[]) => void;
}) {
  const editable = Boolean(day && onChange);
  const [value, setValue] = useState('');
  const [moment, setMoment] = useState<GlucoseMoment>('FASTING');
  const [time, setTime] = useState(nowTime);
  const [saving, setSaving] = useState(false);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!day || !onChange) return;
    const v = parseFloat(value.replace(',', '.'));
    if (!Number.isFinite(v)) return toast.error('Valeur invalide.');
    setSaving(true);
    try {
      const reading = await apiFetch<GlucoseReading>(`/api/logs/${day}/glucose`, { method: 'POST', body: { value: v, moment, time } });
      onChange([...readings, reading].sort((a, b) => a.time.localeCompare(b.time)));
      setValue('');
      setTime(nowTime());
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    if (!onChange) return;
    try {
      await apiFetch(`/api/glucose/${id}`, { method: 'DELETE' });
      onChange(readings.filter((r) => r.id !== id));
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const field = 'bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-sm text-slate-100 focus:border-emerald-500 outline-none';

  return (
    <section className="bg-slate-900 p-5 rounded-xl border border-slate-800 space-y-3">
      <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
        <Droplets className="w-5 h-5 text-emerald-400" /> Glycémie
      </h2>

      {readings.length === 0 ? (
        <p className="text-sm text-slate-500">{editable ? 'Aucun relevé aujourd’hui.' : 'Aucun relevé ce jour-là.'}</p>
      ) : (
        <ul className="divide-y divide-slate-800 text-sm">
          {readings.map((r) => {
            const level = glucoseLevel(r.value, r.moment);
            return (
              <li key={r.id} className="flex items-center gap-3 py-1.5">
                <span className="w-12 text-slate-400 tabular-nums">{r.time}</span>
                <span className="flex-1 text-slate-300">{GLUCOSE_MOMENTS[r.moment]}</span>
                <span className="font-semibold text-slate-100 tabular-nums">{fmtG(r.value)} g/L</span>
                <span className={`text-xs w-24 text-right ${TONE[level.tone]}`}>{level.label}</span>
                {editable && (
                  <button onClick={() => remove(r.id)} className="p-1 text-slate-500 hover:text-rose-400" aria-label="Supprimer le relevé">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {editable && (
        <form onSubmit={add} className="flex flex-wrap items-end gap-2">
          <input
            inputMode="decimal"
            placeholder="g/L"
            aria-label="Glycémie (g/L)"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className={`${field} w-20 text-right`}
          />
          <select aria-label="Moment du relevé" value={moment} onChange={(e) => setMoment(e.target.value as GlucoseMoment)} className={field}>
            {Object.entries(GLUCOSE_MOMENTS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <input type="time" aria-label="Heure du relevé" value={time} onChange={(e) => setTime(e.target.value)} className={`${field} [color-scheme:dark]`} />
          <button
            disabled={saving || !value}
            className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg px-3 py-1.5 text-sm flex items-center gap-1.5 disabled:opacity-50"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} Ajouter
          </button>
        </form>
      )}
      <p className="text-[11px] text-slate-500">Repères indicatifs : à jeun 0,80–1,30 g/L · 2 h après un repas &lt; 1,80 g/L · &lt; 0,70 g/L : hypoglycémie.</p>
    </section>
  );
}
