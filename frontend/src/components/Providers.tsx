'use client';

import { useEffect } from 'react';
import { Toaster } from 'react-hot-toast';
import { useSession } from '@/lib/session';
import { applyTheme } from '@/lib/theme';
import Header from './Header';

export default function Providers({ children }: { children: React.ReactNode }) {
  // Couleurs du thème du compte connecté (thème par défaut après déconnexion)
  const { session, ready } = useSession();
  const themeColors = session?.user.themeColors ?? null;
  const themeKey = JSON.stringify(themeColors);
  useEffect(() => {
    if (ready) applyTheme(themeColors);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, themeKey]);

  return (
    <>
      <Header />
      {children}
      <Toaster position="top-right" toastOptions={{ className: 'ui-toast' }} />
    </>
  );
}
