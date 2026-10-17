'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { History } from 'lucide-react';
import { useSession } from '@/lib/session';
import HistoryView from '@/components/HistoryView';

// Onglet Historique (patient) : tous ses journaux, regroupés par semaine, en lecture
export default function HistoryPage() {
  const router = useRouter();
  const { session, ready } = useSession();

  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace('/login');
    else if (session.user.role === 'DIETITIAN') router.replace('/diet-dashboard');
  }, [ready, session, router]);

  if (!session || session.user.role === 'DIETITIAN') return null;

  return (
    <div className="max-w-5xl mx-auto px-4 pb-10 space-y-5">
      <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
        <History className="w-6 h-6 text-emerald-400" /> Historique
      </h1>
      <p className="text-sm text-slate-400">Vos journaux alimentaires jour par jour. Touchez un jour pour voir le détail.</p>
      <section className="bg-slate-900 p-5 rounded-xl border border-slate-800">
        <HistoryView historyPath="/api/history" logsPath="/api/logs" targetCalories={session.user.targetCalories} />
      </section>
    </div>
  );
}
