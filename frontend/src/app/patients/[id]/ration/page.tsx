'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { Archive, ArrowLeft, Calculator, FileDown, FileText, Loader2, Plus, Save, Search, Send, Trash2, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useDebounced } from '@/lib/search';
import { openAuthFile } from '@/lib/billing';
import type { Food } from '@/lib/types';
import {
  computeTotals,
  MACRO_KEYS,
  downloadRationPdf,
  formatNutrient,
  rationPlanFileName,
  rationPlanPdfPath,
  scaled,
  type RationInput,
  type RationPlan,
  type RationSheet,
  type RationState,
} from '@/lib/ration';

// « Ration et répartition » : Clara saisit le grammage de chaque aliment (le tableau démarre vide),
// le répartit sur les repas, compare le total à l'AET du patient, puis exporte le plan en PDF.
// Les grammages ne sont pas enregistrés (calcul ponctuel), sauf si Clara enregistre la répartition.

const fmt = (n: number, digits = 1) => n.toLocaleString('fr-FR', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
const signed = (n: number, digits = 0) => `${n > 0 ? '+' : ''}${fmt(n, digits)}`;
const MAX_GRAMS = 10000;
// Saisie des grammes : entier uniquement (les autres caractères sont ignorés)
const parseGrams = (v: string) => Math.min(MAX_GRAMS, Number.parseInt(v.replace(/\D/g, ''), 10) || 0);

const card = 'bg-slate-900 border border-slate-800 rounded-xl p-5';
const button =
  'bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-slate-700 rounded-lg px-3 py-1.5 text-sm flex items-center gap-1.5 disabled:opacity-50';
const primary = 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg px-3 py-2 text-sm flex items-center gap-1.5 disabled:opacity-50';
const cellInput =
  'w-16 bg-slate-950 border border-slate-700 rounded-md px-1.5 py-1 text-sm text-slate-100 text-right focus:border-emerald-500 outline-none';

export default function RationPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const { session, ready } = useSession();
  const isDietitian = session?.user.role === 'DIETITIAN';
  const [state, setState] = useState<RationState | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [input, setInput] = useState<RationInput>({ grams: {}, meals: {} });
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace('/login');
    else if (session.user.role !== 'DIETITIAN') router.replace('/journal');
  }, [ready, session, router]);

  useEffect(() => {
    if (!isDietitian) return;
    apiFetch<RationState>(`/api/users/${id}/ration`)
      .then(setState)
      .catch((err) => (err.status === 404 ? setNotFound(true) : toast.error(err.message)));
  }, [isDietitian, id]);

  const setSheet = (sheet: RationSheet) => setState((s) => (s ? { ...s, sheet } : s));

  // Modification de la structure (lignes, colonnes, repas) : le serveur renvoie le tableau à jour
  const mutate = async (key: string, path: string, method: 'POST' | 'DELETE', body?: unknown) => {
    setBusy(key);
    try {
      setSheet(await apiFetch<RationSheet>(path, { method, body }));
      return true;
    } catch (err: any) {
      toast.error(err.message);
      return false;
    } finally {
      setBusy(null);
    }
  };

  if (!isDietitian) return null;
  if (notFound) {
    return (
      <div className="max-w-4xl mx-auto p-6 text-slate-400">
        Patient introuvable. <Link href="/patients" className="text-emerald-400">Retour aux patients</Link>
      </div>
    );
  }
  if (!state) {
    return (
      <div className="flex justify-center p-12">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    );
  }

  const { patient, sheet, objectives } = state;
  const base = `/api/users/${patient.id}/ration`;

  return (
    <div className="max-w-7xl mx-auto space-y-6 p-6">
      <div>
        <Link href={`/patients/${patient.id}`} className="text-sm text-slate-400 hover:text-emerald-400 inline-flex items-center gap-1 mb-3">
          <ArrowLeft className="w-4 h-4" /> Fiche patient
        </Link>
        <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
          <Calculator className="w-6 h-6 text-emerald-400" /> Ration et répartition
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          {patient.firstName} {patient.lastName}
        </p>
      </div>

      {state.readOnly && (
        <p className="bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-sm text-slate-300 flex items-center gap-2">
          <Archive className="w-4 h-4 text-slate-400 flex-shrink-0" />
          Patient archivé : seules les répartitions enregistrées restent consultables.
        </p>
      )}

      <Objectives objectives={objectives} />

      {sheet && (
        <>
          <RationTable
            sheet={sheet}
            columns={state.columns}
            input={input}
            setInput={setInput}
            busy={busy}
            onAddRow={(foodId) => mutate('row', `${base}/rows`, 'POST', { foodId })}
            onDeleteRow={(rowId) => mutate(`row:${rowId}`, `${base}/rows/${rowId}`, 'DELETE')}
            onAddColumn={(key) => mutate('column', `${base}/columns`, 'POST', { key })}
            onDeleteColumn={(key) => mutate(`column:${key}`, `${base}/columns/${key}`, 'DELETE')}
            onAddMeal={(name) => mutate('meal', `${base}/meals`, 'POST', { name })}
            onDeleteMeal={async (name) => {
              if (await mutate(`meal:${name}`, `${base}/meals/${encodeURIComponent(name)}`, 'DELETE')) {
                // Les quantités de ce repas disparaissent avec la colonne
                setInput((i) => ({ ...i, meals: Object.fromEntries(Object.entries(i.meals).map(([r, m]) => [r, Object.fromEntries(Object.entries(m).filter(([k]) => k !== name))])) }));
              }
            }}
          />
          <TotalPanel sheet={sheet} columns={state.columns} input={input} objectives={objectives} />
          <Actions
            base={base}
            input={input}
            hasGrams={Object.values(input.grams).some((g) => g > 0)}
            hasMeals={Object.values(input.meals).some((m) => Object.values(m).some((g) => g > 0))}
            onSaved={(plan) => setState((s) => (s ? { ...s, plans: [plan, ...s.plans] } : s))}
          />
        </>
      )}

      <SavedPlans
        plans={state.plans}
        readOnly={state.readOnly}
        onSent={(plan) => setState((s) => (s ? { ...s, plans: s.plans.map((p) => (p.id === plan.id ? plan : p)) } : s))}
      />
    </div>
  );
}

