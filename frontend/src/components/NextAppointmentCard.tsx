'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarCheck, CalendarClock, ChevronRight, Target } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSocketEvent } from '@/lib/socket';
import { formatAppointmentDate, nextConfirmed, type Appointment } from '@/lib/types';

// Accueil du patient : prochain rendez-vous confirmé (avec les objectifs de Clara)
// et propositions qui attendent sa réponse. Renvoie vers l'onglet Discussions.
export default function NextAppointmentCard({ meId }: { meId: string }) {
  const [appointments, setAppointments] = useState<Appointment[]>([]);

  const load = useCallback(() => {
    apiFetch<Appointment[]>('/api/appointments')
      .then(setAppointments)
      .catch(() => {});
  }, []);
  useEffect(load, [load]);
  useSocketEvent('appointment_updated', load);

  const next = nextConfirmed(appointments);
  const toAnswer = appointments.filter((a) => a.status === 'PROPOSED' && a.proposedById !== meId && new Date(a.date).getTime() > Date.now());
  if (!next && toAnswer.length === 0) return null;

  return (
    <Link href="/messages" className="block bg-slate-900 p-4 rounded-xl border border-slate-800 hover:border-emerald-500/50 transition-colors">
      <div className="flex items-start gap-3">
        <div className="flex-1 space-y-2">
          {next && (
            <>
              <p className="text-sm text-slate-400 flex items-center gap-1.5">
                <CalendarCheck className="w-4 h-4 text-emerald-400" /> Prochain rendez-vous avec Clara
              </p>
              <p className="text-lg font-semibold text-slate-100 first-letter:uppercase">{formatAppointmentDate(next.date)}</p>
              {next.objectives && (
                <div className="text-sm text-slate-300">
                  <p className="text-xs text-slate-400 flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5" /> Objectifs d&apos;ici là
                  </p>
                  <p className="whitespace-pre-line">{next.objectives}</p>
                </div>
              )}
            </>
          )}
          {toAnswer.length > 0 && (
            <p className="text-sm text-amber-300 flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4" />
              {toAnswer.length === 1 ? 'Clara vous propose un rendez-vous : répondez-lui' : `${toAnswer.length} propositions de rendez-vous attendent votre réponse`}
            </p>
          )}
        </div>
        <ChevronRight className="w-5 h-5 text-slate-500 mt-1" />
      </div>
    </Link>
  );
}
