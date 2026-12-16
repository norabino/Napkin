'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { Activity, Archive, ArrowLeft, Calculator, CalendarDays, Check, ClipboardList, Gauge, History, Loader2, MessagesSquare, NotebookPen, Paperclip, Pencil, ReceiptEuro, Save, Scale, SlidersHorizontal, StickyNote, Tags, Trash2, Utensils, X, type LucideIcon } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSession } from '@/lib/session';
import {
  bmi,
  bmiCategory,
  type NutrientTarget,
  type PatientDetail,
  type PatientNote,
  type TagInfo,
  type User,
  type WeightEntry,
} from '@/lib/types';
import WeightPanel from '@/components/WeightPanel';
import RenphoImport from '@/components/RenphoImport';
import Avatar from '@/components/Avatar';
import AppointmentsPanel from '@/components/AppointmentsPanel';
import NutritionSettingsPanel from '@/components/NutritionSettingsPanel';
import PatientJournal, { PatientHistory, PatientTracking, lastDayOf } from '@/components/PatientJournal';
import ChatThread from '@/components/ChatThread';
import RationWorkspace from '@/components/RationWorkspace';
import DayCheckPill from '@/components/DayCheckPill';
import { RecipeFeedbackInbox } from '@/components/RecipeFeedback';
import PatientBillingPanel from '@/components/PatientBillingPanel';
import PatientDocuments from '@/components/PatientDocuments';
import RenphoReports from '@/components/RenphoReports';
import QuestionnairesPanel from '@/components/QuestionnairesPanel';
import { Bone, PatientFileSkeleton, SkeletonBlock } from '@/components/Skeleton';

const fmt = (n: number, digits = 1) => n.toLocaleString('fr-FR', { maximumFractionDigits: digits, minimumFractionDigits: digits });
const parseNum = (v: string) => parseFloat(v.replace(',', '.'));

export default function PatientPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const { session, ready } = useSession();
  const [data, setData] = useState<PatientDetail | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [catalog, setCatalog] = useState<TagInfo[]>([]);
  const [tab, setTab] = useTab();
  // Jour affiché dans « Journal alimentaire » et « Suivi » (null = dernier jour : aujourd'hui, ou fin de suivi)
  const [day, setDay] = useState<string | null>(null);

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

  if (!isDietitian) return <PatientFileSkeleton />;

  if (notFound) {
    return (
      <div className="w-full px-4 md:px-8 py-6 text-slate-400">
        Patient introuvable. <Link href="/patients" className="text-emerald-400">Retour aux patients</Link>
      </div>
    );
  }

  if (!data) {
    return (
      <PatientFileSkeleton />
    );
  }

  const { patient, weights, notes, nutrientTargets } = data;
  const tagLabel = (key: string) => catalog.find((t) => t.key === key)?.label ?? key;
  // Fin de prise en charge : archive figée à la date d'archivage, en lecture seule
  const archivedAt = patient.status === 'ARCHIVED' && patient.archivedAt ? new Date(patient.archivedAt) : null;
  const shownDay = day ?? lastDayOf(archivedAt);

  return (
    <div className="w-full px-4 md:px-8 py-6 space-y-6">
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
            {/* Pastille du journal d'hier, avec les motifs si elle est rouge */}
            {patient.yesterday && <DayCheckPill check={patient.yesterday} withReasons className="mt-2" />}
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
        </div>
      </div>

      {archivedAt && (
        <p className="bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-sm text-slate-300 flex items-center gap-2">
          <Archive className="w-4 h-4 text-slate-400 flex-shrink-0" />
          Patient archivé le {archivedAt.toLocaleDateString('fr-FR')} : fiche en lecture seule, figée à cette date.
        </p>
      )}

      <ProfileStats patient={patient} weights={weights} />

      <PatientTabs tab={tab} onChange={setTab} archived={Boolean(archivedAt)} />

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="space-y-6">
        {tab === 'journal' && !archivedAt && <RecipeFeedbackInbox patientId={patient.id} />}
        {tab === 'journal' && <PatientJournal patient={patient} nutrientTargets={nutrientTargets} until={archivedAt} day={shownDay} onDay={setDay} />}
        {tab === 'tracking' && <PatientTracking patient={patient} nutrientTargets={nutrientTargets} until={archivedAt} day={shownDay} onDay={setDay} />}
        {tab === 'history' && (
          <PatientHistory
            patient={patient}
            until={archivedAt}
            onOpenDay={(d) => {
              setDay(d);
              setTab('journal');
            }}
          />
        )}
        {tab === 'messages' && !archivedAt && session && <ChatThread me={session.user} other={patient} embedded />}
        {/* Ration et répartition (archivé : répartitions enregistrées seules) */}
        {tab === 'ration' && <RationWorkspace patientId={patient.id} embedded />}

        {tab === 'adjust' && !archivedAt && (
          <>
            <NutritionForm patient={patient} onSaved={load} />
            <NutritionSettingsPanel
              patient={patient}
              settings={data.settings}
              tracked={nutrientTargets}
              onSaved={(saved) => setData((d) => (d ? { ...d, patient: { ...d.patient, ...saved.patient }, nutrientTargets: saved.nutrientTargets, settings: saved.settings } : d))}
            />
            <TagsSection
              patientId={patient.id}
              tags={patient.tags}
              catalog={catalog}
              onSaved={(p, targets) => setData((d) => (d ? { ...d, patient: { ...d.patient, ...p }, nutrientTargets: targets } : d))}
            />
          </>
        )}

        {tab === 'weights' &&
          (archivedAt ? (
            <WeightPanel title="Pesées et mensurations" weights={weights} deletePath={() => null} onChange={load} />
          ) : (
            <WeightPanel
              title="Pesées et mensurations"
              hint="Les pesées du cabinet recalculent MB / AET ; les pesées maison du patient sont affichées en lilas."
              weights={weights}
              addPath={`/api/users/${patient.id}/weights`}
              deletePath={(w) => (w.source === 'CABINET' && weights.filter((x) => x.source === 'CABINET').length <= 1 ? null : `/api/users/${patient.id}/weights/${w.id}`)}
              onChange={load}
              extra={<RenphoImport patientId={patient.id} onImported={load} />}
            />
          ))}

        {tab === 'appointments' && !archivedAt && <AppointmentsPanel patientId={patient.id} />}

        {/* Factures et documents : l'archivage n'y touche pas */}
        {tab === 'billing' && <PatientBillingPanel patientId={patient.id} />}
        {tab === 'documents' && (
          <div className="space-y-6">
            <RenphoReports patientId={patient.id} readOnly={Boolean(archivedAt)} />
            <PatientDocuments patientId={patient.id} />
          </div>
        )}
        {tab === 'questions' && <QuestionnairesPanel patientId={patient.id} readOnly={Boolean(archivedAt)} />}

        {tab === 'notes' &&
          (archivedAt ? (
            <NotesSection patientId={patient.id} notes={notes} onChange={() => {}} readOnly />
          ) : (
            <>
              <ReminderPostIt patientId={patient.id} initial={patient.pinnedReminder} />
              <NotesSection patientId={patient.id} notes={notes} onChange={(n) => setData((d) => (d ? { ...d, notes: n } : d))} />
              <EndOfCare patient={patient} onArchived={load} />
            </>
          ))}
      </div>
    </div>
  );
}