// AET et répartition des macros du patient (surcharges de Clara comprises)
function Objectives({ objectives }: { objectives: RationState['objectives'] }) {
  const items = [
    { label: 'Protéines', pct: objectives.split.protein, grams: objectives.proteins },
    { label: 'Glucides', pct: objectives.split.carb, grams: objectives.carbs },
    { label: 'Lipides', pct: objectives.split.fat, grams: objectives.fats },
  ];
  // Fibres : objectif en grammes (hors répartition en %)
  return (
    <section className={`${card} flex flex-wrap gap-x-8 gap-y-3 items-center`}>
      <div>
        <p className="text-xs text-slate-500 uppercase tracking-wide">AET du patient</p>
        <p className="text-xl font-bold text-slate-100">{fmt(objectives.aet, 0)} kcal</p>
      </div>
      {items.map((m) => (
        <div key={m.label}>
          <p className="text-xs text-slate-500 uppercase tracking-wide">{m.label}</p>
          <p className="text-slate-100">
            <span className="font-semibold">{fmt(m.pct)} %</span> <span className="text-sm text-slate-400">· {fmt(m.grams)} g</span>
          </p>
        </div>
      ))}
      <div>
        <p className="text-xs text-slate-500 uppercase tracking-wide">Fibres</p>
        <p className="text-slate-100">
          <span className="font-semibold">{fmt(objectives.fiber)} g</span>
        </p>
      </div>
    </section>
  );
}

