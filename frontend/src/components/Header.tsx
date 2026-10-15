'use client';

import { useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import toast from 'react-hot-toast';
import { apiFetch } from '@/lib/api';
import { toSquareJpeg } from '@/lib/image';
import { clearSession, updateSessionUser, useSession } from '@/lib/session';
import type { User } from '@/lib/types';
import Avatar from './Avatar';

export default function Header() {
  const router = useRouter();
  // useSession écoute les connexions/déconnexions : le header se met à jour sans rechargement
  const { session } = useSession();
  const user = session?.user;
  const fileInput = useRef<HTMLInputElement>(null);

  if (!user) return null;

  // Le patient change sa photo en cliquant sur son avatar
  const changePhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      const photo = await toSquareJpeg(file);
      const { user: fresh } = await apiFetch<{ user: User }>('/api/auth/me/avatar', { method: 'PUT', body: { photo } });
      updateSessionUser(fresh);
      toast.success('Photo mise à jour');
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const logout = () => {
    clearSession();
    router.push('/login');
  };

  return (
    <header className="bg-slate-900 border-b border-slate-800 px-6 py-4 flex justify-between items-center mb-6">
      <Link href={user.role === 'DIETITIAN' ? '/diet-dashboard' : '/'} className="font-bold text-lg text-emerald-400">
        NutriApp
      </Link>

      <div className="flex items-center gap-3">
        <div className="text-right hidden sm:block">
          <p className="text-sm font-bold text-slate-100">
            {user.firstName} {user.lastName}
          </p>
          <p className="text-xs text-slate-400">{user.role === 'DIETITIAN' ? 'Diététicienne' : 'Patient'}</p>
        </div>
        {user.role === 'PATIENT' ? (
          <>
            <button onClick={() => fileInput.current?.click()} title="Changer ma photo" aria-label="Changer ma photo">
              <Avatar user={user} />
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                changePhoto(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </>
        ) : (
          <Avatar user={user} />
        )}
        <button
          onClick={logout}
          className="p-2 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors"
          aria-label="Déconnexion"
          title="Déconnexion"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}