type Tab = 'journal' | 'tracking' | 'history' | 'messages' | 'ration' | 'adjust' | 'weights' | 'appointments' | 'billing' | 'documents' | 'questions' | 'notes';

const TABS: { key: Tab; label: string; Icon: LucideIcon; archived: boolean }[] = [
  { key: 'journal', label: 'Journal alimentaire', Icon: Utensils, archived: true },
  { key: 'tracking', label: 'Suivi', Icon: Activity, archived: true },
  { key: 'history', label: 'Historique', Icon: History, archived: true },
  { key: 'messages', label: 'Discussions', Icon: MessagesSquare, archived: false },
  { key: 'ration', label: 'Ration et répartition', Icon: Calculator, archived: true },
  { key: 'adjust', label: 'Ajustements', Icon: SlidersHorizontal, archived: false },
  { key: 'weights', label: 'Pesées et mensurations', Icon: Scale, archived: true },
  { key: 'appointments', label: 'Rendez-vous', Icon: CalendarDays, archived: false },
  { key: 'billing', label: 'Factures', Icon: ReceiptEuro, archived: true },
  { key: 'documents', label: 'Documents', Icon: Paperclip, archived: true },
  { key: 'questions', label: 'Questions', Icon: ClipboardList, archived: true },
  { key: 'notes', label: 'Notes', Icon: NotebookPen, archived: true },
];

// Onglet ouvert, gardé dans l'URL (?tab=) : un rechargement ou un lien rouvre le même onglet
function useTab(): [Tab, (t: Tab) => void] {
  const router = useRouter();
  const params = useSearchParams();
  const raw = params.get('tab');
  const tab = TABS.some((t) => t.key === raw) ? (raw as Tab) : 'journal';
  const setTab = (t: Tab) => {
    const next = new URLSearchParams(params.toString());
    if (t === 'journal') next.delete('tab');
    else next.set('tab', t);
    const query = next.toString();
    router.replace(query ? `?${query}` : '?', { scroll: false });
  };
  return [tab, setTab];
}

// Sous-onglets de la fiche (patient archivé : Journal alimentaire, Suivi, Historique, Ration, Pesées et Notes en
// lecture seule, Factures et Documents ; pas de Discussions)
function PatientTabs({ tab, onChange, archived }: { tab: Tab; onChange: (t: Tab) => void; archived: boolean }) {
  const shown = TABS.filter((t) => !archived || t.archived);
  const current = shown.some((t) => t.key === tab) ? tab : 'journal';
  const move = (e: React.KeyboardEvent, i: number) => {
    const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = shown[(i + delta + shown.length) % shown.length];
    onChange(next.key);
    document.getElementById(`tab-${next.key}`)?.focus();
  };
  return (
    <div role="tablist" aria-label="Dossier du patient" className="-mx-2 px-2 py-2 flex flex-wrap gap-1 border-b border-slate-800">
      {shown.map(({ key, label, Icon }, i) => {
        const active = key === current;
        return (
          <button
            key={key}
            id={`tab-${key}`}
            role="tab"
            aria-selected={active}
            aria-controls={`panel-${key}`}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(key)}
            onKeyDown={(e) => move(e, i)}
            className={`shrink-0 text-sm rounded-lg px-3.5 py-2 flex items-center gap-1.5 transition-colors ${
              active ? 'bg-emerald-500 text-slate-950 font-semibold' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
            }`}
          >
            <Icon className="w-4 h-4" /> {label}
          </button>
        );
      })}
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
        <SkeletonBlock className="grid gap-2 sm:grid-cols-2">{Array.from({ length: 8 }, (_, i) => <Bone key={i} className="h-9" />)}</SkeletonBlock>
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
// sans but médical ; Clara garde une archive en lecture seule (« Patients archivés »)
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
        retiré. Vous gardez une archive en lecture seule dans « Patients archivés ».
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

