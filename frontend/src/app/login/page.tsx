'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogIn, Loader2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { setSession, useSession } from '@/lib/session';
import type { User } from '@/lib/types';
import Logo from '@/components/Logo';
import { startSplash } from '@/lib/splash';

const homeFor = (user: User) => (user.role === 'DIETITIAN' ? '/diet-dashboard' : '/journal');

export default function LoginPage() {
  const router = useRouter();
  const { session, ready } = useSession();
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  // Déjà connecté : on renvoie vers son espace
  useEffect(() => {
    if (ready && session) router.replace(homeFor(session.user));
  }, [ready, session, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      const data = await apiFetch<{ user: User; token: string }>('/api/auth/login', {
        method: 'POST',
        body: formData,
        token: null,
      });
      setSession({ user: data.user, token: data.token });
      // Lancement de l'appli pour un patient : écran de lancement jusqu'au chargement du journal
      if (data.user.role === 'PATIENT' && data.user.status !== 'PENDING') startSplash();
      router.push(homeFor(data.user));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto space-y-6 p-6 mt-12">
      <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2 mb-8">
        <Logo size={32} />
        Connexion
      </h1>

      <form onSubmit={handleSubmit} className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-4">
        {error && <div className="bg-rose-500/10 text-rose-400 p-3 rounded-lg text-sm font-medium">{error}</div>}

        <div>
          <label className="text-xs font-medium text-slate-400 block mb-1">Email</label>
          <input
            type="email"
            required
            autoComplete="email"
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100"
          />
        </div>

        <div>
          <label className="text-xs font-medium text-slate-400 block mb-1">Mot de passe</label>
          <input
            type="password"
            required
            autoComplete="current-password"
            value={formData.password}
            onChange={(e) => setFormData({ ...formData, password: e.target.value })}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100"
          />
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="w-full mt-4 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold py-3 rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
        >
          {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <LogIn className="w-5 h-5" />}
          Se connecter
        </button>
      </form>

      <p className="text-center text-slate-400 text-sm">
        Pas encore de compte ?{' '}
        <Link href="/register" className="text-emerald-400 hover:underline">
          Créer un compte
        </Link>
      </p>

      <p className="text-center text-slate-500 text-xs">
        Comptes de test (make db-seed) :<br />
        <span className="text-slate-300">admin@diet.com</span> / <span className="text-slate-300">patient@test.com</span> — mot de passe : la valeur de{' '}
        <span className="text-slate-300">SEED_PASSWORD</span> du fichier .env
      </p>
    </div>
  );
}
