'use client';

import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { CalendarCheck, CalendarClock, CalendarPlus, Check, Loader2, Repeat, Save, Target, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSocketEvent } from '@/lib/socket';
import { formatAppointmentDate, type Appointment, type User } from '@/lib/types';

// datetime-local attend "AAAA-MM-JJTHH:MM" en heure locale
const localInputValue = (d: Date) => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const isFuture = (a: Appointment) => new Date(a.date).getTime() > Date.now();
const inputClass =
  'bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 outline-none [color-scheme:dark]';

// Rendez-vous à double accord entre un patient et Clara.
// - patient : ses rendez-vous avec Clara ;
// - Clara : ceux du patient `patientId`.
export default function AppointmentsPanel({ me, patientId, otherName }: { me: User; patientId?: string; otherName: string }) {
  const [appointments, setAppointments] = useState<Appointment[] | null>(null);
  const isDietitian = me.role === 'DIETITIAN';

  const load = useCallback(async () => {
    try {
      const query = isDietitian && patientId ? `?patientId=${patientId}` : '';
      setAppointments(await apiFetch<Appointment[]>(`/api/appointments${query}`));
    } catch (err: any) {
      toast.error(err.message);
    }
  }, [isDietitian, patientId]);

  useEffect(() => {
    load();
  }, [load]);

  // Point d'entrée unique (réponse HTTP comme événement socket) : remplace le RDV de même id,
  // sinon l'ajoute — l'événement `appointment_updated` arrive souvent avant la réponse du POST.
  const upsert = useCallback((appt: Appointment) => {
    setAppointments((list) => {
      if (!list) return list;
      const others = list.filter((a) => a.id !== appt.id);
      return [...others, appt].sort((a, b) => a.date.localeCompare(b.date));
    });
  }, []);

  // Mise à jour en direct quand l'autre partie répond
  useSocketEvent<Appointment>('appointment_updated', (appt) => {
    if (isDietitian && patientId && appt.patientId !== patientId) return;
    upsert(appt);
  });

  if (!appointments) {
    return (
      <section className="bg-slate-900 p-5 rounded-xl border border-slate-800">
        <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
      </section>
    );
  }

  const pending = appointments.filter((a) => a.status === 'PROPOSED' && isFuture(a));
  const confirmed = appointments.filter((a) => a.status === 'CONFIRMED' && isFuture(a));
  const history = appointments.filter((a) => !pending.includes(a) && !confirmed.includes(a)).reverse();

  return (
    <section className="bg-slate-900 p-5 rounded-xl border border-slate-800 space-y-5">
      <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
        <CalendarClock className="w-5 h-5 text-emerald-400" /> Rendez-vous
      </h2>

      {confirmed.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Confirmés</h3>
          {confirmed.map((a) => (
            <ConfirmedCard key={a.id} appt={a} isDietitian={isDietitian} onChange={upsert} />
          ))}
        </div>
      )}

      {pending.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">En attente d&apos;accord</h3>
          {pending.map((a) => (
            <PendingCard key={a.id} appt={a} meId={me.id} otherName={otherName} onChange={upsert} />
          ))}
        </div>
      )}

      {confirmed.length === 0 && pending.length === 0 && <p className="text-sm text-slate-500">Aucun rendez-vous prévu.</p>}

      <ProposeForm patientId={isDietitian ? patientId : undefined} onCreated={upsert} />

      {history.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-xs text-slate-500 hover:text-slate-300">Historique ({history.length})</summary>
          <ul className="mt-2 space-y-1">
            {history.map((a) => (
              <li key={a.id} className="flex justify-between gap-3 text-slate-400">
                <span>{formatAppointmentDate(a.date)}</span>
                <span className="text-xs text-slate-500">{historyLabel(a)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function historyLabel(a: Appointment) {
  if (a.status === 'CONFIRMED') return 'passé';
  if (a.status === 'DECLINED') return 'refusé';
  if (a.status === 'CANCELLED') return 'annulé';
  return 'expiré sans réponse';
}

// Bouton d'annulation en deux temps (pas de boîte de dialogue)
function CancelButton({ appt, onChange, label = 'Annuler' }: { appt: Appointment; onChange: (a: Appointment) => void; label?: string }) {
  const [armed, setArmed] = useState(false);
  const cancel = async () => {
    if (!armed) {
      setArmed(true);
      setTimeout(() => setArmed(false), 3000);
      return;
    }
    try {
      onChange(await apiFetch<Appointment>(`/api/appointments/${appt.id}/cancel`, { method: 'POST' }));
      toast.success('Rendez-vous annulé');
    } catch (err: any) {
      toast.error(err.message);
    }
  };
  return (
    <button onClick={cancel} className="text-xs text-rose-400 hover:bg-rose-500/10 border border-rose-500/30 rounded-lg px-2.5 py-1.5">
      {armed ? 'Confirmer l’annulation ?' : label}
    </button>
  );
}

function ConfirmedCard({ appt, isDietitian, onChange }: { appt: Appointment; isDietitian: boolean; onChange: (a: Appointment) => void }) {
  const [objectives, setObjectives] = useState(appt.objectives ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => setObjectives(appt.objectives ?? ''), [appt.objectives]);

  const saveObjectives = async () => {
    setSaving(true);
    try {
      onChange(await apiFetch<Appointment>(`/api/appointments/${appt.id}/objectives`, { method: 'PUT', body: { objectives } }));
      toast.success('Objectifs enregistrés');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-emerald-500/5 border border-emerald-500/30 rounded-lg p-3 space-y-3">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <p className="text-sm font-semibold text-slate-100 flex items-center gap-2">
          <CalendarCheck className="w-4 h-4 text-emerald-400" />
          <span className="inline-block first-letter:uppercase">{formatAppointmentDate(appt.date)}</span>
        </p>
        <CancelButton appt={appt} onChange={onChange} />
      </div>

      <div>
        <p className="text-xs text-slate-400 flex items-center gap-1.5 mb-1">
          <Target className="w-3.5 h-3.5" /> Objectifs pour ce rendez-vous
        </p>
        {isDietitian ? (
          <div className="flex flex-col gap-2">
            <textarea
              rows={3}
              maxLength={2000}
              value={objectives}
              onChange={(e) => setObjectives(e.target.value)}
              placeholder="Objectifs à atteindre d'ici ce rendez-vous (visibles par le patient)…"
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 outline-none resize-y"
            />
            <button
              onClick={saveObjectives}
              disabled={saving || objectives === (appt.objectives ?? '')}
              className="self-start bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-slate-700 rounded-lg px-3 py-1.5 text-xs flex items-center gap-1.5 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Enregistrer
            </button>
          </div>
        ) : (
          <p className="text-sm text-slate-200 whitespace-pre-line">{appt.objectives || 'Clara n’a pas encore fixé d’objectifs.'}</p>
        )}
      </div>
    </div>
  );
}

function PendingCard({ appt, meId, otherName, onChange }: { appt: Appointment; meId: string; otherName: string; onChange: (a: Appointment) => void }) {
  const mine = appt.proposedById === meId;
  const [countering, setCountering] = useState(false);
  const [date, setDate] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const respond = async (action: 'accept' | 'decline' | 'counter') => {
    if (action === 'counter' && !date) return toast.error('Choisissez une date.');
    setBusy(true);
    try {
      const body = action === 'counter' ? { action, date: new Date(date).toISOString(), notes } : { action };
      onChange(await apiFetch<Appointment>(`/api/appointments/${appt.id}/respond`, { method: 'POST', body }));
      setCountering(false);
      toast.success(action === 'accept' ? 'Rendez-vous confirmé' : action === 'decline' ? 'Proposition refusée' : 'Nouvelle date proposée');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const button = 'text-xs rounded-lg px-2.5 py-1.5 flex items-center gap-1 border disabled:opacity-50';

  return (
    <div className="bg-amber-500/5 border border-amber-500/30 rounded-lg p-3 space-y-2">
      <p className="text-sm font-semibold text-slate-100 first-letter:uppercase">{formatAppointmentDate(appt.date)}</p>
      <p className="text-xs text-amber-300">{mine ? `Votre proposition — en attente de la réponse de ${otherName}` : `Proposé par ${otherName} — à vous de répondre`}</p>
      {appt.notes && <p className="text-sm text-slate-300 italic whitespace-pre-line">« {appt.notes} »</p>}

      {mine ? (
        <CancelButton appt={appt} onChange={onChange} label="Retirer ma proposition" />
      ) : countering ? (
        <div className="space-y-2">
          <input type="datetime-local" value={date} min={localInputValue(new Date())} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          <input
            type="text"
            maxLength={1000}
            placeholder="Message (facultatif)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={`${inputClass} w-full`}
          />
          <div className="flex gap-2">
            <button onClick={() => respond('counter')} disabled={busy} className={`${button} bg-emerald-500 text-slate-950 border-emerald-500 font-semibold`}>
              Proposer cette date
            </button>
            <button onClick={() => setCountering(false)} className={`${button} border-slate-700 text-slate-300`}>
              Annuler
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button onClick={() => respond('accept')} disabled={busy} className={`${button} bg-emerald-500 text-slate-950 border-emerald-500 font-semibold`}>
            <Check className="w-3.5 h-3.5" /> Accepter
          </button>
          <button onClick={() => setCountering(true)} disabled={busy} className={`${button} border-slate-700 text-slate-200 hover:bg-slate-800`}>
            <Repeat className="w-3.5 h-3.5" /> Autre date
          </button>
          <button onClick={() => respond('decline')} disabled={busy} className={`${button} border-rose-500/30 text-rose-400 hover:bg-rose-500/10`}>
            <X className="w-3.5 h-3.5" /> Refuser
          </button>
        </div>
      )}
    </div>
  );
}

function ProposeForm({ patientId, onCreated }: { patientId?: string; onCreated: (a: Appointment) => void }) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!date) return;
    setSaving(true);
    try {
      const appt = await apiFetch<Appointment>('/api/appointments', {
        method: 'POST',
        body: { date: new Date(date).toISOString(), notes, patientId },
      });
      onCreated(appt);
      setOpen(false);
      setDate('');
      setNotes('');
      toast.success('Proposition envoyée');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full text-sm text-emerald-400 border border-dashed border-emerald-500/40 hover:bg-emerald-500/10 rounded-lg py-2 flex items-center justify-center gap-1.5"
      >
        <CalendarPlus className="w-4 h-4" /> Proposer un rendez-vous
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-2 bg-slate-950/60 border border-slate-800 rounded-lg p-3">
      <label className="text-xs text-slate-400 block">
        Date et heure
        <input type="datetime-local" required value={date} min={localInputValue(new Date())} onChange={(e) => setDate(e.target.value)} className={`${inputClass} block mt-1`} />
      </label>
      <input
        type="text"
        maxLength={1000}
        placeholder="Message (facultatif)"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        className={`${inputClass} w-full`}
      />
      <div className="flex gap-2">
        <button disabled={saving || !date} className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg px-3 py-1.5 text-sm disabled:opacity-50">
          Envoyer la proposition
        </button>
        <button type="button" onClick={() => setOpen(false)} className="text-sm text-slate-400 px-3 py-1.5">
          Annuler
        </button>
      </div>
    </form>
  );
}
