'use client';

import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Bike, ChevronDown, Droplet, History, Loader2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatDuration, hydrationLevel, todayKey, type DayLog, type HistoryDay } from '@/lib/types';
import DayJournal from './DayJournal';
import GlucoseCard from './GlucoseCard';
import Empty from './Empty';

const fmt = (n: number, digits = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: digits });
const parseKey = (key: string) => new Date(`${key}T12:00:00`);
const TONE = { ok: 'text-emerald-400', warn: 'text-amber-400', bad: 'text-rose-400' };

// Lundi de la semaine d'un jour (clé AAAA-MM-JJ)
function weekOf(key: string) {
  const d = parseKey(key);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return todayKey(d);
}

function dayLabel(key: string) {
  const today = todayKey();
  const yesterday = todayKey(new Date(Date.now() - 864e5));
  if (key === today) return 'Aujourd’hui';
  if (key === yesterday) return 'Hier';
  return parseKey(key).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}

// Historique des journaux, regroupé par semaine ; un clic sur un jour affiche son détail.
// `historyPath` : liste des jours ; `logsPath` : préfixe du journal d'un jour (`${logsPath}/AAAA-MM-JJ`).
export default function HistoryView({
  historyPath,
  logsPath,
  targetCalories,
}: {
  historyPath: string;
  logsPath: string;
  targetCalories: number;
}) {
  const [days, setDays] = useState<HistoryDay[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<HistoryDay[]>(historyPath)
      .then(setDays)
      .catch((err) => toast.error(err.message));
  }, [historyPath]);

  if (!days) return <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />;
  if (days.length === 0)
    return (
      <Empty icon={History} title="Aucun journal pour le moment" compact>
        Chaque journée renseignée (aliments, hydratation, activité physique) apparaîtra ici, regroupée par semaine.
      </Empty>
    );

  const weeks: { monday: string; days: HistoryDay[] }[] = [];
  for (const day of days) {
    const monday = weekOf(day.date);
    const last = weeks[weeks.length - 1];
    if (last && last.monday === monday) last.days.push(day);
    else weeks.push({ monday, days: [day] });
  }

  return (
    <div className="space-y-6">
      {weeks.map((w) => {
        const withFood = w.days.filter((d) => d.items > 0);
        const withWater = w.days.filter((d) => d.water !== null);
        const avgKcal = withFood.length ? withFood.reduce((a, d) => a + d.calories, 0) / withFood.length : null;
        const avgWater = withWater.length ? withWater.reduce((a, d) => a + (d.water ?? 0), 0) / withWater.length : null;
        return (
          <div key={w.monday}>
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
                Semaine du {parseKey(w.monday).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}
              </h3>
              <p className="text-xs text-slate-500">
                {w.days.length} jour{w.days.length > 1 ? 's' : ''} renseigné{w.days.length > 1 ? 's' : ''}
                {avgKcal !== null && ` · moyenne ${fmt(avgKcal)} kcal`}
                {avgWater !== null && ` · ${fmt(avgWater, 2)} L d’eau`}
              </p>
            </div>
            <div className="space-y-2">
              {w.days.map((d) => (
                <DayRow key={d.date} day={d} targetCalories={targetCalories} open={open === d.date} onToggle={() => setOpen(open === d.date ? null : d.date)} logsPath={logsPath} />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function DayRow({
  day,
  targetCalories,
  open,
  onToggle,
  logsPath,
}: {
  day: HistoryDay;
  targetCalories: number;
  open: boolean;
  onToggle: () => void;
  logsPath: string;
}) {
  const [log, setLog] = useState<DayLog | null>(null);
  const ratio = targetCalories > 0 ? day.calories / targetCalories : 0;
  const level = hydrationLevel(day.water);

  useEffect(() => {
    if (!open || log) return;
    apiFetch<DayLog>(`${logsPath}/${day.date}`)
      .then(setLog)
      .catch((err) => toast.error(err.message));
  }, [open, log, day.date, logsPath]);

  return (
    <div className="bg-slate-950/40 border border-slate-800 rounded-xl">
      <button onClick={onToggle} className="w-full text-left px-3 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1" aria-expanded={open}>
        <span className="w-44 shrink-0 text-sm font-medium text-slate-200 first-letter:uppercase">{dayLabel(day.date)}</span>
        <span className="flex-1 min-w-[10rem]">
          <span className="flex items-baseline gap-1.5 text-sm">
            <span className="font-semibold text-slate-100">{fmt(day.calories)}</span>
            <span className="text-xs text-slate-500">/ {fmt(targetCalories)} kcal</span>
          </span>
          <span className="block h-1.5 rounded-full bg-slate-800 overflow-hidden mt-1">
            <span className={`block h-full ${ratio > 1.1 ? 'bg-rose-500' : 'bg-emerald-500'}`} style={{ width: `${Math.min(ratio, 1) * 100}%` }} />
          </span>
        </span>
        <span className="text-xs text-slate-400 hidden md:inline">
          P {fmt(day.proteins)} · G {fmt(day.carbs)} · L {fmt(day.fats)} · F {fmt(day.fiber)} g
        </span>
        <span className={`text-xs flex items-center gap-1 w-24 ${level ? TONE[level.tone] : 'text-slate-600'}`}>
          <Droplet className="w-3.5 h-3.5" /> {day.water === null ? '—' : `${fmt(day.water, 2)} L`}
        </span>
        <span className={`text-xs flex items-center gap-1 w-20 ${day.activityMinutes > 0 ? 'text-emerald-400' : 'text-slate-600'}`} title="Activité physique">
          <Bike className="w-3.5 h-3.5" /> {day.activityMinutes > 0 ? formatDuration(day.activityMinutes) : '—'}
        </span>
        <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="border-t border-slate-800 px-3 py-3">
          {!log ? (
            <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
          ) : (
            <div className="space-y-3">
              {log.items.length === 0 ? <p className="text-sm text-slate-500">Aucun aliment saisi ce jour-là.</p> : <DayJournal items={log.items} compact />}
              {log.activities.length > 0 && (
                <p className="text-sm text-slate-400 flex flex-wrap items-center gap-x-2">
                  <Bike className="w-4 h-4 text-emerald-400" /> Activité physique :
                  <span className="text-slate-200">{log.activities.map((a) => `${a.name} ${formatDuration(a.minutes)}`).join(' · ')}</span>
                </p>
              )}
              {log.glucose.length > 0 && <GlucoseCard readings={log.glucose} />}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
