'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Users, UserCheck, Loader2, LogOut, Activity } from 'lucide-react';
import { io } from 'socket.io-client';
import toast from 'react-hot-toast';

export default function DietDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [pendingPatients, setPendingPatients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [validatingId, setValidatingId] = useState<string | null>(null);
  const [naps, setNaps] = useState<Record<string, string>>({});

  useEffect(() => {
    // Vérifier la session
    const stored = localStorage.getItem('currentUser');
    if (!stored) {
      router.push('/login');
      return;
    }
    const parsed = JSON.parse(stored);
    if (parsed.role !== 'DIETITIAN') {
      router.push('/');
      return;
    }
    setUser(parsed);
    fetchPending();

    // Setup Websocket
    const socket = io('http://localhost:4000');
    socket.on('new_patient', (newPatient) => {
      toast.success(`Nouveau patient inscrit: ${newPatient.firstName} ${newPatient.lastName}`, {
        duration: 5000,
        icon: '🔔'
      });
      fetchPending(); // Refresh la liste
    });

    return () => {
      socket.disconnect();
    };
  }, [router]);

  const fetchPending = async () => {
    try {
      const res = await fetch('http://localhost:4000/api/users/pending');
      const data = await res.json();
      if (res.ok) {
        setPendingPatients(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleValidate = async (patientId: string) => {
    const nap = naps[patientId];
    if (!nap) return alert('Veuillez entrer une valeur de NAP (ex: 1.4)');

    setValidatingId(patientId);
    try {
      const res = await fetch(`http://localhost:4000/api/users/${patientId}/validate-nap`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nap: parseFloat(nap) })
      });
      if (res.ok) {
        // Retirer de la liste
        setPendingPatients(prev => prev.filter(p => p.id !== patientId));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setValidatingId(null);
    }
  };

  const logout = () => {
    localStorage.removeItem('currentUser');
    router.push('/login');
  };

  if (!user) return null;

  return (
    <div className="max-w-4xl mx-auto space-y-6 p-6">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
          <Activity className="w-6 h-6 text-emerald-400" />
          Espace Diététicienne
        </h1>
        <div className="flex gap-3">
          <Link href="/recipes/create" className="text-sm font-medium bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 px-4 py-2 rounded-lg border border-emerald-500/20">
            + Créer une recette
          </Link>
          <button onClick={logout} className="text-sm font-medium bg-slate-800 text-slate-300 hover:bg-slate-700 px-4 py-2 rounded-lg flex items-center gap-2">
            <LogOut className="w-4 h-4" /> Déconnexion
          </button>
        </div>
      </div>

      <section className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-4">
        <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
          <Users className="w-5 h-5 text-emerald-400" /> 
          Patients en attente de validation (NAP)
        </h2>

        {loading ? (
          <div className="flex justify-center p-8"><Loader2 className="w-6 h-6 animate-spin text-emerald-400" /></div>
        ) : pendingPatients.length === 0 ? (
          <p className="text-slate-500 text-center py-8">Aucun patient en attente.</p>
        ) : (
          <div className="space-y-4">
            {pendingPatients.map(patient => (
              <div key={patient.id} className="bg-slate-950 p-4 rounded-lg border border-slate-800 flex flex-col md:flex-row justify-between items-center gap-4">
                <div className="flex-1">
                  <h3 className="font-bold text-slate-100 text-lg">{patient.firstName} {patient.lastName}</h3>
                  <div className="text-sm text-slate-400 flex flex-wrap gap-x-4 gap-y-1 mt-1">
                    <span>{patient.age} ans</span>
                    <span>{patient.weight} kg</span>
                    <span>{patient.height} m</span>
                    <span>{patient.sex === 'MALE' ? 'Homme' : 'Femme'}</span>
                    <span className="text-emerald-400 font-medium">MB: {Math.round(patient.baseMetabolism)} kcal</span>
                    <span className="text-blue-400 font-medium">Objectif: {patient.goal === 'WEIGHT_LOSS' ? 'Perte' : 'Prise'}</span>
                  </div>
                </div>
                
                <div className="flex items-center gap-2">
                  <div>
                    <label className="text-xs text-slate-500 block mb-1">Attribuer un NAP</label>
                    <input 
                      type="number" 
                      step="0.1" 
                      placeholder="ex: 1.4"
                      value={naps[patient.id] || ''}
                      onChange={(e) => setNaps({...naps, [patient.id]: e.target.value})}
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
  );
}
