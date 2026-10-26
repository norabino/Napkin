'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { Flame, Loader2, RotateCcw, PieChart, Lightbulb, Utensils } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { getSession, updateSessionUser, useSession } from '@/lib/session';
import { connectSocket } from '@/lib/socket';
import NutrientTracking from '@/components/NutrientTracking';
import AddToJournal from '@/components/AddToJournal';
import GlucoseCard from '@/components/GlucoseCard';
import ActivitiesCard from '@/components/ActivitiesCard';
import DayJournal from '@/components/DayJournal';
import Empty from '@/components/Empty';
import { sumMacros, todayKey, type Activity, type DayLog, type GlucoseReading, type MealItem, type NutrientTarget, type User } from '@/lib/types';
import { gaugeStyle, useGaugePop } from '@/lib/gauge';

const round1 = (n: number) => Math.round(n * 10) / 10;

export default function Dashboard() {
  const router = useRouter();
  const { session, ready } = useSession();
  const [user, setUser] = useState<User | null>(null);
  const [day] = useState(() => todayKey());

  const [items, setItems] = useState<MealItem[]>([]);
  const [water, setWater] = useState<number | null>(null);
  const [glucose, setGlucose] = useState<GlucoseReading[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [nutrientTargets, setNutrientTargets] = useState<NutrientTarget[]>([]);
  const [logLoading, setLogLoading] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);

  // Accès : connecté obligatoire, la diététicienne a son propre espace
  useEffect(() => {
    if (!ready) return;
    if (!session) {
      router.replace('/login');
      return;
    }
    if (session.user.role === 'DIETITIAN') {
      router.replace('/diet-dashboard');
      return;
    }
    setUser(session.user);
  }, [ready, session, router]);

  const userId = user?.id;
  const token = session?.token;

  // Rafraîchit le profil (objectifs, rappel) et charge le journal du jour
  useEffect(() => {
    if (!userId) return;

    apiFetch<{ user: User; nutrientTargets: NutrientTarget[] }>('/api/auth/me')
      .then(({ user: fresh, nutrientTargets }) => {
        setUser(fresh);
        updateSessionUser(fresh);
        setNutrientTargets(nutrientTargets);
      })
      .catch((err) => console.error('Profil :', err));

    setLogLoading(true);
    apiFetch<DayLog>(`/api/logs/${day}`)
      .then((data) => {
        setItems(data.items);
        setWater(data.water);
        setGlucose(data.glucose);
        setActivities(data.activities);
      })
      .catch((err) => toast.error(`Journal indisponible : ${err.message}`))
      .finally(() => setLogLoading(false));
  }, [userId, day]);

  // Post-it et objectifs mis à jour en direct par la diététicienne
  useEffect(() => {
    if (!token || !userId) return;
    const socket = connectSocket(token);
    socket.on('reminder_updated', (data: { id: string; pinnedReminder: string | null }) => {
      // La session est la source de vérité : la mettre à jour re-déclenche setUser plus haut.
      const stored = getSession();
      if (stored) updateSessionUser({ ...stored.user, pinnedReminder: data.pinnedReminder });
      if (data.pinnedReminder) toast('Nouveau conseil de votre diététicienne', { icon: '💡' });
    });
    socket.on('targets_updated', ({ user: fresh, nutrientTargets }: { user: User; nutrientTargets: NutrientTarget[] }) => {
      updateSessionUser(fresh);
      setNutrientTargets(nutrientTargets);
      toast('Vos objectifs ont été mis à jour par votre diététicienne', { icon: '🎯' });
    });
    return () => {
      socket.disconnect();
    };
  }, [token, userId]);

  const targets = {
    calories: user?.targetCalories ?? 0,
    proteins: user?.targetProteins ?? 0,
    carbs: user?.targetCarbs ?? 0,
    fats: user?.targetFats ?? 0,
    fiber: user?.targetFiber ?? 25,
  };

  const totals = sumMacros(items);
  const current = {
    calories: Math.round(totals.calories),
    proteins: round1(totals.proteins),
    carbs: round1(totals.carbs),
    fats: round1(totals.fats),
    fiber: round1(totals.fiber),
  };

  const handleRemoveItem = async (id: string) => {
    const previous = items;
    setItems((prev) => prev.filter((item) => item.id !== id));
    try {
      await apiFetch(`/api/logs/items/${id}`, { method: 'DELETE' });
    } catch (err: any) {
      setItems(previous);
      toast.error(`Suppression impossible : ${err.message}`);
    }
  };

  const handleRemoveRecipe = async (loggedRecipeId: string) => {
    const previous = items;
    setItems((prev) => prev.filter((item) => item.loggedRecipe?.id !== loggedRecipeId));
    try {
      await apiFetch(`/api/logs/recipes/${loggedRecipeId}`, { method: 'DELETE' });
    } catch (err: any) {
      setItems(previous);
      toast.error(`Suppression impossible : ${err.message}`);
    }
  };

  const handleReset = useCallback(async () => {
    if (!confirmReset) {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 3000);
      return;
    }
    setConfirmReset(false);
    try {
      await apiFetch(`/api/logs/${day}`, { method: 'DELETE' });
      setItems([]);
    } catch (err: any) {
      toast.error(`Réinitialisation impossible : ${err.message}`);
    }
  }, [confirmReset, day]);

  if (!user) {
    return (
      <div className="flex justify-center p-12">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6 px-4 pb-10">
      {/* En-tête */}
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h1 className="text-xl font-bold text-slate-100">Synthèse du jour</h1>
        <div className="flex gap-2">
          <button
            onClick={handleReset}
            disabled={items.length === 0}
            className="text-xs font-medium bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 border border-rose-500/20 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 disabled:opacity-40"
          >
            <RotateCcw className="w-3.5 h-3.5" /> {confirmReset ? 'Confirmer ?' : 'Vider la journée'}
          </button>
        </div>
      </div>

      {/* Post-it de la diététicienne */}
      {user.pinnedReminder && (
        <div className="postit max-w-sm p-5 -rotate-1">
          <p className="text-xs font-bold uppercase tracking-wide opacity-70 flex items-center gap-1.5">
            <Lightbulb className="w-3.5 h-3.5" /> Le conseil de Clara
          </p>
          <p className="mt-2 whitespace-pre-line leading-relaxed">{user.pinnedReminder}</p>
        </div>
      )}

      {/* Objectifs : les calories en bandeau (macro principale), puis les 4 macros */}
      <section className="space-y-4">
        <CaloriesCard current={current.calories} target={targets.calories} />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <MacroCard label="Protéines" current={current.proteins} target={targets.proteins} unit="g" color="blue-500" />
          <MacroCard label="Glucides" current={current.carbs} target={targets.carbs} unit="g" color="amber-500" />
          <MacroCard label="Lipides" current={current.fats} target={targets.fats} unit="g" color="rose-500" />
          <MacroCard label="Fibres" current={current.fiber} target={targets.fiber} unit="g" color="sky-500" />
        </div>
      </section>

      {/* Camembert des grammes du jour */}
      <MacroPieSection current={current} />

      <div className={`grid gap-6 ${user.tags.includes('DIABETES') ? 'lg:grid-cols-2' : ''}`}>
        <ActivitiesCard activities={activities} day={day} onChange={setActivities} />
        {/* Relevé de glycémie : suivi du diabète (étiquette posée par Clara) */}
        {user.tags.includes('DIABETES') && <GlucoseCard readings={glucose} day={day} onChange={setGlucose} />}
      </div>

      {/* Nutriments suivis selon les étiquettes posées par Clara */}
      <NutrientTracking targets={nutrientTargets} items={items} />

      {/* Journal */}
      <section className="bg-slate-900 p-4 rounded-xl border border-slate-800 space-y-4">
        <h2 className="text-lg font-semibold text-slate-100">Consommé aujourd&apos;hui</h2>

        {logLoading ? (
          <div className="flex justify-center py-4">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
          </div>
        ) : items.length === 0 ? (
          <Empty icon={Utensils} title="Rien de saisi pour l’instant" compact>
            Touchez « + » en bas à droite pour ajouter un aliment ou une recette.
          </Empty>
        ) : (
          <DayJournal items={items} onRemoveItem={handleRemoveItem} onRemoveRecipe={handleRemoveRecipe} />
        )}
      </section>

      {/* Ajout d'aliments, de recettes et de l'hydratation : bouton flottant « + » */}
      <AddToJournal day={day} onAdded={(added) => setItems((prev) => [...added, ...prev])} water={water} onWaterChange={setWater} />
    </div>
  );
}

