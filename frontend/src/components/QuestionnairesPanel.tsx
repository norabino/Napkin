'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { ClipboardCheck, ClipboardList } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSocketEvent } from '@/lib/socket';
import { weekRange, type Questionnaire } from '@/lib/questionnaire';
import { QuestionnaireReport } from './Questionnaire';
import Empty from './Empty';
import { SkeletonBlock, SkeletonRows } from './Skeleton';

// Questionnaires de la semaine. Fiche de Clara (`patientId`, sous-onglet « Questions ») : réponses et retour écrit.
// Patient (sans `patientId`, page Mes PDF) : questionnaire à remplir, anciennes réponses, retours de Clara, PDF.
export default function QuestionnairesPanel({ patientId, readOnly = false }: { patientId?: string; readOnly?: boolean }) {
  const own = !patientId;
  const [list, setList] = useState<Questionnaire[] | null>(null);

  const load = useCallback(() => {
    apiFetch<Questionnaire[]>(own ? '/api/me/questionnaires' : `/api/users/${patientId}/questionnaires`)
      .then(setList)
      .catch((err) => toast.error(err.message));
  }, [own, patientId]);

  useEffect(load, [load]);
  useSocketEvent<{ patientId: string }>('questionnaire_updated', (e) => !own && e.patientId === patientId && load());
  useSocketEvent('questionnaire_ready', () => own && load());
  useSocketEvent<Questionnaire>('questionnaire_feedback', (q) => own && setList((l) => l?.map((x) => (x.id === q.id ? q : x)) ?? l));

  const replace = (q: Questionnaire) => setList((l) => l?.map((x) => (x.id === q.id ? q : x)) ?? l);

  const pending = list?.find((q) => q.answerable);
  const shown = (list ?? []).filter((q) => !own || q.completedAt);
  const firstCompleted = shown.find((q) => q.completedAt);

  return (
    <section className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
      <div>
        <h2 className="font-semibold text-slate-100 flex items-center gap-2">
          <ClipboardList className="w-5 h-5 text-emerald-400" /> {own ? 'Rapports hebdomadaires — Questions' : 'Questionnaires de la semaine'}
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          {own
            ? 'Chaque dimanche à 20 h, un petit questionnaire sur votre semaine. Retrouvez ici vos réponses et le retour de Clara.'
            : 'Envoyé au patient chaque dimanche à 20 h. Écrivez-lui un retour sur sa semaine : il le reçoit et le retrouve dans le PDF.'}
        </p>
      </div>

      {own && pending && (
        <Link
          href="/questionnaire"
          className="flex items-center gap-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-4 py-3 transition-colors"
        >
          <ClipboardCheck className="w-6 h-6 text-emerald-400 shrink-0" />
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-semibold text-slate-100">Le QCM de la semaine est prêt</span>
            <span className="block text-xs text-slate-400">Semaine {weekRange(pending.weekStart)} · 1 minute</span>
          </span>
          <span className="text-sm font-semibold text-emerald-400">Répondre</span>
        </Link>
      )}

      {!list ? (
        <SkeletonBlock>
          <SkeletonRows rows={3} action={false} />
        </SkeletonBlock>
      ) : shown.length === 0 ? (
        !pending && (
          <Empty icon={ClipboardList} title="Aucun questionnaire pour l’instant" compact>
            {own ? 'Le premier arrivera dimanche à 20 h.' : 'Le premier sera envoyé dimanche à 20 h.'}
          </Empty>
        )
      ) : (
        <div className="space-y-2">
          {shown.map((q) => (
            <QuestionnaireReport
              key={q.id}
              questionnaire={q}
              defaultOpen={q.id === firstCompleted?.id}
              onOpen={
                own && q.feedback && !q.feedbackReadAt
                  ? () => {
                      replace({ ...q, feedbackReadAt: new Date().toISOString() });
                      apiFetch(`/api/me/questionnaires/${q.id}/read`, { method: 'POST' }).catch(() => {});
                    }
                  : undefined
              }
              onSaveFeedback={
                !own && !readOnly
                  ? async (feedback) => {
                      try {
                        replace(await apiFetch<Questionnaire>(`/api/questionnaires/${q.id}/feedback`, { method: 'PUT', body: { feedback } }));
                        toast.success(feedback.trim() ? 'Retour envoyé au patient' : 'Retour retiré');
                      } catch (err: any) {
                        toast.error(err.message);
                      }
                    }
                  : undefined
              }
            />
          ))}
        </div>
      )}
    </section>
  );
}
