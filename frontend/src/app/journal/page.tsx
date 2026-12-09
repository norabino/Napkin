'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { Flame, Loader2, RotateCcw, PieChart, Lightbulb, Utensils } from 'lucide-react';
import { markPageReady } from '@/lib/splash';
import { apiFetch } from '@/lib/api';
import { getSession, updateSessionUser, useSession } from '@/lib/session';
import { connectSocket } from '@/lib/socket';
import { notify } from '@/lib/notify';
import NutrientTracking from '@/components/NutrientTracking';
import AddToJournal from '@/components/AddToJournal';
import GlucoseCard from '@/components/GlucoseCard';
import ActivitiesCard from '@/components/ActivitiesCard';
import DayJournal from '@/components/DayJournal';
import ReceivedRationPlans from '@/components/ReceivedRationPlans';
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
      .finally(() => {
        setLogLoading(false);
        markPageReady(); // fin de l'écran de lancement (lib/splash.ts)
      });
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
      notify('Vos objectifs ont été mis à jour par votre diététicienne', { icon: '🎯', id: 'targets-updated', href: '/journal#suivi-specifique' });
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
    <div className="touch-ui w-full px-4 md:px-8 space-y-6 pb-10">
      {/* En-tête */}
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h1 className="text-xl font-bold text-slate-100">Synthèse du jour</h1>
        <div className="flex gap-2">
          <button
            onClick={handleReset}
            disabled={items.length === 0}
            className="min-h-11 text-sm font-medium bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 border border-rose-500/20 px-4 rounded-xl transition-colors flex items-center gap-1.5 disabled:opacity-40"
          >
            <RotateCcw className="w-4 h-4" /> {confirmReset ? 'Confirmer ?' : 'Vider la journée'}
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

      {/* Grand écran : objectifs, activités et plans à gauche ; journal du jour à droite */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] items-start">
        <div className="space-y-6 min-w-0">
          {/* Objectifs : les calories en bandeau (macro principale), puis les 4 macros */}
          <section className="space-y-2 sm:space-y-3">
            <CaloriesCard current={current.calories} target={targets.calories} />
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3">
              <MacroCard label="Protéines" current={current.proteins} target={targets.proteins} unit="g" color="blue-500" />
              <MacroCard label="Glucides" current={current.carbs} target={targets.carbs} unit="g" color="rose-500" />
              <MacroCard label="Lipides" current={current.fats} target={targets.fats} unit="g" color="amber-500" />
              <MacroCard label="Fibres" current={current.fiber} target={targets.fiber} unit="g" color="sky-500" />
            </div>
          </section>

          {/* Camembert des objectifs du jour : parts remplies selon ce qui est mangé */}
          <MacroPieSection current={current} targets={targets} />

          <div className={`grid gap-6 ${user.tags.includes('DIABETES') ? 'lg:grid-cols-2 xl:grid-cols-1' : ''}`}>
            <ActivitiesCard activities={activities} day={day} onChange={setActivities} />
            {/* Relevé de glycémie : suivi du diabète (étiquette posée par Clara) */}
            {user.tags.includes('DIABETES') && <GlucoseCard readings={glucose} day={day} onChange={setGlucose} />}
          </div>

          {/* Plans alimentaires envoyés par Clara */}
          <ReceivedRationPlans />
        </div>

        <div className="space-y-6 min-w-0">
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

          {/* Nutriments suivis à la demande de Clara (étiquettes, repères posés) : tout en bas du journal */}
          <NutrientTracking targets={nutrientTargets} items={items} />
        </div>
      </div>

      {/* Ajout d'aliments, de recettes et de l'hydratation : bouton flottant « + » */}
      <AddToJournal day={day} onAdded={(added) => setItems((prev) => [...added, ...prev])} water={water} onWaterChange={setWater} />
    </div>
  );
}

