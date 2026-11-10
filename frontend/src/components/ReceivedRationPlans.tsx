'use client';

import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { ChevronDown, ClipboardList, FileDown } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSocketEvent } from '@/lib/socket';
import { openAuthFile } from '@/lib/billing';
import { rationPlanPdfPath, sumMeals, type ReceivedRationPlan } from '@/lib/ration';

const fmt = (n: number, digits = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: digits });

// Calories et macros principales d'un repas ou de la journée
const macroLine = (t: { kcal: number; proteins: number; fats: number; carbs: number; fiber?: number }) =>
  `${fmt(t.kcal)} kcal · P ${fmt(t.proteins, 1)} g · L ${fmt(t.fats, 1)} g · G ${fmt(t.carbs, 1)} g · F ${fmt(t.fiber ?? 0, 1)} g`;

// Journal du patient : plans alimentaires envoyés par Clara (« Ration et répartition »).
// Le plus récent est déplié ; chacun s'ouvre en PDF. Rien n'est affiché tant qu'aucun plan n'a été reçu.
export default function ReceivedRationPlans() {
  const [plans, setPlans] = useState<ReceivedRationPlan[]>([]);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(() => {
    apiFetch<ReceivedRationPlan[]>('/api/me/ration-plans')
      .then((list) => {
        setPlans(list);
        setOpen(list[0]?.id ?? null);
      })
      .catch((err) => toast.error(err.message));
  }, []);

  useEffect(load, [load]);
  useSocketEvent('ration_plans_updated', load);

  if (plans.length === 0) return null;

  return (
    <section className="bg-slate-900 p-4 rounded-xl border border-slate-800 space-y-3">
      <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
        <ClipboardList className="w-5 h-5 text-emerald-400" /> Mes plans alimentaires
      </h2>
      <ul className="divide-y divide-slate-800">
        {plans.map((plan) => {
          const expanded = open === plan.id;
          const total = sumMeals(plan.meals);
          return (
            <li key={plan.id} className="py-2">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setOpen(expanded ? null : plan.id)}
                  className="flex-1 text-left flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-slate-100"
                  aria-expanded={expanded}
                >
                  <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${expanded ? '' : '-rotate-90'}`} />
                  Plan du {new Date(plan.sentAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
                  <span className="text-xs text-slate-500">
                    · {macroLine(total)}
                  </span>
                </button>
                <button
                  onClick={() => openAuthFile(rationPlanPdfPath(plan)).catch((err) => toast.error(err.message))}
                  className="text-xs text-emerald-400 hover:text-emerald-300 flex items-center gap-1"
                >
                  <FileDown className="w-4 h-4" /> PDF
                </button>
              </div>
              {expanded && (
                <div className="grid gap-3 sm:grid-cols-2 mt-3">
                  {plan.meals.map((meal) => (
                    <div key={meal.name} className="rounded-lg border border-slate-800 p-3">
                      <p className="text-sm font-semibold text-slate-100">{meal.name}</p>
                      <ul className="mt-1.5 space-y-0.5 text-sm text-slate-300">
                        {meal.items.map((item, i) => (
                          <li key={i} className="flex justify-between gap-3">
                            <span>{item.name}</span>
                            <span className="tabular-nums text-slate-400 whitespace-nowrap">{fmt(item.grams)} g</span>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-2 pt-1.5 border-t border-slate-800 text-xs text-slate-500 tabular-nums">{macroLine(meal)}</p>
                    </div>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
