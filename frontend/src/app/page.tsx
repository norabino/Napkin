'use client';

import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import ScrollExpand from '@/components/ScrollExpand';
import Logo from '@/components/Logo';
import { useSession } from '@/lib/session';

// Image de fond provisoire (Unsplash) en attendant un visuel définitif
const BACKGROUND = 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=2000&q=80';

// Page d'accueil publique (/) : le cadre s'agrandit au défilement et révèle les boutons d'accès
export default function Landing() {
  const { session, ready } = useSession();
  const user = session?.user;
  const home = user?.role === 'DIETITIAN' ? '/diet-dashboard' : '/journal';
  const loggedIn = Boolean(user && user.status !== 'PENDING');

  return (
    <ScrollExpand
      className="!fixed inset-0 z-50 bg-black"
      src={BACKGROUND}
      alt="Bol de légumes frais"
      // Pas de défilement au-delà de l'agrandissement complet
      holdDistance={0}
      title={
        <span className="inline-flex items-center gap-[0.25em]">
          <Logo className="h-[1em] w-[1em]" />
          Napkin
        </span>
      }
      scrollHint={
        <span className="inline-flex flex-col items-center gap-1">
          Faites défiler
          <ChevronDown size={16} className="animate-bounce" />
        </span>
      }
    >
      <div className="flex max-w-xl flex-col items-center gap-6 text-white">
        <p className="flex items-center gap-3 text-4xl font-bold tracking-tight sm:text-5xl">
          <Logo className="h-[1em] w-[1em]" />
          Napkin
        </p>
        <p className="text-base text-white/85 sm:text-lg">
          Votre journal alimentaire, vos objectifs et le suivi de votre diététicienne, au même endroit.
        </p>
        {ready && (
          <div className="flex flex-wrap justify-center gap-3">
            {loggedIn ? (
              <Link
                href={home}
                className="rounded-full bg-white px-6 py-3 font-semibold text-neutral-900 shadow-lg transition hover:bg-white/90"
              >
                Accéder à mon espace
              </Link>
            ) : (
              <>
                <Link
                  href="/register"
                  className="rounded-full bg-white px-6 py-3 font-semibold text-neutral-900 shadow-lg transition hover:bg-white/90"
                >
                  Créer un compte
                </Link>
                <Link
                  href="/login"
                  className="rounded-full border border-white/70 px-6 py-3 font-semibold text-white backdrop-blur-sm transition hover:bg-white/15"
                >
                  Se connecter
                </Link>
              </>
            )}
          </div>
        )}
      </div>
    </ScrollExpand>
  );
}
