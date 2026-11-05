'use client';

import { useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { CircleCheck, Download, FileText, HandCoins, Loader2, Mail, MailWarning, Send } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { todayKey } from '@/lib/types';
import {
  PAYMENT_LABELS,
  PAYMENT_METHODS,
  dayOf,
  downloadAuthFile,
  formatDay,
  formatEuros,
  invoiceFileName,
  invoicePdfPath,
  openAuthFile,
  type Invoice,
  type PaymentMethod,
} from '@/lib/billing';

const inputClass =
  'bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 outline-none [color-scheme:dark]';

// Liste de factures. Côté Clara (`manage`) : encaissement, état de l'envoi par email, renvoi.
// Côté patient : factures réglées seulement, avec le PDF.
export default function InvoiceList({
  invoices,
  manage = false,
  showPatient = false,
  mailConfigured = true,
  onChange,
}: {
  invoices: Invoice[];
  manage?: boolean;
  showPatient?: boolean;
  mailConfigured?: boolean;
  onChange?: (invoice: Invoice) => void;
}) {
  return (
    <ul className="space-y-2">
      {invoices.map((inv) => (
        <InvoiceRow key={inv.id} invoice={inv} manage={manage} showPatient={showPatient} mailConfigured={mailConfigured} onChange={onChange} />
      ))}
    </ul>
  );
}

export function InvoiceStatus({ invoice }: { invoice: Invoice }) {
  if (invoice.status === 'PAID' && invoice.paidAt && invoice.paymentMethod) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded-full px-2 py-0.5">
        <CircleCheck className="w-3.5 h-3.5" /> Réglée le {formatDay(invoice.paidAt, 'short')} · {PAYMENT_LABELS[invoice.paymentMethod]}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-full px-2 py-0.5">
      En attente de paiement
    </span>
  );
}

