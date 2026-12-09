'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { AlertTriangle, Loader2, Plus, ReceiptEuro, Trash2, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { todayKey } from '@/lib/types';
import { Bone, SkeletonBlock } from '@/components/Skeleton';
import {
  centsToInput,
  formatDay,
  formatEuros,
  formatInvoiceNumber,
  missingIssuerFields,
  parseEuros,
  type BillableAppointment,
  type BillingService,
  type BillingSettings,
  type Invoice,
} from '@/lib/billing';

const inputClass =
  'bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 outline-none [color-scheme:dark]';

type DraftLine = { key: number; description: string; quantity: string; price: string };
let nextKey = 1;
const emptyLine = (): DraftLine => ({ key: nextKey++, description: '', quantity: '1', price: '' });
const lineFrom = (description: string, priceCents: number): DraftLine => ({ key: nextKey++, description, quantity: '1', price: centsToInput(priceCents) });

// Tarif proposé pour un rendez-vous : « 1ère consultation » pour le premier, sinon un tarif de suivi
function serviceFor(appt: BillableAppointment, services: BillingService[]) {
  const first = services.find((s) => /1(è|e)re|premi(è|e)re/i.test(s.label));
  const followUp = services.find((s) => /suivi/i.test(s.label)) ?? services.find((s) => s !== first);
  return appt.first ? (first ?? followUp) : (followUp ?? first);
}

export type PatientOption = { id: string; firstName: string; lastName: string; status: string };

