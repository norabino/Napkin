'use client';

import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Bike, Loader2, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatDuration, type Activity } from '@/lib/types';

const field = 'bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-sm text-slate-100 focus:border-emerald-500 outline-none';
const MINUTES = ['0', '15', '30', '45'];

type Shortcut = { name: string; minutes: number };

// Activité physique du jour. `day` + `onChange` : le patient ajoute / retire ses activités (journal), avec en
// raccourcis ses activités récentes ; sinon lecture seule (fiche de Clara).
export default function ActivitiesCard({ activities, day, onChange }: { activities: Activity[]; day?: string; onChange?: (a: Activity[]) => void }) {
  const editable = Boolean(day && onChange);
  const total = activities.reduce((sum, a) => sum + a.minutes, 0);

  const remove = async (id: string) => {
    if (!onChange) return;
    try {
      await apiFetch(`/api/activities/${id}`, { method: 'DELETE' });
      onChange(activities.filter((a) => a.id !== id));
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  return (
    <section className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
          <Bike className="w-5 h-5 text-emerald-400" /> Activité physique du jour
        </h2>
        {total > 0 && <span className="text-sm text-slate-400">{formatDuration(total)} au total</span>}
      </div>

      {activities.length === 0 ? (
        <p className="text-sm text-slate-500">{editable ? 'Aucune activité aujourd’hui : ajoutez-la ci-dessous (ex. Marche 30 min).' : 'Aucune activité déclarée aujourd’hui.'}</p>
      ) : (
        <ul className="divide-y divide-slate-800">
          {activities.map((a) => (
            <li key={a.id} className="flex items-center gap-3 py-2">
              <span className="flex-1 text-sm text-slate-200">{a.name}</span>
              <span className="text-sm text-slate-400">{formatDuration(a.minutes)}</span>
              {editable && (
                <button onClick={() => remove(a.id)} className="p-1 text-slate-500 hover:text-rose-400" aria-label={`Retirer ${a.name}`}>
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {day && onChange && <ActivityForm day={day} onAdded={(a) => onChange([...activities, a])} />}
    </section>
  );
}

function ActivityForm({ day, onAdded }: { day: string; onAdded: (a: Activity) => void }) {
  const [name, setName] = useState('');
  const [hours, setHours] = useState('0');
  const [mins, setMins] = useState('30');
  const [shortcuts, setShortcuts] = useState<Shortcut[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch<Shortcut[]>('/api/me/activities/recent')
      .then(setShortcuts)
      .catch(() => {});
  }, []);

  // Raccourci : reprend le nom et la durée d'une activité déjà déclarée
  const pick = (s: Shortcut) => {
    setName(s.name);
    setHours(String(Math.floor(s.minutes / 60)));
    setMins(String(s.minutes % 60));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const minutes = (parseInt(hours || '0', 10) || 0) * 60 + (parseInt(mins || '0', 10) || 0);
    if (!name.trim()) return toast.error('Nom de l’activité requis.');
    setSaving(true);
    try {
      const created = await apiFetch<Activity>(`/api/logs/${day}/activities`, { method: 'POST', body: { name: name.trim(), minutes } });
      onAdded(created);
      if (!shortcuts.some((s) => s.name.toLowerCase() === created.name.toLowerCase())) setShortcuts((prev) => [{ name: created.name, minutes: created.minutes }, ...prev].slice(0, 8));
      setName('');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-2">
      {shortcuts.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Activités récentes">
          <span className="text-xs text-slate-500 mr-0.5">Récentes :</span>
          {shortcuts.map((s) => (
            <button
              key={s.name}
              type="button"
              onClick={() => pick(s)}
              className="text-xs rounded-full px-2.5 py-1 border border-slate-700 text-slate-300 hover:border-emerald-500/50 hover:text-slate-100"
            >
              {s.name} · {formatDuration(s.minutes)}
            </button>
          ))}
        </div>
      )}
      <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Activité (ex. Yoga)" maxLength={80} className={`${field} flex-1 min-w-[10rem]`} aria-label="Activité" />
        <input inputMode="numeric" value={hours} onChange={(e) => setHours(e.target.value.replace(/\D/g, ''))} className={`${field} w-12 text-right`} aria-label="Heures" />
        <span className="text-xs text-slate-400">h</span>
        <select value={mins} onChange={(e) => setMins(e.target.value)} className={field} aria-label="Minutes">
          {(MINUTES.includes(mins) ? MINUTES : [...MINUTES, mins]).map((m) => (
            <option key={m} value={m}>
              {m.padStart(2, '0')}
            </option>
          ))}
        </select>
        <span className="text-xs text-slate-400">min</span>
        <button disabled={saving} className="bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-slate-700 rounded-lg px-3 py-1.5 text-sm flex items-center gap-1.5 disabled:opacity-50">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Ajouter
        </button>
      </form>
    </div>
  );
}
