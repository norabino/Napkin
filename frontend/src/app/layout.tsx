import './globals.css';
import { ReactNode } from 'react';
import Providers from '../components/Providers';

export const metadata = {
  title: 'NutriApp',
  description: 'Application de suivi diététique',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body className="antialiased bg-slate-950 text-slate-100">
        <Providers>
          <main className="max-w-5xl mx-auto">{children}</main>
        </Providers>
      </body>
    </html>
  );
}