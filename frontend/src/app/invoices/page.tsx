'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { Loader2, ReceiptEuro } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useSocketEvent } from '@/lib/socket';
import type { Invoice } from '@/lib/billing';
import Empty from '@/components/Empty';
import InvoiceList from '@/components/InvoiceList';

// Mes factures (patient) : les factures réglées, en PDF. Restent accessibles après la fin du suivi.
export default function InvoicesPage() {
  const router = useRouter();
  const { session, ready } = useSession();
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);

  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace('/login');
    else if (session.user.role === 'DIETITIAN') router.replace('/billing');
  }, [ready, session, router]);

  const load = useCallback(() => {
    apiFetch<Invoice[]>('/api/me/invoices')
      .then(setInvoices)
      .catch((err) => toast.error(err.message));
  }, []);

  useEffect(() => {
    if (session?.user.role === 'PATIENT') load();
  }, [session?.user.id, load]); // eslint-disable-line react-hooks/exhaustive-deps

  // Facture réglée par Clara pendant que la page est ouverte (le toast est affiché par le bandeau)
  useSocketEvent<Invoice>('invoice_paid', (invoice) => setInvoices((list) => (list ? [invoice, ...list.filter((i) => i.id !== invoice.id)] : list)));

  if (!session || !invoices) {
    return (
      <div className="flex justify-center p-12">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 pb-10 space-y-5">
      <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
        <ReceiptEuro className="w-6 h-6 text-emerald-400" /> Mes factures
      </h1>
      {invoices.length === 0 ? (
        <Empty icon={ReceiptEuro} title="Aucune facture">
          Vos factures apparaissent ici dès que Clara a enregistré votre paiement.
        </Empty>
      ) : (
        <InvoiceList invoices={invoices} />
      )}
    </div>
  );
}
