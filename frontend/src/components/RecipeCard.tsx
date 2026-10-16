'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { ChefHat, Loader2, NotebookPen } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { MEAL_LABELS, defaultMealType, recipeTotals, todayKey, type MealType, type Recipe } from '@/lib/types';

const fmt = (n: number, digits = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: digits });

// Carte d'une recette : ingrédients, valeurs totales et par portion.
// `canLog` (patient) : bouton « Ajouter à mon journal » (portions + repas, journal du jour).
export default function RecipeCard({ recipe, canLog = false, actions }: { recipe: Recipe; canLog?: boolean; actions?: React.ReactNode }) {
  const total = recipeTotals(recipe);
  const perPortion = {
    calories: total.calories / recipe.servings,
    proteins: total.proteins / recipe.servings,
    carbs: total.carbs / recipe.servings,
    fats: total.fats / recipe.servings,
  };

  return (
    <div className="bg-slate-950/70 border border-emerald-500/30 rounded-xl p-3 space-y-3 text-sm text-slate-200">
      <div className="flex justify-between items-start gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-slate-100 flex items-center gap-1.5">
            <ChefHat className="w-4 h-4 text-emerald-400 shrink-0" /> <span className="truncate">{recipe.name}</span>
          </p>
          <p className="text-xs text-slate-400">
            {recipe.servings} portion{recipe.servings > 1 ? 's' : ''} · {fmt(total.calories)} kcal au total
          </p>
        </div>
        {actions}
      </div>

      <div className="grid grid-cols-4 gap-1.5 text-center">
        {(
          [
            ['kcal', perPortion.calories, 0, ''],
            ['Prot.', perPortion.proteins, 1, ' g'],
            ['Gluc.', perPortion.carbs, 1, ' g'],
            ['Lip.', perPortion.fats, 1, ' g'],
          ] as const
        ).map(([label, value, digits, unit]) => (
          <div key={label} className="bg-slate-900 rounded-lg py-1.5">
            <span className="block text-[10px] text-slate-400">{label}</span>
            <span className="font-semibold text-slate-100 text-xs">
              {fmt(value, digits)}
              {unit}
            </span>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-slate-500 -mt-2">Valeurs par portion</p>

      <details>
        <summary className="cursor-pointer text-xs text-slate-400 hover:text-slate-200">Ingrédients ({recipe.ingredients.length})</summary>
        <ul className="mt-1.5 space-y-0.5 text-xs">
          {recipe.ingredients.map((i) => (
            <li key={i.id} className="flex justify-between gap-3">
              <span className="truncate text-slate-300">{i.food.name}</span>
              <span className="text-slate-400 shrink-0">{fmt(i.weightInGrams, 1)} g</span>
            </li>
          ))}
        </ul>
      </details>

      {recipe.instructions && (
        <details>
          <summary className="cursor-pointer text-xs text-slate-400 hover:text-slate-200">Préparation</summary>
          <p className="mt-1.5 text-xs text-slate-300 whitespace-pre-line">{recipe.instructions}</p>
        </details>
      )}

      {canLog && <LogRecipeForm recipe={recipe} />}
    </div>
  );
}

function LogRecipeForm({ recipe }: { recipe: Recipe }) {
  const [open, setOpen] = useState(false);
  const [portions, setPortions] = useState('1');
  const [mealType, setMealType] = useState<MealType>(defaultMealType());
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = Number.parseFloat(portions.replace(',', '.'));
    if (!(value > 0)) return toast.error('Nombre de portions invalide.');
    setSaving(true);
    try {
      await apiFetch(`/api/recipes/${recipe.id}/log`, { method: 'POST', body: { date: todayKey(), mealType, portions: value } });
      toast.success(`« ${recipe.name} » ajoutée au journal (${MEAL_LABELS[mealType].toLowerCase()})`);
      setOpen(false);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const field = 'bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100 focus:border-emerald-500 outline-none';

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg py-1.5 text-xs flex items-center justify-center gap-1.5"
      >
        <NotebookPen className="w-3.5 h-3.5" /> Ajouter à mon journal
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
      <label className="text-[11px] text-slate-400">
        Portions
        <input type="text" inputMode="decimal" value={portions} onChange={(e) => setPortions(e.target.value)} className={`${field} block w-16 mt-0.5`} />
      </label>
      <label className="text-[11px] text-slate-400">
        Repas
        <select value={mealType} onChange={(e) => setMealType(e.target.value as MealType)} className={`${field} block mt-0.5`}>
          {(Object.keys(MEAL_LABELS) as MealType[]).map((m) => (
            <option key={m} value={m}>
              {MEAL_LABELS[m]}
            </option>
          ))}
        </select>
      </label>
      <button disabled={saving} className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg px-3 py-1.5 text-xs disabled:opacity-50 flex items-center gap-1">
        {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Ajouter aujourd&apos;hui
      </button>
      <button type="button" onClick={() => setOpen(false)} className="text-xs text-slate-400 px-2 py-1.5">
        Annuler
      </button>
    </form>
  );
}
