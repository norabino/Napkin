'use client';

import { useState } from 'react';
import { ChefHat, ChevronDown, Coffee, Cookie, Moon, Sun, Trash2, type LucideIcon } from 'lucide-react';
import { MEAL_LABELS, portionMacros, type MealItem, type MealType } from '@/lib/types';

// Ordre chronologique de la journée (MEAL_LABELS suit l'ordre de l'enum)
const MEAL_ORDER: MealType[] = ['BREAKFAST', 'LUNCH', 'SNACK', 'DINNER'];
const MEAL_ICONS: Record<MealType, LucideIcon> = { BREAKFAST: Coffee, LUNCH: Sun, SNACK: Cookie, DINNER: Moon };

type Macros = ReturnType<typeof portionMacros>;
type Entry = { kind: 'food'; item: MealItem } | { kind: 'recipe'; id: string; name: string; portions: number; items: MealItem[] };

const sumMacros = (items: MealItem[]): Macros =>
  items.reduce(
    (acc, i) => {
      const m = portionMacros(i.food, i.weightInGrams);
      return { calories: acc.calories + m.calories, proteins: acc.proteins + m.proteins, carbs: acc.carbs + m.carbs, fats: acc.fats + m.fats };
    },
    { calories: 0, proteins: 0, carbs: 0, fats: 0 }
  );

const fmtG = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
const portionsLabel = (n: number) => `${fmtG(n)} portion${n > 1 ? 's' : ''}`;

// Repas → entrées : un aliment seul, ou une recette consommée qui regroupe ses ingrédients
function groupByMeal(items: MealItem[]) {
  const meals = new Map<MealType, Entry[]>();
  const recipes = new Map<string, Extract<Entry, { kind: 'recipe' }>>();
  for (const item of items) {
    const entries = meals.get(item.mealType) ?? [];
    meals.set(item.mealType, entries);
    const lr = item.loggedRecipe;
    if (!lr) {
      entries.push({ kind: 'food', item });
      continue;
    }
    let group = recipes.get(lr.id);
    if (!group) {
      group = { kind: 'recipe', id: lr.id, name: lr.name, portions: lr.portions, items: [] };
      recipes.set(lr.id, group);
      entries.push(group);
    }
    group.items.push(item);
  }
  return MEAL_ORDER.filter((m) => meals.has(m)).map((m) => ({ meal: m, entries: meals.get(m)! }));
}

