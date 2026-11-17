'use client';

import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Loader2, RotateCcw, Save, SlidersHorizontal } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import type { NutrientTarget, NutritionSettings, User } from '@/lib/types';

type Saved = { patient: User; nutrientTargets: NutrientTarget[]; settings: NutritionSettings };

const parseNum = (v: string) => parseFloat(v.replace(',', '.'));
const fmt = (n: number, digits = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: digits });
const input =
  'w-20 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-sm text-slate-100 focus:border-emerald-500 outline-none text-right';
const button =
  'bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-slate-700 rounded-lg px-3 py-1.5 text-sm flex items-center gap-1.5 disabled:opacity-50';
const ghost = 'text-xs text-slate-400 hover:text-slate-100 flex items-center gap-1 disabled:opacity-40';

// Fiche patient (Clara) : répartition des macros, objectif fibres et repères nutritionnels,
// pré-remplis avec les valeurs standard ; chaque surcharge ne vaut que pour ce patient.
export default function NutritionSettingsPanel({
  patient,
  settings,
  tracked,
  onSaved,
}: {
  patient: User;
  settings: NutritionSettings;
  tracked: NutrientTarget[];
  onSaved: (saved: Saved) => void;
}) {
  const save = async (body: object) => {
    const saved = await apiFetch<Saved>(`/api/users/${patient.id}/nutrition-settings`, { method: 'PUT', body });
    onSaved(saved);
    return saved;
  };

  return (
    <section className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
          <SlidersHorizontal className="w-5 h-5 text-emerald-400" /> Repères et répartition des macros
        </h2>
        <p className="text-xs text-slate-500 mt-1">Valeurs standard pré-remplies ; une valeur modifiée ne s&apos;applique qu&apos;à ce patient.</p>
      </div>
      <MacroForm patient={patient} settings={settings} save={save} />
      <NutrientForm settings={settings} tracked={tracked} save={save} />
    </section>
  );
}

function MacroForm({ patient, settings, save }: { patient: User; settings: NutritionSettings; save: (b: object) => Promise<Saved> }) {
  const { split, fiber, standard, fiberStandard, custom, customFiber } = settings.macros;
  const [values, setValues] = useState({ protein: String(split.protein), carb: String(split.carb), fat: String(split.fat), fiber: String(fiber) });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setValues({ protein: String(split.protein), carb: String(split.carb), fat: String(split.fat), fiber: String(fiber) });
  }, [split.protein, split.carb, split.fat, fiber]);

  const p = parseNum(values.protein);
  const c = parseNum(values.carb);
  const f = parseNum(values.fat);
  const total = (p || 0) + (c || 0) + (f || 0);
  const aet = patient.targetCalories;
  const grams = (pct: number, kcalPerGram: number) => (Number.isFinite(pct) ? fmt((aet * pct) / 100 / kcalPerGram) : '—');

  const submit = async (body: object) => {
    setSaving(true);
    setError('');
    try {
      await save(body);
      toast.success('Répartition enregistrée');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const rows = [
    { key: 'protein', label: 'Protéines', pct: p, kcal: 4, std: standard.protein },
    { key: 'carb', label: 'Glucides', pct: c, kcal: 4, std: standard.carb },
    { key: 'fat', label: 'Lipides', pct: f, kcal: 9, std: standard.fat },
  ] as const;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit({ macros: { protein: p, carb: c, fat: f }, fiber: parseNum(values.fiber) });
      }}
      className="space-y-3"
    >
      <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
        Macros (base AET {fmt(aet)} kcal)
        {(custom || customFiber) && <span className="text-[10px] uppercase tracking-wide text-amber-400 bg-amber-500/10 rounded px-1.5 py-0.5">personnalisé</span>}
      </h3>
      <div className="grid sm:grid-cols-4 gap-3">
        {rows.map((r) => (
          <label key={r.key} className="text-xs text-slate-400 space-y-1">
            <span className="block">
              {r.label} <span className="text-slate-600">(standard {r.std} %)</span>
            </span>
            <span className="flex items-center gap-1.5">
              <input inputMode="decimal" value={values[r.key]} onChange={(e) => setValues((v) => ({ ...v, [r.key]: e.target.value }))} className={input} />
              <span>%</span>
              <span className="text-slate-500">≈ {grams(r.pct, r.kcal)} g</span>
            </span>
          </label>
        ))}
        <label className="text-xs text-slate-400 space-y-1">
          <span className="block">
            Fibres <span className="text-slate-600">(standard {fiberStandard} g)</span>
          </span>
          <span className="flex items-center gap-1.5">
            <input inputMode="decimal" value={values.fiber} onChange={(e) => setValues((v) => ({ ...v, fiber: e.target.value }))} className={input} />
            <span>g/j</span>
          </span>
        </label>
      </div>
      <p className={`text-xs ${Math.abs(total - 100) > 0.5 ? 'text-rose-400' : 'text-slate-500'}`}>Total : {fmt(total, 1)} % (doit faire 100 %)</p>
      {error && <p className="text-xs text-rose-400">{error}</p>}
      <div className="flex flex-wrap gap-3 items-center">
        <button disabled={saving} className={button}>
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Enregistrer
        </button>
        <button type="button" disabled={saving || (!custom && !customFiber)} onClick={() => submit({ macros: null, fiber: null })} className={ghost}>
          <RotateCcw className="w-3.5 h-3.5" /> Revenir au standard ({standard.protein} / {standard.carb} / {standard.fat}, {fiberStandard} g)
        </button>
      </div>
    </form>
  );
}

