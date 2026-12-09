'use client';

import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { ArrowLeft, CalendarDays, ChefHat, Copy, Loader2, ShoppingCart, Utensils, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { updateSessionUser, useSession } from '@/lib/session';
import { useSocketEvent } from '@/lib/socket';
import { notify } from '@/lib/notify';
import { MEAL_LABELS, portionMacros, recipeTotals, todayKey, type Food, type MealType, type PlannedMeal, type Recipe, type User } from '@/lib/types';
import { FoodNotice, FoodSearch, MacroPreview, RecipeList } from '@/components/AddToJournal';
import { WeekGrid, WeekNav, mondayOf, parseKey } from '@/components/PlanningWeek';
import { PlanningSkeleton, SkeletonPage } from '@/components/Skeleton';

const parseNum = (v: string) => parseFloat(v.replace(',', '.'));
const field = 'w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500';

type Slot = { date: string; mealType: MealType };

// Onglet Planning (patient) : menus de la semaine, ajout au journal le jour J, liste de courses globale
export default function PlanningPage() {
  const router = useRouter();
  const { session, ready } = useSession();
  const [from, setFrom] = useState(() => mondayOf(todayKey()));
  const [entries, setEntries] = useState<PlannedMeal[] | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const isPatient = session?.user.role === 'PATIENT';

  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace('/login');
    else if (session.user.role !== 'PATIENT') router.replace('/diet-dashboard');
  }, [ready, session, router]);

  const load = useCallback(() => {
    setEntries(null);
    apiFetch<PlannedMeal[]>(`/api/planning?from=${from}`)
      .then(setEntries)
      .catch((err) => toast.error(err.message));
  }, [from]);

  useEffect(() => {
    if (isPatient) load();
  }, [isPatient, load]);

  // AET à jour (compteur kcal en rouge au-delà), même si Clara l'a ajustée depuis la connexion
  useEffect(() => {
    if (!isPatient) return;
    apiFetch<{ user: User }>('/api/auth/me')
      .then(({ user }) => updateSessionUser(user))
      .catch(() => {});
  }, [isPatient]);
  useSocketEvent<{ user: User }>('targets_updated', ({ user }) => updateSessionUser(user));

  if (!isPatient) {
    return (
      <SkeletonPage>
        <PlanningSkeleton />
      </SkeletonPage>
    );
  }

  const run = async (key: string, action: () => Promise<void>) => {
    setBusy(key);
    try {
      await action();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  const toShopping = () =>
    run('shopping', async () => {
      const res = await apiFetch<{ added: number }>('/api/planning/shopping', { method: 'POST', body: { from } });
      toast.success(`${res.added} article${res.added > 1 ? 's' : ''} ajouté${res.added > 1 ? 's' : ''} à la liste de courses`);
    });

  const copyPrevious = () =>
    run('copy', async () => {
      setEntries(await apiFetch<PlannedMeal[]>('/api/planning/copy-previous', { method: 'POST', body: { from } }));
      toast.success('Semaine précédente recopiée');
    });

  const remove = (id: string) =>
    run(id, async () => {
      await apiFetch(`/api/planning/${id}`, { method: 'DELETE' });
      setEntries((prev) => prev?.filter((e) => e.id !== id) ?? prev);
    });

  const logToJournal = (id: string) =>
    run(id, async () => {
      const updated = await apiFetch<PlannedMeal>(`/api/planning/${id}/log`, { method: 'POST' });
      setEntries((prev) => prev?.map((e) => (e.id === id ? updated : e)) ?? prev);
      toast.success(`${updated.name} ajouté au journal`);
    });

  // Repas glissé sur « Journal d'aujourd'hui » : ajouté au journal du jour, quel que soit son jour prévu
  const dropToday = (id: string) =>
    run(id, async () => {
      const updated = await apiFetch<PlannedMeal>(`/api/planning/${id}/log`, { method: 'POST', body: { date: todayKey() } });
      setEntries((prev) => prev?.map((e) => (e.id === id ? updated : e)) ?? prev);
      notify(`${updated.name} ajouté au journal d’aujourd’hui`, { icon: '✅', href: '/journal' });
    });


  return (
    <div className="touch-ui w-full px-4 md:px-8 pb-10 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
          <CalendarDays className="w-6 h-6 text-emerald-400" /> Planning des repas
        </h1>
        <div className="flex flex-wrap gap-2">
          {entries?.length === 0 && (
            <button
              onClick={copyPrevious}
              disabled={busy !== null}
              className="text-sm text-slate-300 border border-slate-700 hover:bg-slate-800 rounded-lg px-3 py-1.5 flex items-center gap-1.5 disabled:opacity-50"
            >
              {busy === 'copy' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Copy className="w-4 h-4" />} Recopier la semaine précédente
            </button>
          )}
          <button
            onClick={toShopping}
            disabled={busy !== null || !entries?.length}
            className="text-sm font-medium bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg px-3 py-1.5 flex items-center gap-1.5 disabled:opacity-50"
          >
            {busy === 'shopping' ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingCart className="w-4 h-4" />} Ajouter la semaine à ma liste de courses
          </button>
        </div>
      </div>

      <WeekNav from={from} onChange={setFrom} />
      <WeekGrid from={from} entries={entries} busy={busy} targetCalories={session?.user.targetCalories} onAdd={(date, mealType) => setSlot({ date, mealType })} onRemove={remove} onLog={logToJournal} onDropToday={dropToday} />

      {slot && (
        <AddPlanned
          slot={slot}
          onClose={() => setSlot(null)}
          onAdded={(e) => {
            setEntries((prev) => (prev ? [...prev, e] : prev));
            toast.success(`${e.name} prévu`);
            setSlot(null);
          }}
        />
      )}
    </div>
  );
}

// Panneau d'ajout (portail) : aliment (grammes) ou recette (portions) pour un repas d'un jour
function AddPlanned({ slot, onClose, onAdded }: { slot: Slot; onClose: () => void; onAdded: (e: PlannedMeal) => void }) {
  const [tab, setTab] = useState<'foods' | 'recipes'>('recipes');
  const [picked, setPicked] = useState<{ kind: 'food'; food: Food } | { kind: 'recipe'; recipe: Recipe } | null>(null);
  const [amount, setAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && (picked ? setPicked(null) : onClose());
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picked, onClose]);

  const pick = (p: NonNullable<typeof picked>) => {
    setPicked(p);
    setAmount(p.kind === 'food' ? '100' : '1');
    setError('');
  };

  const n = parseNum(amount);
  const preview =
    !picked || !(n > 0)
      ? null
      : picked.kind === 'food'
        ? portionMacros(picked.food, n)
        : (() => {
            const t = recipeTotals(picked.recipe);
            const k = n / picked.recipe.servings;
            return { calories: t.calories * k, proteins: t.proteins * k, carbs: t.carbs * k, fats: t.fats * k };
          })();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!picked || !(n > 0)) return setError(picked?.kind === 'food' ? 'Quantité invalide.' : 'Nombre de portions invalide.');
    setSaving(true);
    setError('');
    try {
      const body = picked.kind === 'food' ? { ...slot, foodId: picked.food.id, grams: n } : { ...slot, recipeId: picked.recipe.id, portions: n };
      onAdded(await apiFetch<PlannedMeal>('/api/planning', { method: 'POST', body }));
    } catch (err: any) {
      setError(err.message);
      setSaving(false);
    }
  };

  const title = `${MEAL_LABELS[slot.mealType]} · ${parseKey(slot.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}`;

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/70 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()} className="touch-ui w-full sm:max-w-md h-full bg-slate-900 border-l border-slate-800 flex flex-col">
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-800">
          {picked ? (
            <button onClick={() => setPicked(null)} className="text-sm text-slate-400 hover:text-slate-100 flex items-center gap-1.5">
              <ArrowLeft className="w-4 h-4" /> Retour
            </button>
          ) : (
            <h2 className="text-base font-semibold text-slate-100 first-letter:uppercase">{title}</h2>
          )}
          <button onClick={onClose} className="text-slate-400 hover:text-slate-100" aria-label="Fermer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {picked ? (
          <form onSubmit={submit} className="p-4 space-y-4 overflow-y-auto">
            <div>
              <h3 className="font-semibold text-slate-100">{picked.kind === 'food' ? picked.food.name : picked.recipe.name}</h3>
              <p className="text-xs text-slate-400 first-letter:uppercase">{title}</p>
            </div>
            {picked.kind === 'food' && <FoodNotice food={picked.food} />}
            <label className="block text-xs text-slate-400 space-y-1">
              <span>{picked.kind === 'food' ? 'Quantité (g)' : `Portions (la recette en fait ${picked.recipe.servings})`}</span>
              <input autoFocus inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={field} />
            </label>
            <MacroPreview m={preview} />
            {error && <p className="text-xs text-rose-400">{error}</p>}
            <button
              disabled={saving}
              className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-lg py-2.5 text-sm flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />} Ajouter au planning
            </button>
          </form>
        ) : (
          <>
            <div className="flex gap-1 p-2 border-b border-slate-800" role="tablist">
              {(
                [
                  ['recipes', 'Recettes', ChefHat],
                  ['foods', 'Aliments', Utensils],
                ] as const
              ).map(([key, label, Icon]) => (
                <button
                  key={key}
                  role="tab"
                  aria-selected={tab === key}
                  onClick={() => setTab(key)}
                  className={`flex-1 text-sm rounded-lg py-2 flex items-center justify-center gap-1.5 ${
                    tab === key ? 'bg-slate-800 text-slate-100 font-semibold' : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4" /> {label}
                </button>
              ))}
            </div>
            {tab === 'foods' ? (
              <FoodSearch onPick={(food) => pick({ kind: 'food', food })} />
            ) : (
              <RecipeList onPick={(recipe) => pick({ kind: 'recipe', recipe })} />
            )}
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
