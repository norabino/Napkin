'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { History, MessageCircle } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useSocketEvent } from '@/lib/socket';
import { MEAL_LABELS } from '@/lib/types';
import { parseKey, type MealComment } from '@/lib/week';
import { cn } from '@/lib/cn';
import WeekCalendar from '@/components/WeekCalendar';
import { SkeletonPage, SkeletonSection, WeekCalendarSkeleton } from '@/components/Skeleton';

// Onglet Historique (patient) : avis de Clara sur ses repas (notifications), puis le calendrier de la semaine
export default function HistoryPage() {
  const router = useRouter();
  const { session, ready } = useSession();
  const [comments, setComments] = useState<MealComment[]>([]);
  const [jumpTo, setJumpTo] = useState<{ date: string; nonce: number } | null>(null);

  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace('/login');
    else if (session.user.role === 'DIETITIAN') router.replace('/diet-dashboard');
  }, [ready, session, router]);

  const isPatient = session?.user.role === 'PATIENT';

  // Avis chargés puis marqués comme vus (ils restent signalés « Nouveau » pendant cette visite)
  const load = useCallback(() => {
    apiFetch<MealComment[]>('/api/me/meal-comments')
      .then((list) => {
        setComments(list);
        if (list.some((c) => !c.readAt)) apiFetch('/api/me/meal-comments/read', { method: 'POST' }).catch(() => {});
      })
      .catch((err) => toast.error(err.message));
  }, []);
  useEffect(() => {
    if (isPatient) load();
  }, [isPatient, load]);
  useSocketEvent('meal_comment_updated', load);

  if (!session || !isPatient) {
    return (
      <SkeletonPage>
        <SkeletonSection title={false}>
          <WeekCalendarSkeleton />
        </SkeletonSection>
      </SkeletonPage>
    );
  }
  const u = session.user;

  return (
    <div className="w-full px-4 md:px-8 pb-10 space-y-5">
      <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
        <History className="w-6 h-6 text-emerald-400" /> Historique
      </h1>

      {comments.length > 0 && (
        <section className="bg-slate-900 p-4 rounded-xl border border-slate-800 space-y-2">
          <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-emerald-400" /> Avis de Clara sur vos repas
          </h2>
          <ul className="space-y-1.5 max-h-64 overflow-y-auto">
            {comments.map((c) => (
              <li key={c.id}>
                <button
                  onClick={() => setJumpTo({ date: c.date, nonce: Date.now() })}
                  className={cn(
                    'w-full text-left flex items-start gap-3 rounded-lg border px-3 py-2 hover:bg-slate-800/60',
                    c.readAt ? 'border-slate-800' : 'border-emerald-500/40 bg-emerald-500/5'
                  )}
                >
                  <span className="text-xl leading-none w-6 text-center" aria-hidden>
                    {c.emoji ?? '💬'}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-xs text-slate-500 first-letter:uppercase">
                      {MEAL_LABELS[c.mealType]} du {parseKey(c.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
                      {!c.readAt && <span className="ml-2 text-[10px] font-bold uppercase text-emerald-400">Nouveau</span>}
                    </span>
                    {c.comment && <span className="block text-sm text-slate-200">{c.comment}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="bg-slate-900 p-4 sm:p-5 rounded-xl border border-slate-800">
        <WeekCalendar
          weekPath="/api/week"
          targets={{ calories: u.targetCalories, proteins: u.targetProteins, carbs: u.targetCarbs, fats: u.targetFats, fiber: u.targetFiber }}
          jumpTo={jumpTo}
        />
      </section>
    </div>
  );
}
