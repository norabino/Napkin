import './theme.css';
import './globals.css';
import './theme-style.css';
import { ReactNode } from 'react';
import Providers from '../components/Providers';
import { THEME_FONTS_HREF } from './theme-fonts';

export const metadata = {
  title: 'NutriApp',
  description: 'Application de suivi diététique',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <head>{THEME_FONTS_HREF && <link rel="stylesheet" href={THEME_FONTS_HREF} />}</head>
      <body className="antialiased bg-slate-950 text-slate-100">
        <Providers>
          <main className="max-w-5xl mx-auto">{children}</main>
        </Providers>
      </body>
    </html>
  );
}