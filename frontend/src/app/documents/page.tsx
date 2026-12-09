'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useSession } from '@/lib/session';
import PatientDocuments from '@/components/PatientDocuments';

// Mes documents (patient) : ordonnance, analyses… déposées pour Clara
export default function DocumentsPage() {
  const router = useRouter();
  const { session, ready } = useSession();

  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace('/login');
    else if (session.user.role === 'DIETITIAN') router.replace('/patients');
  }, [ready, session, router]);

  if (session?.user.role !== 'PATIENT') {
    return (
      <div className="flex justify-center p-12">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    );
  }

  return (
    <div className="w-full px-4 md:px-8 pb-10">
      <PatientDocuments />
    </div>
  );
}