// Nouvelle facture : patient (fixé depuis la fiche, ou choisi), date, lignes (tarifs en un clic).
// L'émission attribue le numéro et fige la facture : elle est confirmée en deux temps.
export default function InvoiceForm({
  patientId: fixedPatientId,
  patients,
  appointment,
  onIssued,
  onCancel,
}: {
  patientId?: string;
  patients?: PatientOption[];
  appointment?: BillableAppointment | null;
  onIssued: (invoice: Invoice) => void;
  onCancel: () => void;
}) {
  const today = todayKey();
  const [settings, setSettings] = useState<BillingSettings | null>(null);
  const [services, setServices] = useState<BillingService[]>([]);
  const [patientId, setPatientId] = useState(fixedPatientId ?? '');
  const [date, setDate] = useState(today);
  const [lines, setLines] = useState<DraftLine[]>([emptyLine()]);
  const [armed, setArmed] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([apiFetch<BillingSettings>('/api/billing/settings'), apiFetch<BillingService[]>('/api/billing/services')])
      .then(([s, list]) => {
        setSettings(s);
        setServices(list);
        // Facture d'un rendez-vous : la prestation du tarif correspondant, datée du rendez-vous
        if (appointment) {
          const service = serviceFor(appointment, list);
          const label = `${service?.label ?? (appointment.first ? '1ère consultation' : 'Consultation de suivi')} du ${formatDay(appointment.date)}`;
          setLines([service ? lineFrom(label, service.priceCents) : { ...emptyLine(), description: label }]);
        }
      })
      .catch((err) => toast.error(err.message));
  }, [appointment]);

  // Toute modification annule la confirmation en cours
  useEffect(() => setArmed(false), [patientId, date, lines]);

  const parsed = useMemo(
    () =>
      lines.map((l) => {
        const quantity = Number.parseInt(l.quantity, 10);
        const unitPriceCents = parseEuros(l.price);
        const valid = l.description.trim() !== '' && quantity >= 1 && quantity <= 100 && unitPriceCents !== null;
        return { description: l.description.trim(), quantity, unitPriceCents: unitPriceCents ?? 0, valid };
      }),
    [lines],
  );
  const total = parsed.reduce((s, l) => s + (l.valid ? l.quantity * l.unitPriceCents : 0), 0);
  const valid = Boolean(patientId) && parsed.length > 0 && parsed.every((l) => l.valid) && total > 0 && date <= today;

  if (!settings) {
    return (
      <SkeletonBlock className="space-y-3"><Bone className="h-10 w-full" /><Bone className="h-10 w-full" /><Bone className="h-24 w-full" /></SkeletonBlock>
    );
  }

  const missing = missingIssuerFields(settings.issuer);
  const year = Number(date.slice(0, 4));
  const preview = year === settings.sequence.year ? formatInvoiceNumber(year, settings.sequence.next) : null;
  const minDate = settings.sequence.lastDate && year === settings.sequence.year ? settings.sequence.lastDate : undefined;

  const update = (key: number, patch: Partial<DraftLine>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const addService = (s: BillingService) =>
    setLines((ls) => {
      const blank = ls.find((l) => !l.description.trim() && !l.price.trim());
      const line = lineFrom(s.label, s.priceCents);
      return blank ? ls.map((l) => (l.key === blank.key ? { ...line, key: l.key } : l)) : [...ls, line];
    });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    if (!armed) {
      setArmed(true);
      return;
    }
    setSaving(true);
    try {
      const invoice = await apiFetch<Invoice>('/api/invoices', {
        method: 'POST',
        body: {
          patientId,
          date,
          appointmentId: appointment?.id ?? null,
          lines: parsed.map(({ description, quantity, unitPriceCents }) => ({ description, quantity, unitPriceCents })),
        },
      });
      toast.success(`Facture ${invoice.number} émise`);
      onIssued(invoice);
    } catch (err: any) {
      toast.error(err.message);
      setArmed(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold text-slate-100 flex items-center gap-2">
          <ReceiptEuro className="w-5 h-5 text-emerald-400" /> Nouvelle facture
          {appointment && <span className="text-sm font-normal text-slate-400">· rendez-vous du {formatDay(appointment.date)}</span>}
        </h3>
        <button type="button" onClick={onCancel} aria-label="Fermer" className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-100">
          <X className="w-4 h-4" />
        </button>
      </div>

      {missing.length > 0 && (
        <p className="bg-amber-500/10 border border-amber-500/30 text-amber-300 rounded-lg px-3 py-2 text-sm flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            Complétez d&apos;abord vos réglages de facturation ({missing.join(', ')}) :{' '}
            <Link href="/billing?tab=settings" className="underline hover:text-amber-200">
              Facturation → Réglages
            </Link>
            .
          </span>
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        {!fixedPatientId && (
          <label className="text-xs text-slate-400 space-y-1 flex-1 min-w-52">
            <span className="block">Patient</span>
            <select required value={patientId} onChange={(e) => setPatientId(e.target.value)} className={`${inputClass} w-full`}>
              <option value="">Choisir un patient…</option>
              {(patients ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.firstName} {p.lastName}
                  {p.status === 'ARCHIVED' ? ' (archivé)' : ''}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="text-xs text-slate-400 space-y-1">
          <span className="block">Date de la facture</span>
          <input type="date" required value={date} min={minDate} max={today} onChange={(e) => setDate(e.target.value)} className={inputClass} />
        </label>
      </div>

      {services.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs text-slate-400">Tarifs</p>
          <div className="flex flex-wrap gap-1.5">
            {services.map((s) => (
              <button
                type="button"
                key={s.id}
                onClick={() => addService(s)}
                className="text-sm rounded-lg border border-slate-700 px-3 py-1.5 text-slate-200 hover:bg-slate-800 hover:border-emerald-500/50"
              >
                {s.label} <span className="text-slate-400 tabular-nums">· {formatEuros(s.priceCents)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <div className="hidden sm:grid grid-cols-[1fr_5rem_7rem_6rem_2rem] gap-2 text-xs text-slate-500 px-1">
          <span>Description</span>
          <span className="text-right">Quantité</span>
          <span className="text-right">Prix unitaire (€)</span>
          <span className="text-right">Montant</span>
          <span />
        </div>
        {lines.map((line, i) => {
          const p = parsed[i]!;
          return (
            <div key={line.key} className="grid grid-cols-[1fr_5rem] sm:grid-cols-[1fr_5rem_7rem_6rem_2rem] gap-2 items-center">
              <input
                aria-label="Description"
                placeholder="ex. 1ère consultation"
                maxLength={200}
                value={line.description}
                onChange={(e) => update(line.key, { description: e.target.value })}
                className={`${inputClass} col-span-2 sm:col-span-1`}
              />
              <input
                aria-label="Quantité"
                inputMode="numeric"
                value={line.quantity}
                onChange={(e) => update(line.key, { quantity: e.target.value })}
                className={`${inputClass} text-right tabular-nums`}
              />
              <input
                aria-label="Prix unitaire en euros"
                inputMode="decimal"
                placeholder="0,00"
                value={line.price}
                onChange={(e) => update(line.key, { price: e.target.value })}
                className={`${inputClass} text-right tabular-nums`}
              />
              <span className="text-sm text-right tabular-nums text-slate-200">{p.valid ? formatEuros(p.quantity * p.unitPriceCents) : '—'}</span>
              <button
                type="button"
                onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((l) => l.key !== line.key) : [emptyLine()]))}
                aria-label="Retirer la ligne"
                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 justify-self-end"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          );
        })}
        <button type="button" onClick={() => setLines((ls) => [...ls, emptyLine()])} className="text-sm text-emerald-400 hover:underline flex items-center gap-1">
          <Plus className="w-4 h-4" /> Ajouter une ligne
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
        <p className="text-sm text-slate-400">
          Total <span className="text-xl font-bold text-slate-100 tabular-nums ml-2">{formatEuros(total)}</span>
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {armed && (
            <span className="text-xs text-amber-300 max-w-xs">
              {preview ? `N° ${preview}` : 'Numéro attribué à l’émission'} : une facture émise ne peut plus être modifiée ni supprimée.
            </span>
          )}
          <button
            type="submit"
            disabled={!valid || saving || missing.length > 0}
            className={`font-semibold rounded-lg px-4 py-2 text-sm flex items-center gap-1.5 disabled:opacity-50 ${
              armed ? 'bg-amber-400 hover:bg-amber-300 text-slate-950' : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
            }`}
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {armed ? 'Confirmer l’émission' : 'Émettre la facture'}
          </button>
        </div>
      </div>
    </form>
  );
}
