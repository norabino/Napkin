'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { Archive, ArrowLeft, Check, Gauge, History, Loader2, MessagesSquare, NotebookPen, Pencil, Save, StickyNote, Tags, Trash2, Utensils, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useSocketEvent } from '@/lib/socket';
import {
  bmi,
  bmiCategory,
  portionMacros,
  sumMacros,
  todayKey,
  type DayLog,
  type NutrientTarget,
  type PatientDetail,
  type PatientNote,
  type TagInfo,
  type User,
  type WeightEntry,
} from '@/lib/types';
import WeightPanel from '@/components/WeightPanel';
import RenphoImport from '@/components/RenphoImport';
import ActivitiesCard from '@/components/ActivitiesCard';
import Avatar from '@/components/Avatar';
import NutrientTracking from '@/components/NutrientTracking';
import AppointmentsPanel from '@/components/AppointmentsPanel';
import NutritionSettingsPanel from '@/components/NutritionSettingsPanel';
import DayJournal from '@/components/DayJournal';
import HydrationCard from '@/components/HydrationCard';
import GlucoseCard from '@/components/GlucoseCard';
import HistoryView from '@/components/HistoryView';

const fmt = (n: number, digits = 1) => n.toLocaleString('fr-FR', { maximumFractionDigits: digits, minimumFractionDigits: digits });
const parseNum = (v: string) => parseFloat(v.replace(',', '.'));

