'use client';

import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Check, ChefHat, ChevronLeft, ChevronRight, Loader2, Plus, Trash2, Utensils } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { MEAL_LABELS, portionMacros, recipeTotals, todayKey, type MealType, type PlannedMeal } from '@/lib/types';

const MEALS: MealType[] = ['BREAKFAST', 'LUNCH', 'SNACK', 'DINNER'];
export const parseKey = (key: string) => new Date(`${key}T12:00:00`);
export const addDays = (key: string, n: number) => {
  const d = parseKey(key);
  d.setDate(d.getDate() + n);
  return todayKey(d);
};
// Lundi de la semaine d'un jour
export const mondayOf = (key: string) => addDays(key, -((parseKey(key).getDay() + 6) % 7));
export const fmt = (n: number, digits = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: digits });

// kcal d'un élément prévu (null : recette supprimée)
function plannedKcal(p: PlannedMeal) {
  if (p.recipe) return (recipeTotals(p.recipe).calories * (p.portions ?? 1)) / p.recipe.servings;
  if (p.food && p.grams) return portionMacros(p.food, p.grams).calories;
  return null;
}

export function WeekNav({ from, onChange }: { from: string; onChange: (from: string) => void }) {
  const current = mondayOf(todayKey());
  const label = `${parseKey(from).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} – ${parseKey(addDays(from, 6)).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`;
  return (
    <div className="flex items-center justify-center gap-2">
      <button onClick={() => onChange(addDays(from, -7))} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800" aria-label="Semaine précédente">
        <ChevronLeft className="w-5 h-5" />
      </button>
      <span className="text-sm font-medium text-slate-200 min-w-[13rem] text-center">Semaine du {label}</span>
      <button onClick={() => onChange(addDays(from, 7))} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800" aria-label="Semaine suivante">
        <ChevronRight className="w-5 h-5" />
      </button>
      {from !== current && (
        <button onClick={() => onChange(current)} className="text-xs text-emerald-400 hover:underline ml-2">
          Cette semaine
        </button>
      )}
    </div>
  );
}

// Grille de la semaine (7 jours × 4 repas). Sans callbacks : lecture seule (fiche de Clara).
// `targetCalories` (AET du patient) : le total d'un jour qui la dépasse s'affiche en rouge.
export function WeekGrid({
  from,
  entries,
  busy = null,
  targetCalories,
  onAdd,
  onRemove,
  onLog,
}: {
  from: string;
  entries: PlannedMeal[] | null;
  busy?: string | null;
  targetCalories?: number | null;
  onAdd?: (date: string, mealType: MealType) => void;
  onRemove?: (id: string) => void;
  onLog?: (id: string) => void;
}) {
  if (!entries) {
    return (
      <div className="flex justify-center p-12">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    );
  }
  const today = todayKey();
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {days.map((day) => {
        const ofDay = entries.filter((e) => e.date.slice(0, 10) === day);
        const kcal = ofDay.reduce((a, e) => a + (plannedKcal(e) ?? 0), 0);
        return (
          <section key={day} className={`bg-slate-900 rounded-xl border p-4 space-y-3 ${day === today ? 'border-emerald-500/50' : 'border-slate-800'}`}>
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-semibold text-slate-100 first-letter:uppercase">
                {parseKey(day).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' })}
                {day === today && <span className="ml-2 text-xs font-normal text-emerald-400">aujourd&apos;hui</span>}
              </h2>
              {kcal > 0 &&
                (targetCalories && kcal > targetCalories ? (
                  <span className="text-xs font-semibold text-rose-400" title={`Au-delà de l’objectif de ${fmt(targetCalories)} kcal`}>
                    ≈ {fmt(kcal)} kcal
                  </span>
                ) : (
                  <span className="text-xs text-slate-400">≈ {fmt(kcal)} kcal</span>
                ))}
            </div>
            {MEALS.map((mealType) => {
              const items = ofDay.filter((e) => e.mealType === mealType);
              if (!onAdd && items.length === 0) return null;
              return (
                <div key={mealType}>
                  <div className="flex items-center justify-between">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{MEAL_LABELS[mealType]}</h3>
                    {onAdd && (
                      <button
                        onClick={() => onAdd(day, mealType)}
                        className="p-0.5 text-slate-500 hover:text-emerald-400"
                        aria-label={`Prévoir un ${MEAL_LABELS[mealType].toLowerCase()} le ${day}`}
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  {items.length > 0 && (
                    <ul className="mt-1 space-y-1">
                      {items.map((e) => (
                        <PlannedRow
                          key={e.id}
                          entry={e}
                          busy={busy === e.id}
                          onRemove={onRemove && (() => onRemove(e.id))}
                          onLog={onLog && day <= today ? () => onLog(e.id) : undefined}
                        />
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
            {!onAdd && ofDay.length === 0 && <p className="text-xs text-slate-500">Rien de prévu.</p>}
          </section>
        );
      })}
    </div>
  );
}

function PlannedRow({ entry: e, busy, onRemove, onLog }: { entry: PlannedMeal; busy: boolean; onRemove?: () => void; onLog?: () => void }) {
  const kcal = plannedKcal(e);
  const qty = e.portions !== null ? `${fmt(e.portions ?? 1, 2)} portion${(e.portions ?? 1) > 1 ? 's' : ''}` : `${fmt(e.grams ?? 0)} g`;
  return (
    <li className={`group flex items-center gap-2 text-sm rounded-lg bg-slate-950/60 border border-slate-800 px-2 py-1.5 ${e.loggedAt ? 'opacity-60' : ''}`}>
      {e.portions !== null ? <ChefHat className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> : <Utensils className="w-3.5 h-3.5 text-slate-500 shrink-0" />}
      <span className="flex-1 min-w-0">
        <span className="block truncate text-slate-100" title={e.name}>
          {e.name}
        </span>
        <span className="block text-[11px] text-slate-500">
          {qty}
          {kcal !== null ? ` · ${fmt(kcal)} kcal` : ' · recette supprimée'}
        </span>
      </span>
      {e.loggedAt ? (
        <Check className="w-4 h-4 text-emerald-400 shrink-0" aria-label="Ajouté au journal" />
      ) : (
        onLog &&
        kcal !== null && (
          <button onClick={onLog} disabled={busy} className="text-[11px] text-emerald-400 hover:underline shrink-0 disabled:opacity-50" title="Ajouter au journal alimentaire">
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Mangé'}
          </button>
        )
      )}
      {onRemove && (
        <button onClick={onRemove} disabled={busy} className="p-0.5 text-slate-600 hover:text-rose-400 shrink-0" aria-label="Retirer du planning">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      )}
    </li>
  );
}

// Planning d'un patient sur sa fiche (Clara, lecture seule)
export function PatientPlanning({ patientId }: { patientId: string }) {
  const [from, setFrom] = useState(() => mondayOf(todayKey()));
  const [entries, setEntries] = useState<PlannedMeal[] | null>(null);

  const load = useCallback(() => {
    setEntries(null);
    apiFetch<PlannedMeal[]>(`/api/users/${patientId}/planning?from=${from}`)
      .then(setEntries)
      .catch((err) => toast.error(err.message));
  }, [patientId, from]);

  useEffect(load, [load]);

  return (
    <div className="space-y-4">
      <WeekNav from={from} onChange={setFrom} />
      <WeekGrid from={from} entries={entries} />
    </div>
  );
}
