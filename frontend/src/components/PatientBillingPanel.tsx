'use client';

import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { CalendarCheck, Loader2, Plus, ReceiptEuro } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSocketEvent } from '@/lib/socket';
import { formatAppointmentDate } from '@/lib/types';
import type { BillableAppointment, BillingSettings, Invoice } from '@/lib/billing';
import Empty from './Empty';
import InvoiceForm from './InvoiceForm';
import InvoiceList from './InvoiceList';

// Onglet « Factures » de la fiche patient (Clara) : rendez-vous passés à facturer, nouvelle facture,
// factures du patient (encaissement, envoi). Reste disponible pour un patient archivé.
export default function PatientBillingPanel({ patientId }: { patientId: string }) {
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [billable, setBillable] = useState<BillableAppointment[]>([]);
  const [mailConfigured, setMailConfigured] = useState(true);
  // null : formulaire fermé ; 'free' : facture libre ; sinon le rendez-vous facturé
  const [form, setForm] = useState<null | 'free' | BillableAppointment>(null);

  const load = useCallback(async () => {
    try {
      const [list, appts, settings] = await Promise.all([
        apiFetch<Invoice[]>(`/api/invoices?patientId=${patientId}`),
        apiFetch<BillableAppointment[]>(`/api/users/${patientId}/billable-appointments`),
        apiFetch<BillingSettings>('/api/billing/settings'),
      ]);
      setInvoices(list);
      setBillable(appts);
      setMailConfigured(settings.mailConfigured);
    } catch (err: any) {
      toast.error(err.message);
    }
  }, [patientId]);

  useEffect(() => {
    load();
  }, [load]);

  const upsert = useCallback((invoice: Invoice) => {
    setInvoices((list) => {
      if (!list) return list;
      const others = list.filter((i) => i.id !== invoice.id);
      return [invoice, ...others].sort((a, b) => b.number.localeCompare(a.number));
    });
  }, []);

  useSocketEvent<Invoice>('invoice_updated', (invoice) => invoice.patientId === patientId && upsert(invoice));

  if (!invoices) {
    return (
      <div className="flex justify-center p-8">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    );
  }

  const pendingTotal = invoices.filter((i) => i.status === 'PENDING').reduce((s, i) => s + i.totalCents, 0);

  return (
    <div className="space-y-5">
      {billable.length > 0 && form === null && (
        <section className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
          <h3 className="text-sm font-semibold text-slate-100">Rendez-vous passés non facturés</h3>
          <ul className="space-y-1.5">
            {billable.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2">
                <span className="text-sm text-slate-200 flex items-center gap-2">
                  <CalendarCheck className="w-4 h-4 text-emerald-400" />
                  <span className="first-letter:uppercase">{formatAppointmentDate(a.date)}</span>
                  {a.first && <span className="text-xs text-slate-400">· premier rendez-vous</span>}
                </span>
                <button onClick={() => setForm(a)} className="text-xs text-slate-950 bg-emerald-500 hover:bg-emerald-400 font-semibold rounded-lg px-2.5 py-1.5">
                  Facturer
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {form !== null ? (
        <InvoiceForm
          key={form === 'free' ? 'free' : form.id}
          patientId={patientId}
          appointment={form === 'free' ? null : form}
          onCancel={() => setForm(null)}
          onIssued={(invoice) => {
            upsert(invoice);
            setForm(null);
            if (invoice.appointment) setBillable((list) => list.filter((a) => a.id !== invoice.appointment?.id));
          }}
        />
      ) : (
        <button
          onClick={() => setForm('free')}
          className="bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-slate-700 rounded-lg px-3 py-2 text-sm flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Nouvelle facture
        </button>
      )}

      {invoices.length === 0 ? (
        <Empty icon={ReceiptEuro} title="Aucune facture" compact>
          Les factures émises pour ce patient apparaîtront ici.
        </Empty>
      ) : (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-100">
            Factures <span className="text-slate-500 font-normal">({invoices.length})</span>
            {pendingTotal > 0 && (
              <span className="ml-2 text-xs font-normal text-amber-400">
                {(pendingTotal / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })} en attente
              </span>
            )}
          </h3>
          <InvoiceList invoices={invoices} manage mailConfigured={mailConfigured} onChange={upsert} />
        </section>
      )}
    </div>
  );
}
