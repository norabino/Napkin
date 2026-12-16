'use client';

import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { CalendarCheck, CalendarClock, CalendarPlus, ClipboardList, Loader2, Repeat, Save, Target } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSocketEvent } from '@/lib/socket';
import { APPOINTMENT_REASONS, formatAppointmentDate, type Appointment } from '@/lib/types';
import SlotPicker from './SlotPicker';
import { SkeletonBlock, SkeletonRows, SkeletonSection } from '@/components/Skeleton';

const isFuture = (a: Appointment) => new Date(a.date).getTime() > Date.now();
const inputClass =
  'bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 outline-none [color-scheme:dark]';

// Rendez-vous d'un patient (fiche de Clara, onglet Rendez-vous). Clara les fixe, les déplace ou les annule
// sans accord du patient : chaque action lui envoie un message dans la discussion, où il répond par écrit.
export default function AppointmentsPanel({ patientId }: { patientId: string }) {
  const [appointments, setAppointments] = useState<Appointment[] | null>(null);

  const load = useCallback(async () => {
    try {
      setAppointments(await apiFetch<Appointment[]>(`/api/appointments?patientId=${patientId}`));
    } catch (err: any) {
      toast.error(err.message);
    }
  }, [patientId]);

  useEffect(() => {
    load();
  }, [load]);

  // Réponse HTTP comme événement socket (autre onglet) : remplace le RDV de même id, sinon l'ajoute
  const upsert = useCallback((appt: Appointment) => {
    setAppointments((list) => {
      if (!list) return list;
      const others = list.filter((a) => a.id !== appt.id);
      return [...others, appt].sort((a, b) => a.date.localeCompare(b.date));
    });
  }, []);

  useSocketEvent<Appointment>('appointment_updated', (appt) => {
    if (appt.patientId === patientId) upsert(appt);
  });

  if (!appointments) {
    return (
      <SkeletonBlock><SkeletonSection><SkeletonRows rows={3} /></SkeletonSection></SkeletonBlock>
    );
  }

  const upcoming = appointments.filter((a) => a.status === 'CONFIRMED' && isFuture(a));
  const history = appointments.filter((a) => !upcoming.includes(a)).reverse();

  return (
    <section className="bg-slate-900 p-5 rounded-xl border border-slate-800 space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
          <CalendarClock className="w-5 h-5 text-emerald-400" /> Rendez-vous
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Le patient reçoit un message dans la discussion à chaque rendez-vous fixé, déplacé ou annulé, et vous répond par écrit s&apos;il n&apos;est pas disponible.
        </p>
      </div>

      {upcoming.length === 0 ? (
        <p className="text-sm text-slate-500">Aucun rendez-vous prévu.</p>
      ) : (
        <div className="space-y-3">
          {upcoming.map((a) => (
            <AppointmentCard key={a.id} appt={a} onChange={upsert} />
          ))}
        </div>
      )}

      <ScheduleForm patientId={patientId} onCreated={upsert} />

      {history.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-xs text-slate-500 hover:text-slate-300">Historique ({history.length})</summary>
          <ul className="mt-2 space-y-1">
            {history.map((a) => (
              <li key={a.id} className="flex justify-between gap-3 text-slate-400">
                <span>
                  {formatAppointmentDate(a.date)}
                  {a.reason && <span className="text-slate-500"> · {a.reason}</span>}
                </span>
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
  if (a.status === 'CANCELLED') return 'annulé';
  if (a.status === 'DECLINED') return 'refusé';
  return 'sans suite';
}

// Bouton d'annulation en deux temps (pas de boîte de dialogue)
function CancelButton({ appt, onChange }: { appt: Appointment; onChange: (a: Appointment) => void }) {
  const [armed, setArmed] = useState(false);
  const cancel = async () => {
    if (!armed) {
      setArmed(true);
      setTimeout(() => setArmed(false), 3000);
      return;
    }
    try {
      onChange(await apiFetch<Appointment>(`/api/appointments/${appt.id}/cancel`, { method: 'POST' }));
      toast.success('Rendez-vous annulé, le patient est prévenu');
    } catch (err: any) {
      toast.error(err.message);
    }
  };
  return (
    <button onClick={cancel} className="text-xs text-rose-400 hover:bg-rose-500/10 border border-rose-500/30 rounded-lg px-2.5 py-1.5">
      {armed ? 'Confirmer l’annulation ?' : 'Annuler'}
    </button>
  );
}

function AppointmentCard({ appt, onChange }: { appt: Appointment; onChange: (a: Appointment) => void }) {
  const [objectives, setObjectives] = useState(appt.objectives ?? '');
  const [saving, setSaving] = useState(false);
  const [moving, setMoving] = useState(false);
  const [reason, setReason] = useState(appt.reason ?? '');
  const [savingReason, setSavingReason] = useState(false);

  useEffect(() => setReason(appt.reason ?? ''), [appt.reason]);

  const saveReason = async (value: string) => {
    setReason(value);
    setSavingReason(true);
    try {
      onChange(await apiFetch<Appointment>(`/api/appointments/${appt.id}/reason`, { method: 'PUT', body: { reason: value } }));
    } catch (err: any) {
      toast.error(err.message);
      setReason(appt.reason ?? '');
    } finally {
      setSavingReason(false);
    }
  };

  useEffect(() => setObjectives(appt.objectives ?? ''), [appt.objectives]);

  const saveObjectives = async () => {
    setSaving(true);
    try {
      onChange(await apiFetch<Appointment>(`/api/appointments/${appt.id}/objectives`, { method: 'PUT', body: { objectives } }));
      toast.success(objectives.trim() ? 'Objectifs envoyés au patient' : 'Objectifs effacés');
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
        <div className="flex gap-2">
          <button
            onClick={() => setMoving(!moving)}
            aria-expanded={moving}
            className="text-xs text-slate-200 hover:bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 flex items-center gap-1"
          >
            <Repeat className="w-3.5 h-3.5" /> Déplacer
          </button>
          <CancelButton appt={appt} onChange={onChange} />
        </div>
      </div>
      {appt.notes && <p className="text-sm text-slate-300 italic whitespace-pre-line">« {appt.notes} »</p>}

      <div>
        <p className="text-xs text-slate-400 flex items-center gap-1.5 mb-1">
          <ClipboardList className="w-3.5 h-3.5" /> Motif (affiché dans votre agenda du jour)
          {savingReason && <Loader2 className="w-3 h-3 animate-spin" />}
        </p>
        <ReasonInput value={reason} onChange={setReason} onCommit={(v) => v !== (appt.reason ?? '') && saveReason(v)} />
      </div>

      {moving && (
        <DateForm
          patientId={appt.patientId}
          submitLabel="Déplacer à cette date"
          onCancel={() => setMoving(false)}
          onSubmit={async (body) => {
            onChange(await apiFetch<Appointment>(`/api/appointments/${appt.id}/reschedule`, { method: 'POST', body }));
            setMoving(false);
            toast.success('Rendez-vous déplacé, le patient est prévenu');
          }}
        />
      )}

      <div>
        <p className="text-xs text-slate-400 flex items-center gap-1.5 mb-1">
          <Target className="w-3.5 h-3.5" /> Objectifs pour ce rendez-vous (envoyés au patient dans la discussion)
        </p>
        <div className="flex flex-col gap-2">
          <textarea
            rows={3}
            maxLength={1800}
            value={objectives}
            onChange={(e) => setObjectives(e.target.value)}
            placeholder="Objectifs à atteindre d'ici ce rendez-vous…"
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 outline-none resize-y"
          />
          <button
            onClick={saveObjectives}
            disabled={saving || objectives === (appt.objectives ?? '')}
            className="self-start bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-slate-700 rounded-lg px-3 py-1.5 text-xs flex items-center gap-1.5 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Enregistrer et envoyer
          </button>
        </div>
      </div>
    </div>
  );
}

// Choix d'un créneau + message facultatif (joint au message envoyé au patient)
function DateForm({
  patientId,
  submitLabel,
  onSubmit,
  onCancel,
  withReason = false,
}: {
  patientId: string;
  submitLabel: string;
  onSubmit: (body: { date: string; notes: string; reason: string }) => Promise<void>;
  onCancel: () => void;
  withReason?: boolean;
}) {
  const [date, setDate] = useState('');
  const [notes, setNotes] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!date) return;
    setSaving(true);
    try {
      await onSubmit({ date, notes, reason });
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-2 bg-slate-950/60 border border-slate-800 rounded-lg p-3">
      <SlotPicker value={date} onChange={setDate} patientId={patientId} />
      {withReason && (
        <div>
          <p className="text-xs text-slate-400 mb-1">Motif du rendez-vous</p>
          <ReasonInput value={reason} onChange={setReason} onCommit={setReason} />
        </div>
      )}
      <input
        type="text"
        maxLength={1000}
        placeholder="Message pour le patient (facultatif)"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        className={`${inputClass} w-full`}
      />
      <div className="flex gap-2">
        <button disabled={saving || !date} className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg px-3 py-1.5 text-sm disabled:opacity-50">
          {submitLabel}
        </button>
        <button type="button" onClick={onCancel} className="text-sm text-slate-400 px-3 py-1.5">
          Annuler
        </button>
      </div>
    </form>
  );
}

function ScheduleForm({ patientId, onCreated }: { patientId: string; onCreated: (a: Appointment) => void }) {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full text-sm text-emerald-400 border border-dashed border-emerald-500/40 hover:bg-emerald-500/10 rounded-lg py-2 flex items-center justify-center gap-1.5"
      >
        <CalendarPlus className="w-4 h-4" /> Fixer un rendez-vous
      </button>
    );
  }

  return (
    <DateForm
      patientId={patientId}
      submitLabel="Fixer le rendez-vous"
      withReason
      onCancel={() => setOpen(false)}
      onSubmit={async ({ date, notes, reason }) => {
        onCreated(await apiFetch<Appointment>('/api/appointments', { method: 'POST', body: { date, notes, reason, patientId } }));
        setOpen(false);
        toast.success('Rendez-vous fixé, le patient est prévenu');
      }}
    />
  );
}

// Motif : pastilles des motifs courants + champ libre. `onCommit` : choix d'une pastille, sortie du champ ou Entrée.
function ReasonInput({ value, onChange, onCommit }: { value: string; onChange: (v: string) => void; onCommit: (v: string) => void }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {APPOINTMENT_REASONS.map((r) => {
          const active = value === r;
          return (
            <button
              key={r}
              type="button"
              aria-pressed={active}
              onClick={() => onCommit(active ? '' : r)}
              className={`text-xs rounded-full border px-2.5 py-1 transition-colors ${
                active ? 'bg-emerald-500 border-emerald-500 text-slate-950 font-semibold' : 'border-slate-700 text-slate-300 hover:border-emerald-500/60'
              }`}
            >
              {r}
            </button>
          );
        })}
      </div>
      <input
        type="text"
        maxLength={120}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={(e) => onCommit(e.target.value.trim())}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            (e.target as HTMLInputElement).blur();
          }
        }}
        placeholder="Autre motif…"
        aria-label="Motif du rendez-vous"
        className={`${inputClass} w-full`}
      />
    </div>
  );
}
