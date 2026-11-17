'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import toast, { ToastBar, Toaster } from 'react-hot-toast';
import { forgetToastLink, toastLink } from '@/lib/notify';
import { useSession } from '@/lib/session';
import { applyTheme } from '@/lib/theme';
import Header from './Header';
import SwipeToDismiss from './SwipeToDismiss';

export default function Providers({ children }: { children: React.ReactNode }) {
  // Couleurs du thème du compte connecté (thème par défaut après déconnexion)
  const router = useRouter();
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
      {/* Notifications : toucher = ouvrir la page liée (sinon fermer), glisser sur le côté = retirer */}
      <Toaster position="top-right" toastOptions={{ className: 'ui-toast' }}>
        {(t) => {
          const dismiss = () => {
            forgetToastLink(t.id);
            toast.dismiss(t.id);
          };
          return (
            <SwipeToDismiss
              onDismiss={dismiss}
              onOpen={() => {
                const href = toastLink(t.id);
                dismiss();
                if (href) router.push(href);
              }}
              label={typeof t.message === 'string' ? `${t.message} (toucher pour ouvrir, glisser pour retirer)` : undefined}
            >
              <ToastBar toast={t} />
            </SwipeToDismiss>
          );
        }}
      </Toaster>
    </>
  );
}
