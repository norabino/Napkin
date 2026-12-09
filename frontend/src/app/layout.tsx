import './theme.css';
import './globals.css';
import './theme-style.css';
import { ReactNode } from 'react';
import Providers from '../components/Providers';
import { THEME_FONTS_HREF } from './theme-fonts';
import { THEME_BOOT_SCRIPT } from '../lib/theme';
import { SPLASH_BOOT_SCRIPT } from '../lib/splash';
import SplashScreen from '../components/SplashScreen';
import SplashGate from '../components/SplashGate';

export const metadata = {
  title: 'Napkin',
  description: 'Application de suivi diététique',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        {THEME_FONTS_HREF && <link rel="stylesheet" href={THEME_FONTS_HREF} />}
        {/* Couleurs du thème choisies par l'utilisateur (cache local), posées avant le premier affichage */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        {/* Écran de lancement des patients (lib/splash.ts), décidé avant le premier affichage */}
        <script dangerouslySetInnerHTML={{ __html: SPLASH_BOOT_SCRIPT }} />
      </head>
      <body className="antialiased bg-slate-950 text-slate-100">
        <SplashScreen />
        <SplashGate />
        <Providers>
          <main className="w-full max-w-[120rem] mx-auto">{children}</main>
        </Providers>
      </body>
    </html>
  );
}