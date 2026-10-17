'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { Bike, Check, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatDuration, type Activity } from '@/lib/types';

const field = 'bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-sm text-slate-100 focus:border-emerald-500 outline-none';

// Activité sportive régulière : éditable par le patient (onglet Progression), lecture seule sur la fiche.
export default function ActivitiesCard({ activities, onChange }: { activities: Activity[]; onChange?: (a: Activity[]) => void }) {
  const editable = Boolean(onChange);
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <section className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-3">
      <div>
        <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
          <Bike className="w-5 h-5 text-emerald-400" /> Activité sportive régulière
        </h2>
        {editable && <p className="text-xs text-slate-500 mt-1">Vos activités habituelles et leur durée (ex. Yoga 1 h 30, Course 1 h) : votre diététicienne les voit.</p>}
      </div>

      {activities.length === 0 ? (
        <p className="text-sm text-slate-500">{editable ? 'Aucune activité pour l’instant.' : 'Aucune activité renseignée par le patient.'}</p>
      ) : (
        <ul className="divide-y divide-slate-800">
          {activities.map((a) =>
            editing === a.id && onChange ? (
              <li key={a.id} className="py-2">
                <ActivityForm
                  initial={a}
                  onCancel={() => setEditing(null)}
                  onSubmit={async (body) => {
                    const updated = await apiFetch<Activity>(`/api/me/activities/${a.id}`, { method: 'PUT', body });
                    onChange(activities.map((x) => (x.id === a.id ? updated : x)));
                    setEditing(null);
                  }}
                />
              </li>
            ) : (
              <li key={a.id} className="flex items-center gap-3 py-2">
                <span className="flex-1 text-sm text-slate-200">{a.name}</span>
                <span className="text-sm text-slate-400">{formatDuration(a.minutes)}</span>
                {onChange && (
                  <>
                    <button onClick={() => setEditing(a.id)} className="p-1 text-slate-500 hover:text-emerald-400" aria-label={`Modifier ${a.name}`}>
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={async () => {
                        try {
                          await apiFetch(`/api/me/activities/${a.id}`, { method: 'DELETE' });
                          onChange(activities.filter((x) => x.id !== a.id));
                        } catch (err: any) {
                          toast.error(err.message);
                        }
                      }}
                      className="p-1 text-slate-500 hover:text-rose-400"
                      aria-label={`Supprimer ${a.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </li>
            )
          )}
        </ul>
      )}

      {onChange && (
        <ActivityForm
          onSubmit={async (body) => {
            const created = await apiFetch<Activity>('/api/me/activities', { method: 'POST', body });
            onChange([...activities, created]);
          }}
        />
      )}
    </section>
  );
}

function ActivityForm({
  initial,
  onSubmit,
  onCancel,
}: {
  initial?: Activity;
  onSubmit: (body: { name: string; minutes: number }) => Promise<void>;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [hours, setHours] = useState(initial ? String(Math.floor(initial.minutes / 60)) : '1');
  const [mins, setMins] = useState(initial ? String(initial.minutes % 60) : '0');
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const minutes = (parseInt(hours || '0', 10) || 0) * 60 + (parseInt(mins || '0', 10) || 0);
    if (!name.trim()) return toast.error('Nom de l’activité requis.');
    setSaving(true);
    try {
      await onSubmit({ name: name.trim(), minutes });
      if (!initial) {
        setName('');
        setHours('1');
        setMins('0');
      }
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Activité (ex. Yoga)" maxLength={80} className={`${field} flex-1 min-w-[10rem]`} aria-label="Activité" />
      <input inputMode="numeric" value={hours} onChange={(e) => setHours(e.target.value.replace(/\D/g, ''))} className={`${field} w-12 text-right`} aria-label="Heures" />
      <span className="text-xs text-slate-400">h</span>
      <select value={mins} onChange={(e) => setMins(e.target.value)} className={field} aria-label="Minutes">
        {['0', '15', '30', '45'].concat(initial && !['0', '15', '30', '45'].includes(String(initial.minutes % 60)) ? [String(initial.minutes % 60)] : []).map((m) => (
          <option key={m} value={m}>
            {m.padStart(2, '0')}
          </option>
        ))}
      </select>
      <span className="text-xs text-slate-400">min</span>
      <button disabled={saving} className="bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-slate-700 rounded-lg px-3 py-1.5 text-sm flex items-center gap-1.5 disabled:opacity-50">
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : initial ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />} {initial ? 'Enregistrer' : 'Ajouter'}
      </button>
      {onCancel && (
        <button type="button" onClick={onCancel} className="p-1.5 text-slate-400 hover:text-slate-100" aria-label="Annuler">
          <X className="w-4 h-4" />
        </button>
      )}
    </form>
  );
}
