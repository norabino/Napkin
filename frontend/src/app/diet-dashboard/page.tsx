'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Users, UserCheck, Loader2, Activity, Bell, Check, CalendarClock } from 'lucide-react';
import toast from 'react-hot-toast';
import { apiFetch } from '@/lib/api';
import { useSession } from '@/lib/session';
import { connectSocket } from '@/lib/socket';
import Avatar from '@/components/Avatar';
import SwipeToDismiss from '@/components/SwipeToDismiss';
import { RecipeFeedbackInbox } from '@/components/RecipeFeedback';
import DayAgenda from '@/components/DayAgenda';
import { useSocketEvent } from '@/lib/socket';
import { formatAppointmentDate, type Appointment, type Notification, type User } from '@/lib/types';
import { Bone, DashboardSkeleton, SkeletonBlock, SkeletonRows } from '@/components/Skeleton';

export default function DietDashboard() {
  const router = useRouter();
  const { session, ready } = useSession();
  const [pendingPatients, setPendingPatients] = useState<User[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [notificationsLoaded, setNotificationsLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [validatingId, setValidatingId] = useState<string | null>(null);
  const [naps, setNaps] = useState<Record<string, string>>({});

  const isDietitian = session?.user.role === 'DIETITIAN';
  const token = session?.token;

  // Accès réservé aux diététiciennes
  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace('/login');
    else if (session.user.role !== 'DIETITIAN') router.replace('/journal');
  }, [ready, session, router]);

  const fetchPending = useCallback(async () => {
    try {
      setPendingPatients(await apiFetch<User[]>('/api/users/pending'));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchNotifications = useCallback(async () => {
    try {
      setNotifications(await apiFetch<Notification[]>('/api/notifications?unread=true'));
    } catch (err) {
      console.error(err);
    } finally {
      setNotificationsLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!isDietitian || !token) return;
    fetchPending();
    fetchNotifications();

    const socket = connectSocket(token);
    socket.on('new_patient', ({ patient }: { patient: User }) => {
      toast.success(`Nouveau patient inscrit : ${patient.firstName} ${patient.lastName}`, { duration: 5000, icon: '🔔' });
      fetchPending();
      fetchNotifications();
    });
    socket.on('notifications_changed', fetchNotifications);

    return () => {
      socket.disconnect();
    };
  }, [isDietitian, token, fetchPending, fetchNotifications]);

  const handleValidate = async (patientId: string) => {
    const nap = parseFloat((naps[patientId] || '').replace(',', '.'));
    if (isNaN(nap) || nap < 1 || nap > 3) {
      toast.error('Le NAP doit être compris entre 1,0 et 3,0 (ex : 1,4).');
      return;
    }

    setValidatingId(patientId);
    try {
      const data = await apiFetch<{ targets: { targetCalories: number; targetProteins: number; targetCarbs: number; targetFats: number } }>(
        `/api/users/${patientId}/validate-nap`,
        { method: 'POST', body: { nap } }
      );
      const t = data.targets;
      toast.success(`Compte validé : ${t.targetCalories} kcal · P ${t.targetProteins} g · G ${t.targetCarbs} g · L ${t.targetFats} g`, {
        duration: 6000,
      });
      setPendingPatients((prev) => prev.filter((p) => p.id !== patientId));
      fetchNotifications();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setValidatingId(null);
    }
  };

  const markRead = async (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    try {
      await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    } catch (err) {
      console.error(err);
      fetchNotifications();
    }
  };

  const markAllRead = async () => {
    setNotifications([]);
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
    } catch (err) {
      console.error(err);
      fetchNotifications();
    }
  };

  if (!isDietitian) return <DashboardSkeleton />;

  return (
    <div className="w-full px-4 md:px-8 py-6 space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3 mb-8">
        <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
          <Activity className="w-6 h-6 text-emerald-400" />
          Espace Diététicienne
        </h1>
      </div>

      {/* Grand écran : notifications et patients en attente à gauche ; agenda du jour, avis sur les recettes et emploi du temps à droite */}
      <div className="grid gap-6 xl:grid-cols-2 items-start">
        <div className="space-y-6 min-w-0">
          {/* Notifications non lues */}
          <section className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
                <Bell className="w-5 h-5 text-emerald-400" />
                Notifications
                {notifications.length > 0 && (
                  <span className="text-xs bg-emerald-500 text-slate-950 font-bold rounded-full px-2 py-0.5">{notifications.length}</span>
                )}
              </h2>
              {notifications.length > 0 && (
                <button onClick={markAllRead} className="text-xs text-slate-400 hover:text-emerald-400">
                  Tout marquer comme lu
                </button>
              )}
            </div>

            {!notificationsLoaded ? (
              <SkeletonBlock>
                <SkeletonRows rows={3} action={false} />
              </SkeletonBlock>
            ) : notifications.length === 0 ? (
              <p className="text-slate-500 text-sm">Aucune nouvelle notification.</p>
            ) : (
              <ul className="space-y-2">
                {notifications.map((n) => (
                  // Toucher : ouvrir (inscription → patients en attente, sinon la fiche) ; glisser : marquer comme lue
                  <li key={n.id}>
                    <SwipeToDismiss
                      onDismiss={() => markRead(n.id)}
                      onOpen={() => {
                        if (n.type === 'NEW_PATIENT' || !n.patientId) document.getElementById('pending-patients')?.scrollIntoView({ behavior: 'smooth' });
                        else if (n.type === 'QUESTIONNAIRE') router.push(`/patients/${n.patientId}?tab=questions`);
                        else router.push(`/patients/${n.patientId}`);
                      }}
                      label={`${n.message} (toucher pour ouvrir, glisser pour retirer)`}
                      className="bg-slate-950 border border-slate-800 hover:border-slate-700 rounded-lg p-3 flex justify-between items-start gap-3"
                    >
                      <div>
                        <p className="text-sm text-slate-200">{n.message}</p>
                        <p className="text-xs text-slate-500 mt-1">{new Date(n.createdAt).toLocaleString('fr-FR')}</p>
                      </div>
                      <button
                        onClick={() => markRead(n.id)}
                        className="p-1.5 text-slate-500 hover:text-emerald-400 hover:bg-emerald-500/10 rounded-lg"
                        aria-label="Marquer comme lue"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    </SwipeToDismiss>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Patients en attente */}
          <section id="pending-patients" className="scroll-mt-24 bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-4">
            <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
              <Users className="w-5 h-5 text-emerald-400" />
              Patients en attente de validation (NAP)
            </h2>

            {loading ? (
              <SkeletonBlock><SkeletonRows rows={2} avatar /></SkeletonBlock>
            ) : pendingPatients.length === 0 ? (
              <p className="text-slate-500 text-center py-8">Aucun patient en attente.</p>
            ) : (
              <div className="space-y-4">
                {pendingPatients.map((patient) => (
                  <div
                    key={patient.id}
                    className="bg-slate-950 p-4 rounded-lg border border-slate-800 flex flex-col md:flex-row justify-between items-center gap-4"
                  >
                    <Avatar user={patient} size="xl" />
                    <div className="flex-1">
                      <h3 className="font-bold text-slate-100 text-lg">
                        {patient.firstName} {patient.lastName}
                      </h3>
                      <div className="text-sm text-slate-400 flex flex-wrap gap-x-4 gap-y-1 mt-1">
                        <span>{patient.age} ans</span>
                        <span>{patient.weight} kg</span>
                        <span>{patient.height} m</span>
                        <span>{patient.sex === 'MALE' ? 'Homme' : 'Femme'}</span>
                        <span className="text-emerald-400 font-medium">MB: {Math.round(patient.baseMetabolism ?? 0)} kcal</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div>
                        <label className="text-xs text-slate-500 block mb-1">Attribuer un NAP</label>
                        <input
                          type="number"
                          step="0.1"
                          min={1}
                          max={3}
                          placeholder="ex: 1.4"
                          value={naps[patient.id] || ''}
                          onChange={(e) => setNaps({ ...naps, [patient.id]: e.target.value })}
                          className="w-24 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 outline-none"
                        />
                      </div>
                      <button
                        onClick={() => handleValidate(patient.id)}
                        disabled={validatingId === patient.id || !naps[patient.id]}
                        className="mt-5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold py-2 px-4 rounded-lg flex items-center gap-2 disabled:opacity-50 transition-colors"
                      >
                        {validatingId === patient.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
                        Valider
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
        <div className="space-y-6 min-w-0">
          {session && <DayAgenda />}

          {session && <RecipeFeedbackInbox />}

          {session && <Schedule />}
        </div>
      </div>

    </div>
  );
}

// Emploi du temps : rendez-vous à venir après aujourd'hui (la journée est dans l'agenda du jour), en deux périodes
function Schedule() {
  const [appointments, setAppointments] = useState<Appointment[] | null>(null);

  const load = useCallback(() => {
    apiFetch<Appointment[]>('/api/appointments')
      .then(setAppointments)
      .catch(console.error);
  }, []);
  useEffect(load, [load]);
  useSocketEvent('appointment_updated', load);

  const now = new Date();
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  // Fin de semaine : dimanche soir (semaine du lundi au dimanche)
  const endOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (7 - ((now.getDay() + 6) % 7))).getTime();
  const upcoming = (appointments ?? [])
    .filter((a) => a.status === 'CONFIRMED' && new Date(a.date).getTime() > now.getTime())
    .sort((a, b) => a.date.localeCompare(b.date));
  const groups = [
    { title: 'Cette semaine', items: upcoming.filter((a) => new Date(a.date).getTime() >= endOfToday && new Date(a.date).getTime() < endOfWeek) },
    { title: 'À venir', items: upcoming.filter((a) => new Date(a.date).getTime() >= endOfWeek) },
  ];

  return (
    <section className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-4">
      <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
        <CalendarClock className="w-5 h-5 text-emerald-400" /> Emploi du temps
      </h2>
      {!appointments ? (
        <SkeletonBlock className="space-y-4">
          {[2, 1].map((rows, i) => (
            <div key={i} className="space-y-2">
              <Bone className="h-3 w-28" />
              <SkeletonRows rows={rows} avatar action={false} />
            </div>
          ))}
        </SkeletonBlock>
      ) : groups.map((g) => (
        <div key={g.title}>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-1">
            {g.title} <span className="text-slate-600">({g.items.length})</span>
          </h3>
          {g.items.length === 0 ? (
            <p className="text-sm text-slate-500 py-1">Aucun rendez-vous.</p>
          ) : (
            <ul className="divide-y divide-slate-800">
              {g.items.map((a) => {
                return (
                  <li key={a.id}>
                    <Link href={`/patients/${a.patientId}?tab=appointments`} className="flex items-center gap-3 py-2.5 hover:bg-slate-800/40 rounded-lg px-2 -mx-2">
                      <Avatar user={a.patient} size="sm" />
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm text-slate-100 truncate">
                          {a.patient.firstName} {a.patient.lastName}
                        </span>
                        <span className="block text-xs text-slate-400 first-letter:uppercase">
                          {formatAppointmentDate(a.date)}
                          {a.reason && <span className="text-slate-500"> · {a.reason}</span>}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ))}
    </section>
  );
}