function InvoiceRow({
  invoice,
  manage,
  showPatient,
  mailConfigured,
  onChange,
}: {
  invoice: Invoice;
  manage: boolean;
  showPatient: boolean;
  mailConfigured: boolean;
  onChange: ((invoice: Invoice) => void) | undefined;
}) {
  const [paying, setPaying] = useState(false);
  const [sending, setSending] = useState(false);
  const summary = invoice.lines.map((l) => (l.quantity > 1 ? `${l.description} ×${l.quantity}` : l.description)).join(' · ');

  const open = () => openAuthFile(invoicePdfPath(invoice)).catch((err) => toast.error(err.message));
  const download = () => downloadAuthFile(invoicePdfPath(invoice), invoiceFileName(invoice)).catch((err) => toast.error(err.message));

  const resend = async () => {
    setSending(true);
    try {
      onChange?.(await apiFetch<Invoice>(`/api/invoices/${invoice.id}/send`, { method: 'POST' }));
      toast.success(`Facture envoyée à ${invoice.recipient.email}`);
    } catch (err: any) {
      if (err.data?.invoice) onChange?.(err.data.invoice);
      toast.error(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <li className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold text-slate-100 tabular-nums">N° {invoice.number}</span>
            <span className="text-xs text-slate-500">du {formatDay(invoice.date)}</span>
            <InvoiceStatus invoice={invoice} />
          </p>
          {showPatient && (
            <p className="text-sm text-slate-300">
              {invoice.patient ? (
                <Link href={`/patients/${invoice.patient.id}?tab=billing`} className="hover:text-emerald-400 hover:underline">
                  {invoice.recipient.name}
                </Link>
              ) : (
                invoice.recipient.name
              )}
            </p>
          )}
          <p className="text-sm text-slate-400 truncate" title={summary}>
            {summary}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <p className="text-lg font-bold text-slate-100 tabular-nums">{formatEuros(invoice.totalCents)}</p>
          <div className="flex gap-1">
            <button onClick={open} title="Voir le PDF" aria-label={`Voir la facture ${invoice.number}`} className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-slate-100">
              <FileText className="w-4 h-4" />
            </button>
            <button onClick={download} title="Télécharger le PDF" aria-label={`Télécharger la facture ${invoice.number}`} className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-slate-100">
              <Download className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {manage && invoice.status === 'PENDING' && !paying && (
        <button
          onClick={() => setPaying(true)}
          className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg px-3 py-1.5 text-sm flex items-center gap-1.5"
        >
          <HandCoins className="w-4 h-4" /> Enregistrer le paiement
        </button>
      )}
      {manage && paying && (
        <PaymentForm
          invoice={invoice}
          mailConfigured={mailConfigured}
          onCancel={() => setPaying(false)}
          onPaid={(paid) => {
            setPaying(false);
            onChange?.(paid);
          }}
        />
      )}

      {manage && invoice.status === 'PAID' && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {invoice.emailError ? (
            <span className="text-rose-400 flex items-center gap-1" title={invoice.emailError}>
              <MailWarning className="w-3.5 h-3.5" /> Échec de l&apos;envoi par email
            </span>
          ) : invoice.emailedAt ? (
            <span className="text-slate-400 flex items-center gap-1">
              <Mail className="w-3.5 h-3.5" /> Envoyée à {invoice.recipient.email} le {new Date(invoice.emailedAt).toLocaleDateString('fr-FR')}
            </span>
          ) : (
            <span className="text-slate-500 flex items-center gap-1">
              <Mail className="w-3.5 h-3.5" /> Visible dans « Mes factures » du patient{mailConfigured ? '' : ' (envoi par email non configuré)'}
            </span>
          )}
          {mailConfigured && (
            <button
              onClick={resend}
              disabled={sending}
              className="text-slate-200 hover:bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1 flex items-center gap-1 disabled:opacity-50"
            >
              {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              {invoice.emailedAt || invoice.emailError ? 'Renvoyer' : 'Envoyer par email'}
            </button>
          )}
        </div>
      )}
    </li>
  );
}

// Encaissement : date (entre la date de la facture et aujourd'hui) + mode → « Réglée », envoyée au patient
function PaymentForm({
  invoice,
  mailConfigured,
  onCancel,
  onPaid,
}: {
  invoice: Invoice;
  mailConfigured: boolean;
  onCancel: () => void;
  onPaid: (invoice: Invoice) => void;
}) {
  const today = todayKey();
  const [paidAt, setPaidAt] = useState(today);
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!method) return;
    setSaving(true);
    try {
      const paid = await apiFetch<Invoice>(`/api/invoices/${invoice.id}/pay`, { method: 'POST', body: { paidAt, method } });
      onPaid(paid);
      if (paid.emailError) toast.error(`Paiement enregistré, mais l'email n'est pas parti : ${paid.emailError}`, { duration: 8000 });
      else toast.success(paid.emailedAt ? `Facture réglée, envoyée à ${paid.recipient.email}` : 'Facture réglée, visible par le patient');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs text-slate-400 space-y-1">
          <span className="block">Date du paiement</span>
          <input type="date" required value={paidAt} min={dayOf(invoice.date)} max={today} onChange={(e) => setPaidAt(e.target.value)} className={inputClass} />
        </label>
        <fieldset className="space-y-1">
          <legend className="text-xs text-slate-400 mb-1">Mode de paiement</legend>
          <div className="flex flex-wrap gap-1.5">
            {PAYMENT_METHODS.map((m) => (
              <button
                type="button"
                key={m}
                aria-pressed={method === m}
                onClick={() => setMethod(m)}
                className={`text-sm rounded-lg px-3 py-1.5 border transition-colors ${
                  method === m ? 'bg-emerald-500 text-slate-950 border-emerald-500 font-semibold' : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {PAYMENT_LABELS[m]}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      <p className="text-xs text-slate-500">
        La facture réglée apparaît dans « Mes factures » du patient
        {mailConfigured ? ` et lui est envoyée par email (${invoice.recipient.email}) avec le PDF.` : '.'}
      </p>
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={!method || saving}
          className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg px-3 py-1.5 text-sm flex items-center gap-1.5 disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CircleCheck className="w-4 h-4" />} Marquer comme réglée
        </button>
        <button type="button" onClick={onCancel} className="text-sm text-slate-400 hover:text-slate-100 px-3 py-1.5">
          Annuler
        </button>
      </div>
    </form>
  );
}
