'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { AlertTriangle, Check, ListChecks, Loader2, Mail, Pencil, Plus, ReceiptEuro, Save, Search, Settings2, Tags, Trash2, X, type LucideIcon } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useSocketEvent } from '@/lib/socket';
import {
  ISSUER_LABELS,
  centsToInput,
  formatEuros,
  formatInvoiceNumber,
  missingIssuerFields,
  parseEuros,
  type BillingService,
  type BillingSettings,
  type Invoice,
  type InvoiceIssuer,
} from '@/lib/billing';
import Empty from '@/components/Empty';
import InvoiceForm, { type PatientOption } from '@/components/InvoiceForm';
import InvoiceList from '@/components/InvoiceList';

const inputClass =
  'w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 outline-none [color-scheme:dark]';

type Tab = 'invoices' | 'services' | 'settings';
const TABS: { key: Tab; label: string; Icon: LucideIcon }[] = [
  { key: 'invoices', label: 'Factures', Icon: ListChecks },
  { key: 'services', label: 'Tarifs', Icon: Tags },
  { key: 'settings', label: 'Réglages', Icon: Settings2 },
];

// Facturation (Clara) : toutes les factures (filtre, encaissement, envoi), tarifs pré-remplis, réglages de l'émetteur.
// Le chiffre d'affaires et le livre des recettes sont sur leur propre page (/revenue).
export default function BillingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center p-12">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
        </div>
      }
    >
      <Billing />
    </Suspense>
  );
}

