'use client';

import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useSession } from '@/lib/session';
import RationWorkspace from '@/components/RationWorkspace';
import { RationSkeleton } from '@/components/Skeleton';

// Page « Ration et répartition » d'un patient (Clara) : même contenu que le sous-onglet de la fiche
export default function RationPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const { session, ready } = useSession();

  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace('/login');
    else if (session.user.role !== 'DIETITIAN') router.replace('/journal');
  }, [ready, session, router]);

  if (session?.user.role !== 'DIETITIAN') {
    return (
      <div className="w-full px-4 md:px-8 py-6">
        <RationSkeleton />
      </div>
    );
  }
  return <RationWorkspace patientId={id} />;
}
