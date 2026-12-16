'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ClipboardList, FileText, Paperclip, ScanLine, type LucideIcon } from 'lucide-react';
import { useSession } from '@/lib/session';
import PatientDocuments from '@/components/PatientDocuments';
import RenphoReports from '@/components/RenphoReports';
import QuestionnairesPanel from '@/components/QuestionnairesPanel';
import { SkeletonPage } from '@/components/Skeleton';

// Mes PDF (patient), trois vues gardées dans l'URL (?vue=) :
// - renpho (par défaut) : rapports Renpho déposés par Clara après chaque pesée, à faire défiler ;
// - questions : rapports hebdomadaires (réponses au QCM du dimanche, retour de Clara, PDF) ;
// - documents : documents déposés par le patient pour Clara (ordonnance…).
type View = 'renpho' | 'questions' | 'documents';
const VIEWS: { key: View; label: string; Icon: LucideIcon }[] = [
  { key: 'renpho', label: 'Rapports Renpho', Icon: ScanLine },
  { key: 'questions', label: 'Rapports hebdomadaires', Icon: ClipboardList },
  { key: 'documents', label: 'Mes documents', Icon: Paperclip },
];

export default function DocumentsPage() {
  return (
    <Suspense fallback={<SkeletonPage />}>
      <Documents />
    </Suspense>
  );
}

function Documents() {
  const router = useRouter();
  const params = useSearchParams();
  const { session, ready } = useSession();
  const raw = params.get('vue');
  const view: View = VIEWS.some((v) => v.key === raw) ? (raw as View) : 'renpho';

  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace('/login');
    else if (session.user.role === 'DIETITIAN') router.replace('/patients');
  }, [ready, session, router]);

  if (session?.user.role !== 'PATIENT') {
    return <SkeletonPage />;
  }

  return (
    <div className="w-full px-4 md:px-8 pb-10 space-y-5">
      <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
        <FileText className="w-6 h-6 text-emerald-400" /> Mes PDF
      </h1>

      <div role="tablist" aria-label="Mes PDF" className="flex flex-wrap gap-1 border-b border-slate-800 pb-2">
        {VIEWS.map(({ key, label, Icon }) => {
          const active = key === view;
          return (
            <button
              key={key}
              role="tab"
              aria-selected={active}
              onClick={() => router.replace(key === 'renpho' ? '/documents' : `/documents?vue=${key}`, { scroll: false })}
              className={`text-sm rounded-lg px-3.5 py-2 flex items-center gap-1.5 transition-colors ${
                active ? 'bg-emerald-500 text-slate-950 font-semibold' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" /> {label}
            </button>
          );
        })}
      </div>

      {view === 'renpho' && <RenphoReports />}
      {view === 'questions' && <QuestionnairesPanel />}
      {view === 'documents' && <PatientDocuments />}
    </div>
  );
}
