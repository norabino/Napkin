'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { ClipboardCheck, ClipboardList } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSession } from '@/lib/session';
import { weekRange, type Questionnaire } from '@/lib/questionnaire';
import { QuestionnaireForm } from '@/components/Questionnaire';
import Empty from '@/components/Empty';
import { Bone, SkeletonPage, SkeletonSection } from '@/components/Skeleton';

// QCM de la semaine (patient) : ouvert depuis la notification du dimanche 20 h, le bandeau du journal ou Mes PDF.
// Une fois envoyé, retour à la liste des rapports hebdomadaires.
export default function QuestionnairePage() {
  const router = useRouter();
  const { session, ready } = useSession();
  const [list, setList] = useState<Questionnaire[] | null>(null);

  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace('/login');
    else if (session.user.role === 'DIETITIAN') router.replace('/diet-dashboard');
  }, [ready, session, router]);

  useEffect(() => {
    if (session?.user.role !== 'PATIENT') return;
    apiFetch<Questionnaire[]>('/api/me/questionnaires')
      .then(setList)
      .catch((err) => toast.error(err.message));
  }, [session?.user.role]);

  if (session?.user.role !== 'PATIENT' || !list) {
    return (
      <SkeletonPage>
        <SkeletonSection title="w-64">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="space-y-2">
              <Bone className="h-4 w-3/4" />
              <Bone className="h-8 w-full" />
            </div>
          ))}
        </SkeletonSection>
      </SkeletonPage>
    );
  }

  const pending = list.find((q) => q.answerable);

  return (
    <div className="w-full px-4 md:px-8 pb-10">
      <section className="bg-slate-900 border border-slate-800 rounded-xl p-5 sm:p-6 space-y-6 max-w-3xl">
        <div>
          <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <ClipboardCheck className="w-6 h-6 text-emerald-400" /> Le QCM de la semaine
          </h1>
          {pending && (
            <p className="text-sm text-slate-400 mt-1">
              Semaine {weekRange(pending.weekStart)}. Touchez une case de chaque jauge : plus elle est remplie, plus vous êtes satisfait(e).
            </p>
          )}
        </div>

        {pending ? (
          <QuestionnaireForm questionnaire={pending} onDone={() => router.push('/documents?vue=questions')} />
        ) : (
          <Empty icon={ClipboardList} title="Pas de questionnaire à remplir" compact>
            Le prochain arrivera dimanche à 20 h.{' '}
            <Link href="/documents?vue=questions" className="text-emerald-400 hover:underline">
              Voir mes réponses précédentes
            </Link>
          </Empty>
        )}
      </section>
    </div>
  );
}
