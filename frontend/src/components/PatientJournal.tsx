'use client';

import { Fragment, useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { ArrowLeft, Bike, ChefHat, Droplet, History, Loader2, Utensils } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSocketEvent } from '@/lib/socket';
import {
  GLUCOSE_MOMENTS,
  MEAL_LABELS,
  formatDuration,
  glucoseLevel,
  hydrationLevel,
  portionMacros,
  sumMacros,
  todayKey,
  type DayLog,
  type HistoryDay,
  type MealItem,
  type NutrientTarget,
  type User,
} from '@/lib/types';
import { MEAL_ICONS, groupByMeal } from './DayJournal';
import NutrientTracking from './NutrientTracking';
import { cn } from '@/lib/cn';

const fmt = (n: number, digits = 1) => n.toLocaleString('fr-FR', { maximumFractionDigits: digits });
const parseKey = (key: string) => new Date(`${key}T12:00:00`);
const TONE = { ok: 'text-emerald-400', warn: 'text-amber-400', bad: 'text-rose-400' };
type Macros = ReturnType<typeof sumMacros>;

const dayLabel = (key: string) =>
  key === todayKey() ? 'aujourd’hui' : parseKey(key).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

// Onglet Journal de la fiche (Clara, lecture seule) : le journal d'un jour en tableau (aliments, recettes et
// leurs ingrédients, totaux face aux objectifs, hydratation, activité, glycémie, suivi spécifique), et un
// bouton Historique qui liste les jours renseignés : un clic sur un jour l'affiche dans le même tableau.
// `until` : archive, figée à la date de fin de prise en charge.
export default function PatientJournal({ patient, nutrientTargets, until }: { patient: User; nutrientTargets: NutrientTarget[]; until?: Date | null }) {
  const lastDay = until ? todayKey(until) : todayKey();
  const [day, setDay] = useState(lastDay);
  const [mode, setMode] = useState<'day' | 'history'>('day');

  return (
    <section className="bg-slate-900 p-5 rounded-xl border border-slate-800 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2 first-letter:uppercase">
          {mode === 'history' ? (
            <>
              <History className="w-5 h-5 text-emerald-400" /> Historique des journaux
            </>
          ) : (
            <>
              <Utensils className="w-5 h-5 text-emerald-400" /> Journal {day === todayKey() ? 'd’aujourd’hui' : `du ${dayLabel(day)}`}
            </>
          )}
        </h2>
        <div className="flex gap-2">
          {mode === 'day' && day !== lastDay && (
            <button onClick={() => setDay(lastDay)} className="text-sm text-slate-300 border border-slate-700 hover:bg-slate-800 rounded-lg px-3 py-1.5">
              {until ? 'Dernier jour suivi' : 'Aujourd’hui'}
            </button>
          )}
          <button
            onClick={() => setMode(mode === 'day' ? 'history' : 'day')}
            aria-pressed={mode === 'history'}
            className="text-sm text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/10 rounded-lg px-3 py-1.5 flex items-center gap-1.5"
          >
            {mode === 'day' ? (
              <>
                <History className="w-4 h-4" /> Historique
              </>
            ) : (
              <>
                <ArrowLeft className="w-4 h-4" /> Retour au journal
              </>
            )}
          </button>
        </div>
      </div>

      {mode === 'history' ? (
        <HistoryTable
          patient={patient}
          selected={day}
          onPick={(d) => {
            setDay(d);
            setMode('day');
          }}
        />
      ) : (
        <DayTable patient={patient} day={day} nutrientTargets={nutrientTargets} live={!until && day === todayKey()} />
      )}
    </section>
  );
}