function Billing() {
  const router = useRouter();
  const params = useSearchParams();
  const { session, ready } = useSession();
  const [settings, setSettings] = useState<BillingSettings | null>(null);

  const raw = params.get('tab');
  const tab: Tab = TABS.some((t) => t.key === raw) ? (raw as Tab) : 'invoices';
  const setTab = (t: Tab) => router.replace(t === 'invoices' ? '?' : `?tab=${t}`, { scroll: false });

  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace('/login');
    else if (session.user.role !== 'DIETITIAN') router.replace('/journal');
  }, [ready, session, router]);

  const isDietitian = session?.user.role === 'DIETITIAN';
  useEffect(() => {
    if (!isDietitian) return;
    apiFetch<BillingSettings>('/api/billing/settings')
      .then(setSettings)
      .catch((err) => toast.error(err.message));
  }, [isDietitian]);

  if (!isDietitian || !settings) {
    return (
      <div className="flex justify-center p-12">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    );
  }

  const missing = missingIssuerFields(settings.issuer);

  return (
    <div className="max-w-5xl mx-auto px-4 pb-10 space-y-5">
      <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
        <ReceiptEuro className="w-6 h-6 text-emerald-400" /> Facturation
      </h1>

      {missing.length > 0 && tab !== 'settings' && (
        <p className="bg-amber-500/10 border border-amber-500/30 text-amber-300 rounded-lg px-4 py-3 text-sm flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            Avant la première facture, complétez vos réglages ({missing.join(', ')}).{' '}
            <button onClick={() => setTab('settings')} className="underline hover:text-amber-200">
              Ouvrir les réglages
            </button>
          </span>
        </p>
      )}

      <div role="tablist" aria-label="Facturation" className="flex gap-1 border-b border-slate-800 pb-2 overflow-x-auto">
        {TABS.map(({ key, label, Icon }) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`shrink-0 text-sm rounded-lg px-3.5 py-2 flex items-center gap-1.5 transition-colors ${
              tab === key ? 'bg-emerald-500 text-slate-950 font-semibold' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
            }`}
          >
            <Icon className="w-4 h-4" /> {label}
          </button>
        ))}
      </div>

      {tab === 'invoices' && <InvoicesTab mailConfigured={settings.mailConfigured} />}
      {tab === 'services' && <ServicesTab />}
      {tab === 'settings' && <SettingsTab settings={settings} onSaved={setSettings} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Factures
// ---------------------------------------------------------------------------
function InvoicesTab({ mailConfigured }: { mailConfigured: boolean }) {
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [patients, setPatients] = useState<PatientOption[]>([]);
  const [status, setStatus] = useState<'ALL' | 'PENDING' | 'PAID'>('ALL');
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);

  const load = useCallback(() => {
    apiFetch<Invoice[]>('/api/invoices')
      .then(setInvoices)
      .catch((err) => toast.error(err.message));
  }, []);

  useEffect(() => {
    load();
    Promise.all([apiFetch<PatientOption[]>('/api/users/patients'), apiFetch<PatientOption[]>('/api/users/archived')])
      .then(([active, archived]) => setPatients([...active, ...archived.sort((a, b) => a.lastName.localeCompare(b.lastName))]))
      .catch(() => {});
  }, [load]);

  const upsert = useCallback((invoice: Invoice) => {
    setInvoices((list) => (list ? [invoice, ...list.filter((i) => i.id !== invoice.id)].sort((a, b) => b.number.localeCompare(a.number)) : list));
  }, []);
  useSocketEvent<Invoice>('invoice_updated', upsert);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (invoices ?? []).filter(
      (i) => (status === 'ALL' || i.status === status) && (!q || i.number.includes(q) || i.recipient.name.toLowerCase().includes(q)),
    );
  }, [invoices, status, query]);

  if (!invoices) {
    return (
      <div className="flex justify-center p-8">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    );
  }

  const pending = invoices.filter((i) => i.status === 'PENDING');

  return (
    <div className="space-y-4">
      {creating ? (
        <InvoiceForm
          patients={patients}
          onCancel={() => setCreating(false)}
          onIssued={(invoice) => {
            upsert(invoice);
            setCreating(false);
          }}
        />
      ) : (
        <button
          onClick={() => setCreating(true)}
          className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg px-3 py-2 text-sm flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Nouvelle facture
        </button>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1 bg-slate-900 border border-slate-800 rounded-lg p-1" role="group" aria-label="Filtrer par statut">
          {(
            [
              ['ALL', `Toutes (${invoices.length})`],
              ['PENDING', `En attente (${pending.length})`],
              ['PAID', 'Réglées'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              aria-pressed={status === key}
              onClick={() => setStatus(key)}
              className={`text-sm rounded-md px-3 py-1 ${status === key ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-100'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="relative flex-1 min-w-48">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="N° ou patient…" aria-label="Rechercher une facture" className={`${inputClass} pl-9`} />
        </label>
        {pending.length > 0 && (
          <p className="text-sm text-amber-400 tabular-nums">{formatEuros(pending.reduce((s, i) => s + i.totalCents, 0))} en attente de paiement</p>
        )}
      </div>

      {shown.length === 0 ? (
        <Empty icon={ReceiptEuro} title={invoices.length ? 'Aucune facture ne correspond' : 'Aucune facture pour l’instant'}>
          {invoices.length ? 'Modifiez le filtre ou la recherche.' : 'Créez une facture ici, ou depuis l’onglet Factures d’une fiche patient.'}
        </Empty>
      ) : (
        <InvoiceList invoices={shown} manage showPatient mailConfigured={mailConfigured} onChange={upsert} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tarifs pré-remplis
// ---------------------------------------------------------------------------
function ServicesTab() {
  const [services, setServices] = useState<BillingService[] | null>(null);
  const [label, setLabel] = useState('');
  const [price, setPrice] = useState('');

  useEffect(() => {
    apiFetch<BillingService[]>('/api/billing/services')
      .then(setServices)
      .catch((err) => toast.error(err.message));
  }, []);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setServices(await apiFetch<BillingService[]>('/api/billing/services', { method: 'POST', body: { label, price } }));
      setLabel('');
      setPrice('');
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  if (!services) {
    return (
      <div className="flex justify-center p-8">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    );
  }

  return (
    <section className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 max-w-2xl">
      <div>
        <h2 className="font-semibold text-slate-100">Tarifs</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Proposés en un clic dans une nouvelle facture. « Facturer » un premier rendez-vous choisit le tarif contenant « 1ère », les suivants celui contenant « suivi ». Modifier un tarif ne change pas les factures déjà émises.
        </p>
      </div>
      {services.length > 0 && (
        <ul className="divide-y divide-slate-800 border border-slate-800 rounded-lg">
          {services.map((s) => (
            <ServiceRow key={s.id} service={s} onChange={setServices} />
          ))}
        </ul>
      )}
      <form onSubmit={add} className="flex flex-wrap gap-2 items-end">
        <label className="text-xs text-slate-400 space-y-1 flex-1 min-w-48">
          <span className="block">Prestation</span>
          <input required maxLength={200} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="ex. 1ère consultation" className={inputClass} />
        </label>
        <label className="text-xs text-slate-400 space-y-1 w-32">
          <span className="block">Prix (€)</span>
          <input required inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="60" className={`${inputClass} text-right tabular-nums`} />
        </label>
        <button type="submit" disabled={!label.trim() || parseEuros(price) === null} className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg px-3 py-2 text-sm flex items-center gap-1.5 disabled:opacity-50">
          <Plus className="w-4 h-4" /> Ajouter
        </button>
      </form>
    </section>
  );
}

function ServiceRow({ service, onChange }: { service: BillingService; onChange: (list: BillingService[]) => void }) {
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(service.label);
  const [price, setPrice] = useState(centsToInput(service.priceCents));
  const [armed, setArmed] = useState(false);

  const save = async () => {
    try {
      onChange(await apiFetch<BillingService[]>(`/api/billing/services/${service.id}`, { method: 'PATCH', body: { label, price } }));
      setEditing(false);
    } catch (err: any) {
      toast.error(err.message);
    }
  };
  const remove = async () => {
    if (!armed) {
      setArmed(true);
      setTimeout(() => setArmed(false), 3000);
      return;
    }
    try {
      onChange(await apiFetch<BillingService[]>(`/api/billing/services/${service.id}`, { method: 'DELETE' }));
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  if (editing) {
    return (
      <li className="flex flex-wrap gap-2 items-center p-2">
        <input aria-label="Prestation" value={label} maxLength={200} onChange={(e) => setLabel(e.target.value)} className={`${inputClass} flex-1 min-w-40 w-auto`} />
        <input aria-label="Prix en euros" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className={`${inputClass} w-24 text-right tabular-nums`} />
        <button onClick={save} aria-label="Enregistrer" className="p-2 rounded-lg text-emerald-400 hover:bg-slate-800">
          <Check className="w-4 h-4" />
        </button>
        <button onClick={() => setEditing(false)} aria-label="Annuler" className="p-2 rounded-lg text-slate-400 hover:bg-slate-800">
          <X className="w-4 h-4" />
        </button>
      </li>
    );
  }
  return (
    <li className="flex items-center gap-3 px-3 py-2.5">
      <span className="flex-1 text-sm text-slate-100">{service.label}</span>
      <span className="text-sm text-slate-300 tabular-nums">{formatEuros(service.priceCents)}</span>
      <button onClick={() => setEditing(true)} aria-label={`Modifier ${service.label}`} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-100">
        <Pencil className="w-4 h-4" />
      </button>
      <button onClick={remove} aria-label={`Retirer ${service.label}`} className="text-xs text-rose-400 hover:bg-rose-500/10 rounded-lg p-1.5 flex items-center gap-1">
        <Trash2 className="w-4 h-4" /> {armed ? 'Confirmer ?' : ''}
      </button>
    </li>
  );
}

// ---------------------------------------------------------------------------
// Réglages : émetteur copié sur chaque nouvelle facture, numéro de départ
// ---------------------------------------------------------------------------
function SettingsTab({ settings, onSaved }: { settings: BillingSettings; onSaved: (s: BillingSettings) => void }) {
  const [issuer, setIssuer] = useState<InvoiceIssuer>(settings.issuer);
  const [next, setNext] = useState(String(settings.sequence.next));
  const [saving, setSaving] = useState(false);
  const [errorField, setErrorField] = useState<string | null>(null);
  const { year, minNext } = settings.sequence;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorField(null);
    try {
      const saved = await apiFetch<BillingSettings>('/api/billing/settings', { method: 'PUT', body: { ...issuer, nextNumber: Number(next) } });
      onSaved(saved);
      setIssuer(saved.issuer);
      setNext(String(saved.sequence.next));
      toast.success('Réglages enregistrés');
    } catch (err: any) {
      setErrorField(err.data?.field ?? null);
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const field = (key: keyof InvoiceIssuer, props: { placeholder?: string; multiline?: boolean; type?: string; hint?: string } = {}) => (
    <label key={key} className="text-xs text-slate-400 space-y-1 block">
      <span className="block">{ISSUER_LABELS[key]}</span>
      {props.multiline ? (
        <textarea
          rows={3}
          value={issuer[key]}
          placeholder={props.placeholder}
          onChange={(e) => setIssuer({ ...issuer, [key]: e.target.value })}
          className={`${inputClass} resize-y ${errorField === key ? 'border-rose-500' : ''}`}
        />
      ) : (
        <input
          type={props.type ?? 'text'}
          value={issuer[key]}
          placeholder={props.placeholder}
          onChange={(e) => setIssuer({ ...issuer, [key]: e.target.value })}
          className={`${inputClass} ${errorField === key ? 'border-rose-500' : ''}`}
        />
      )}
      {props.hint && <span className="block text-slate-500">{props.hint}</span>}
    </label>
  );

  const nextValue = Number(next);
  return (
    <form onSubmit={save} className="space-y-5 max-w-2xl">
      <section className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
        <div>
          <h2 className="font-semibold text-slate-100">Émetteur</h2>
          <p className="text-xs text-slate-500 mt-0.5">Copié sur chaque nouvelle facture. Les factures déjà émises gardent les informations du jour de leur émission.</p>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          {field('fullName', { placeholder: 'Prénom Nom' })}
          {field('status', { placeholder: 'Diététicienne-nutritionniste, micro-entreprise' })}
        </div>
        {field('address', { multiline: true, placeholder: '12 rue des Lilas\n75011 Paris' })}
        <div className="grid sm:grid-cols-3 gap-3">
          {field('email', { type: 'email', placeholder: 'contact@…' })}
          {field('rpps', { placeholder: '11 chiffres' })}
          {field('siret', { placeholder: '14 chiffres' })}
        </div>
      </section>

      <section className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
        <div>
          <h2 className="font-semibold text-slate-100">Numérotation {year}</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Numéros continus, sans trou, par année. Si vous avez déjà émis des factures ailleurs cette année, indiquez le numéro qui suit la dernière.
          </p>
        </div>
        <label className="text-xs text-slate-400 space-y-1 block w-48">
          <span className="block">Prochain numéro</span>
          <input
            inputMode="numeric"
            value={next}
            onChange={(e) => setNext(e.target.value.replace(/\D/g, ''))}
            className={`${inputClass} tabular-nums ${errorField === 'nextNumber' ? 'border-rose-500' : ''}`}
          />
        </label>
        <p className="text-sm text-slate-300">
          Prochaine facture :{' '}
          <span className="font-semibold tabular-nums">{nextValue >= minNext ? formatInvoiceNumber(year, nextValue) : '—'}</span>
          {minNext > 1 && <span className="text-xs text-slate-500"> · au moins {minNext} (factures déjà émises dans l&apos;appli)</span>}
        </p>
      </section>

      <MailStatus mode={settings.mailMode} />

      <button type="submit" disabled={saving} className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg px-4 py-2 text-sm flex items-center gap-1.5 disabled:opacity-50">
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Enregistrer
      </button>
    </form>
  );
}

// État de l'envoi des factures par email + email de test (diagnostic de la configuration SMTP)
function MailStatus({ mode }: { mode: BillingSettings['mailMode'] }) {
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const test = async () => {
    setSending(true);
    setResult(null);
    try {
      const { to } = await apiFetch<{ to: string }>('/api/billing/test-email', { method: 'POST' });
      setResult({
        ok: true,
        text: mode === 'capture' ? `Email de test capturé par la boîte de développement (Mailpit, http://localhost:8025), pour ${to}.` : `Email de test envoyé à ${to}.`,
      });
    } catch (err: any) {
      setResult({ ok: false, text: err.message });
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="bg-slate-900 border border-slate-800 rounded-xl p-5 text-sm text-slate-400 space-y-3">
      <p>
        Envoi des factures par email :{' '}
        {mode === 'smtp' ? (
          <span className="text-emerald-400">activé</span>
        ) : mode === 'capture' ? (
          <span className="text-amber-400">mode développement : les emails sont capturés par Mailpit et n&apos;arrivent pas chez les patients (serveur SMTP réel à configurer)</span>
        ) : (
          <span className="text-amber-400">non configuré sur le serveur (SMTP), les factures restent visibles dans l&apos;appli</span>
        )}
        . Le chiffre d&apos;affaires est sur la page{' '}
        <Link href="/revenue" className="text-emerald-400 hover:underline">
          Chiffre d&apos;affaires
        </Link>
        .
      </p>
      {mode !== 'off' && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={test}
            disabled={sending}
            className="bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-slate-700 rounded-lg px-3 py-1.5 text-sm flex items-center gap-1.5 disabled:opacity-50"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />} Envoyer un email de test
          </button>
          {result && <span className={result.ok ? 'text-emerald-400' : 'text-rose-400'}>{result.text}</span>}
        </div>
      )}
    </section>
  );
}
