'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ClipboardCheck } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSocketEvent } from '@/lib/socket';
import type { Questionnaire } from '@/lib/questionnaire';

// Bandeau du journal (patient) : le QCM de la semaine attend ses réponses, ou Clara a répondu à une semaine.
// Rien tant qu'il n'y a rien à faire.
export default function QuestionnaireBanner() {
  const [list, setList] = useState<Questionnaire[] | null>(null);
  const load = useCallback(() => {
    apiFetch<Questionnaire[]>('/api/me/questionnaires')
      .then(setList)
      .catch(() => {});
  }, []);
  useEffect(load, [load]);
  useSocketEvent('questionnaire_ready', load);
  useSocketEvent('questionnaire_feedback', load);

  const pending = list?.find((q) => q.answerable);
  const unread = list?.filter((q) => q.feedback && !q.feedbackReadAt).length ?? 0;
  if (!pending && !unread) return null;

  return (
    <Link
      href={pending ? '/questionnaire' : '/documents?vue=questions'}
      className="flex items-center gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-4 py-3 transition-colors"
    >
      <ClipboardCheck className="w-6 h-6 text-emerald-400 shrink-0" />
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-semibold text-slate-100">{pending ? 'Le QCM de la semaine est prêt' : 'Clara a répondu à votre questionnaire'}</span>
        <span className="block text-xs text-slate-400">{pending ? 'Quelques jauges sur votre semaine, une minute suffit.' : 'Son retour sur votre semaine vous attend dans Mes PDF.'}</span>
      </span>
      <span className="text-sm font-semibold text-emerald-400 shrink-0">{pending ? 'Répondre' : 'Lire'}</span>
    </Link>
  );
}