function RationTable({
  sheet,
  columns,
  input,
  setInput,
  busy,
  onAddRow,
  onDeleteRow,
  onAddColumn,
  onDeleteColumn,
  onAddMeal,
  onDeleteMeal,
}: {
  sheet: RationSheet;
  columns: RationState['columns'];
  input: RationInput;
  setInput: React.Dispatch<React.SetStateAction<RationInput>>;
  busy: string | null;
  onAddRow: (foodId: string) => Promise<boolean>;
  onDeleteRow: (rowId: string) => void;
  onAddColumn: (key: string) => void;
  onDeleteColumn: (key: string) => void;
  onAddMeal: (name: string) => Promise<boolean>;
  onDeleteMeal: (name: string) => void;
}) {
  const shown = sheet.nutrients.map((key) => columns.find((c) => c.key === key)).filter((c) => c !== undefined);
  const available = columns.filter((c) => !sheet.nutrients.includes(c.key));
  const totals = useMemo(() => computeTotals(sheet, input), [sheet, input]);
  const [adding, setAdding] = useState<'row' | 'meal' | null>(null);
  const [mealName, setMealName] = useState('');

  const setGrams = (rowId: string, v: string) => setInput((i) => ({ ...i, grams: { ...i.grams, [rowId]: parseGrams(v) } }));
  const setMeal = (rowId: string, meal: string, v: string) =>
    setInput((i) => ({ ...i, meals: { ...i.meals, [rowId]: { ...i.meals[rowId], [meal]: parseGrams(v) } } }));

  // Les fibres ne comptent pas dans les calories
  const macroKcal = { proteins: totals.macros.proteins * 4, fats: totals.macros.fats * 9, carbs: totals.macros.carbs * 4 } as Record<string, number>;
  const th = 'px-2 py-2 text-left text-xs font-semibold text-slate-400 whitespace-nowrap';
  const td = 'px-2 py-1.5 text-right tabular-nums whitespace-nowrap';

  return (
    <section className={`${card} space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-slate-100">Table de composition simplifiée — CIQUAL</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Saisissez le grammage (g, nombre entier) : la ligne se calcule. Répartissez-le ensuite sur les repas.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={button} onClick={() => setAdding(adding === 'row' ? null : 'row')}>
            <Plus className="w-4 h-4" /> Aliment
          </button>
          {available.length > 0 && (
            <select
              className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-emerald-400"
              value=""
              disabled={busy === 'column'}
              onChange={(e) => e.target.value && onAddColumn(e.target.value)}
              aria-label="Ajouter une colonne de nutriment"
            >
              <option value="">+ Nutriment…</option>
              {available.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label} ({c.unit})
                </option>
              ))}
            </select>
          )}
          <button className={button} onClick={() => setAdding(adding === 'meal' ? null : 'meal')}>
            <Plus className="w-4 h-4" /> Repas
          </button>
        </div>
      </div>

      {adding === 'row' && (
        <FoodPicker
          busy={busy === 'row'}
          onPick={async (foodId) => {
            if (await onAddRow(foodId)) setAdding(null);
          }}
          onClose={() => setAdding(null)}
        />
      )}
      {adding === 'meal' && (
        <form
          className="flex items-center gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (mealName.trim() && (await onAddMeal(mealName))) {
              setMealName('');
              setAdding(null);
            }
          }}
        >
          <input
            autoFocus
            value={mealName}
            onChange={(e) => setMealName(e.target.value)}
            maxLength={40}
            placeholder="Ex. Collation"
            className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-100 focus:border-emerald-500 outline-none"
          />
          <button className={button} disabled={busy === 'meal' || !mealName.trim()}>
            Ajouter
          </button>
          <button type="button" onClick={() => setAdding(null)} className="text-slate-500 hover:text-slate-200 p-1" aria-label="Annuler">
            <X className="w-4 h-4" />
          </button>
        </form>
      )}

      <div className="overflow-x-auto -mx-5 px-5">
        <table className="w-full text-sm text-slate-200 border-collapse">
          <thead>
            <tr className="border-b border-slate-700">
              <th className={th}>Aliments</th>
              <th className={`${th} text-right`}>Grammage (g)</th>
              {shown.map((c) => (
                <th key={c.key} className={`${th} text-right`}>
                  <span className="inline-flex items-center gap-1">
                    {c.label} ({c.unit})
                    {!c.fixed && (
                      <button
                        onClick={() => onDeleteColumn(c.key)}
                        disabled={busy === `column:${c.key}`}
                        className="text-slate-600 hover:text-rose-400"
                        aria-label={`Supprimer la colonne ${c.label}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </span>
                </th>
              ))}
              {sheet.meals.map((m, i) => (
                <th key={m} className={`${th} text-right ${i === 0 ? 'border-l border-slate-700' : ''}`}>
                  <span className="inline-flex items-center gap-1">
                    {m} (g)
                    <button onClick={() => onDeleteMeal(m)} disabled={busy === `meal:${m}`} className="text-slate-600 hover:text-rose-400" aria-label={`Supprimer le repas ${m}`}>
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                </th>
              ))}
              {sheet.meals.length > 0 && <th className={`${th} text-right`}>Réparti</th>}
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {sheet.rows.map((row) => {
              const g = input.grams[row.id] ?? 0;
              const split = sheet.meals.reduce((s, m) => s + (input.meals[row.id]?.[m] ?? 0), 0);
              return (
                <tr key={row.id} className="border-b border-slate-800 hover:bg-slate-800/40">
                  <td className="px-2 py-1.5 min-w-48">{row.name}</td>
                  <td className={td}>
                    <input
                      inputMode="numeric"
                      className={cellInput}
                      value={g || ''}
                      onChange={(e) => setGrams(row.id, e.target.value)}
                      aria-label={`Grammage : ${row.name}`}
                    />
                  </td>
                  {shown.map((c) => {
                    if (!g) return <td key={c.key} className={td} />;
                    const v = scaled(row.per100[c.key], g);
                    return (
                      <td key={c.key} className={td}>
                        {v === null ? (
                          <span className="text-amber-400" title="Valeur absente de la base CIQUAL (comptée 0)">
                            ?
                          </span>
                        ) : (
                          formatNutrient(v, c.key)
                        )}
                      </td>
                    );
                  })}
                  {sheet.meals.map((m, i) => (
                    <td key={m} className={`${td} ${i === 0 ? 'border-l border-slate-700' : ''}`}>
                      <input
                        inputMode="numeric"
                        className={cellInput}
                        value={input.meals[row.id]?.[m] || ''}
                        onChange={(e) => setMeal(row.id, m, e.target.value)}
                        aria-label={`${m} : ${row.name}`}
                      />
                    </td>
                  ))}
                  {sheet.meals.length > 0 && (
                    <td className={`${td} text-xs`}>
                      {(g > 0 || split > 0) && (
                        <span className={split === g ? 'text-emerald-400' : 'text-amber-400'} title={split === g ? 'Grammage entièrement réparti' : 'La somme des repas diffère du grammage'}>
                          {split} / {g} g
                        </span>
                      )}
                    </td>
                  )}
                  <td className="px-1">
                    <button
                      onClick={() => onDeleteRow(row.id)}
                      disabled={busy === `row:${row.id}`}
                      className="text-slate-600 hover:text-rose-400 p-1"
                      aria-label={`Supprimer la ligne ${row.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="text-slate-100 font-semibold">
            <tr className="border-t-2 border-slate-600">
              <td className="px-2 py-2">Total</td>
              <td className={td}>{totals.grams ? `${fmt(totals.grams, 0)} g` : ''}</td>
              {shown.map((c) => (
                <td key={c.key} className={td}>
                  {totals.grams ? formatNutrient(totals.values[c.key] ?? 0, c.key) : ''}
                  {totals.missing.has(c.key) && (
                    <span className="text-amber-400" title="Valeur(s) absente(s) de la base, comptées 0">
                      *
                    </span>
                  )}
                </td>
              ))}
              {sheet.meals.map((m, i) => (
                <td key={m} className={`${td} ${i === 0 ? 'border-l border-slate-700' : ''}`}>
                  {totals.meals[i]!.grams ? `${fmt(totals.meals[i]!.grams, 0)} g` : ''}
                </td>
              ))}
              {sheet.meals.length > 0 && <td />}
              <td />
            </tr>
            <tr className="text-emerald-300">
              <td className="px-2 py-2">Calories (kcal)</td>
              <td className={td}>{totals.grams ? fmt(totals.kcal, 0) : ''}</td>
              {shown.map((c) => (
                <td key={c.key} className={td}>
                  {totals.grams && c.key in macroKcal ? fmt(macroKcal[c.key]!, 0) : ''}
                </td>
              ))}
              {sheet.meals.map((m, i) => (
                <td key={m} className={`${td} ${i === 0 ? 'border-l border-slate-700' : ''}`}>
                  {totals.meals[i]!.grams ? fmt(totals.meals[i]!.kcal, 0) : ''}
                </td>
              ))}
              {sheet.meals.length > 0 && <td />}
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="text-xs text-slate-500">Calories = protides × 4 + glucides × 4 + lipides × 9 (les fibres ne comptent pas dans les calories).</p>
    </section>
  );
}

// Recherche d'un aliment dans la base CIQUAL (valeurs reprises de la base)
function FoodPicker({ busy, onPick, onClose }: { busy: boolean; onPick: (foodId: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const query = useDebounced(q.trim());
  const [results, setResults] = useState<Food[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const seq = useRef(0);

  useEffect(() => {
    const n = ++seq.current;
    setError('');
    if (query.length < 2) {
      setResults(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    apiFetch<Food[]>(`/api/foods/search?ciqual=1&q=${encodeURIComponent(query)}`)
      .then((r) => n === seq.current && setResults(r))
      .catch((err) => n === seq.current && setError(err.message))
      .finally(() => n === seq.current && setLoading(false));
  }, [query]);

  // Résultats encore affichés pendant qu'une nouvelle saisie est en cours
  const typing = q.trim() !== query;

  return (
    <div className="border border-slate-700 rounded-lg p-3 space-y-2 bg-slate-950/50">
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          // Entrée : premier résultat
          e.preventDefault();
          if (!typing && results?.[0] && !busy) onPick(results[0].id);
        }}
      >
        <Search className="w-4 h-4 text-slate-500 shrink-0" />
        <input
          autoFocus
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && onClose()}
          placeholder="Rechercher un aliment CIQUAL (ex. lait demi-écrémé)…"
          aria-label="Rechercher un aliment CIQUAL"
          className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-100 focus:border-emerald-500 outline-none"
        />
        {(loading || typing) && q.trim().length >= 2 && <Loader2 className="w-4 h-4 animate-spin text-slate-500 shrink-0" />}
        <button type="button" onClick={onClose} className="text-slate-500 hover:text-slate-200 p-1" aria-label="Fermer">
          <X className="w-4 h-4" />
        </button>
      </form>
      {q.trim().length === 1 && <p className="text-xs text-slate-500">Tapez au moins 2 lettres.</p>}
      {error && <p className="text-sm text-rose-400">Recherche impossible : {error}</p>}
      {results && q.trim().length >= 2 && (
        <ul className="max-h-64 overflow-y-auto divide-y divide-slate-800">
          {results.length === 0 && !loading && <li className="text-sm text-slate-500 py-2">Aucun aliment trouvé.</li>}
          {results.map((f) => (
            <li key={f.id}>
              <button
                type="button"
                disabled={busy}
                onClick={() => onPick(f.id)}
                className="w-full text-left py-2 px-1 text-sm text-slate-200 hover:text-emerald-400 flex flex-wrap justify-between gap-x-3 disabled:opacity-50"
              >
                <span>{f.name}</span>
                <span className="text-xs text-slate-500 whitespace-nowrap">
                  P {fmt(f.proteins)} · L {fmt(f.fats)} · G {fmt(f.carbs)} g / 100 g
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Encart « Total » : calories et macros comparées aux objectifs, autres colonnes, totaux par repas
function TotalPanel({
  sheet,
  columns,
  input,
  objectives,
}: {
  sheet: RationSheet;
  columns: RationState['columns'];
  input: RationInput;
  objectives: RationState['objectives'];
}) {
  const totals = useMemo(() => computeTotals(sheet, input), [sheet, input]);
  const kcal = totals.kcal;
  const macros = [
    { key: 'proteins', label: 'Protides', grams: totals.macros.proteins, target: objectives.proteins, pct: objectives.split.protein, kcalPerG: 4 },
    { key: 'carbs', label: 'Glucides', grams: totals.macros.carbs, target: objectives.carbs, pct: objectives.split.carb, kcalPerG: 4 },
    { key: 'fats', label: 'Lipides', grams: totals.macros.fats, target: objectives.fats, pct: objectives.split.fat, kcalPerG: 9 },
    { key: 'fiber', label: 'Fibres', grams: totals.macros.fiber, target: objectives.fiber, pct: null, kcalPerG: null },
  ];
  const others = sheet.nutrients
    .filter((k) => !(MACRO_KEYS as readonly string[]).includes(k))
    .map((k) => columns.find((c) => c.key === k))
    .filter((c) => c !== undefined);
  const meals = totals.meals.filter((m) => m.grams > 0);
  const gap = (v: number) => (Math.abs(v) < 0.05 ? 'text-emerald-400' : v > 0 ? 'text-amber-400' : 'text-sky-400');

  return (
    <section className={`${card} space-y-5`}>
      <h2 className="font-semibold text-slate-100">Total</h2>
      {totals.grams === 0 ? (
        <p className="text-sm text-slate-500">Renseignez au moins un grammage pour voir le total.</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-lg border border-slate-700 p-3">
              <p className="text-xs text-slate-500 uppercase tracking-wide">Calories</p>
              <p className="text-lg font-bold text-slate-100">{fmt(kcal, 0)} kcal</p>
              <p className="text-xs text-slate-400">
                AET {fmt(objectives.aet, 0)} kcal · écart{' '}
                <span className={gap(kcal - objectives.aet)}>
                  {signed(kcal - objectives.aet)} kcal ({signed(objectives.aet ? ((kcal - objectives.aet) / objectives.aet) * 100 : 0, 1)} %)
                </span>
              </p>
            </div>
            {macros.map((m) => (
              <div key={m.key} className="rounded-lg border border-slate-700 p-3">
                <p className="text-xs text-slate-500 uppercase tracking-wide">{m.label}</p>
                <p className="text-lg font-bold text-slate-100">
                  {fmt(m.grams)} g{' '}
                  {m.kcalPerG !== null && <span className="text-sm font-normal text-slate-400">· {fmt(kcal ? ((m.grams * m.kcalPerG) / kcal) * 100 : 0)} %</span>}
                </p>
                <p className="text-xs text-slate-400">
                  objectif {fmt(m.target)} g{m.pct !== null && ` · ${fmt(m.pct)} %`} · écart <span className={gap(m.grams - m.target)}>{signed(m.grams - m.target, 1)} g</span>
                </p>
              </div>
            ))}
          </div>

          {others.length > 0 && (
            <p className="text-sm text-slate-300 flex flex-wrap gap-x-5 gap-y-1">
              {others.map((c) => (
                <span key={c.key}>
                  {c.label} : <span className="font-semibold text-slate-100">{formatNutrient(totals.values[c.key] ?? 0, c.key)} {c.unit}</span>
                  {totals.missing.has(c.key) && (
                    <span className="text-amber-400" title="Valeur(s) absente(s) de la base, comptées 0">
                      *
                    </span>
                  )}
                </span>
              ))}
            </p>
          )}
          {totals.missing.size > 0 && <p className="text-xs text-amber-400">* valeur(s) absente(s) de la base CIQUAL, comptée(s) 0.</p>}
        </>
      )}

      {meals.length > 0 && (
        <div className="overflow-x-auto">
          <h3 className="text-sm font-semibold text-slate-300 mb-2">Par repas</h3>
          <table className="text-sm text-slate-200">
            <thead>
              <tr className="text-xs text-slate-400 border-b border-slate-700">
                <th className="text-left px-2 py-1.5">Repas</th>
                <th className="text-right px-2 py-1.5">Calories</th>
                <th className="text-right px-2 py-1.5">Protides</th>
                <th className="text-right px-2 py-1.5">Lipides</th>
                <th className="text-right px-2 py-1.5">Glucides</th>
                <th className="text-right px-2 py-1.5">Fibres</th>
                {others.map((c) => (
                  <th key={c.key} className="text-right px-2 py-1.5 whitespace-nowrap">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {meals.map((m) => (
                <tr key={m.name} className="border-b border-slate-800 tabular-nums">
                  <td className="px-2 py-1.5">{m.name}</td>
                  <td className="px-2 py-1.5 text-right">{fmt(m.kcal, 0)} kcal</td>
                  <td className="px-2 py-1.5 text-right">{fmt(m.proteins)} g</td>
                  <td className="px-2 py-1.5 text-right">{fmt(m.fats)} g</td>
                  <td className="px-2 py-1.5 text-right">{fmt(m.carbs)} g</td>
                  <td className="px-2 py-1.5 text-right">{fmt(m.fiber)} g</td>
                  {others.map((c) => (
                    <td key={c.key} className="px-2 py-1.5 text-right whitespace-nowrap">
                      {formatNutrient(m.values[c.key] ?? 0, c.key)} {c.unit}
                      {m.missing.has(c.key) && (
                        <span className="text-amber-400" title="Valeur(s) absente(s) de la base, comptées 0">
                          *
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// Export PDF (sans enregistrer) et enregistrement de la répartition
function Actions({
  base,
  input,
  hasGrams,
  hasMeals,
  onSaved,
}: {
  base: string;
  input: RationInput;
  hasGrams: boolean;
  hasMeals: boolean;
  onSaved: (plan: RationPlan) => void;
}) {
  const [busy, setBusy] = useState<'pdf' | 'save' | null>(null);

  const exportPdf = async () => {
    setBusy('pdf');
    try {
      await downloadRationPdf(`${base}/pdf`, input, rationPlanFileName(new Date().toISOString()));
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    setBusy('save');
    try {
      onSaved(await apiFetch<RationPlan>(`${base}/plans`, { method: 'POST', body: input }));
      toast.success('Répartition enregistrée');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-wrap justify-end gap-2">
      <button onClick={exportPdf} disabled={!hasMeals || busy !== null} className={button} title={hasMeals ? undefined : 'Renseignez des quantités dans les colonnes repas'}>
        {busy === 'pdf' ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />} Exporter les repas en PDF
      </button>
      <button onClick={save} disabled={!hasGrams || busy !== null} className={primary}>
        {busy === 'save' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Enregistrer la répartition
      </button>
    </div>
  );
}

// Répartitions enregistrées pour ce patient : PDF et envoi par message
function SavedPlans({ plans, readOnly, onSent }: { plans: RationPlan[]; readOnly: boolean; onSent: (plan: RationPlan) => void }) {
  const [sending, setSending] = useState<string | null>(null);

  const send = async (plan: RationPlan) => {
    setSending(plan.id);
    try {
      onSent(await apiFetch<RationPlan>(`/api/ration-plans/${plan.id}/send`, { method: 'POST' }));
      toast.success('Plan envoyé au patient');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSending(null);
    }
  };

  const open = (plan: RationPlan) => openAuthFile(rationPlanPdfPath(plan)).catch((err) => toast.error(err.message));

  return (
    <section className={`${card} space-y-3`}>
      <h2 className="font-semibold text-slate-100">Répartitions enregistrées</h2>
      {plans.length === 0 ? (
        <p className="text-sm text-slate-500">Aucune répartition enregistrée pour ce patient.</p>
      ) : (
        <ul className="divide-y divide-slate-800">
          {plans.map((plan) => {
            const v = plan.data.total.values;
            return (
              <li key={plan.id} className="py-2.5 flex flex-wrap items-center gap-3">
                <FileText className="w-4 h-4 text-slate-500" />
                <div className="flex-1 min-w-48">
                  <p className="text-sm text-slate-100">
                    {new Date(plan.createdAt).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}
                  </p>
                  <p className="text-xs text-slate-500">
                    {fmt(plan.data.total.kcal, 0)} kcal · P {fmt(v.proteins ?? 0)} g · L {fmt(v.fats ?? 0)} g · G {fmt(v.carbs ?? 0)} g · F {fmt(v.fiber ?? 0)} g
                    {plan.sentAt && ` · envoyé le ${new Date(plan.sentAt).toLocaleDateString('fr-FR')}`}
                  </p>
                </div>
                <button onClick={() => open(plan)} className={button}>
                  <FileDown className="w-4 h-4" /> PDF
                </button>
                {!readOnly && (
                  <button onClick={() => send(plan)} disabled={sending === plan.id} className={button}>
                    {sending === plan.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} {plan.sentAt ? 'Renvoyer' : 'Envoyer au patient'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