// Camembert des grammes de la synthèse du jour (protéines, glucides, lipides, fibres) : chaque tranche
// est la part en grammes de la macro, sans conversion en kcal.
function MacroPieSection({ current }: { current: { proteins: number; carbs: number; fats: number; fiber: number } }) {
  const slices = [
    { label: 'Protéines', grams: current.proteins, fill: 'fill-blue-500', dot: 'bg-blue-500' },
    { label: 'Glucides', grams: current.carbs, fill: 'fill-amber-500', dot: 'bg-amber-500' },
    { label: 'Lipides', grams: current.fats, fill: 'fill-rose-500', dot: 'bg-rose-500' },
    { label: 'Fibres', grams: current.fiber, fill: 'fill-sky-500', dot: 'bg-sky-500' },
  ];
  const total = slices.reduce((sum, s) => sum + s.grams, 0);

  const point = (angle: number, r: number) => {
    const rad = ((angle - 90) * Math.PI) / 180;
    return [100 + r * Math.cos(rad), 100 + r * Math.sin(rad)];
  };
  const slicePath = (start: number, end: number) => {
    if (end - start >= 359.99) return 'M 100 0 A 100 100 0 1 1 99.99 0 Z';
    const [x1, y1] = point(start, 100);
    const [x2, y2] = point(end, 100);
    return `M 100 100 L ${x1.toFixed(2)} ${y1.toFixed(2)} A 100 100 0 ${end - start > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
  };

  let angle = 0;
  const arcs = slices.map((s) => {
    const start = angle;
    angle += total > 0 ? (s.grams / total) * 360 : 0;
    return { ...s, start, end: angle };
  });

  return (
    <section className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-5">
      <h2 className="text-lg font-semibold flex items-center gap-2 text-slate-100">
        <PieChart className="w-5 h-5 text-emerald-400" /> Répartition du jour (en grammes)
      </h2>

      <div className="relative w-full max-w-md aspect-square mx-auto">
        <svg viewBox="0 0 200 200" className="w-full h-full" aria-label="Répartition du jour en grammes : protéines, glucides, lipides et fibres">
          <circle cx="100" cy="100" r="100" className="fill-slate-800" />
          {arcs.map((a) => a.grams > 0 && <path key={a.label} d={slicePath(a.start, a.end)} className={a.fill} />)}
          {/* Grammes inscrits dans les tranches assez larges */}
          {arcs.map((a) => {
            if (a.end - a.start < 18) return null;
            const [x, y] = point((a.start + a.end) / 2, a.end - a.start >= 359.99 ? 0 : 62);
            return (
              <text key={a.label} x={x} y={y} textAnchor="middle" dominantBaseline="middle" className="fill-slate-950 text-[11px] font-bold">
                {a.grams.toLocaleString('fr-FR')} g
              </text>
            );
          })}
        </svg>
        {total === 0 && (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-500 font-medium">Journée vide</div>
        )}
      </div>

      <ul className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm">
        {slices.map((s) => (
          <li key={s.label} className="flex items-center gap-2">
            <span className={`w-3 h-3 rounded-full inline-block ${s.dot}`} />
            <span className="text-slate-400">{s.label}</span>
            <span className="font-semibold text-slate-100 tabular-nums">{s.grams.toLocaleString('fr-FR')} g</span>
            {total > 0 && <span className="text-xs text-slate-500">({Math.round((s.grams / total) * 100)} %)</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

interface MacroCardProps {
  label: string;
  current: number;
  target: number;
  unit: string;
  color: keyof typeof BAR;
}

const BAR = { 'emerald-500': 'bg-emerald-500', 'blue-500': 'bg-blue-500', 'amber-500': 'bg-amber-500', 'rose-500': 'bg-rose-500', 'sky-500': 'bg-sky-500' };

// Calories : macro principale, en bandeau pleine largeur au-dessus des 4 macros
function CaloriesCard({ current, target }: { current: number; target: number }) {
  const percentage = target > 0 ? Math.min(Math.round((current / target) * 100), 100) : 0;
  const full = target > 0 && current >= target;
  const { pop, onAnimationEnd } = useGaugePop(full);
  const left = Math.round(target - current);

  return (
    <div
      style={gaugeStyle('emerald-500')}
      onAnimationEnd={onAnimationEnd}
      className={`bg-slate-900 border border-slate-800 p-5 rounded-xl space-y-3 ${full ? 'gauge-full' : ''} ${pop ? 'gauge-pop' : ''}`}
    >
      <div className="flex flex-wrap justify-between items-end gap-x-6 gap-y-1">
        <div>
          <span className={`flex items-center gap-1.5 text-sm font-medium ${full ? 'text-slate-950' : 'text-slate-400'}`}>
            <Flame className="w-4 h-4" /> Calories
          </span>
          <div className={`text-3xl font-bold tabular-nums ${full ? 'text-slate-950' : 'text-slate-100'}`}>
            {current.toLocaleString('fr-FR')}{' '}
            <span className={`text-sm font-normal ${full ? 'text-slate-950/80' : 'text-slate-400'}`}>/ {Math.round(target).toLocaleString('fr-FR')} kcal</span>
          </div>
        </div>
        <div className={`text-right text-sm ${full ? 'text-slate-950' : 'text-slate-400'}`}>
          <span className="font-semibold">{percentage}%</span>
          <span className="block text-xs">{left >= 0 ? `reste ${left.toLocaleString('fr-FR')} kcal` : `${(-left).toLocaleString('fr-FR')} kcal au-delà de l’objectif`}</span>
        </div>
      </div>
      <div className={`w-full h-3 rounded-full overflow-hidden ${full ? 'bg-slate-950/25' : 'bg-slate-950'}`}>
        <div className={`h-full rounded-full ${full ? 'bg-slate-950/60' : 'bg-emerald-500'} transition-all duration-300`} style={{ width: `${percentage}%` }} />
      </div>
    </div>
  );
}

// Bulle d'objectif : se colore entièrement (avec un « pop ») quand la jauge est remplie
function MacroCard({ label, current, target, unit, color }: MacroCardProps) {
  const percentage = target > 0 ? Math.min(Math.round((current / target) * 100), 100) : 0;
  const full = target > 0 && current >= target;
  const { pop, onAnimationEnd } = useGaugePop(full);

  return (
    <div
      style={gaugeStyle(color)}
      onAnimationEnd={onAnimationEnd}
      className={`bg-slate-900 border border-slate-800 p-4 rounded-xl space-y-3 ${full ? 'gauge-full' : ''} ${pop ? 'gauge-pop' : ''}`}
    >
      <div className="flex justify-between items-baseline">
        <span className={`text-xs font-medium ${full ? 'text-slate-950' : 'text-slate-400'}`}>{label}</span>
        <span className={`text-xs ${full ? 'text-slate-950 font-semibold' : 'text-slate-500'}`}>{percentage}%</span>
      </div>
      <div className={`text-xl font-bold ${full ? 'text-slate-950' : 'text-slate-100'}`}>
        {current} <span className={`text-xs font-normal ${full ? 'text-slate-950/80' : 'text-slate-400'}`}>/ {Math.round(target)} {unit}</span>
      </div>
      <div className={`w-full h-2 rounded-full overflow-hidden ${full ? 'bg-slate-950/25' : 'bg-slate-950'}`}>
        <div className={`h-full ${full ? 'bg-slate-950/60' : BAR[color]} transition-all duration-300`} style={{ width: `${percentage}%` }} />
      </div>
    </div>
  );
}