export default function PatientPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const { session, ready } = useSession();
  const [data, setData] = useState<PatientDetail | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [catalog, setCatalog] = useState<TagInfo[]>([]);

  const isDietitian = session?.user.role === 'DIETITIAN';

  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace('/login');
    else if (session.user.role !== 'DIETITIAN') router.replace('/journal');
  }, [ready, session, router]);

  const load = useCallback(async () => {
    try {
      setData(await apiFetch<PatientDetail>(`/api/users/${id}`));
    } catch (err: any) {
      if (err.status === 404) setNotFound(true);
      else toast.error(err.message);
    }
  }, [id]);

  useEffect(() => {
    if (!isDietitian) return;
    load();
    apiFetch<TagInfo[]>('/api/tags')
      .then(setCatalog)
      .catch((err) => toast.error(err.message));
  }, [isDietitian, load]);

  if (!isDietitian) return null;

  if (notFound) {
    return (
      <div className="max-w-4xl mx-auto p-6 text-slate-400">
        Patient introuvable. <Link href="/patients" className="text-emerald-400">Retour aux patients</Link>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex justify-center p-12">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    );
  }

  const { patient, weights, notes, nutrientTargets } = data;
  const tagLabel = (key: string) => catalog.find((t) => t.key === key)?.label ?? key;
  // Fin de prise en charge : archive figée à la date d'archivage, en lecture seule
  const archivedAt = patient.status === 'ARCHIVED' && patient.archivedAt ? new Date(patient.archivedAt) : null;

  return (
    <div className="max-w-4xl mx-auto space-y-6 p-6">
      <div>
        <Link href="/patients" className="text-sm text-slate-400 hover:text-emerald-400 inline-flex items-center gap-1 mb-3">
          <ArrowLeft className="w-4 h-4" /> Patients
        </Link>
        <div className="flex items-center gap-4">
          <Avatar user={patient} size="xl" />
          <div className="flex-1">
            <h1 className="text-2xl font-bold text-slate-100">
              {patient.firstName} {patient.lastName}
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              {patient.age} ans · {patient.sex === 'MALE' ? 'Homme' : 'Femme'} · {fmt(patient.height * 100, 0)} cm ·{' '}
              {patient.email} · suivi depuis le {new Date(patient.createdAt).toLocaleDateString('fr-FR')}
            </p>
            {/* Mémo : étiquettes du patient */}
            {patient.tags.length > 0 && (
              <ul className="flex flex-wrap gap-1.5 mt-2" aria-label="Étiquettes">
                {patient.tags.map((t) => (
                  <li key={t} className="text-xs px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-300 border border-sky-500/30">
                    {tagLabel(t)}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {!archivedAt && (
            <Link
              href={`/messages?with=${patient.id}`}
              className="self-start text-sm text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/10 rounded-lg px-3 py-1.5 flex items-center gap-1.5"
            >
              <MessagesSquare className="w-4 h-4" /> Discussion
            </Link>
          )}
        </div>
      </div>

      {archivedAt && (
        <p className="bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-sm text-slate-300 flex items-center gap-2">
          <Archive className="w-4 h-4 text-slate-400 flex-shrink-0" />
          Client archivé le {archivedAt.toLocaleDateString('fr-FR')} : fiche en lecture seule, figée à cette date.
        </p>
      )}

      <ProfileStats patient={patient} weights={weights} />
      {archivedAt ? (
        <>
          <section className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-4">
            <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
              <History className="w-5 h-5 text-emerald-400" /> Historique des journaux
            </h2>
            <HistoryView historyPath={`/api/users/${patient.id}/history`} logsPath={`/api/users/${patient.id}/logs`} targetCalories={patient.targetCalories} />
          </section>
          <WeightPanel title="Évolution du poids" weights={weights} deletePath={() => null} onChange={load} />
          <NotesSection patientId={patient.id} notes={notes} onChange={() => {}} readOnly />
        </>
      ) : (
        <>
      <TagsSection
        patientId={patient.id}
        tags={patient.tags}
        catalog={catalog}
        onSaved={(p, targets) => setData((d) => (d ? { ...d, patient: { ...d.patient, ...p }, nutrientTargets: targets } : d))}
      />
      {session && <AppointmentsPanel me={session.user} patientId={patient.id} otherName={`${patient.firstName} ${patient.lastName}`} />}
      <TodayJournal patient={patient} nutrientTargets={nutrientTargets} />
      <NutritionForm patient={patient} onSaved={load} />
      <NutritionSettingsPanel
        patient={patient}
        settings={data.settings}
        tracked={nutrientTargets}
        onSaved={(saved) => setData((d) => (d ? { ...d, patient: { ...d.patient, ...saved.patient }, nutrientTargets: saved.nutrientTargets, settings: saved.settings } : d))}
      />
      <section className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-4">
        <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
          <History className="w-5 h-5 text-emerald-400" /> Historique des journaux
        </h2>
        <HistoryView historyPath={`/api/users/${patient.id}/history`} logsPath={`/api/users/${patient.id}/logs`} targetCalories={patient.targetCalories} />
      </section>
      <WeightPanel
        title="Évolution du poids"
        hint="Les pesées du cabinet recalculent MB / AET ; les pesées maison du patient sont affichées en lilas."
        weights={weights}
        addPath={`/api/users/${patient.id}/weights`}
        deletePath={(w) => (w.source === 'CABINET' && weights.filter((x) => x.source === 'CABINET').length <= 1 ? null : `/api/users/${patient.id}/weights/${w.id}`)}
        onChange={load}
        extra={<RenphoImport patientId={patient.id} onImported={load} />}
      />
      <ReminderPostIt patientId={patient.id} initial={patient.pinnedReminder} />
      <NotesSection patientId={patient.id} notes={notes} onChange={(n) => setData((d) => (d ? { ...d, notes: n } : d))} />
      <EndOfCare patient={patient} onArchived={load} />
        </>
      )}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="bg-slate-900 p-4 rounded-xl border border-slate-800">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="text-xl font-bold text-slate-100 mt-1">{value}</p>
      {sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}
    </div>
  );
}

function ProfileStats({ patient, weights }: { patient: User; weights: WeightEntry[] }) {
  const imc = bmi(patient.weight, patient.height);
  // Poids de référence = pesées du cabinet (les pesées maison ne comptent pas)
  const cabinet = weights.filter((w) => w.source === 'CABINET');
  const first = cabinet[0];
  const delta = first ? patient.weight - first.weight : 0;

  return (
    <section className="space-y-3">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Stat
          label="Poids actuel"
          value={`${fmt(patient.weight)} kg`}
          sub={cabinet.length > 1 ? `${delta > 0 ? '+' : ''}${fmt(delta)} kg depuis le début` : undefined}
        />
        <Stat label="IMC" value={fmt(imc)} sub={bmiCategory(imc)} />
        <Stat label="Métabolisme de base" value={`${Math.round(patient.baseMetabolism ?? 0)} kcal`} />
        <Stat label="NAP" value={patient.nap ? fmt(patient.nap, 2) : '—'} />
        <Stat label="AET" value={`${patient.targetCalories} kcal`} sub="= MB × NAP" />
      </div>
      <p className="text-sm text-slate-400">
        Objectifs journaliers : <span className="text-slate-200">P {patient.targetProteins} g</span> ·{' '}
        <span className="text-slate-200">G {patient.targetCarbs} g</span> · <span className="text-slate-200">L {patient.targetFats} g</span> ·{' '}
        <span className="text-slate-200">Fibres {patient.targetFiber} g</span>
      </p>
    </section>
  );
}

// Étiquettes cliniques : chacune active le suivi de nutriments (catalogue : backend/src/tags.ts).
// Enregistrées à chaque clic ; le journal du patient se met à jour en direct.
function TagsSection({
  patientId,
  tags,
  catalog,
  onSaved,
}: {
  patientId: string;
  tags: string[];
  catalog: TagInfo[];
  onSaved: (p: User, targets: NutrientTarget[]) => void;
}) {
  const [saving, setSaving] = useState<string | null>(null);

  const toggle = async (key: string) => {
    const next = tags.includes(key) ? tags.filter((t) => t !== key) : [...tags, key];
    setSaving(key);
    try {
      const res = await apiFetch<{ patient: User; nutrientTargets: NutrientTarget[] }>(`/api/users/${patientId}/tags`, {
        method: 'PUT',
        body: { tags: next },
      });
      onSaved(res.patient, res.nutrientTargets);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(null);
    }
  };

  return (
    <section className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
          <Tags className="w-5 h-5 text-emerald-400" /> Étiquettes
        </h2>
        <p className="text-xs text-slate-500 mt-1">Chaque étiquette active le suivi de nutriments dans le journal du patient.</p>
      </div>
      {catalog.length === 0 ? (
        <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {catalog.map((t) => {
            const active = tags.includes(t.key);
            return (
              <li key={t.key}>
                <button
                  onClick={() => toggle(t.key)}
                  disabled={saving !== null}
                  aria-pressed={active}
                  className={`w-full text-left rounded-lg border px-3 py-2 flex items-start gap-2.5 transition-colors disabled:opacity-60 ${
                    active ? 'border-sky-500/50 bg-sky-500/10' : 'border-slate-800 bg-slate-950 hover:border-slate-600'
                  }`}
                >
                  <span
                    className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 ${
                      active ? 'bg-sky-500 border-sky-500 text-slate-950' : 'border-slate-600'
                    }`}
                  >
                    {saving === t.key ? <Loader2 className="w-3 h-3 animate-spin" /> : active && <Check className="w-3 h-3" />}
                  </span>
                  <span>
                    <span className={`text-sm font-medium ${active ? 'text-slate-100' : 'text-slate-300'}`}>{t.label}</span>
                    <span className="block text-xs text-slate-500">{t.nutrients.join(', ')}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// Journal du jour du patient (lecture seule) : macros + nutriments suivis
function TodayJournal({ patient, nutrientTargets }: { patient: User; nutrientTargets: NutrientTarget[] }) {
  const [log, setLog] = useState<DayLog | null>(null);

  const load = useCallback(() => {
    apiFetch<DayLog>(`/api/users/${patient.id}/logs/${todayKey()}`)
      .then(setLog)
      .catch((err) => toast.error(err.message));
  }, [patient.id]);
  useEffect(load, [load]);

  // Le patient saisit un aliment ou une recette : mise à jour en direct
  useSocketEvent<{ patientId: string }>('log_updated', ({ patientId }) => {
    if (patientId === patient.id) load();
  });

  if (!log) return null;

  const { items, water, glucose, activities } = log;
  const totals = sumMacros(items);

  return (
    <>
      <section className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-3">
        <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
          <Utensils className="w-5 h-5 text-emerald-400" /> Journal d&apos;aujourd&apos;hui
        </h2>
        {items.length === 0 ? (
          <p className="text-sm text-slate-500">Rien de saisi aujourd&apos;hui.</p>
        ) : (
          <>
            <DayBreakdown patient={patient} totals={totals} />
            <div className="max-h-80 overflow-y-auto pr-1">
              <DayJournal items={items} compact />
            </div>
          </>
        )}
      </section>
      <HydrationCard liters={water} />
      <ActivitiesCard activities={activities} />
      {(patient.tags.includes('DIABETES') || glucose.length > 0) && <GlucoseCard readings={glucose} />}
      <NutrientTracking
        targets={nutrientTargets}
        items={items}
        title="Suivi spécifique du jour"
        subtitle="Nutriments activés par les étiquettes, sur le journal d'aujourd'hui du patient."
      />
    </>
  );
}

// Répartition calorique du jour, en chiffres (sans diagramme) : apport de chaque macro et des fibres face à
// l'objectif du patient, et sa part des kcal consommées (4 kcal/g protéines et glucides, 9 lipides, 2 fibres).
function DayBreakdown({ patient, totals }: { patient: User; totals: ReturnType<typeof sumMacros> }) {
  const rows = [
    { label: 'Protéines', grams: totals.proteins, target: patient.targetProteins, kcalPerGram: 4 },
    { label: 'Glucides', grams: totals.carbs, target: patient.targetCarbs, kcalPerGram: 4 },
    { label: 'Lipides', grams: totals.fats, target: patient.targetFats, kcalPerGram: 9 },
    { label: 'Fibres', grams: totals.fiber, target: patient.targetFiber, kcalPerGram: 2 },
  ];
  const kcal = rows.reduce((sum, r) => sum + r.grams * r.kcalPerGram, 0);
  const pct = (value: number, of: number) => (of > 0 ? `${Math.round((value / of) * 100)} %` : '—');

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm tabular-nums">
        <thead>
          <tr className="text-xs text-slate-500 text-right">
            <th className="text-left font-medium py-1.5">Répartition du jour</th>
            <th className="font-medium py-1.5">Consommé</th>
            <th className="font-medium py-1.5">Objectif</th>
            <th className="font-medium py-1.5">% objectif</th>
            <th className="font-medium py-1.5">% des kcal</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800 text-right">
          <tr>
            <td className="text-left text-slate-300 py-1.5">Calories</td>
            <td className="font-semibold text-slate-100">{Math.round(totals.calories).toLocaleString('fr-FR')} kcal</td>
            <td className="text-slate-400">{patient.targetCalories.toLocaleString('fr-FR')} kcal</td>
            <td className={totals.calories > patient.targetCalories ? 'text-rose-400' : 'text-slate-300'}>{pct(totals.calories, patient.targetCalories)}</td>
            <td className="text-slate-500">—</td>
          </tr>
          {rows.map((r) => (
            <tr key={r.label}>
              <td className="text-left text-slate-300 py-1.5">{r.label}</td>
              <td className="font-semibold text-slate-100">{fmt(r.grams)} g</td>
              <td className="text-slate-400">{r.target} g</td>
              <td className="text-slate-300">{pct(r.grams, r.target)}</td>
              <td className="text-slate-300">{pct(r.grams * r.kcalPerGram, kcal)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Ajustement du NAP ou directement de l'AET : le backend recalcule le reste
function NutritionForm({ patient, onSaved }: { patient: User; onSaved: () => void }) {
  const [nap, setNap] = useState(patient.nap ? patient.nap.toFixed(2) : '');
  const [aet, setAet] = useState(String(patient.targetCalories));
  const [saving, setSaving] = useState<'nap' | 'aet' | null>(null);
  const [errors, setErrors] = useState<{ nap?: string; aet?: string }>({});
  // Plage d'AET autorisée = MB × [1,0 ; 3,0] (même calcul que le backend)
  const mb = patient.baseMetabolism ?? 0;
  const aetRange = mb > 0 ? `${Math.ceil(mb).toLocaleString('fr-FR')} – ${Math.floor(mb * 3).toLocaleString('fr-FR')} kcal` : null;

  useEffect(() => {
    setNap(patient.nap ? patient.nap.toFixed(2) : '');
    setAet(String(patient.targetCalories));
  }, [patient.nap, patient.targetCalories]);

  const save = async (field: 'nap' | 'aet') => {
    const value = parseNum(field === 'nap' ? nap : aet);
    setErrors((e) => ({ ...e, [field]: undefined }));
    if (isNaN(value)) return setErrors((e) => ({ ...e, [field]: 'Valeur invalide.' }));
    setSaving(field);
    try {
      const updated = await apiFetch<User>(`/api/users/${patient.id}/nutrition`, { method: 'PUT', body: { [field]: value } });
      onSaved(); // recharge aussi les objectifs des nutriments suivis (certains dépendent de l'AET)
      toast.success(`Objectifs recalculés : ${updated.targetCalories} kcal`);
    } catch (err: any) {
      if (err.status === 400) setErrors((e) => ({ ...e, [field]: err.message }));
      else toast.error(err.message);
    } finally {
      setSaving(null);
    }
  };

  const input = 'w-28 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 outline-none';
  const button =
    'bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-slate-700 rounded-lg px-3 py-2 text-sm flex items-center gap-1.5 disabled:opacity-50';

  return (
    <section className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-4">
      <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
        <Gauge className="w-5 h-5 text-emerald-400" /> Ajuster le NAP ou l&apos;AET
      </h2>
      <div className="flex flex-wrap gap-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save('nap');
          }}
          className="space-y-1.5"
        >
          <div className="flex items-end gap-2">
            <label className="text-xs text-slate-400">
              NAP (1,0 – 3,0)
              <input type="text" inputMode="decimal" value={nap} onChange={(e) => setNap(e.target.value)} className={`${input} block mt-1`} />
            </label>
            <button disabled={saving !== null} className={button}>
              {saving === 'nap' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Appliquer
            </button>
          </div>
          {errors.nap && <p className="text-xs text-rose-400 max-w-xs">{errors.nap}</p>}
        </form>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save('aet');
          }}
          className="space-y-1.5"
        >
          <div className="flex items-end gap-2">
            <label className="text-xs text-slate-400">
              AET (kcal/jour)
              <input type="text" inputMode="numeric" value={aet} onChange={(e) => setAet(e.target.value)} className={`${input} block mt-1`} />
            </label>
            <button disabled={saving !== null} className={button}>
              {saving === 'aet' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Appliquer
            </button>
          </div>
          {errors.aet ? (
            <p className="text-xs text-rose-400 max-w-xs">{errors.aet}</p>
          ) : (
            aetRange && <p className="text-xs text-slate-500">Plage autorisée : {aetRange}</p>
          )}
        </form>
      </div>
      <p className="text-xs text-slate-500">
        Modifier le NAP recalcule l&apos;AET (MB × NAP) ; saisir une AET recalcule le NAP. Les macros suivent, et le journal du patient se met à
        jour en direct.
      </p>
    </section>
  );
}

// Conseil unique du patient, affiché en post-it sur son accueil
function ReminderPostIt({ patientId, initial }: { patientId: string; initial: string | null }) {
  const [text, setText] = useState(initial ?? '');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await apiFetch(`/api/users/${patientId}/reminder`, { method: 'PUT', body: { reminder: text } });
      toast.success(text.trim() ? 'Post-it enregistré' : 'Post-it retiré');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-4">
      <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
        <StickyNote className="w-5 h-5 text-emerald-400" /> Post-it du patient
      </h2>
      <div className="flex flex-col sm:flex-row gap-4 items-start">
        <textarea
          rows={4}
          maxLength={500}
          placeholder="Conseil affiché en post-it sur l'accueil du patient… (vide = pas de post-it)"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="postit w-full sm:w-72 p-4 text-sm resize-none outline-none"
        />
        <button
          onClick={save}
          disabled={saving}
          className="bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-slate-700 rounded-lg px-3 py-2 flex items-center gap-1.5 text-sm disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Enregistrer
        </button>
      </div>
    </section>
  );
}

// Fin de prise en charge (avec confirmation) : le patient garde l'application pour un suivi alimentaire
// sans but médical ; Clara garde une archive en lecture seule (« Clients archivés »)
function EndOfCare({ patient, onArchived }: { patient: User; onArchived: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);

  const archive = async () => {
    setSaving(true);
    try {
      await apiFetch(`/api/users/${patient.id}/archive`, { method: 'POST' });
      toast.success(`${patient.firstName} ${patient.lastName} a été archivé(e).`);
      onArchived();
    } catch (err: any) {
      toast.error(err.message);
      setSaving(false);
    }
  };

  return (
    <section className="bg-slate-900 p-6 rounded-xl border border-rose-500/30 space-y-3">
      <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
        <Archive className="w-5 h-5 text-rose-400" /> Fin de prise en charge
      </h2>
      <p className="text-sm text-slate-400">
        Le compte n&apos;est pas supprimé : le patient garde son journal, son historique, ses recettes (y compris celles reçues) et son suivi
        spécifique tel qu&apos;il est aujourd&apos;hui. Il perd l&apos;accès aux Discussions, ses rendez-vous à venir sont annulés et le post-it est
        retiré. Vous gardez une archive en lecture seule dans « Clients archivés ».
      </p>
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-rose-300">Confirmer la fin de prise en charge de {patient.firstName} ?</span>
          <button
            onClick={archive}
            disabled={saving}
            className="bg-rose-500 hover:bg-rose-400 text-slate-950 font-semibold rounded-lg px-3 py-2 text-sm flex items-center gap-1.5 disabled:opacity-50"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} Oui, archiver
          </button>
          <button onClick={() => setConfirming(false)} disabled={saving} className="text-sm text-slate-400 hover:text-slate-200 px-3 py-2">
            Annuler
          </button>
        </div>
      ) : (
        <button
          onClick={() => setConfirming(true)}
          className="text-sm text-rose-400 border border-rose-500/30 hover:bg-rose-500/10 rounded-lg px-3 py-2"
        >
          Mettre fin à la prise en charge
        </button>
      )}
    </section>
  );
}

// Notes privées : jamais visibles par le patient (archive : lecture seule)
function NotesSection({
  patientId,
  notes,
  onChange,
  readOnly = false,
}: {
  patientId: string;
  notes: PatientNote[];
  onChange: (n: PatientNote[]) => void;
  readOnly?: boolean;
}) {
  const [draft, setDraft] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');

  const add = async () => {
    if (!draft.trim()) return;
    try {
      const note = await apiFetch<PatientNote>(`/api/users/${patientId}/notes`, { method: 'POST', body: { content: draft } });
      onChange([note, ...notes]);
      setDraft('');
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const saveEdit = async (id: string) => {
    try {
      const note = await apiFetch<PatientNote>(`/api/notes/${id}`, { method: 'PUT', body: { content: editText } });
      onChange(notes.map((n) => (n.id === id ? note : n)));
      setEditingId(null);
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const remove = async (id: string) => {
    try {
      await apiFetch(`/api/notes/${id}`, { method: 'DELETE' });
      onChange(notes.filter((n) => n.id !== id));
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const area = 'w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 outline-none resize-y';

  return (
    <section className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-4">
      <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
        <NotebookPen className="w-5 h-5 text-emerald-400" /> Notes privées
        <span className="text-xs font-normal text-slate-500">(non visibles par le patient)</span>
      </h2>
      {!readOnly && (
      <div className="space-y-2">
        <textarea rows={3} placeholder="Nouvelle note…" value={draft} onChange={(e) => setDraft(e.target.value)} className={area} />
        <button
          onClick={add}
          disabled={!draft.trim()}
          className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg px-3 py-2 text-sm disabled:opacity-50"
        >
          Ajouter la note
        </button>
      </div>
      )}

      {notes.length === 0 ? (
        <p className="text-sm text-slate-500">Aucune note pour le moment.</p>
      ) : (
        <ul className="space-y-3">
          {notes.map((n) => (
            <li key={n.id} className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <div className="flex justify-between items-center gap-2 mb-1">
                <span className="text-xs text-slate-500">
                  {new Date(n.createdAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                  {n.updatedAt !== n.createdAt && ' · modifiée'}
                </span>
                <span className={`flex gap-1 ${readOnly ? 'hidden' : ''}`}>
                  {editingId === n.id ? (
                    <>
                      <button onClick={() => saveEdit(n.id)} className="p-1 text-slate-500 hover:text-emerald-400" aria-label="Enregistrer">
                        <Save className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => setEditingId(null)} className="p-1 text-slate-500 hover:text-slate-200" aria-label="Annuler">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => {
                          setEditingId(n.id);
                          setEditText(n.content);
                        }}
                        className="p-1 text-slate-500 hover:text-emerald-400"
                        aria-label="Modifier"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => remove(n.id)} className="p-1 text-slate-500 hover:text-rose-400" aria-label="Supprimer">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </span>
              </div>
              {editingId === n.id ? (
                <textarea rows={3} value={editText} onChange={(e) => setEditText(e.target.value)} className={area} />
              ) : (
                <p className="text-sm text-slate-200 whitespace-pre-line">{n.content}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
