'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { Archive, ChevronDown, ChevronRight, Loader2, Search, StickyNote, Users } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSession } from '@/lib/session';
import { bmi, type TagInfo, type User } from '@/lib/types';
import Avatar from '@/components/Avatar';
import Empty from '@/components/Empty';
import DayCheckPill from '@/components/DayCheckPill';

// Sans accents ni casse, pour la recherche
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Onglet Patients (Clara) : tous les patients suivis, recherche, accès à la fiche ;
// dossier « Patients archivés » (fin de prise en charge, fiches en lecture seule)
export default function PatientsPage() {
  const router = useRouter();
  const { session, ready } = useSession();
  const [patients, setPatients] = useState<User[] | null>(null);
  const [archived, setArchived] = useState<User[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [tagLabels, setTagLabels] = useState<Record<string, string>>({});
  const [query, setQuery] = useState('');
  const isDietitian = session?.user.role === 'DIETITIAN';

  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace('/login');
    else if (session.user.role !== 'DIETITIAN') router.replace('/journal');
  }, [ready, session, router]);

  useEffect(() => {
    if (!isDietitian) return;
    apiFetch<User[]>('/api/users/patients')
      .then(setPatients)
      .catch((err) => toast.error(err.message));
    apiFetch<User[]>('/api/users/archived')
      .then(setArchived)
      .catch(() => {});
    apiFetch<TagInfo[]>('/api/tags')
      .then((catalog) => setTagLabels(Object.fromEntries(catalog.map((t) => [t.key, t.label]))))
      .catch(() => {});
  }, [isDietitian]);

  if (!isDietitian) return null;
  if (!patients) {
    return (
      <div className="flex justify-center p-12">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    );
  }

  const q = norm(query.trim());
  const matches = (p: User) => norm(`${p.firstName} ${p.lastName} ${p.email} ${p.tags.map((t) => tagLabels[t] ?? t).join(' ')}`).includes(q);
  const shown = q ? patients.filter(matches) : patients;
  const shownArchived = q ? archived.filter(matches) : archived;
  // Une recherche qui trouve un patient archivé ouvre le dossier
  const archivedOpen = showArchived || (q !== '' && shownArchived.length > 0);

  return (
    <div className="w-full px-4 md:px-8 pb-10 space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
          <Users className="w-6 h-6 text-emerald-400" /> Patients
        </h1>
        <YesterdaySummary patients={patients} />
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher un patient (nom, email, étiquette)…"
          aria-label="Rechercher un patient"
          className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-4 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
        />
      </div>

      <section className="bg-slate-900 p-5 rounded-xl border border-slate-800 space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
          Patients suivis ({q ? `${shown.length} / ${patients.length}` : patients.length})
        </h2>
        {patients.length === 0 ? (
          <Empty icon={Users} title="Aucun patient validé pour le moment" compact>
            Les nouveaux inscrits attendent leur NAP sur le tableau de bord.
          </Empty>
        ) : shown.length === 0 ? (
          <Empty icon={Search} title="Aucun patient trouvé" compact>
            Aucun nom, email ni étiquette ne correspond à « {query} ».
          </Empty>
        ) : (
          <ul className="grid gap-2 lg:grid-cols-2 2xl:grid-cols-3">
            {shown.map((p) => (
              <li key={p.id}>
                <PatientRow patient={p} tagLabels={tagLabels} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {archived.length > 0 && (
        <section className="bg-slate-900 p-5 rounded-xl border border-slate-800 space-y-3">
          <button
            onClick={() => setShowArchived((v) => !v)}
            aria-expanded={archivedOpen}
            className="w-full flex items-center justify-between text-sm font-semibold uppercase tracking-wide text-slate-400 hover:text-slate-200"
          >
            <span className="flex items-center gap-2">
              <Archive className="w-4 h-4" /> Patients archivés ({q ? `${shownArchived.length} / ${archived.length}` : archived.length})
            </span>
            <ChevronDown className={`w-4 h-4 transition-transform ${archivedOpen ? 'rotate-180' : ''}`} />
          </button>
          {archivedOpen &&
            (shownArchived.length === 0 ? (
              <p className="text-slate-500 text-sm">Aucun patient archivé ne correspond.</p>
            ) : (
              <ul className="grid gap-2 lg:grid-cols-2 2xl:grid-cols-3">
                {shownArchived.map((p) => (
                  <li key={p.id} className="opacity-80">
                    <PatientRow patient={p} tagLabels={tagLabels} />
                  </li>
                ))}
              </ul>
            ))}
        </section>
      )}
    </div>
  );
}

// Bilan des pastilles : combien de journaux de la veille sont à revoir
function YesterdaySummary({ patients }: { patients: User[] }) {
  const checked = patients.filter((p) => p.yesterday && p.yesterday.status !== 'none');
  if (checked.length === 0) return null;
  const alerts = checked.filter((p) => p.yesterday?.status === 'alert').length;
  return (
    <p className="text-sm text-slate-400">
      Journaux d&apos;hier :{' '}
      <span className="text-emerald-300">{checked.length - alerts} complet{checked.length - alerts > 1 ? 's' : ''}</span> ·{' '}
      <span className={alerts ? 'text-rose-300 font-semibold' : 'text-slate-500'}>
        {alerts} à revoir
      </span>
    </p>
  );
}

function PatientRow({ patient: p, tagLabels }: { patient: User; tagLabels: Record<string, string> }) {
  return (
    <Link
      href={`/patients/${p.id}`}
      className="bg-slate-950 p-4 rounded-lg border border-slate-800 hover:border-emerald-500/50 flex items-center gap-4 transition-colors"
    >
      <Avatar user={p} size="lg" />
      <div className="flex-1 min-w-0">
        <h3 className="font-bold text-slate-100 flex items-center gap-2">
          {p.firstName} {p.lastName}
          {p.archivedAt && (
            <span className="text-[11px] font-normal text-slate-400">archivé le {new Date(p.archivedAt).toLocaleDateString('fr-FR')}</span>
          )}
          {p.pinnedReminder && <StickyNote className="w-3.5 h-3.5 text-amber-300" aria-label="Post-it actif" />}
        </h3>
        <p className="text-xs text-slate-400 mt-1">
          {p.weight} kg · IMC {bmi(p.weight, p.height).toFixed(1)} · NAP {p.nap ? p.nap.toFixed(2) : '—'} · {p.targetCalories} kcal
        </p>
        {p.yesterday && <DayCheckPill check={p.yesterday} withReasons className="mt-1.5" />}
        {p.tags.length > 0 && (
          <p className="flex flex-wrap gap-1 mt-1.5">
            {p.tags.map((t) => (
              <span key={t} className="text-[11px] px-1.5 py-0.5 rounded-full bg-sky-500/10 text-sky-300 border border-sky-500/30">
                {tagLabels[t] ?? t}
              </span>
            ))}
          </p>
        )}
      </div>
      <ChevronRight className="w-5 h-5 text-slate-500" />
    </Link>
  );
}
