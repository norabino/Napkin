'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { Scale, Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { todayKey, type WeightEntry } from '@/lib/types';
import WeightChart, { METRICS, type Metric } from './WeightChart';

const fmt = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const parseNum = (v: string) => parseFloat(v.replace(',', '.'));
const inputClass = 'bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 outline-none';

// Pesées et mensurations : formulaire d'ajout (poids obligatoire, tours de taille et de hanches facultatifs),
// courbe au choix (poids, tour de taille, tour de hanches ; cabinet / maison) et liste.
// Fiche de Clara : ajoute des pesées du cabinet ; onglet Progression : le patient ajoute ses pesées maison.
// Sans `addPath` (archive), pas de formulaire d'ajout.
// `deletePath(entry)` renvoie la route de suppression, ou null si la pesée n'est pas supprimable ici.
export default function WeightPanel({
  title,
  weights,
  addPath,
  deletePath,
  onChange,
  hint,
  extra,
}: {
  title: string;
  weights: WeightEntry[];
  addPath?: string;
  deletePath: (entry: WeightEntry) => string | null;
  onChange: () => void;
  hint?: string;
  extra?: React.ReactNode; // sous l'en-tête (fiche : import Renpho)
}) {
  const [weight, setWeight] = useState('');
  const [waist, setWaist] = useState('');
  const [hips, setHips] = useState('');
  const [date, setDate] = useState(() => todayKey());
  const [saving, setSaving] = useState(false);
  const [metric, setMetric] = useState<Metric>('weight');

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = parseNum(weight);
    if (isNaN(value) || !addPath) return toast.error('Poids invalide.');
    const measure = (v: string) => (v.trim() ? parseNum(v) : null);
    const [w, h] = [measure(waist), measure(hips)];
    if ((w !== null && isNaN(w)) || (h !== null && isNaN(h))) return toast.error('Mensuration invalide.');
    setSaving(true);
    try {
      await apiFetch(addPath, { method: 'POST', body: { weight: value, waist: w, hips: h, date } });
      setWeight('');
      setWaist('');
      setHips('');
      onChange();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (path: string) => {
    try {
      await apiFetch(path, { method: 'DELETE' });
      onChange();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  return (
    <section className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-4">
      <div className="flex flex-wrap justify-between items-end gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
            <Scale className="w-5 h-5 text-emerald-400" /> {title}
          </h2>
          {hint && <p className="text-xs text-slate-500 mt-1">{hint}</p>}
        </div>
        {addPath && (
        <form onSubmit={add} className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-slate-500">
            Poids
            <input
              type="text"
              inputMode="decimal"
              placeholder="kg"
              aria-label="Poids (kg)"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              className={`${inputClass} w-20 block mt-1`}
            />
          </label>
          <label className="text-xs text-slate-500">
            Taille
            <input
              type="text"
              inputMode="decimal"
              placeholder="cm"
              aria-label="Tour de taille (cm, facultatif)"
              title="Tour de taille (facultatif)"
              value={waist}
              onChange={(e) => setWaist(e.target.value)}
              className={`${inputClass} w-20 block mt-1`}
            />
          </label>
          <label className="text-xs text-slate-500">
            Hanches
            <input
              type="text"
              inputMode="decimal"
              placeholder="cm"
              aria-label="Tour de hanches (cm, facultatif)"
              title="Tour de hanches (facultatif)"
              value={hips}
              onChange={(e) => setHips(e.target.value)}
              className={`${inputClass} w-20 block mt-1`}
            />
          </label>
          <input
            type="date"
            aria-label="Date de la pesée"
            value={date}
            max={todayKey()}
            onChange={(e) => setDate(e.target.value)}
            className={`${inputClass} [color-scheme:dark]`}
          />
          <button disabled={saving || !weight} className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg px-3 py-2 text-sm disabled:opacity-50">
            Ajouter la pesée
          </button>
        </form>
        )}
      </div>

      {extra}

      {/* Courbe affichée : poids ou une mensuration */}
      <div role="radiogroup" aria-label="Courbe affichée" className="flex flex-wrap gap-1.5">
        {METRICS.map((m) => {
          const count = weights.filter((w) => w[m.key] !== null).length;
          const active = metric === m.key;
          return (
            <button
              key={m.key}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setMetric(m.key)}
              className={`text-sm rounded-lg px-3 py-1.5 border transition-colors ${
                active ? 'bg-emerald-500 border-emerald-500 text-slate-950 font-semibold' : 'border-slate-700 text-slate-300 hover:border-emerald-500/60'
              }`}
            >
              {m.label} <span className={active ? 'text-slate-950/70' : 'text-slate-500'}>({count})</span>
            </button>
          );
        })}
      </div>

      <WeightChart weights={weights} metric={metric} />

      <ul className="divide-y divide-slate-800 text-sm max-h-60 overflow-y-auto">
        {[...weights].reverse().map((w) => {
          const path = deletePath(w);
          return (
            <li key={w.id} className="flex justify-between items-center py-1.5 gap-3">
              <span className="text-slate-400 flex items-center gap-2">
                {new Date(w.date).toLocaleDateString('fr-FR')}
                <span
                  className={`text-[10px] uppercase tracking-wide rounded px-1.5 py-0.5 ${
                    w.source === 'HOME' ? 'text-sky-300 bg-sky-500/15' : 'text-emerald-300 bg-emerald-500/15'
                  }`}
                >
                  {w.source === 'HOME' ? 'maison' : 'cabinet'}
                </span>
              </span>
              <span className="flex items-center gap-3">
                {(w.waist !== null || w.hips !== null) && (
                  <span className="text-xs text-slate-400 text-right">
                    {w.waist !== null && <span title="Tour de taille">taille {fmt(w.waist)} cm</span>}
                    {w.waist !== null && w.hips !== null && ' · '}
                    {w.hips !== null && <span title="Tour de hanches">hanches {fmt(w.hips)} cm</span>}
                  </span>
                )}
                <span className="text-slate-100 font-medium">{fmt(w.weight)} kg</span>
                {path ? (
                  <button onClick={() => remove(path)} className="p-1 text-slate-500 hover:text-rose-400" aria-label="Supprimer la pesée">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <span className="w-5" />
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
