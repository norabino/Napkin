'use client';

// Écran de lancement au chargement complet de la page : si SPLASH_BOOT_SCRIPT a posé la classe `splash`,
// runSplash le retire quand l'animation est finie et la page prête (lib/splash.ts).
// La page d'accueil du patient (journal) signale elle-même qu'elle est prête (markPageReady) ; sur une autre page
// ouverte directement (lien, rechargement), la fin du chargement de la fenêtre suffit.
import { useEffect } from 'react';
import { runSplash } from '@/lib/splash';

export default function SplashGate() {
  useEffect(() => {
    if (!document.documentElement.classList.contains('splash')) return;
    runSplash(0, window.location.pathname === '/journal');
  }, []);

  return null;
}
