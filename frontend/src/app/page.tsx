'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { Loader2, RotateCcw, PieChart, Lightbulb, Utensils } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { getSession, updateSessionUser, useSession } from '@/lib/session';
import { connectSocket } from '@/lib/socket';
import NutrientTracking from '@/components/NutrientTracking';
import AddToJournal from '@/components/AddToJournal';
import HydrationCard from '@/components/HydrationCard';
import TransitCard from '@/components/TransitCard';
import GlucoseCard from '@/components/GlucoseCard';
import DayJournal from '@/components/DayJournal';
import Empty from '@/components/Empty';
import { sumMacros, todayKey, type DayLog, type GlucoseReading, type MealItem, type NutrientTarget, type User } from '@/lib/types';
import { gaugeStyle, useGaugePop } from '@/lib/gauge';

const round1 = (n: number) => Math.round(n * 10) / 10;

export default function Dashboard() {
  const router = useRouter();
  const { session, ready } = useSession();
  const [user, setUser] = useState<User | null>(null);
  const [day] = useState(() => todayKey());

  const [items, setItems] = useState<MealItem[]>([]);
  const [water, setWater] = useState<number | null>(null);
  const [transit, setTransit] = useState<number | null>(null);
  const [glucose, setGlucose] = useState<GlucoseReading[]>([]);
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
        setTransit(data.transit);
        setGlucose(data.glucose);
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

      {/* Cards de Macros */}
      <section className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <MacroCard label="Calories" current={current.calories} target={targets.calories} unit="kcal" color="emerald-500" />
        <MacroCard label="Protéines" current={current.proteins} target={targets.proteins} unit="g" color="blue-500" />
        <MacroCard label="Glucides" current={current.carbs} target={targets.carbs} unit="g" color="amber-500" />
        <MacroCard label="Lipides" current={current.fats} target={targets.fats} unit="g" color="rose-500" />
        <MacroCard label="Fibres" current={current.fiber} target={targets.fiber} unit="g" color="sky-500" />
      </section>

      {/* Section Camembert SVG */}
      <MacroPieSection current={current} targetCalories={targets.calories} targetFiber={targets.fiber} />

      <HydrationCard liters={water} day={day} onChange={setWater} />
      <div className={`grid gap-6 ${user.tags.includes('DIABETES') ? 'lg:grid-cols-2' : ''}`}>
        <TransitCard transit={transit} day={day} onChange={setTransit} />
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

      {/* Ajout d'aliments et de recettes : bouton flottant « + » */}
      <AddToJournal day={day} onAdded={(added) => setItems((prev) => [...added, ...prev])} />
    </div>
  );
}

