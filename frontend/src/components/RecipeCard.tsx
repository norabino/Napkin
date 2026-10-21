'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import Link from 'next/link';
import { Check, ChefHat, ExternalLink, Loader2, NotebookPen, Tag } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import {
  MEAL_LABELS,
  RECIPE_CATEGORY_LABELS,
  RECIPE_TAGS,
  RECIPE_TAG_LABELS,
  mealTypeForCategory,
  recipeTotals,
  todayKey,
  type MealType,
  type Recipe,
  type RecipeCategory,
  type RecipeTag,
} from '@/lib/types';

const fmt = (n: number, digits = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: digits });

// Carte d'une recette : ingrédients, valeurs totales et par portion.
// Carte complète affichée dans les Discussions ; « Voir la recette » ouvre la vue détaillée.
// `canLog` (patient) : bouton « Ajouter à mon journal alimentaire » (portions + repas, journal du jour).
// `onCategoryChange` (auteur de la recette) : la catégorie devient un sélecteur.
export default function RecipeCard({
  recipe,
  canLog = false,
  actions,
  onCategoryChange,
}: {
  recipe: Recipe;
  canLog?: boolean;
  actions?: React.ReactNode;
  onCategoryChange?: (recipe: Recipe) => void;
}) {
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
          <p className="text-xs text-slate-400 flex flex-wrap items-center gap-x-1.5 gap-y-1">
            <CategoryBadge recipe={recipe} onChange={onCategoryChange} />
            <span>
              {recipe.servings} portion{recipe.servings > 1 ? 's' : ''} · {fmt(total.calories)} kcal au total
            </span>
          </p>
        </div>
        {actions ?? (
          <Link href={`/recipes/${recipe.id}`} className="text-xs text-emerald-400 hover:underline flex items-center gap-1 shrink-0">
            <ExternalLink className="w-3.5 h-3.5" /> Voir
          </Link>
        )}
      </div>

      <RecipeTags recipe={recipe} />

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

const badge = 'text-[10px] font-semibold uppercase tracking-wide text-emerald-300 bg-emerald-500/15 border border-emerald-500/25 rounded px-1.5 py-0.5';

// Catégorie de la recette ; modifiable par son auteur (enregistrée immédiatement)
export function CategoryBadge({ recipe, onChange }: { recipe: Recipe; onChange?: (recipe: Recipe) => void }) {
  const [saving, setSaving] = useState(false);
  if (!onChange) return <span className={badge}>{RECIPE_CATEGORY_LABELS[recipe.category]}</span>;

  const change = async (category: RecipeCategory) => {
    setSaving(true);
    try {
      onChange(await apiFetch<Recipe>(`/api/recipes/${recipe.id}`, { method: 'PATCH', body: { category } }));
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <select
      value={recipe.category}
      disabled={saving}
      onChange={(e) => change(e.target.value as RecipeCategory)}
      className={`${badge} cursor-pointer outline-none disabled:opacity-50`}
      aria-label="Catégorie de la recette"
      title="Changer la catégorie"
    >
      {(Object.keys(RECIPE_CATEGORY_LABELS) as RecipeCategory[]).map((c) => (
        <option key={c} value={c}>
          {RECIPE_CATEGORY_LABELS[c]}
        </option>
      ))}
    </select>
  );
}

const tagChip = 'text-[11px] font-medium text-sky-300 bg-sky-500/15 border border-sky-500/25 rounded-full px-2 py-0.5 inline-flex items-center gap-1';

// Étiquettes de tri d'une recette. Lecture seule (rien si aucune) ;
// avec `onChange` (auteur de la recette) : tout le catalogue, enregistré à chaque clic.
export function RecipeTags({ recipe, onChange }: { recipe: Recipe; onChange?: (recipe: Recipe) => void }) {
  const [saving, setSaving] = useState(false);

  if (!onChange) {
    if (recipe.tags.length === 0) return null;
    return (
      <ul className="flex flex-wrap gap-1.5" aria-label="Étiquettes">
        {RECIPE_TAGS.filter((t) => recipe.tags.includes(t)).map((t) => (
          <li key={t} className={tagChip}>
            <Tag className="w-3 h-3" /> {RECIPE_TAG_LABELS[t]}
          </li>
        ))}
      </ul>
    );
  }

  const toggle = async (tag: RecipeTag) => {
    const tags = recipe.tags.includes(tag) ? recipe.tags.filter((t) => t !== tag) : [...recipe.tags, tag];
    setSaving(true);
    try {
      onChange(await apiFetch<Recipe>(`/api/recipes/${recipe.id}`, { method: 'PATCH', body: { tags } }));
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return <TagPicker value={recipe.tags} onToggle={toggle} disabled={saving} />;
}

// Catalogue des étiquettes en pastilles à cocher (création et vue détaillée de l'auteur)
export function TagPicker({ value, onToggle, disabled }: { value: RecipeTag[]; onToggle: (tag: RecipeTag) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Étiquettes">
      {RECIPE_TAGS.map((t) => {
        const on = value.includes(t);
        return (
          <button
            key={t}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onToggle(t)}
            className={`text-xs rounded-full px-2.5 py-1 border inline-flex items-center gap-1 transition-colors disabled:opacity-60 ${
              on ? 'bg-sky-500/20 border-sky-500/50 text-sky-200 font-semibold' : 'border-slate-700 text-slate-400 hover:border-sky-500/50 hover:text-slate-200'
            }`}
          >
            {on ? <Check className="w-3 h-3" /> : <Tag className="w-3 h-3" />} {RECIPE_TAG_LABELS[t]}
          </button>
        );
      })}
    </div>
  );
}

export function LogRecipeForm({ recipe }: { recipe: Recipe }) {
  const [open, setOpen] = useState(false);
  const [portions, setPortions] = useState('1');
  const [mealType, setMealType] = useState<MealType>(() => mealTypeForCategory(recipe.category));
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
        <NotebookPen className="w-3.5 h-3.5" /> Ajouter à mon journal alimentaire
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
