'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSocketEvent } from '@/lib/socket';
import { todayKey, type Appointment } from '@/lib/types';
import { addDays, parseKey } from './PlanningWeek';
import { CLOSE_MIN, OPEN_MIN, STEP_MIN } from './SlotPicker';
import Avatar from './Avatar';
import { Bone, SkeletonBlock } from './Skeleton';

// Agenda du jour de Clara (tableau de bord) : colonne des heures à gauche, chaque rendez-vous confirmé placé à
// son heure avec le patient et le motif. Durée affichée d'un rendez-vous : un créneau (STEP_MIN, à valider avec Clara).
// La grille couvre les horaires du cabinet, élargie si un rendez-vous tombe en dehors. Clic : fiche du patient.
const HOUR_PX = 96;
const DURATION = STEP_MIN;

const minutesOf = (iso: string) => {
  const d = new Date(iso);
  return d.getHours() * 60 + d.getMinutes();
};
const hhmm = (min: number) => `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;

// Rendez-vous qui se chevauchent : côte à côte (colonne et nombre de colonnes de leur groupe)
function layout(appointments: Appointment[]) {
  const items = appointments.map((a) => ({ a, start: minutesOf(a.date), col: 0, cols: 1 }));
  let group: typeof items = [];
  let groupEnd = -1;
  const close = () => group.forEach((it) => (it.cols = Math.max(...group.map((g) => g.col)) + 1));
  for (const it of items) {
    if (it.start >= groupEnd) {
      close();
      group = [];
    }
    const used = new Set(group.filter((g) => g.start + DURATION > it.start).map((g) => g.col));
    while (used.has(it.col)) it.col++;
    group.push(it);
    groupEnd = Math.max(groupEnd, it.start + DURATION);
  }
  close();
  return items;
}

export default function DayAgenda() {
  const [day, setDay] = useState(() => todayKey());
  const [appointments, setAppointments] = useState<Appointment[] | null>(null);
  const [now, setNow] = useState(() => new Date());
  const scroller = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    const from = parseKey(day);
    from.setHours(0, 0, 0, 0);
    const to = parseKey(addDays(day, 1));
    to.setHours(0, 0, 0, 0);
    const query = new URLSearchParams({ from: from.toISOString(), to: to.toISOString() });
    apiFetch<Appointment[]>(`/api/appointments?${query}`)
      .then((list) => setAppointments(list.filter((a) => a.status === 'CONFIRMED').sort((a, b) => a.date.localeCompare(b.date))))
      .catch(() => setAppointments([]));
  }, [day]);

  useEffect(() => {
    setAppointments(null);
    load();
  }, [load]);
  useSocketEvent('appointment_updated', load);

  // Trait de l'heure actuelle, avancé chaque minute
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  const today = todayKey();
  const isToday = day === today;
  const list = appointments ?? [];
  const starts = list.map((a) => minutesOf(a.date));
  const startHour = Math.floor(Math.min(OPEN_MIN, ...starts) / 60);
  const endHour = Math.ceil(Math.max(CLOSE_MIN, ...starts.map((m) => m + DURATION)) / 60);
  const hours = Array.from({ length: endHour - startHour }, (_, i) => startHour + i);
  const top = (min: number) => ((min - startHour * 60) / 60) * HOUR_PX;
  const nowMin = now.getHours() * 60 + now.getMinutes();

  // À l'ouverture d'un jour : défilement jusqu'au premier rendez-vous (aujourd'hui : jusqu'à l'heure actuelle)
  const firstMin = isToday ? nowMin : starts[0];
  useEffect(() => {
    if (!appointments || !scroller.current || firstMin === undefined) return;
    scroller.current.scrollTop = Math.max(0, ((firstMin - startHour * 60) / 60) * HOUR_PX - HOUR_PX / 2);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointments, day]);

  const title = parseKey(day).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <section className="bg-slate-900 p-5 sm:p-6 rounded-xl border border-slate-800 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-emerald-400" /> Agenda du jour
          </h2>
          <p className="text-sm text-slate-400 mt-0.5 first-letter:uppercase">
            {title}
            {appointments && (
              <span className="text-slate-500">
                {' · '}
                {list.length === 0 ? 'aucun rendez-vous' : `${list.length} rendez-vous`}
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-1">
          {!isToday && (
            <button onClick={() => setDay(today)} className="text-xs text-emerald-400 hover:underline px-2 min-h-10">
              Aujourd&apos;hui
            </button>
          )}
          <button onClick={() => setDay(addDays(day, -1))} className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800" aria-label="Jour précédent">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button onClick={() => setDay(addDays(day, 1))} className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800" aria-label="Jour suivant">
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      {!appointments ? (
        <SkeletonBlock className="space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex gap-3 items-center">
              <Bone className="h-3 w-10" />
              <Bone className="h-12 flex-1 rounded-lg" />
            </div>
          ))}
        </SkeletonBlock>
      ) : (
        <div ref={scroller} className="relative max-h-[36rem] overflow-y-auto rounded-lg border border-slate-800 bg-slate-950/40">
          <div className="relative grid grid-cols-[3.5rem_1fr]" style={{ height: hours.length * HOUR_PX }}>
            {/* Colonne des heures et lignes de la grille */}
            {hours.map((h, i) => (
              <div key={h} className="contents">
                <div className="relative border-r border-slate-800 text-right pr-2" style={{ gridRow: i + 1, height: HOUR_PX }}>
                  <span className="absolute right-2 -top-2 text-[11px] text-slate-500 px-0.5" style={i === 0 ? { top: 4 } : undefined}>
                    {h} h
                  </span>
                </div>
                <div className={`border-t ${i === 0 ? 'border-transparent' : 'border-slate-800'}`} style={{ gridRow: i + 1, height: HOUR_PX }}>
                  <div className="border-b border-dashed border-slate-800/70" style={{ height: HOUR_PX / 2 }} />
                </div>
              </div>
            ))}

            {/* Rendez-vous */}
            <div className="absolute inset-y-0 right-1 left-[3.75rem]">
              {layout(list).map(({ a, start, col, cols }) => {
                const past = isToday ? start + DURATION <= nowMin : day < today;
                return (
                  <Link
                    key={a.id}
                    href={`/patients/${a.patientId}?tab=appointments`}
                    className={`absolute rounded-lg border-l-4 border-emerald-500 bg-emerald-500/15 hover:bg-emerald-500/25 px-2 py-1 flex items-start gap-2 overflow-hidden transition-colors ${past ? 'opacity-60' : ''}`}
                    style={{ top: top(start) + 1, height: (DURATION / 60) * HOUR_PX - 2, left: `${(col / cols) * 100}%`, width: `calc(${100 / cols}% - 4px)` }}
                    title={`${hhmm(start)} · ${a.patient.firstName} ${a.patient.lastName}${a.reason ? ` · ${a.reason}` : ''}`}
                  >
                    <Avatar user={a.patient} size="sm" className="mt-0.5 hidden sm:flex" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-slate-100 truncate">
                        {a.patient.firstName} {a.patient.lastName}
                        <span className="font-normal text-slate-400"> · {hhmm(start)}</span>
                      </span>
                      <span className={`block text-xs truncate ${a.reason ? 'text-emerald-300' : 'text-slate-500 italic'}`}>{a.reason ?? 'Motif non renseigné'}</span>
                    </span>
                  </Link>
                );
              })}
            </div>

            {/* Heure actuelle */}
            {isToday && nowMin >= startHour * 60 && nowMin <= endHour * 60 && (
              <div className="absolute left-[3.5rem] right-0 pointer-events-none flex items-center" style={{ top: top(nowMin) - 4 }} aria-hidden>
                <span className="w-2 h-2 rounded-full bg-rose-500 -ml-1" />
                <span className="flex-1 h-0.5 bg-rose-500" />
              </div>
            )}
          </div>

          {list.length === 0 && (
            <p className="absolute inset-x-0 top-24 text-center text-sm text-slate-500 pointer-events-none">Aucun rendez-vous ce jour-là.</p>
          )}
        </div>
      )}
    </section>
  );
}