function NutrientForm({ settings, tracked, save }: { settings: NutritionSettings; tracked: NutrientTarget[]; save: (b: object) => Promise<Saved> }) {
  const initial = () => Object.fromEntries(settings.nutrients.map((n) => [n.key, n.override === null ? '' : String(n.override)]));
  const [values, setValues] = useState<Record<string, string>>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => setValues(initial()), [settings]); // eslint-disable-line react-hooks/exhaustive-deps

  const trackedKeys = new Set(tracked.map((t) => t.key));
  const active = settings.nutrients.filter((n) => trackedKeys.has(n.key));
  const others = settings.nutrients.filter((n) => !trackedKeys.has(n.key));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nutrients: Record<string, number | null> = {};
    for (const n of settings.nutrients) {
      const raw = values[n.key]?.trim() ?? '';
      const next = raw === '' ? null : parseNum(raw);
      if (next !== null && !Number.isFinite(next)) return setError(`Valeur invalide pour ${n.label}.`);
      if (next !== n.override) nutrients[n.key] = next;
    }
    if (Object.keys(nutrients).length === 0) return;
    setSaving(true);
    setError('');
    try {
      await save({ nutrients });
      toast.success('Repères enregistrés');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const row = (n: NutritionSettings['nutrients'][number]) => (
    <div key={n.key} className="flex items-center gap-3 py-1.5">
      <span className="flex-1 text-sm text-slate-300">
        {n.label} <span className="text-xs text-slate-500">{n.kind === 'max' ? 'plafond' : 'minimum'}</span>
      </span>
      <span className="text-xs text-slate-500">{n.kind === 'max' ? '≤' : '≥'}</span>
      <input
        inputMode="decimal"
        value={values[n.key] ?? ''}
        placeholder={n.standard === null ? '' : String(n.standard)}
        onChange={(e) => setValues((v) => ({ ...v, [n.key]: e.target.value }))}
        className={`${input} ${values[n.key] ? 'border-amber-500/60' : ''}`}
        aria-label={`Repère ${n.label} (${n.paramUnit})`}
      />
      <span className="text-xs text-slate-400 w-12">{n.paramUnit}</span>
      <button
        type="button"
        onClick={() => setValues((v) => ({ ...v, [n.key]: '' }))}
        disabled={!values[n.key]}
        className={ghost}
        title={`Revenir au standard (${n.standard} ${n.paramUnit})`}
      >
        <RotateCcw className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  return (
    <form onSubmit={submit} className="space-y-2">
      <h3 className="text-sm font-semibold text-slate-200">Repères nutritionnels</h3>
      <p className="text-xs text-slate-500">Champ vide = repère standard (affiché en grisé). Sont suivis les nutriments activés par les étiquettes et ceux dont vous posez un repère : il passe alors dans la liste principale et s&apos;affiche dans le suivi spécifique du patient.</p>
      {active.length > 0 ? (
        <div className="divide-y divide-slate-800">{active.map(row)}</div>
      ) : (
        <p className="text-sm text-slate-500">Aucun nutriment suivi : posez une étiquette ou un repère pour en activer.</p>
      )}
      {others.length > 0 && (
        <details>
          <summary className="cursor-pointer text-xs text-slate-400 hover:text-slate-200">Autres nutriments ({others.length})</summary>
          <div className="divide-y divide-slate-800 mt-1">{others.map(row)}</div>
        </details>
      )}
      {error && <p className="text-xs text-rose-400">{error}</p>}
      <button disabled={saving} className={button}>
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Enregistrer les repères
      </button>
    </form>
  );
}