// Camembert des objectifs du jour : chaque macro (protéines, glucides, lipides) occupe une part du cercle
// proportionnelle à son objectif en grammes, remplie selon ce que le patient a déjà mangé (5 g sur 105 g de
// protéines → 5 % de la part des protéines). Les zones vides sont ce qu'il reste à manger.
function MacroPieSection({
  current,
  targets,
}: {
  current: { proteins: number; carbs: number; fats: number };
  targets: { proteins: number; carbs: number; fats: number };
}) {
  const slices = [
    { label: 'Protéines', grams: current.proteins, target: targets.proteins, fill: 'fill-blue-500', dot: 'bg-blue-500' },
    { label: 'Glucides', grams: current.carbs, target: targets.carbs, fill: 'fill-rose-500', dot: 'bg-rose-500' },
    { label: 'Lipides', grams: current.fats, target: targets.fats, fill: 'fill-amber-500', dot: 'bg-amber-500' },
  ];
  const totalTarget = slices.reduce((sum, s) => sum + Math.max(s.target, 0), 0);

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
    const span = totalTarget > 0 ? (Math.max(s.target, 0) / totalTarget) * 360 : 0;
    const ratio = s.target > 0 ? s.grams / s.target : 0;
    const arc = { ...s, start: angle, span, ratio, filled: span * Math.min(ratio, 1) };
    angle += span;
    return arc;
  });

  return (
    <section className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-5">
      <div>
        <h2 className="text-lg font-semibold flex items-center gap-2 text-slate-100">
          <PieChart className="w-5 h-5 text-emerald-400" /> Objectifs du jour
        </h2>
        <p className="text-xs text-slate-500 mt-1">Chaque part se remplit à mesure que vous mangez : les zones vides sont ce qu&apos;il vous reste.</p>
      </div>

      <div className="relative w-full max-w-md aspect-square mx-auto">
        <svg viewBox="0 0 200 200" className="w-full h-full" aria-label="Objectifs du jour : part remplie des protéines, glucides et lipides">
          <circle cx="100" cy="100" r="100" className="fill-slate-800" />
          {arcs.map((a) => (
            <g key={a.label}>
              {/* Part de l'objectif (pâle), puis la partie déjà mangée */}
              {a.span > 0 && <path d={slicePath(a.start, a.start + a.span)} className={a.fill} fillOpacity={0.28} />}
              {a.filled > 0 && <path d={slicePath(a.start, a.start + a.filled)} className={a.fill} />}
            </g>
          ))}
          {/* Séparations entre les parts */}
          {arcs.length > 1 &&
            arcs.map((a) => {
              const [x, y] = point(a.start, 100);
              return <line key={a.label} x1="100" y1="100" x2={x} y2={y} className="stroke-slate-900" strokeWidth="1.5" />;
            })}
          {arcs.map((a) => {
            if (a.span < 30) return null;
            const [x, y] = point(a.start + a.span / 2, 64);
            return (
              <text key={a.label} x={x} y={y} textAnchor="middle" dominantBaseline="middle" className="fill-slate-100 text-[10px] font-bold">
                {Math.round(a.ratio * 100)} %
              </text>
            );
          })}
        </svg>
      </div>

      <ul className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm">
        {arcs.map((a) => (
          <li key={a.label} className="flex items-center gap-2">
            <span className={`w-3 h-3 rounded-full inline-block ${a.dot}`} />
            <span className="text-slate-400">{a.label}</span>
            <span className="font-semibold text-slate-100 tabular-nums">
              {a.grams.toLocaleString('fr-FR')} / {Math.round(a.target)} g
            </span>
            <span className={`text-xs ${a.ratio > 1 ? 'text-rose-400' : 'text-slate-500'}`}>({Math.round(a.ratio * 100)} %)</span>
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
      className={`bg-slate-900 border border-slate-800 px-4 py-3 rounded-xl space-y-2 ${full ? 'gauge-full' : ''} ${pop ? 'gauge-pop' : ''}`}
    >
      <div className="flex flex-wrap justify-between items-end gap-x-6 gap-y-1">
        <div>
          <span className={`flex items-center gap-1.5 text-sm font-medium ${full ? 'text-slate-950' : 'text-slate-400'}`}>
            <Flame className="w-4 h-4" /> Calories
          </span>
          <div className={`text-2xl font-bold tabular-nums ${full ? 'text-slate-950' : 'text-slate-100'}`}>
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
      className={`bg-slate-900 border border-slate-800 px-3 py-2 rounded-xl space-y-1.5 ${full ? 'gauge-full' : ''} ${pop ? 'gauge-pop' : ''}`}
    >
      <div className="flex justify-between items-baseline gap-2">
        <span className={`text-xs font-medium ${full ? 'text-slate-950' : 'text-slate-400'}`}>{label}</span>
        <span className={`text-xs ${full ? 'text-slate-950 font-semibold' : 'text-slate-500'}`}>{percentage}%</span>
      </div>
      <div className={`text-base font-bold leading-tight tabular-nums ${full ? 'text-slate-950' : 'text-slate-100'}`}>
        {current} <span className={`text-xs font-normal ${full ? 'text-slate-950/80' : 'text-slate-400'}`}>/ {Math.round(target)} {unit}</span>
      </div>
      <div className={`w-full h-1.5 rounded-full overflow-hidden ${full ? 'bg-slate-950/25' : 'bg-slate-950'}`}>
        <div className={`h-full ${full ? 'bg-slate-950/60' : BAR[color]} transition-all duration-300`} style={{ width: `${percentage}%` }} />
      </div>
    </div>
  );
}
