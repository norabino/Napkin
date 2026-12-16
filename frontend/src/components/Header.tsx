'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { CalendarDays, ChartNoAxesCombined, ChefHat, FileText, History, LayoutDashboard, MessagesSquare, NotebookText, ReceiptEuro, ShoppingCart, TrendingUp, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { notify } from '@/lib/notify';
import Logo from '@/components/Logo';
import { apiFetch } from '@/lib/api';
import { toSquareJpeg } from '@/lib/image';
import { clearSession, updateSessionUser, useSession } from '@/lib/session';
import { disconnectSharedSocket, useSocketEvent } from '@/lib/socket';
import { MEAL_LABELS, type MealType, type Message, type User } from '@/lib/types';
import AccountMenu from './AccountMenu';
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

  // Patient : notification en haut à gauche quand Clara lui écrit (sauf s'il est déjà dans Discussions).
  // Les messages automatiques de rendez-vous (📅) ont déjà leur propre notification (appointment_notice).
  useSocketEvent<Message>('new_message', (m) => {
    if (user?.role !== 'PATIENT' || m.senderId === user.id || pathname.startsWith('/messages')) return;
    if (m.content.startsWith('📅')) return;
    const what = m.rationPlanId ? 'vous a envoyé un plan alimentaire' : m.recipeId ? 'a partagé une recette avec vous' : null;
    const preview = m.content.length > 90 ? `${m.content.slice(0, 90)}…` : m.content;
    notify(what ? `${m.sender.firstName} ${what}.` : `${m.sender.firstName} : ${preview}`, {
      id: `message-${m.id}`,
      duration: 8000,
      icon: '💬',
      position: 'top-left',
      href: '/messages',
    });
  });

  // Clara : notification en haut à gauche à chaque inscription (le compte attend son NAP au tableau de bord)
  useSocketEvent<{ patient: User }>('new_patient', ({ patient }) => {
    if (user?.role !== 'DIETITIAN') return;
    notify(`Nouveau patient inscrit : ${patient.firstName} ${patient.lastName}. Attribuez-lui un NAP pour valider son compte.`, {
      id: `new-patient-${patient.id}`,
      duration: 10000,
      icon: '🔔',
      position: 'top-left',
      href: '/diet-dashboard#pending-patients',
    });
  });
  useSocketEvent('messages_read', refreshUnread);

  // Patient : avis quand Clara fixe, déplace ou annule un rendez-vous (le détail est dans la discussion)
  useSocketEvent<{ appointmentId: string; status: string; message: string }>('appointment_notice', ({ appointmentId, status, message }) => {
    const tone = status === 'CANCELLED' || status === 'DECLINED' ? 'error' : 'info';
    notify(message, { id: `appointment-${appointmentId}`, duration: 8000, icon: '📅', tone, href: '/messages' });
  });

  // Patient : facture réglée par Clara (elle est dans « Mes factures », et envoyée par email si le serveur est configuré)
  useSocketEvent<{ id: string; number: string }>('invoice_paid', ({ id, number }) => {
    notify(`Votre facture ${number} est disponible dans « Mes factures ».`, { id: `invoice-${id}`, duration: 8000, icon: '🧾', href: '/invoices' });
  });

  // Patient : avis de Clara sur un repas (calendrier de l'Historique)
  useSocketEvent<{ date: string; mealType: MealType; comment: { id: string; emoji: string | null } | null }>('meal_comment_updated', ({ date, mealType, comment }) => {
    if (!comment) return;
    const day = new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    notify(`Clara a donné son avis sur votre ${MEAL_LABELS[mealType].toLowerCase()} du ${day}.`, { id: `meal-comment-${comment.id}`, duration: 8000, icon: comment.emoji ?? '💬', href: '/history' });
  });

  // Patient : QCM du dimanche 20 h, retour de Clara sur la semaine, nouveau rapport Renpho
  useSocketEvent<{ id: string }>('questionnaire_ready', ({ id }) => {
    notify('Le QCM est prêt : quelques questions sur votre semaine.', { id: `questionnaire-${id}`, duration: 15000, icon: '📝', href: '/questionnaire' });
  });
  useSocketEvent<{ id: string; feedback: string | null }>('questionnaire_feedback', ({ id, feedback }) => {
    if (!feedback) return;
    notify('Clara a répondu à votre questionnaire de la semaine.', { id: `questionnaire-feedback-${id}`, duration: 8000, icon: '💬', href: '/documents?vue=questions' });
  });
  useSocketEvent<{ id: string }>('renpho_report_added', ({ id }) => {
    notify('Nouveau rapport de pesée Renpho disponible.', { id: `renpho-${id}`, duration: 8000, icon: '⚖️', href: '/documents' });
  });

  // Fin de prise en charge décidée par Clara : l'onglet Discussions disparaît, le post-it aussi
  useSocketEvent<{ user: User }>('patient_archived', ({ user: fresh }) => {
    updateSessionUser(fresh);
    setUnread(0);
    toast('Votre suivi diététique est terminé. Vous gardez votre journal, votre historique et vos recettes.', { icon: '🌿', duration: 10000 });
    if (pathname.startsWith('/messages')) router.replace('/journal');
  });

  // Bandeau attaché en haut de l'écran : sa hauteur (--header-h) sert aux barres collantes placées dessous
  // (ex. jour collant du planning, menus sur téléphone). Elle change avec la largeur (navigation sur deux lignes).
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
  // Clara : Tableau de bord, Patients, menu déroulant « Cabinet » (Mes recettes et aliments, Facturation, Chiffre d'affaires), Discussions.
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
    { href: '/recipes', label: 'Mes recettes et aliments', description: 'Vos recettes à partager, vos aliments pour les patients', Icon: ChefHat },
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
    { href: '/documents', label: 'Mes PDF', description: 'Rapports Renpho, questionnaires, documents', Icon: FileText },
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
        <Link href={home} className="hidden sm:inline-flex items-center gap-2 font-bold text-lg text-emerald-400">
          <Logo size={28} />
          Napkin
        </Link>
        {loggedIn && (
          <nav className="flex items-center gap-0.5 sm:gap-1" aria-label="Navigation principale">
            {links.map(navLink)}
            {user.role === 'PATIENT' ? <NavMenu label="Mon suivi" items={patientMenu} /> : <NavMenu label="Cabinet" items={dietitianMenu} />}
            {trailing.map(navLink)}
          </nav>
        )}
      </div>

      <div className="flex items-center shrink-0">
        <AccountMenu
          user={user}
          subtitle={user.role === 'DIETITIAN' ? 'Diététicienne' : archived ? 'Suivi terminé' : 'Patient'}
          onChangePhoto={user.role === 'PATIENT' ? () => fileInput.current?.click() : undefined}
          onLogout={logout}
        />
        {user.role === 'PATIENT' && (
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
        )}
      </div>
    </header>
  );
}