function MacroPieSection({
  current,
  targetCalories,
  targetFiber,
}: {
  current: { calories: number; proteins: number; carbs: number; fats: number; fiber: number };
  targetCalories: number;
  targetFiber: number;
}) {
  const p = current?.proteins || 0;
  const c = current?.carbs || 0;
  const f = current?.fats || 0;

  const pKcal = p * 4;
  const cKcal = c * 4;
  const fKcal = f * 9;
  const consumedKcal = pKcal + cKcal + fKcal;
  const target = targetCalories > 0 ? targetCalories : 2000;

  let pRatio = pKcal / target;
  let cRatio = cKcal / target;
  let fRatio = fKcal / target;

  const totalRatio = pRatio + cRatio + fRatio;
  if (totalRatio > 1) {
    pRatio = pRatio / totalRatio;
    cRatio = cRatio / totalRatio;
    fRatio = fRatio / totalRatio;
  }

  const pPct = Math.round(pRatio * 100);
  const cPct = Math.round(cRatio * 100);
  const fPct = Math.round(fRatio * 100);
  const remainingPct = Math.max(0, 100 - (pPct + cPct + fPct));

  const getSlicePath = (startAngle: number, endAngle: number) => {
    if (endAngle - startAngle >= 360) {
      return 'M 100 0 A 100 100 0 1 1 99.99 0 Z';
    }
    const rad1 = ((startAngle - 90) * Math.PI) / 180;
    const rad2 = ((endAngle - 90) * Math.PI) / 180;

    const x1 = 100 + 100 * Math.cos(rad1);
    const y1 = 100 + 100 * Math.sin(rad1);
    const x2 = 100 + 100 * Math.cos(rad2);
    const y2 = 100 + 100 * Math.sin(rad2);

    const largeArc = endAngle - startAngle > 180 ? 1 : 0;

    return `M 100 100 L ${x1.toFixed(2)} ${y1.toFixed(2)} A 100 100 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
  };

  const a1 = pRatio * 360;
  const a2 = a1 + cRatio * 360;
  const a3 = a2 + fRatio * 360;

  // Anneau extérieur : fibres consommées / objectif (les fibres se comptent en grammes, pas en part de kcal)
  const fiber = current?.fiber || 0;
  const fiberRatio = targetFiber > 0 ? Math.min(fiber / targetFiber, 1) : 0;
  const RING_R = 108;
  const ringLength = 2 * Math.PI * RING_R;

  return (
    <section className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-4">
      <h2 className="text-lg font-semibold flex items-center gap-2 text-slate-100">
        <PieChart className="w-5 h-5 text-emerald-400" /> Répartition calorique de la journée
      </h2>

      <div className="flex flex-col sm:flex-row items-center justify-around gap-6 pt-2">
        <div className="relative w-48 h-48 flex-shrink-0 flex items-center justify-center">
          <svg viewBox="-12 -12 224 224" className="w-full h-full rounded-full overflow-hidden" aria-label="Répartition calorique et fibres">
            <circle cx="100" cy="100" r={RING_R} fill="none" strokeWidth="6" className="stroke-slate-800" />
            {fiberRatio > 0 && (
              <circle
                cx="100"
                cy="100"
                r={RING_R}
                fill="none"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={`${ringLength * fiberRatio} ${ringLength}`}
                transform="rotate(-90 100 100)"
                className="stroke-sky-500"
              />
            )}
            <circle cx="100" cy="100" r="100" className="fill-slate-800" />
            {pRatio > 0 && <path d={getSlicePath(0, a1)} className="fill-blue-500" />}
            {cRatio > 0 && <path d={getSlicePath(a1, a2)} className="fill-amber-500" />}
            {fRatio > 0 && <path d={getSlicePath(a2, a3)} className="fill-rose-500" />}
          </svg>

          {consumedKcal === 0 && (
            <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-500 font-medium text-center px-4">
              Journée vide (0%)
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4 w-full max-w-sm text-sm">
          <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80">
            <div className="flex items-center gap-2 mb-1">
              <span className="w-3 h-3 rounded-full bg-blue-500 inline-block" />
              <span className="text-xs text-slate-400 font-medium">Protéines</span>
            </div>
            <span className="text-base font-bold text-slate-100">{pPct}%</span>
            <span className="text-xs text-slate-500 block">{Math.round(pKcal)} kcal</span>
          </div>

          <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80">
            <div className="flex items-center gap-2 mb-1">
              <span className="w-3 h-3 rounded-full bg-amber-500 inline-block" />
              <span className="text-xs text-slate-400 font-medium">Glucides</span>
            </div>
            <span className="text-base font-bold text-slate-100">{cPct}%</span>
            <span className="text-xs text-slate-500 block">{Math.round(cKcal)} kcal</span>
          </div>

          <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80">
            <div className="flex items-center gap-2 mb-1">
              <span className="w-3 h-3 rounded-full bg-rose-500 inline-block" />
              <span className="text-xs text-slate-400 font-medium">Lipides</span>
            </div>
            <span className="text-base font-bold text-slate-100">{fPct}%</span>
            <span className="text-xs text-slate-500 block">{Math.round(fKcal)} kcal</span>
          </div>

          <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80">
            <div className="flex items-center gap-2 mb-1">
              <span className="w-3 h-3 rounded-full bg-slate-800 inline-block border border-slate-600" />
              <span className="text-xs text-slate-400 font-medium">Restant</span>
            </div>
            <span className="text-base font-bold text-slate-100">{remainingPct}%</span>
            <span className="text-xs text-slate-500 block">{Math.max(0, target - Math.round(consumedKcal))} kcal</span>
          </div>

          <div className="col-span-2 p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="w-3 h-3 rounded-full bg-sky-500 inline-block" />
                <span className="text-xs text-slate-400 font-medium">Fibres (anneau)</span>
              </div>
              <span className="text-base font-bold text-slate-100">{fiber.toLocaleString('fr-FR')} g</span>
              <span className="text-xs text-slate-500"> / {targetFiber} g</span>
            </div>
            <span className="text-xs text-slate-500">{Math.round(fiberRatio * 100)} % de l&apos;objectif</span>
          </div>
        </div>
      </div>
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
