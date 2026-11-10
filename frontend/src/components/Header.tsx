'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { CalendarDays, ChartNoAxesCombined, ChefHat, History, LayoutDashboard, LogOut, MessagesSquare, NotebookText, Paperclip, ReceiptEuro, ShoppingCart, TrendingUp, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { apiFetch } from '@/lib/api';
import { toSquareJpeg } from '@/lib/image';
import { clearSession, updateSessionUser, useSession } from '@/lib/session';
import { disconnectSharedSocket, useSocketEvent } from '@/lib/socket';
import type { User } from '@/lib/types';
import Avatar from './Avatar';
import NavMenu, { type NavMenuItem } from './NavMenu';

export default function Header() {
  const router = useRouter();
  // useSession écoute les connexions/déconnexions : le header se met à jour sans rechargement
  const { session } = useSession();
  const user = session?.user;
  const fileInput = useRef<HTMLInputElement>(null);
  const headerRef = useRef<HTMLElement>(null);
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

  // Patient : avis quand Clara fixe, déplace ou annule un rendez-vous (le détail est dans la discussion)
  useSocketEvent<{ appointmentId: string; status: string; message: string }>('appointment_notice', ({ appointmentId, status, message }) => {
    const options = { id: `appointment-${appointmentId}`, duration: 8000, icon: '📅' };
    if (status === 'CANCELLED' || status === 'DECLINED') toast.error(message, options);
    else toast(message, options);
  });

  // Patient : facture réglée par Clara (elle est dans « Mes factures », et envoyée par email si le serveur est configuré)
  useSocketEvent<{ id: string; number: string }>('invoice_paid', ({ id, number }) => {
    toast(`Votre facture ${number} est disponible dans « Mes factures ».`, { id: `invoice-${id}`, duration: 8000, icon: '🧾' });
  });

  // Fin de prise en charge décidée par Clara : l'onglet Discussions disparaît, le post-it aussi
  useSocketEvent<{ user: User }>('patient_archived', ({ user: fresh }) => {
    updateSessionUser(fresh);
    setUnread(0);
    toast('Votre suivi diététique est terminé. Vous gardez votre journal, votre historique et vos recettes.', { icon: '🌿', duration: 10000 });
    if (pathname.startsWith('/messages')) router.replace('/journal');
  });

  // Bandeau attaché en haut de l'écran : sa hauteur (--header-h) sert aux barres collantes placées dessous
  // (ex. sous-onglets de la fiche patient). Elle change avec la largeur (navigation sur deux lignes).
  const shown = Boolean(user) && pathname !== '/';
  useEffect(() => {
    const el = headerRef.current;
    const root = document.documentElement;
    if (!shown || !el) {
      root.style.removeProperty('--header-h');
      return;
    }
    const update = () => root.style.setProperty('--header-h', `${el.offsetHeight}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [shown]);

  // La page d'accueil (/) est plein écran, sans navigation
  if (!user || pathname === '/') return null;

  const home = user.role === 'DIETITIAN' ? '/diet-dashboard' : '/journal';
  // Clara : Tableau de bord, Patients, menu déroulant « Cabinet » (Recettes, Facturation, Chiffre d'affaires), Discussions.
  // Patient : Journal, menu déroulant « Mon suivi » (Historique, Planning, Recettes, Courses, Progression), Discussions.
  type NavLink = { href: string; label: string; Icon: typeof NotebookText; badge?: number };
  const discussions: NavLink = { href: '/messages', label: 'Discussions', Icon: MessagesSquare, badge: unread };
  const links: NavLink[] =
    user.role === 'DIETITIAN'
      ? [
          { href: home, label: 'Tableau de bord', Icon: LayoutDashboard },
          { href: '/patients', label: 'Patients', Icon: Users },
        ]
      : [{ href: home, label: 'Journal', Icon: NotebookText }];
  const trailing: NavLink[] = user.role === 'DIETITIAN' || !archived ? [discussions] : [];
  const dietitianMenu: NavMenuItem[] = [
    { href: '/recipes', label: 'Recettes', description: 'Vos recettes à partager aux patients', Icon: ChefHat },
    { href: '/billing', label: 'Facturation', description: 'Factures, tarifs et réglages', Icon: ReceiptEuro },
    { href: '/revenue', label: 'Chiffre d’affaires', description: 'Encaissements et livre des recettes', Icon: ChartNoAxesCombined },
  ];
  const patientMenu: NavMenuItem[] = [
    { href: '/history', label: 'Historique', description: 'Vos journaux des jours passés', Icon: History },
    { href: '/planning', label: 'Planning', description: 'Menus de la semaine', Icon: CalendarDays },
    { href: '/recipes', label: 'Recettes', description: 'Les vôtres et celles de Clara', Icon: ChefHat },
    { href: '/shopping', label: 'Liste de courses', description: 'À acheter et dans le panier', Icon: ShoppingCart },
    { href: '/progress', label: 'Progression', description: 'Poids, pesées et activité', Icon: TrendingUp },
    { href: '/invoices', label: 'Mes factures', description: 'Vos factures réglées, en PDF', Icon: ReceiptEuro },
    { href: '/documents', label: 'Mes documents', description: 'Ordonnance et documents pour Clara', Icon: Paperclip },
  ];

  const navLink = ({ href, label, Icon, badge }: NavLink) => {
    const active = href === home ? pathname === href : pathname.startsWith(href);
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? 'page' : undefined}
        title={label}
        className={`relative flex items-center gap-1.5 text-sm px-2 sm:px-3 py-1.5 rounded-lg transition-colors ${
          active ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
        }`}
      >
        <Icon className="w-4 h-4" />
        <span className="hidden md:inline">{label}</span>
        {badge ? (
          <span className="text-[10px] bg-emerald-500 text-slate-950 font-bold rounded-full min-w-4 h-4 px-1 flex items-center justify-center" aria-label={`${badge} message(s) non lu(s)`}>
            {badge}
          </span>
        ) : null}
      </Link>
    );
  };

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
    <header ref={headerRef} className="sticky top-0 z-40 bg-slate-900 border-b border-slate-800 px-3 sm:px-6 py-3 sm:py-4 flex justify-between items-center gap-2 mb-6">
      {/* Étroit : logo masqué (l'accueil reste dans la navigation), libellés des onglets à partir de md, nom à partir de lg */}
      <div className="flex items-center gap-2 sm:gap-6 min-w-0">
        <Link href={home} className="hidden sm:inline font-bold text-lg text-emerald-400">
          NutriApp
        </Link>
        {loggedIn && (
          <nav className="flex items-center gap-0.5 sm:gap-1" aria-label="Navigation principale">
            {links.map(navLink)}
            {user.role === 'PATIENT' ? <NavMenu label="Mon suivi" items={patientMenu} /> : <NavMenu label="Cabinet" items={dietitianMenu} />}
            {trailing.map(navLink)}
          </nav>
        )}
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <div className="text-right hidden lg:block">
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
