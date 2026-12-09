'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { Archive, Loader2, Pencil, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { normalizeSearch } from '@/lib/search';
import { cn } from '@/lib/cn';
import type { Food } from '@/lib/types';
import Empty from './Empty';
import { SkeletonBlock, SkeletonRows } from '@/components/Skeleton';

// Aliments créés par Clara (« Mes recettes et aliments » → Aliments) : nom, macros pour 100 g, fibres, sel,
// fer et calcium facultatifs. Recherchables par tous les patients (encart « Aliments créés par Clara »).
// Kcal calculées à partir des macros (P × 4 + G × 4 + L × 9, fibres exclues), comme côté serveur
// (backend/src/dietitianFoods.ts). Supprimer un aliment déjà dans un journal ou une recette l'archive.

export interface DietitianFood extends Food {
  archivedAt: string | null;
  _count: { mealItems: number; recipeIngredients: number };
}

const fmt = (n: number | null | undefined, digits = 1) => (n === null || n === undefined ? '—' : n.toLocaleString('fr-FR', { maximumFractionDigits: digits }));
const kcalOf = (p: number, c: number, f: number) => Math.round((p * 4 + c * 4 + f * 9) * 10) / 10;

export default function DietitianFoods() {
  const [foods, setFoods] = useState<DietitianFood[] | null>(null);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<DietitianFood | 'new' | null>(null);

  useEffect(() => {
    apiFetch<DietitianFood[]>('/api/dietitian-foods')
      .then(setFoods)
      .catch((err) => toast.error(err.message));
  }, []);

  const upsert = (food: DietitianFood) =>
    setFoods((list) => (list ? [...list.filter((f) => f.id !== food.id), food].sort((a, b) => a.name.localeCompare(b.name, 'fr')) : list));

  const remove = async (food: DietitianFood) => {
    try {
      const res = await apiFetch<{ deleted?: true; archived?: true; food?: DietitianFood }>(`/api/dietitian-foods/${food.id}`, { method: 'DELETE' });
      if (res.archived && res.food) {
        upsert(res.food);
        toast.success('Aliment archivé : il est utilisé dans un journal ou une recette, il n’est plus proposé dans la recherche.');
      } else {
        setFoods((list) => list?.filter((f) => f.id !== food.id) ?? list);
        toast.success('Aliment supprimé');
      }
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const restore = async (food: DietitianFood) => {
    try {
      upsert(await apiFetch<DietitianFood>(`/api/dietitian-foods/${food.id}`, { method: 'PUT', body: { restore: true } }));
      toast.success('Aliment rétabli');
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  if (!foods) return (
      <SkeletonBlock>
        <SkeletonRows rows={5} />
      </SkeletonBlock>
    );

  const q = normalizeSearch(search);
  const shown = foods.filter((f) => !q || normalizeSearch(f.name).includes(q));
  const active = shown.filter((f) => !f.archivedAt);
  const archived = shown.filter((f) => f.archivedAt);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex-1 min-w-[12rem] flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-lg px-3 py-2">
          <Search className="w-4 h-4 text-slate-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher un aliment" className="flex-1 bg-transparent text-sm text-slate-100 focus:outline-none" />
        </label>
        <button
          onClick={() => setEditing('new')}
          className="text-sm font-medium bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 px-4 py-2 rounded-lg border border-emerald-500/20 flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Créer un aliment
        </button>
      </div>
      <p className="text-sm text-slate-400">
        Vos aliments sont proposés à tous vos patients dans la recherche (encart « Aliments créés par Clara ») et dans vos recettes. Valeurs pour 100 g ; les
        calories sont calculées à partir des macros.
      </p>

      {foods.length === 0 ? (
        <Empty icon={Plus} title="Aucun aliment créé pour le moment" compact>
          Créez un aliment avec son nom et ses macros pour 100 g : vos patients pourront l’ajouter à leur journal.
        </Empty>
      ) : (
        <>
          <FoodTable foods={active} onEdit={setEditing} onRemove={remove} />
          {archived.length > 0 && (
            <details className="bg-slate-900 border border-slate-800 rounded-xl px-4 py-3">
              <summary className="cursor-pointer text-sm text-slate-400 flex items-center gap-1.5">
                <Archive className="w-4 h-4" /> Archivés ({archived.length}) : utilisés dans un journal ou une recette, plus proposés dans la recherche
              </summary>
              <div className="mt-3">
                <FoodTable foods={archived} onEdit={setEditing} onRestore={restore} />
              </div>
            </details>
          )}
        </>
      )}

      {editing && (
        <FoodForm
          food={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(f) => {
            upsert(f);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function FoodTable({
  foods,
  onEdit,
  onRemove,
  onRestore,
}: {
  foods: DietitianFood[];
  onEdit: (f: DietitianFood) => void;
  onRemove?: (f: DietitianFood) => void;
  onRestore?: (f: DietitianFood) => void;
}) {
  const [armed, setArmed] = useState<string | null>(null);
  if (foods.length === 0) return <p className="text-sm text-slate-500">Aucun aliment ne correspond à la recherche.</p>;
  return (
    <div className="overflow-x-auto bg-slate-900 border border-slate-800 rounded-xl">
      <table className="w-full min-w-[44rem] text-sm tabular-nums">
        <thead>
          <tr className="text-xs text-slate-500 border-b border-slate-800">
            <th className="text-left font-medium px-3 py-2">Aliment (100 g)</th>
            <th className="text-right font-medium">kcal</th>
            <th className="text-right font-medium">Prot.</th>
            <th className="text-right font-medium">Gluc.</th>
            <th className="text-right font-medium">Lip.</th>
            <th className="text-right font-medium">Fibres</th>
            <th className="text-right font-medium">Sel</th>
            <th className="text-right font-medium">Fer</th>
            <th className="text-right font-medium">Calcium</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {foods.map((f) => {
            const used = f._count.mealItems + f._count.recipeIngredients;
            return (
              <tr key={f.id} className="border-t border-slate-800/60 text-slate-200">
                <td className="px-3 py-2">
                  {f.name}
                  {used > 0 && (
                    <span className="block text-[11px] text-slate-500">
                      {f._count.mealItems} journal{f._count.mealItems > 1 ? 'x' : ''} · {f._count.recipeIngredients} recette{f._count.recipeIngredients > 1 ? 's' : ''}
                    </span>
                  )}
                </td>
                <td className="text-right">{fmt(f.calories, 0)}</td>
                <td className="text-right">{fmt(f.proteins)} g</td>
                <td className="text-right">{fmt(f.carbs)} g</td>
                <td className="text-right">{fmt(f.fats)} g</td>
                <td className="text-right">{f.fiber === null || f.fiber === undefined ? '—' : `${fmt(f.fiber)} g`}</td>
                <td className="text-right">{f.salt === null || f.salt === undefined ? '—' : `${fmt(f.salt, 2)} g`}</td>
                <td className="text-right">{f.iron === null || f.iron === undefined ? '—' : `${fmt(f.iron, 2)} mg`}</td>
                <td className="text-right">{f.calcium === null || f.calcium === undefined ? '—' : `${fmt(f.calcium, 0)} mg`}</td>
                <td className="px-2 py-1 text-right whitespace-nowrap">
                  <button onClick={() => onEdit(f)} className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-400 hover:bg-slate-800" aria-label={`Modifier ${f.name}`}>
                    <Pencil className="w-4 h-4" />
                  </button>
                  {onRestore && (
                    <button onClick={() => onRestore(f)} className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-400 hover:bg-slate-800" aria-label={`Rétablir ${f.name}`} title="Rétablir">
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  )}
                  {onRemove &&
                    (armed === f.id ? (
                      <button
                        onClick={() => {
                          setArmed(null);
                          onRemove(f);
                        }}
                        className="text-xs text-rose-400 border border-rose-500/30 hover:bg-rose-500/10 rounded-lg px-2 py-1"
                      >
                        {used > 0 ? 'Archiver ?' : 'Supprimer ?'}
                      </button>
                    ) : (
                      <button
                        onClick={() => setArmed(f.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800"
                        aria-label={`${used > 0 ? 'Archiver' : 'Supprimer'} ${f.name}`}
                        title={used > 0 ? 'Utilisé : sera archivé' : 'Supprimer'}
                      >
                        {used > 0 ? <Archive className="w-4 h-4" /> : <Trash2 className="w-4 h-4" />}
                      </button>
                    ))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const FIELDS = [
  { key: 'proteins', label: 'Protéines', unit: 'g', required: true },
  { key: 'carbs', label: 'Glucides', unit: 'g', required: true },
  { key: 'fats', label: 'Lipides', unit: 'g', required: true },
  { key: 'fiber', label: 'Fibres', unit: 'g', required: false },
  { key: 'salt', label: 'Sel', unit: 'g', required: false },
  { key: 'iron', label: 'Fer', unit: 'mg', required: false },
  { key: 'calcium', label: 'Calcium', unit: 'mg', required: false },
] as const;
type FieldKey = (typeof FIELDS)[number]['key'];

const toInput = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v).replace('.', ','));
const toNum = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')));

// Création ou modification d'un aliment (fenêtre, panneau du bas sur téléphone)
function FoodForm({ food, onClose, onSaved }: { food: DietitianFood | null; onClose: () => void; onSaved: (f: DietitianFood) => void }) {
  const [name, setName] = useState(food?.name ?? '');
  const [values, setValues] = useState<Record<FieldKey, string>>(() => Object.fromEntries(FIELDS.map((f) => [f.key, toInput(food?.[f.key])])) as Record<FieldKey, string>);
  const [saving, setSaving] = useState(false);
  const [errorField, setErrorField] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const p = toNum(values.proteins) ?? 0;
  const c = toNum(values.carbs) ?? 0;
  const f = toNum(values.fats) ?? 0;
  const kcal = [p, c, f].every(Number.isFinite) ? kcalOf(p, c, f) : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorField(null);
    try {
      const body = { name, ...Object.fromEntries(FIELDS.map((x) => [x.key, toNum(values[x.key])])) };
      const saved = await apiFetch<DietitianFood>(food ? `/api/dietitian-foods/${food.id}` : '/api/dietitian-foods', { method: food ? 'PUT' : 'POST', body });
      toast.success(food ? 'Aliment modifié' : 'Aliment créé');
      onSaved(saved);
    } catch (err: any) {
      toast.error(err.message);
      setErrorField(err.data?.field ?? null);
      setSaving(false);
    }
  };

  const input = (bad: boolean) =>
    cn('w-full bg-slate-950 border rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500', bad ? 'border-rose-500' : 'border-slate-700');

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-sm p-0 sm:p-4" onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="food-form-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
        className="touch-ui w-full sm:max-w-lg max-h-[90vh] overflow-y-auto bg-slate-900 border border-slate-800 rounded-t-2xl sm:rounded-2xl p-4 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="food-form-title" className="text-base font-semibold text-slate-100">
            {food ? 'Modifier l’aliment' : 'Créer un aliment'}
          </h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-100" aria-label="Fermer">
            <X className="w-5 h-5" />
          </button>
        </div>
        <label className="block space-y-1">
          <span className="text-xs text-slate-400">Nom</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required autoFocus className={input(errorField === 'name')} />
        </label>
        <div>
          <p className="text-xs text-slate-400 mb-1.5">Pour 100 g (les champs facultatifs peuvent rester vides)</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {FIELDS.map((x) => (
              <label key={x.key} className="block space-y-1">
                <span className="text-xs text-slate-400">
                  {x.label} ({x.unit}){!x.required && <span className="text-slate-600"> · facultatif</span>}
                </span>
                <input
                  value={values[x.key]}
                  onChange={(e) => setValues((v) => ({ ...v, [x.key]: e.target.value }))}
                  inputMode="decimal"
                  required={x.required}
                  className={input(errorField === x.key)}
                />
              </label>
            ))}
          </div>
        </div>
        <p className="text-sm text-slate-300">
          Calories : <span className="font-semibold text-slate-100">{kcal === null ? '—' : `${fmt(kcal, 1)} kcal`}</span>
          <span className="text-xs text-slate-500"> pour 100 g (P × 4 + G × 4 + L × 9)</span>
        </p>
        {food && food._count.mealItems + food._count.recipeIngredients > 0 && (
          <p className="text-xs text-amber-400">Cet aliment est déjà utilisé : les journaux et recettes concernés suivront les nouvelles valeurs.</p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="text-sm text-slate-300 border border-slate-700 hover:bg-slate-800 rounded-lg px-3 py-1.5">
            Annuler
          </button>
          <button
            type="submit"
            disabled={saving}
            className="text-sm font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-50 rounded-lg px-3 py-1.5 flex items-center gap-1.5"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} {food ? 'Enregistrer' : 'Créer'}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}
