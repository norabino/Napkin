'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useSession } from '@/lib/session';
import PatientDocuments from '@/components/PatientDocuments';
import { SkeletonPage } from '@/components/Skeleton';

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
      <SkeletonPage />
    );
  }

  return (
    <div className="w-full px-4 md:px-8 pb-10">
      <PatientDocuments />
    </div>
  );
}
