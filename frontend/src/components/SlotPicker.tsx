'use client';

import { useEffect, useState } from 'react';
import { CalendarClock, ChevronLeft, ChevronRight } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatAppointmentDate, todayKey } from '@/lib/types';
import { addDays, mondayOf, parseKey } from './PlanningWeek';
import { Bone, SkeletonBlock } from '@/components/Skeleton';

// Horaires de consultation proposés en créneaux (à ajuster avec Clara) : lundi → vendredi, 9 h → 19 h, toutes les 30 min.
// Un horaire hors grille reste possible avec « Autre horaire ».
const CABINET_DAYS = 5;
export const OPEN_MIN = 9 * 60;
export const CLOSE_MIN = 19 * 60;
export const STEP_MIN = 30; // aussi la durée d'un rendez-vous dans l'agenda du jour (DayAgenda)
const MAX_WEEKS_AHEAD = 52;

type Busy = { date: string; own: boolean };

const at = (key: string, min: number) => {
  const d = parseKey(key);
  d.setHours(Math.floor(min / 60), min % 60, 0, 0);
  return d;
};
const hhmm = (min: number) => `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
// datetime-local attend "AAAA-MM-JJTHH:MM" en heure locale
const localInputValue = (d: Date) => `${todayKey(d)}T${d.toTimeString().slice(0, 5)}`;

// Sélecteur de créneaux pour un rendez-vous (inspiré de « Meeting Booking Calendar » sur 21st.dev) :
// semaine → jour → créneau libre. Les créneaux déjà pris dans l'agenda de Clara sont barrés.
// `value` / `onChange` : date ISO ('' = rien de choisi).
export default function SlotPicker({ value, onChange, patientId }: { value: string; onChange: (iso: string) => void; patientId?: string }) {
  // Après le dernier créneau du vendredi, on démarre sur la semaine suivante
  const currentMonday = mondayOf(todayKey());
  const thisMonday = at(addDays(currentMonday, CABINET_DAYS - 1), CLOSE_MIN - STEP_MIN).getTime() <= Date.now() ? addDays(currentMonday, 7) : currentMonday;
  const [monday, setMonday] = useState(() => (value ? mondayOf(todayKey(new Date(value))) : thisMonday));
  const [day, setDay] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy[] | null>(null);
  const [free, setFree] = useState(false);

  const days = Array.from({ length: CABINET_DAYS }, (_, i) => addDays(monday, i));
  const weekIndex = Math.round((parseKey(monday).getTime() - parseKey(thisMonday).getTime()) / (7 * 864e5));

  useEffect(() => {
    let cancelled = false;
    setBusy(null);
    const query = new URLSearchParams({ from: at(monday, 0).toISOString(), ...(patientId ? { patientId } : {}) });
    apiFetch<Busy[]>(`/api/appointments/busy?${query}`)
      .then((list) => !cancelled && setBusy(list))
      .catch(() => !cancelled && setBusy([]));
    return () => {
      cancelled = true;
    };
  }, [monday, patientId]);

  const slotsOf = (key: string) => {
    const now = Date.now();
    const slots: { min: number; date: Date; taken: Busy | null }[] = [];
    for (let min = OPEN_MIN; min < CLOSE_MIN; min += STEP_MIN) {
      const date = at(key, min);
      if (date.getTime() <= now) continue;
      const end = date.getTime() + STEP_MIN * 60000;
      const taken = busy?.find((b) => {
        const t = new Date(b.date).getTime();
        return t >= date.getTime() && t < end;
      });
      slots.push({ min, date, taken: taken ?? null });
    }
    return slots;
  };

  // Jour affiché : celui choisi, sinon celui de la valeur, sinon le premier jour avec un créneau libre
  const valueKey = value ? todayKey(new Date(value)) : null;
  const shownDay =
    (day && days.includes(day) && day) ||
    (valueKey && days.includes(valueKey) && valueKey) ||
    days.find((k) => slotsOf(k).some((s) => !s.taken)) ||
    days[0];
  const slots = slotsOf(shownDay);
  const morning = slots.filter((s) => s.min < 13 * 60);
  const afternoon = slots.filter((s) => s.min >= 13 * 60);

  const goWeek = (delta: number) => {
    setMonday(addDays(monday, delta * 7));
    setDay(null);
  };

  const navButton = 'p-1.5 rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 disabled:opacity-30 disabled:hover:bg-transparent';

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => goWeek(-1)} disabled={weekIndex <= 0} className={navButton} aria-label="Semaine précédente">
          <ChevronLeft className="w-4 h-4" />
        </button>
        <p className="text-sm font-medium text-slate-200">
          {weekIndex === 0 ? 'Cette semaine' : weekIndex === 1 ? 'Semaine prochaine' : `Semaine du ${parseKey(monday).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`}
        </p>
        <button type="button" onClick={() => goWeek(1)} disabled={weekIndex >= MAX_WEEKS_AHEAD} className={navButton} aria-label="Semaine suivante">
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-5 gap-1.5" role="tablist" aria-label="Jour">
        {days.map((key) => {
          const d = parseKey(key);
          const open = slotsOf(key).filter((s) => !s.taken).length;
          const selected = key === shownDay;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={selected}
              disabled={open === 0}
              onClick={() => setDay(key)}
              className={`rounded-lg border px-1 py-1.5 text-center transition-colors disabled:opacity-35 ${
                selected ? 'border-emerald-500 bg-emerald-500/10 text-emerald-300' : 'border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <span className="block text-[11px] uppercase tracking-wide">{d.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')}</span>
              <span className="block text-base font-semibold leading-tight">{d.getDate()}</span>
              <span className="block text-[10px] text-slate-500">{busy ? (open ? `${open} libre${open > 1 ? 's' : ''}` : 'complet') : '…'}</span>
            </button>
          );
        })}
      </div>

      {!busy ? (
        <SkeletonBlock className="grid grid-cols-3 sm:grid-cols-4 gap-2">{Array.from({ length: 8 }, (_, i) => <Bone key={i} className="h-10" />)}</SkeletonBlock>
      ) : slots.length === 0 ? (
        <p className="text-sm text-slate-500 text-center py-3">Plus de créneau ce jour-là.</p>
      ) : (
        [
          ['Matin', morning],
          ['Après-midi', afternoon],
        ].map(([label, list]) =>
          (list as typeof slots).length === 0 ? null : (
            <div key={label as string}>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5">{label as string}</p>
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5">
                {(list as typeof slots).map((s) => {
                  const selected = value !== '' && new Date(value).getTime() === s.date.getTime();
                  return (
                    <button
                      key={s.min}
                      type="button"
                      disabled={!!s.taken}
                      onClick={() => onChange(s.date.toISOString())}
                      title={s.taken ? (s.taken.own ? 'Rendez-vous déjà prévu avec ce patient' : 'Créneau déjà pris') : undefined}
                      className={`rounded-lg border py-1.5 text-sm tabular-nums transition-colors ${
                        selected
                          ? 'border-emerald-500 bg-emerald-500 text-slate-950 font-semibold'
                          : s.taken
                            ? `border-slate-800 line-through cursor-not-allowed ${s.taken.own ? 'text-amber-400/60' : 'text-slate-600'}`
                            : 'border-slate-700 text-slate-200 hover:border-emerald-500 hover:text-emerald-300'
                      }`}
                    >
                      {hhmm(s.min)}
                    </button>
                  );
                })}
              </div>
            </div>
          )
        )
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {value ? (
          <p className="text-sm text-emerald-300 flex items-center gap-1.5">
            <CalendarClock className="w-4 h-4" />
            <span className="first-letter:uppercase">{formatAppointmentDate(value)}</span>
          </p>
        ) : (
          <p className="text-xs text-slate-500">Choisissez un créneau.</p>
        )}
        <button type="button" onClick={() => setFree((f) => !f)} className="text-xs text-slate-400 hover:text-slate-200 underline underline-offset-2">
          {free ? 'Masquer' : 'Autre horaire…'}
        </button>
      </div>
      {free && (
        <input
          type="datetime-local"
          aria-label="Autre horaire"
          value={value ? localInputValue(new Date(value)) : ''}
          min={localInputValue(new Date())}
          onChange={(e) => onChange(e.target.value ? new Date(e.target.value).toISOString() : '')}
          className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 outline-none [color-scheme:dark]"
        />
      )}
    </div>
  );
}
