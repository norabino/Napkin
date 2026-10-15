'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Users, UserCheck, Loader2, Activity, Bell, Check, ChevronRight, StickyNote, CalendarClock } from 'lucide-react';
import toast from 'react-hot-toast';
import { apiFetch } from '@/lib/api';
import { useSession } from '@/lib/session';
import { connectSocket } from '@/lib/socket';
import Avatar from '@/components/Avatar';
import { useSocketEvent } from '@/lib/socket';
import { bmi, formatAppointmentDate, type Appointment, type Notification, type TagInfo, type User } from '@/lib/types';

export default function DietDashboard() {
  const router = useRouter();
  const { session, ready } = useSession();
  const [pendingPatients, setPendingPatients] = useState<User[]>([]);
  const [patients, setPatients] = useState<User[]>([]);
  const [tagLabels, setTagLabels] = useState<Record<string, string>>({});
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [validatingId, setValidatingId] = useState<string | null>(null);
  const [naps, setNaps] = useState<Record<string, string>>({});

  const isDietitian = session?.user.role === 'DIETITIAN';
  const token = session?.token;

  // Accès réservé aux diététiciennes
  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace('/login');
    else if (session.user.role !== 'DIETITIAN') router.replace('/');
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

  const fetchPatients = useCallback(async () => {
    try {
      setPatients(await apiFetch<User[]>('/api/users/patients'));
    } catch (err) {
      console.error(err);
    }
  }, []);

  const fetchNotifications = useCallback(async () => {
    try {
      setNotifications(await apiFetch<Notification[]>('/api/notifications?unread=true'));
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    if (!isDietitian || !token) return;
    fetchPending();
    fetchPatients();
    fetchNotifications();
    apiFetch<TagInfo[]>('/api/tags')
      .then((catalog) => setTagLabels(Object.fromEntries(catalog.map((t) => [t.key, t.label]))))
      .catch(console.error);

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
  }, [isDietitian, token, fetchPending, fetchPatients, fetchNotifications]);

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
      fetchPatients();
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

  if (!isDietitian) return null;

  return (
    <div className="max-w-4xl mx-auto space-y-6 p-6">
      <div className="flex flex-wrap justify-between items-center gap-3 mb-8">
        <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
          <Activity className="w-6 h-6 text-emerald-400" />
          Espace Diététicienne
        </h1>
        <Link
          href="/recipes/create"
          className="text-sm font-medium bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 px-4 py-2 rounded-lg border border-emerald-500/20"
        >
          + Créer une recette
        </Link>
      </div>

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

        {notifications.length === 0 ? (
          <p className="text-slate-500 text-sm">Aucune nouvelle notification.</p>
        ) : (
          <ul className="space-y-2">
            {notifications.map((n) => (
              <li key={n.id} className="bg-slate-950 border border-slate-800 rounded-lg p-3 flex justify-between items-start gap-3">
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
              </li>
            ))}
          </ul>
        )}
      </section>

      {session && <UpcomingAppointments meId={session.user.id} />}

      {/* Patients en attente */}
      <section className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-4">
        <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
          <Users className="w-5 h-5 text-emerald-400" />
          Patients en attente de validation (NAP)
        </h2>

        {loading ? (
          <div className="flex justify-center p-8">
            <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
          </div>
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

      {/* Patients suivis : accès à la fiche de chacun */}
      <section className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-4">
        <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
          <Users className="w-5 h-5 text-emerald-400" />
          Patients suivis
        </h2>

        {patients.length === 0 ? (
          <p className="text-slate-500 text-sm">Aucun patient validé pour le moment.</p>
        ) : (
          <ul className="space-y-2">
            {patients.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/patients/${p.id}`}
                  className="bg-slate-950 p-4 rounded-lg border border-slate-800 hover:border-emerald-500/50 flex items-center gap-4 transition-colors"
                >
                  <Avatar user={p} size="lg" />
                  <div className="flex-1">
                    <h3 className="font-bold text-slate-100 flex items-center gap-2">
                      {p.firstName} {p.lastName}
                      {p.pinnedReminder && <StickyNote className="w-3.5 h-3.5 text-amber-300" aria-label="Post-it actif" />}
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      {p.weight} kg · IMC {bmi(p.weight, p.height).toFixed(1)} · NAP {p.nap ? p.nap.toFixed(2) : '—'} · {p.targetCalories} kcal
                    </p>
                    {p.tags.length > 0 && (
                      <p className="flex flex-wrap gap-1 mt-1.5">
                        {p.tags.map((t) => (
                          <span key={t} className="text-[11px] px-1.5 py-0.5 rounded-full bg-sky-500/10 text-sky-300 border border-sky-500/30">
                            {tagLabels[t] ?? t}
                          </span>
                        ))}
                      </p>
                    )}
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-500" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

// Rendez-vous à venir de tous les patients : propositions en attente puis confirmés
function UpcomingAppointments({ meId }: { meId: string }) {
  const [appointments, setAppointments] = useState<Appointment[]>([]);

  const load = useCallback(() => {
    apiFetch<Appointment[]>('/api/appointments')
      .then(setAppointments)
      .catch(console.error);
  }, []);
  useEffect(load, [load]);
  useSocketEvent('appointment_updated', load);

  const upcoming = appointments.filter((a) => (a.status === 'PROPOSED' || a.status === 'CONFIRMED') && new Date(a.date).getTime() > Date.now());
  const status = (a: Appointment) =>
    a.status === 'CONFIRMED'
      ? { text: 'Confirmé', className: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10' }
      : a.proposedById === meId
        ? { text: 'En attente du patient', className: 'text-slate-300 border-slate-600 bg-slate-800' }
        : { text: 'À vous de répondre', className: 'text-amber-300 border-amber-500/30 bg-amber-500/10' };

  return (
    <section className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-4">
      <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
        <CalendarClock className="w-5 h-5 text-emerald-400" /> Rendez-vous à venir
      </h2>
      {upcoming.length === 0 ? (
        <p className="text-sm text-slate-500">Aucun rendez-vous prévu.</p>
      ) : (
        <ul className="divide-y divide-slate-800">
          {upcoming.map((a) => {
            const s = status(a);
            return (
              <li key={a.id}>
                <Link href={`/messages?with=${a.patientId}`} className="flex items-center gap-3 py-2.5 hover:bg-slate-800/40 rounded-lg px-2 -mx-2">
                  <Avatar user={a.patient} size="sm" />
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm text-slate-100 truncate">
                      {a.patient.firstName} {a.patient.lastName}
                    </span>
                    <span className="block text-xs text-slate-400 first-letter:uppercase">{formatAppointmentDate(a.date)}</span>
                  </span>
                  <span className={`text-[11px] px-2 py-0.5 rounded-full border whitespace-nowrap ${s.className}`}>{s.text}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
