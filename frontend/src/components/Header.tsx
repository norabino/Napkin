'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { CalendarDays, ChefHat, History, LayoutDashboard, LogOut, MessagesSquare, NotebookText, ShoppingCart, TrendingUp, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { apiFetch } from '@/lib/api';
import { toSquareJpeg } from '@/lib/image';
import { clearSession, updateSessionUser, useSession } from '@/lib/session';
import { disconnectSharedSocket, useSocketEvent } from '@/lib/socket';
import type { User } from '@/lib/types';
import Avatar from './Avatar';

export default function Header() {
  const router = useRouter();
  // useSession écoute les connexions/déconnexions : le header se met à jour sans rechargement
  const { session } = useSession();
  const user = session?.user;
  const fileInput = useRef<HTMLInputElement>(null);
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);
  // Un patient archivé reste connecté (suivi alimentaire sans Discussions)
  const loggedIn = Boolean(user && user.status !== 'PENDING');
  const archived = user?.status === 'ARCHIVED';

  // Badge des messages non lus, tenu à jour en temps réel
  const refreshUnread = useCallback(() => {
    if (!loggedIn || archived) return;
    apiFetch<{ count: number }>('/api/messages/unread')
      .then((d) => setUnread(d.count))
      .catch(() => {});
  }, [loggedIn, archived]);
  useEffect(refreshUnread, [refreshUnread, pathname]);
  useSocketEvent('new_message', refreshUnread);
  useSocketEvent('messages_read', refreshUnread);

  // Avis quand l'autre partie agit sur un rendez-vous (proposition, réponse, annulation)
  useSocketEvent<{ appointmentId: string; status: string; message: string }>('appointment_notice', ({ appointmentId, status, message }) => {
    const options = { id: `appointment-${appointmentId}`, duration: 8000, icon: '📅' };
    if (status === 'CANCELLED' || status === 'DECLINED') toast.error(message, options);
    else toast(message, options);
  });

  // Fin de prise en charge décidée par Clara : l'onglet Discussions disparaît, le post-it aussi
  useSocketEvent<{ user: User }>('patient_archived', ({ user: fresh }) => {
    updateSessionUser(fresh);
    setUnread(0);
    toast('Votre suivi diététique est terminé. Vous gardez votre journal, votre historique et vos recettes.', { icon: '🌿', duration: 10000 });
    if (pathname.startsWith('/messages')) router.replace('/');
  });

  if (!user) return null;

  const home = user.role === 'DIETITIAN' ? '/diet-dashboard' : '/';
  // Patient : Journal, Historique, Planning, Recettes, Liste de courses, Progression, Discussions ; Clara : Tableau de bord, Patients, Recettes, Discussions
  const links: { href: string; label: string; Icon: typeof NotebookText; badge?: number }[] =
    user.role === 'DIETITIAN'
      ? [
          { href: home, label: 'Tableau de bord', Icon: LayoutDashboard },
          { href: '/patients', label: 'Patients', Icon: Users },
          { href: '/recipes', label: 'Recettes', Icon: ChefHat },
          { href: '/messages', label: 'Discussions', Icon: MessagesSquare, badge: unread },
        ]
      : [
          { href: home, label: 'Journal', Icon: NotebookText },
          { href: '/history', label: 'Historique', Icon: History },
          { href: '/planning', label: 'Planning', Icon: CalendarDays },
          { href: '/recipes', label: 'Recettes', Icon: ChefHat },
          { href: '/shopping', label: 'Courses', Icon: ShoppingCart },
          { href: '/progress', label: 'Progression', Icon: TrendingUp },
          ...(archived ? [] : [{ href: '/messages', label: 'Discussions', Icon: MessagesSquare, badge: unread }]),
        ];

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
    disconnectSharedSocket();
    clearSession();
    router.push('/login');
  };

  return (
    <header className="bg-slate-900 border-b border-slate-800 px-6 py-4 flex justify-between items-center mb-6">
      <div className="flex items-center gap-6">
        <Link href={home} className="font-bold text-lg text-emerald-400">
          NutriApp
        </Link>
        {loggedIn && (
          <nav className="flex gap-1" aria-label="Navigation principale">
            {links.map(({ href, label, Icon, badge }) => {
              const active = href === home ? pathname === href : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg transition-colors ${
                    active ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="hidden sm:inline">{label}</span>
                  {badge ? (
                    <span className="text-[10px] bg-emerald-500 text-slate-950 font-bold rounded-full min-w-4 h-4 px-1 flex items-center justify-center" aria-label={`${badge} message(s) non lu(s)`}>
                      {badge}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>
        )}
      </div>

      <div className="flex items-center gap-3">
        <div className="text-right hidden sm:block">
          <p className="text-sm font-bold text-slate-100">
            {user.firstName} {user.lastName}
          </p>
          <p className="text-xs text-slate-400">{user.role === 'DIETITIAN' ? 'Diététicienne' : archived ? 'Suivi terminé' : 'Patient'}</p>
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
