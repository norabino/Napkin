'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, ChefHat, ChevronDown, ChevronLeft, ChevronRight, ChevronsUpDown, GripVertical, Loader2, NotebookPen, Plus, Trash2, Utensils } from 'lucide-react';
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

// Grille de la semaine (7 jours × 4 repas), jours dépliables (aujourd'hui ouvert). Sans callbacks : lecture seule.
// `targetCalories` (AET du patient) : le total d'un jour qui la dépasse s'affiche en rouge.
// `onDropToday` : un repas glissé (poignée ⋮⋮, souris ou doigt) sur « Journal d'aujourd'hui » y est ajouté.
type Drag = { entry: PlannedMeal; x: number; y: number; over: boolean };

export function WeekGrid({
  from,
  entries,
  busy = null,
  targetCalories,
  onAdd,
  onRemove,
  onLog,
  onDropToday,
}: {
  from: string;
  entries: PlannedMeal[] | null;
  busy?: string | null;
  targetCalories?: number | null;
  onAdd?: (date: string, mealType: MealType) => void;
  onRemove?: (id: string) => void;
  onLog?: (id: string) => void;
  onDropToday?: (id: string) => void;
}) {
  const today = todayKey();
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const [open, setOpen] = useState<Set<string>>(() => new Set([today]));
  const [drag, setDrag] = useState<Drag | null>(null);
  const dropRef = useRef<HTMLDivElement>(null);

  // Nouvelle semaine : aujourd'hui ouvert s'il en fait partie
  useEffect(() => setOpen(new Set([todayKey()])), [from]);

  if (!entries) {
    return (
      <div className="flex justify-center p-12">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    );
  }

  const isOver = (x: number, y: number) => {
    const r = dropRef.current?.getBoundingClientRect();
    return Boolean(r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
  };
  const dragHandlers = onDropToday
    ? {
        start: (entry: PlannedMeal, x: number, y: number) => setDrag({ entry, x, y, over: false }),
        move: (x: number, y: number) => setDrag((d) => (d ? { ...d, x, y, over: isOver(x, y) } : d)),
        end: (x: number, y: number) => {
          if (drag && isOver(x, y)) onDropToday(drag.entry.id);
          setDrag(null);
        },
      }
    : undefined;

  const allOpen = days.every((d) => open.has(d));
  const toggle = (day: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(day)) next.delete(day);
      else next.add(day);
      return next;
    });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button onClick={() => setOpen(allOpen ? new Set() : new Set(days))} className="min-h-10 text-sm text-slate-300 hover:text-emerald-400 flex items-center gap-1.5 px-2">
          <ChevronsUpDown className="w-4 h-4" /> {allOpen ? 'Tout replier' : 'Tout déplier'}
        </button>
      </div>

      {onDropToday && (
        <div
          ref={dropRef}
          className={`sticky z-20 rounded-xl border-2 border-dashed px-4 py-3 text-sm flex items-center gap-2 transition-colors ${
            drag ? (drag.over ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200' : 'border-emerald-500/60 bg-slate-900/95 text-slate-200') : 'border-slate-700 bg-slate-900/90 text-slate-400'
          }`}
          style={{ top: 'calc(var(--header-h, 0px) + 0.5rem)' }}
        >
          <NotebookPen className="w-4 h-4 shrink-0" />
          {drag ? (drag.over ? `Lâchez pour ajouter « ${drag.entry.name} » au journal d’aujourd’hui` : 'Glissez ici pour ajouter au journal d’aujourd’hui') : 'Journal d’aujourd’hui : glissez un repas ici (poignée ⋮⋮) pour l’ajouter'}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 items-start">
        {days.map((day) => {
          const ofDay = entries.filter((e) => e.date.slice(0, 10) === day);
          const kcal = ofDay.reduce((a, e) => a + (plannedKcal(e) ?? 0), 0);
          const expanded = open.has(day);
          return (
            <section key={day} className={`bg-slate-900 rounded-xl border ${day === today ? 'border-emerald-500/50' : 'border-slate-800'}`}>
              <button onClick={() => toggle(day)} aria-expanded={expanded} className="w-full min-h-12 flex items-center justify-between gap-2 px-4 py-3 text-left">
                <span className="font-semibold text-slate-100 first-letter:uppercase">
                  {parseKey(day).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' })}
                  {day === today && <span className="ml-2 text-xs font-normal text-emerald-400">aujourd&apos;hui</span>}
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  {ofDay.length > 0 && !expanded && <span className="text-xs text-slate-500">{ofDay.length} prévu{ofDay.length > 1 ? 's' : ''}</span>}
                  {kcal > 0 &&
                    (targetCalories && kcal > targetCalories ? (
                      <span className="text-xs font-semibold text-rose-400" title={`Au-delà de l’objectif de ${fmt(targetCalories)} kcal`}>
                        ≈ {fmt(kcal)} kcal
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">≈ {fmt(kcal)} kcal</span>
                    ))}
                  <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                </span>
              </button>
              {expanded && (
                <div className="px-4 pb-4 space-y-3">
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
                              className="w-9 h-9 -mr-2 flex items-center justify-center text-slate-500 hover:text-emerald-400"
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
                                dragging={drag?.entry.id === e.id}
                                drag={dragHandlers}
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
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Fantôme du repas glissé */}
      {drag && (
        <div
          className="fixed z-[60] pointer-events-none rounded-lg bg-slate-800 border border-emerald-500 text-sm text-slate-100 px-3 py-2 shadow-xl max-w-[16rem] truncate"
          style={{ left: drag.x, top: drag.y, transform: 'translate(-50%, -120%)' }}
        >
          {drag.entry.name}
        </div>
      )}
    </div>
  );
}

function PlannedRow({
  entry: e,
  busy,
  dragging,
  drag,
  onRemove,
  onLog,
}: {
  entry: PlannedMeal;
  busy: boolean;
  dragging: boolean;
  drag?: { start: (e: PlannedMeal, x: number, y: number) => void; move: (x: number, y: number) => void; end: (x: number, y: number) => void };
  onRemove?: () => void;
  onLog?: () => void;
}) {
  const kcal = plannedKcal(e);
  const qty = e.portions !== null ? `${fmt(e.portions ?? 1, 2)} portion${(e.portions ?? 1) > 1 ? 's' : ''}` : `${fmt(e.grams ?? 0)} g`;
  const canDrag = drag && kcal !== null;
  return (
    <li className={`group flex items-center gap-2 text-sm rounded-lg bg-slate-950/60 border border-slate-800 px-2 py-1.5 ${e.loggedAt ? 'opacity-60' : ''} ${dragging ? 'ring-2 ring-emerald-500' : ''}`}>
      {canDrag && (
        <span
          role="button"
          tabIndex={-1}
          aria-label={`Glisser « ${e.name} » vers le journal d’aujourd’hui`}
          className="touch-none cursor-grab active:cursor-grabbing w-8 h-9 -ml-1 flex items-center justify-center text-slate-500 hover:text-emerald-400 shrink-0"
          onPointerDown={(ev) => {
            ev.preventDefault();
            ev.currentTarget.setPointerCapture(ev.pointerId);
            drag.start(e, ev.clientX, ev.clientY);
          }}
          onPointerMove={(ev) => ev.currentTarget.hasPointerCapture(ev.pointerId) && drag.move(ev.clientX, ev.clientY)}
          onPointerUp={(ev) => drag.end(ev.clientX, ev.clientY)}
          onPointerCancel={() => drag.end(-1, -1)}
        >
          <GripVertical className="w-4 h-4" />
        </span>
      )}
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
          <button onClick={onLog} disabled={busy} className="min-h-9 px-1 text-xs text-emerald-400 hover:underline shrink-0 disabled:opacity-50" title="Ajouter au journal alimentaire">
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Mangé'}
          </button>
        )
      )}
      {onRemove && (
        <button onClick={onRemove} disabled={busy} className="w-9 h-9 flex items-center justify-center text-slate-600 hover:text-rose-400 shrink-0" aria-label="Retirer du planning">
          <Trash2 className="w-4 h-4" />
        </button>
      )}
    </li>
  );
}