// Journal d'une journée, regroupé par repas. Sans `onRemoveItem` / `onRemoveRecipe` : lecture seule.
// `compact` : affichage allégé (fiche patient de Clara), lignes simples et recettes discrètes.
export default function DayJournal({
  items,
  onRemoveItem,
  onRemoveRecipe,
  compact = false,
}: {
  items: MealItem[];
  onRemoveItem?: (id: string) => void;
  onRemoveRecipe?: (loggedRecipeId: string) => void;
  compact?: boolean;
}) {
  return (
    <div className={compact ? 'space-y-3' : 'space-y-5'}>
      {groupByMeal(items).map(({ meal, entries }) => {
        const Icon = MEAL_ICONS[meal];
        const kcal = sumMacros(entries.flatMap((e) => (e.kind === 'food' ? [e.item] : e.items))).calories;
        return (
          <div key={meal}>
            <div className={`flex items-center justify-between ${compact ? 'mb-1' : 'mb-2'}`}>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400 flex items-center gap-1.5">
                <Icon className="w-3.5 h-3.5 text-emerald-400" /> {MEAL_LABELS[meal]}
              </h3>
              <span className="text-xs text-slate-500">{Math.round(kcal)} kcal</span>
            </div>
            <div className={compact ? 'divide-y divide-slate-800/70' : 'space-y-2'}>
              {entries.map((e) =>
                compact ? (
                  e.kind === 'food' ? (
                    <CompactFoodRow key={e.item.id} item={e.item} />
                  ) : (
                    <CompactRecipeRow key={e.id} entry={e} />
                  )
                ) : e.kind === 'food' ? (
                  <FoodRow key={e.item.id} item={e.item} onRemove={onRemoveItem} />
                ) : (
                  <RecipeBlock key={e.id} entry={e} onRemove={onRemoveRecipe} onRemoveItem={onRemoveItem} />
                )
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function CompactFoodRow({ item }: { item: MealItem }) {
  return (
    <div className="flex items-center gap-3 py-1.5 text-sm">
      <span className="flex-1 min-w-0 truncate text-slate-300">{item.food.name}</span>
      <span className="text-xs text-slate-500 shrink-0">{fmtG(item.weightInGrams)} g</span>
      <span className="text-xs text-slate-400 w-16 text-right shrink-0">{Math.round(portionMacros(item.food, item.weightInGrams).calories)} kcal</span>
    </div>
  );
}

// Recette en version discrète : une ligne repérée par la toque, ingrédients dépliables
function CompactRecipeRow({ entry }: { entry: Extract<Entry, { kind: 'recipe' }> }) {
  const [open, setOpen] = useState(false);
  const kcal = sumMacros(entry.items).calories;
  return (
    <div className="py-1.5 text-sm">
      <button onClick={() => setOpen((v) => !v)} className="w-full flex items-center gap-3 text-left" aria-expanded={open}>
        <span className="flex-1 min-w-0 truncate text-slate-200 flex items-center gap-1.5">
          <ChefHat className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="truncate">{entry.name}</span>
          <ChevronDown className={`w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
        <span className="text-xs text-slate-500 shrink-0">{portionsLabel(entry.portions)}</span>
        <span className="text-xs text-slate-400 w-16 text-right shrink-0">{Math.round(kcal)} kcal</span>
      </button>
      {open && (
        <ul className="mt-1 ml-1.5 pl-3.5 border-l border-emerald-500/30 space-y-0.5">
          {entry.items.map((item) => (
            <li key={item.id} className="flex items-center gap-3 text-xs">
              <span className="flex-1 min-w-0 truncate text-slate-400">{item.food.name}</span>
              <span className="text-slate-500 shrink-0">{fmtG(item.weightInGrams)} g</span>
              <span className="text-slate-500 w-16 text-right shrink-0">{Math.round(portionMacros(item.food, item.weightInGrams).calories)} kcal</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FoodRow({ item, onRemove }: { item: MealItem; onRemove?: (id: string) => void }) {
  const m = portionMacros(item.food, item.weightInGrams);
  return (
    <div className="flex justify-between items-center gap-3 bg-slate-950/40 border border-slate-800 rounded-xl px-3 py-2.5">
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-200 truncate">
          {item.food.name} <span className="text-xs text-emerald-400">({fmtG(item.weightInGrams)} g)</span>
        </p>
        <p className="text-xs text-slate-400">
          {Math.round(m.calories)} kcal | P : {m.proteins.toFixed(1)} g • G : {m.carbs.toFixed(1)} g • L : {m.fats.toFixed(1)} g
        </p>
      </div>
      {onRemove && (
        <button
          onClick={() => onRemove(item.id)}
          className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors shrink-0"
          aria-label={`Supprimer ${item.food.name}`}
        >
          <Trash2 className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

// Encart d'une recette consommée : total en tête, barre de répartition P/G/L, ingrédients dépliables
function RecipeBlock({
  entry,
  onRemove,
  onRemoveItem,
}: {
  entry: Extract<Entry, { kind: 'recipe' }>;
  onRemove?: (id: string) => void;
  onRemoveItem?: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [armed, setArmed] = useState(false);
  const total = sumMacros(entry.items);
  const kcalP = total.proteins * 4;
  const kcalC = total.carbs * 4;
  const kcalF = total.fats * 9;
  const kcalSum = kcalP + kcalC + kcalF || 1;

  const remove = () => {
    if (!armed) {
      setArmed(true);
      setTimeout(() => setArmed(false), 3000);
      return;
    }
    onRemove?.(entry.id);
  };

  return (
    <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 overflow-hidden">
      <div className="flex items-center gap-3 px-3 pt-3 pb-2">
        <div className="w-10 h-10 rounded-lg bg-emerald-500/15 border border-emerald-500/20 flex items-center justify-center shrink-0">
          <ChefHat className="w-5 h-5 text-emerald-400" />
        </div>
        <button onClick={() => setOpen((v) => !v)} className="flex-1 min-w-0 text-left" aria-expanded={open}>
          <p className="text-sm font-semibold text-slate-100 truncate flex items-center gap-2">
            {entry.name}
            <span className="text-[10px] font-medium uppercase tracking-wide text-emerald-300 bg-emerald-500/15 rounded px-1.5 py-0.5 shrink-0">Recette</span>
          </p>
          <p className="text-xs text-slate-400">
            {portionsLabel(entry.portions)} · {entry.items.length} ingrédient{entry.items.length > 1 ? 's' : ''}
          </p>
        </button>
        <div className="text-right shrink-0">
          <p className="text-base font-bold text-slate-100 leading-tight">{Math.round(total.calories)}</p>
          <p className="text-[10px] text-slate-500">kcal</p>
        </div>
        <button
          onClick={() => setOpen((v) => !v)}
          className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg shrink-0"
          aria-label={open ? 'Masquer les ingrédients' : 'Voir les ingrédients'}
        >
          <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {onRemove && (
          <button
            onClick={remove}
            className={`rounded-lg shrink-0 text-xs transition-colors ${armed ? 'px-2 py-1 text-rose-300 bg-rose-500/15' : 'p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10'}`}
            aria-label={`Retirer la recette ${entry.name}`}
          >
            {armed ? 'Retirer ?' : <Trash2 className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Répartition des calories de la recette */}
      <div className="px-3 pb-3 space-y-1.5">
        <div className="flex h-1.5 rounded-full overflow-hidden bg-slate-800" aria-hidden>
          <div className="bg-blue-500" style={{ width: `${(kcalP / kcalSum) * 100}%` }} />
          <div className="bg-amber-500" style={{ width: `${(kcalC / kcalSum) * 100}%` }} />
          <div className="bg-rose-500" style={{ width: `${(kcalF / kcalSum) * 100}%` }} />
        </div>
        <p className="text-[11px] text-slate-400 flex gap-3">
          <span><span className="inline-block w-2 h-2 rounded-full bg-blue-500 mr-1" />P {fmtG(total.proteins)} g</span>
          <span><span className="inline-block w-2 h-2 rounded-full bg-amber-500 mr-1" />G {fmtG(total.carbs)} g</span>
          <span><span className="inline-block w-2 h-2 rounded-full bg-rose-500 mr-1" />L {fmtG(total.fats)} g</span>
        </p>
      </div>

      {open && (
        <ul className="border-t border-emerald-500/15 bg-slate-950/50 divide-y divide-slate-800/70">
          {entry.items.map((item) => {
            const m = portionMacros(item.food, item.weightInGrams);
            return (
              <li key={item.id} className="group flex items-center gap-3 pl-[3.75rem] pr-3 py-2 text-xs">
                <span className="flex-1 min-w-0 truncate text-slate-300">{item.food.name}</span>
                <span className="text-slate-500 shrink-0">{fmtG(item.weightInGrams)} g</span>
                <span className="text-slate-400 w-16 text-right shrink-0">{Math.round(m.calories)} kcal</span>
                {onRemoveItem && (
                  <button
                    onClick={() => onRemoveItem(item.id)}
                    className="p-1 text-slate-600 hover:text-rose-400 rounded shrink-0 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
                    aria-label={`Retirer ${item.food.name} de la recette`}
                    title="Je n'en ai pas mangé"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
