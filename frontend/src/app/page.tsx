'use client';

import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import ScrollExpand from '@/components/ScrollExpand';
import { useSession } from '@/lib/session';

// Porridge aux framboises posé dans l'herbe — photo Sheelah Brennan (Unsplash, licence Unsplash), 3840 px en WebP
const BACKGROUND = '/accueil-framboise.webp';

// Page d'accueil publique (/) : le cadre s'agrandit au défilement et révèle les boutons d'accès
export default function Landing() {
  const { session, ready } = useSession();
  const user = session?.user;
  const home = user?.role === 'DIETITIAN' ? '/diet-dashboard' : '/journal';
  const loggedIn = Boolean(user && user.status !== 'PENDING');

  return (
    <ScrollExpand
      className="!fixed inset-0 z-50 bg-slate-950"
      src={BACKGROUND}
      alt="Bol de porridge aux framboises dans l'herbe"
      // Pas de défilement au-delà de l'agrandissement complet
      holdDistance={0}
      // Ombre renforcée : le titre passe sur le porridge, clair
      title={<span style={{ textShadow: '0 2px 28px rgba(0,0,0,.85), 0 1px 4px rgba(0,0,0,.7)' }}>NutriApp</span>}
      scrollHint={
        <span className="inline-flex flex-col items-center gap-1">
          Faites défiler
          <ChevronDown size={16} className="animate-bounce" />
        </span>
      }
    >
      {/* Panneau sombre flouté : l'encart passe sur le bol, clair et texturé */}
      <div className="flex max-w-xl flex-col items-center gap-6 rounded-3xl bg-black/50 px-6 py-8 text-white shadow-lg backdrop-blur-md sm:px-10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-framboise.png" alt="" className="h-20 w-20 drop-shadow-lg" />
        <p className="text-4xl font-bold tracking-tight sm:text-5xl">NutriApp</p>
        <p className="text-base text-white/85 sm:text-lg">
          Votre journal alimentaire, vos objectifs et le suivi de votre diététicienne, au même endroit.
        </p>
        {ready && (
          <div className="flex flex-wrap justify-center gap-3">
            {loggedIn ? (
              <Link
                href={home}
                className="rounded-full bg-rose-500 px-6 py-3 font-semibold text-white shadow-lg transition hover:bg-rose-400"
              >
                Accéder à mon espace
              </Link>
            ) : (
              <>
                <Link
                  href="/register"
                  className="rounded-full bg-rose-500 px-6 py-3 font-semibold text-white shadow-lg transition hover:bg-rose-400"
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
