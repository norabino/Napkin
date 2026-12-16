'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { TrendingUp } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSession } from '@/lib/session';
import { bmi, bmiCategory, type WeightEntry } from '@/lib/types';
import WeightPanel from '@/components/WeightPanel';
import { ProgressSkeleton } from '@/components/Skeleton';

const fmt = (n: number, digits = 1) => n.toLocaleString('fr-FR', { maximumFractionDigits: digits, minimumFractionDigits: digits });

// Onglet Progression (patient) : même suivi du poids que la fiche de Clara ;
// le patient ajoute ses pesées maison (en lilas), qui ne modifient pas ses objectifs.
export default function ProgressPage() {
  const router = useRouter();
  const { session, ready } = useSession();
  const [weights, setWeights] = useState<WeightEntry[] | null>(null);

  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace('/login');
    else if (session.user.role === 'DIETITIAN') router.replace('/diet-dashboard');
  }, [ready, session, router]);

  const load = useCallback(() => {
    apiFetch<WeightEntry[]>('/api/me/weights')
      .then(setWeights)
      .catch((err) => toast.error(err.message));
  }, []);

  useEffect(() => {
    if (!session) return;
    load();
  }, [session?.user.id, load]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!session || !weights) {
    return (
      <ProgressSkeleton />
    );
  }

  const user = session.user;
  const cabinet = weights.filter((w) => w.source === 'CABINET');
  const lastHome = [...weights].reverse().find((w) => w.source === 'HOME');
  const first = cabinet[0];
  const delta = first ? user.weight - first.weight : 0;
  const imc = bmi(user.weight, user.height);
  const lastWaist = [...weights].reverse().find((w) => w.waist !== null);
  const lastHips = [...weights].reverse().find((w) => w.hips !== null);
  const cm = (v: number) => `${fmt(v)} cm`;

  return (
    <div className="w-full px-4 md:px-8 pb-10 space-y-5">
      <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
        <TrendingUp className="w-6 h-6 text-emerald-400" /> Progression
      </h1>

      <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
        <Stat label="Poids (cabinet)" value={`${fmt(user.weight)} kg`} sub={cabinet.length > 1 ? `${delta > 0 ? '+' : ''}${fmt(delta)} kg depuis le début` : undefined} />
        <Stat label="IMC" value={fmt(imc)} sub={bmiCategory(imc)} />
        <Stat label="Dernière pesée maison" value={lastHome ? `${fmt(lastHome.weight)} kg` : '—'} sub={lastHome ? new Date(lastHome.date).toLocaleDateString('fr-FR') : 'aucune pour l’instant'} />
        <Stat
          label="Tour de taille / hanches"
          value={lastWaist || lastHips ? `${lastWaist ? cm(lastWaist.waist!) : '—'} / ${lastHips ? cm(lastHips.hips!) : '—'}` : '—'}
          sub={lastWaist || lastHips ? `mesuré le ${new Date((lastWaist ?? lastHips)!.date).toLocaleDateString('fr-FR')}` : 'aucune mesure pour l’instant'}
        />
        <Stat label="Pesées" value={String(weights.length)} sub={`${cabinet.length} au cabinet · ${weights.length - cabinet.length} à la maison`} />
      </section>

      <WeightPanel
        title="Pesées et mensurations"
        hint="Ajoutez vos pesées maison, avec si vous le souhaitez vos tours de taille et de hanches : elles s’affichent en lilas. Vos objectifs suivent les pesées faites au cabinet."
        weights={weights}
        addPath="/api/me/weights"
        deletePath={(w) => (w.source === 'HOME' ? `/api/me/weights/${w.id}` : null)}
        onChange={load}
      />
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="text-xl font-bold text-slate-100 mt-1">{value}</p>
      {sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}
    </div>
  );
}