function DayTable({ patient, day, nutrientTargets, live }: { patient: User; day: string; nutrientTargets: NutrientTarget[]; live: boolean }) {
  const [log, setLog] = useState<DayLog | null>(null);

  const load = useCallback(() => {
    apiFetch<DayLog>(`/api/users/${patient.id}/logs/${day}`)
      .then(setLog)
      .catch((err) => toast.error(err.message));
  }, [patient.id, day]);
  useEffect(() => {
    setLog(null);
    load();
  }, [load]);

  // Journal du jour : mis à jour en direct quand le patient saisit
  useSocketEvent<{ patientId: string }>('log_updated', ({ patientId }) => {
    if (live && patientId === patient.id) load();
  });

  if (!log) return <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />;

  const totals = sumMacros(log.items);
  const targets = { calories: patient.targetCalories, proteins: patient.targetProteins, carbs: patient.targetCarbs, fats: patient.targetFats, fiber: patient.targetFiber };
  // Énergie des macros (les fibres ne comptent pas dans les calories)
  const energy = totals.proteins * 4 + totals.carbs * 4 + totals.fats * 9;
  const pct = (value: number, of: number) => (of > 0 ? Math.round((value / of) * 100) : null);
  const share = (grams: number, kcalPerGram: number) => (energy > 0 ? `${Math.round(((grams * kcalPerGram) / energy) * 100)} %` : '—');
  const water = hydrationLevel(log.water);
  const activityMinutes = log.activities.reduce((sum, a) => sum + a.minutes, 0);
  const showGlucose = patient.tags.includes('DIABETES') || log.glucose.length > 0;

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto -mx-1 px-1">
        <table className="w-full min-w-[40rem] text-sm tabular-nums">
          <thead>
            <tr className="text-xs text-slate-500 border-b border-slate-800">
              <th className="text-left font-medium py-2">Aliment</th>
              <th className="text-right font-medium py-2">Quantité</th>
              <th className="text-right font-medium py-2">kcal</th>
              <th className="text-right font-medium py-2">Prot.</th>
              <th className="text-right font-medium py-2">Gluc.</th>
              <th className="text-right font-medium py-2">Lip.</th>
              <th className="text-right font-medium py-2">Fibres</th>
            </tr>
          </thead>
          <tbody>
            {log.items.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-6 text-center text-slate-500">
                  Rien de saisi ce jour-là.
                </td>
              </tr>
            ) : (
              groupByMeal(log.items).map(({ meal, entries }) => {
                const Icon = MEAL_ICONS[meal];
                const mealTotals = sumMacros(entries.flatMap((e) => (e.kind === 'food' ? [e.item] : e.items)));
                return (
                  <Fragment key={meal}>
                    <tr className="bg-slate-950/60 border-t border-slate-800">
                      <th scope="rowgroup" className="text-left py-1.5 pl-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                        <span className="inline-flex items-center gap-1.5">
                          <Icon className="w-3.5 h-3.5" /> {MEAL_LABELS[meal]}
                        </span>
                      </th>
                      <td />
                      <MacroCells m={mealTotals} className="text-xs font-semibold text-slate-300" />
                    </tr>
                    {entries.map((e) =>
                      e.kind === 'food' ? (
                        <FoodRow key={e.item.id} item={e.item} />
                      ) : (
                        <Fragment key={e.id}>
                          <tr className="border-t border-slate-800/60">
                            <td className="py-1.5 pl-2 text-slate-100">
                              <span className="inline-flex items-center gap-1.5">
                                <ChefHat className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> {e.name}
                              </span>
                            </td>
                            <td className="text-right text-slate-400">
                              {fmt(e.portions)} portion{e.portions > 1 ? 's' : ''}
                            </td>
                            <MacroCells m={sumMacros(e.items)} className="text-slate-200" />
                          </tr>
                          {e.items.map((item) => (
                            <FoodRow key={item.id} item={item} nested />
                          ))}
                        </Fragment>
                      )
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
          <tfoot className="border-t-2 border-slate-700">
            <tr>
              <th scope="row" className="text-left py-1.5 font-semibold text-slate-100">
                Total du jour
              </th>
              <td />
              <MacroCells m={totals} className="font-semibold text-slate-100" />
            </tr>
            <tr className="text-slate-400">
              <th scope="row" className="text-left py-1 font-normal">
                Objectif
              </th>
              <td />
              <MacroCells m={targets} />
            </tr>
            <tr>
              <th scope="row" className="text-left py-1 font-normal text-slate-400">
                % de l&apos;objectif
              </th>
              <td />
              {(['calories', 'proteins', 'carbs', 'fats', 'fiber'] as const).map((k) => {
                const p = pct(totals[k], targets[k]);
                return (
                  <td key={k} className={cn('text-right', k === 'calories' && p !== null && p > 100 ? 'text-rose-400 font-semibold' : 'text-slate-300')}>
                    {p === null ? '—' : `${p} %`}
                  </td>
                );
              })}
            </tr>
            <tr className="text-slate-500 text-xs">
              <th scope="row" className="text-left py-1 font-normal">
                Part des kcal
              </th>
              <td />
              <td className="text-right">—</td>
              <td className="text-right">{share(totals.proteins, 4)}</td>
              <td className="text-right">{share(totals.carbs, 4)}</td>
              <td className="text-right">{share(totals.fats, 9)}</td>
              <td className="text-right">—</td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Le reste de la journée : hydratation, activité, glycémie */}
      <dl className={cn('grid gap-3', showGlucose ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
        <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-3">
          <dt className="text-xs text-slate-500 flex items-center gap-1.5">
            <Droplet className="w-3.5 h-3.5" /> Hydratation
          </dt>
          <dd className="mt-1 text-sm">
            {log.water === null ? (
              <span className="text-slate-500">Non renseignée</span>
            ) : (
              <>
                <span className="font-semibold text-slate-100">{fmt(log.water, 2)} L</span>{' '}
                {water && <span className={TONE[water.tone]}>· {water.label}</span>}
              </>
            )}
          </dd>
        </div>
        <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-3">
          <dt className="text-xs text-slate-500 flex items-center gap-1.5">
            <Bike className="w-3.5 h-3.5" /> Activité physique
          </dt>
          <dd className="mt-1 text-sm">
            {log.activities.length === 0 ? (
              <span className="text-slate-500">Aucune activité déclarée</span>
            ) : (
              <>
                <span className="font-semibold text-slate-100">{formatDuration(activityMinutes)}</span>
                <span className="block text-xs text-slate-400">{log.activities.map((a) => `${a.name} ${formatDuration(a.minutes)}`).join(' · ')}</span>
              </>
            )}
          </dd>
        </div>
        {showGlucose && (
          <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-3">
            <dt className="text-xs text-slate-500">Glycémie</dt>
            <dd className="mt-1 text-sm">
              {log.glucose.length === 0 ? (
                <span className="text-slate-500">Aucun relevé</span>
              ) : (
                <ul className="space-y-0.5">
                  {log.glucose.map((g) => (
                    <li key={g.id} className="text-xs text-slate-400">
                      {g.time} · {GLUCOSE_MOMENTS[g.moment]} ·{' '}
                      <span className={TONE[glucoseLevel(g.value, g.moment).tone]}>{g.value.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} g/L</span>
                    </li>
                  ))}
                </ul>
              )}
            </dd>
          </div>
        )}
      </dl>

      <NutrientTracking
        targets={nutrientTargets}
        items={log.items}
        title="Suivi spécifique"
        subtitle="Nutriments activés par les étiquettes ou par un repère posé, sur le journal de ce jour."
        showSource
      />
    </div>
  );
}

function MacroCells({ m, className }: { m: Macros; className?: string }) {
  return (
    <>
      <td className={cn('text-right', className)}>{Math.round(m.calories).toLocaleString('fr-FR')}</td>
      <td className={cn('text-right', className)}>{fmt(m.proteins)} g</td>
      <td className={cn('text-right', className)}>{fmt(m.carbs)} g</td>
      <td className={cn('text-right', className)}>{fmt(m.fats)} g</td>
      <td className={cn('text-right', className)}>{fmt(m.fiber)} g</td>
    </>
  );
}

// Ligne d'aliment ; `nested` : ingrédient d'une recette consommée (en retrait, plus discret)
function FoodRow({ item, nested = false }: { item: MealItem; nested?: boolean }) {
  return (
    <tr className={cn('border-t border-slate-800/60', nested ? 'text-xs text-slate-400' : 'text-slate-200')}>
      <td className={cn('py-1.5', nested ? 'pl-8' : 'pl-2')}>
        {item.food.name}
        {item.food.brand && <span className="text-xs text-slate-500"> · {item.food.brand}</span>}
      </td>
      <td className="text-right text-slate-400">{fmt(item.weightInGrams, 0)} g</td>
      <MacroCells m={portionMacros(item.food, item.weightInGrams)} />
    </tr>
  );
}

// Jours renseignés, regroupés par semaine ; un clic sur un jour l'ouvre dans le tableau du journal
function HistoryTable({ patient, selected, onPick }: { patient: User; selected: string; onPick: (day: string) => void }) {
  const [days, setDays] = useState<HistoryDay[] | null>(null);

  useEffect(() => {
    apiFetch<HistoryDay[]>(`/api/users/${patient.id}/history`)
      .then(setDays)
      .catch((err) => toast.error(err.message));
  }, [patient.id]);

  if (!days) return <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />;
  if (days.length === 0) return <p className="text-sm text-slate-500">Aucun journal renseigné pour le moment.</p>;

  const weeks: { monday: string; days: HistoryDay[] }[] = [];
  for (const d of days) {
    const date = parseKey(d.date);
    date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
    const monday = todayKey(date);
    const last = weeks[weeks.length - 1];
    if (last && last.monday === monday) last.days.push(d);
    else weeks.push({ monday, days: [d] });
  }

  return (
    <div className="overflow-x-auto -mx-1 px-1">
      <table className="w-full min-w-[40rem] text-sm tabular-nums">
        <thead>
          <tr className="text-xs text-slate-500 border-b border-slate-800">
            <th className="text-left font-medium py-2">Jour</th>
            <th className="text-right font-medium py-2">kcal</th>
            <th className="text-right font-medium py-2">Prot.</th>
            <th className="text-right font-medium py-2">Gluc.</th>
            <th className="text-right font-medium py-2">Lip.</th>
            <th className="text-right font-medium py-2">Fibres</th>
            <th className="text-right font-medium py-2">Eau</th>
            <th className="text-right font-medium py-2">Activité</th>
          </tr>
        </thead>
        <tbody>
          {weeks.map((w) => {
            const withFood = w.days.filter((d) => d.items > 0);
            const avg = withFood.length ? withFood.reduce((a, d) => a + d.calories, 0) / withFood.length : null;
            return (
              <Fragment key={w.monday}>
                <tr className="bg-slate-950/60 border-t border-slate-800">
                  <th scope="rowgroup" colSpan={8} className="text-left py-1.5 pl-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                    Semaine du {parseKey(w.monday).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}
                    {avg !== null && <span className="ml-2 normal-case font-normal text-slate-500">moyenne {Math.round(avg).toLocaleString('fr-FR')} kcal</span>}
                  </th>
                </tr>
                {w.days.map((d) => {
                  const over = patient.targetCalories > 0 && d.calories > patient.targetCalories;
                  const water = hydrationLevel(d.water);
                  return (
                    <tr
                      key={d.date}
                      onClick={() => onPick(d.date)}
                      className={cn('border-t border-slate-800/60 cursor-pointer hover:bg-slate-800/50', d.date === selected && 'bg-emerald-500/10')}
                    >
                      <td className="py-1.5 pl-2">
                        <button onClick={() => onPick(d.date)} className="text-left text-slate-200 hover:text-emerald-400 first-letter:uppercase">
                          {parseKey(d.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' })}
                        </button>
                      </td>
                      <td className={cn('text-right', over ? 'text-rose-400 font-semibold' : 'text-slate-100')}>
                        {Math.round(d.calories).toLocaleString('fr-FR')}
                        <span className="text-xs text-slate-500 font-normal"> / {patient.targetCalories.toLocaleString('fr-FR')}</span>
                      </td>
                      <td className="text-right text-slate-300">{fmt(d.proteins, 0)} g</td>
                      <td className="text-right text-slate-300">{fmt(d.carbs, 0)} g</td>
                      <td className="text-right text-slate-300">{fmt(d.fats, 0)} g</td>
                      <td className="text-right text-slate-300">{fmt(d.fiber, 0)} g</td>
                      <td className={cn('text-right', water ? TONE[water.tone] : 'text-slate-600')}>{d.water === null ? '—' : `${fmt(d.water, 2)} L`}</td>
                      <td className={cn('text-right', d.activityMinutes > 0 ? 'text-emerald-400' : 'text-slate-600')}>
                        {d.activityMinutes > 0 ? formatDuration(d.activityMinutes) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
