'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ArrowLeft, UserPlus, Loader2, CheckCircle2, Clock } from 'lucide-react';
import { io } from 'socket.io-client';
import toast from 'react-hot-toast';

export default function RegisterPage() {
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    firstName: '',
    lastName: '',
    age: '',
    weight: '',
    height: '',
    sex: 'MALE',
    goal: 'WEIGHT_LOSS'
  });
  const [isLoading, setIsLoading] = useState(false);
  const [successData, setSuccessData] = useState<any>(null);
  const [validated, setValidated] = useState(false);
  const [aet, setAet] = useState<number | null>(null);
  const [error, setError] = useState('');

  // Ecouter la validation par la diététicienne
  useEffect(() => {
    if (!successData) return;

    const socket = io('http://localhost:4000');
    socket.on('patient_validated', (data) => {
      if (data.patientId === successData.id) {
        setValidated(true);
        setAet(data.AET);
        toast.success('Votre compte a été validé par la diététicienne !', {
          duration: 6000,
          icon: '🎉'
        });
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [successData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');
    
    try {
      const res = await fetch('http://localhost:4000/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      
      const data = await res.json();
      
      if (!res.ok) throw new Error(data.error || 'Erreur lors de l\'inscription');
      
      setSuccessData(data.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  return (
    <div className="max-w-xl mx-auto space-y-6 p-6">
      <div className="flex items-center gap-4 mb-8">
        <Link href="/" className="text-slate-400 hover:text-emerald-400 transition-colors p-2 bg-slate-900 rounded-lg">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
          <UserPlus className="w-6 h-6 text-emerald-400" />
          Création de compte
        </h1>
      </div>

      {successData ? (
        <div className="space-y-4">
          <div className="bg-emerald-500/10 border border-emerald-500/20 p-6 rounded-xl text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
            <h2 className="text-xl font-bold text-emerald-400">Compte créé !</h2>
            <div className="text-slate-300 text-sm space-y-2 bg-slate-950 p-4 rounded-lg text-left">
              <p><strong>Nom :</strong> {successData.firstName} {successData.lastName}</p>
              <p><strong>Email :</strong> {successData.email}</p>
              <p><strong>Métabolisme de Base (MB) :</strong> {Math.round(successData.baseMetabolism)} kcal</p>
            </div>
          </div>

          {validated ? (
            <div className="bg-emerald-500/10 border border-emerald-500/20 p-6 rounded-xl text-center space-y-3">
              <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
              <h3 className="text-lg font-bold text-emerald-400">Compte validé par la diététicienne !</h3>
              <p className="text-slate-300 text-sm">Votre Apport Énergétique Total (AET) : <strong className="text-emerald-400 text-lg">{aet} kcal/jour</strong></p>
              <Link href="/login" className="inline-block mt-4 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold py-2.5 px-6 rounded-lg transition-colors">
                Se connecter
              </Link>
            </div>
          ) : (
            <div className="bg-amber-500/10 border border-amber-500/20 p-5 rounded-xl flex items-center gap-4">
              <Clock className="w-8 h-8 text-amber-400 animate-pulse flex-shrink-0" />
              <div>
                <h3 className="font-semibold text-amber-400">En attente de validation</h3>
                <p className="text-sm text-slate-400 mt-1">Votre diététicienne doit vous attribuer un NAP (Niveau d'Activité Physique) pour activer votre compte. Restez sur cette page, vous serez notifié automatiquement.</p>
              </div>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-4">
          {error && <div className="bg-rose-500/10 text-rose-400 p-3 rounded-lg text-sm">{error}</div>}
          
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium text-slate-400 block mb-1">Prénom</label>
              <input name="firstName" required onChange={handleChange} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-400 block mb-1">Nom</label>
              <input name="lastName" required onChange={handleChange} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100" />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-slate-400 block mb-1">Email</label>
            <input type="email" name="email" required onChange={handleChange} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100" />
          </div>

          <div>
            <label className="text-xs font-medium text-slate-400 block mb-1">Mot de passe</label>
            <input type="password" name="password" required onChange={handleChange} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100" />
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="text-xs font-medium text-slate-400 block mb-1">Sexe</label>
              <select name="sex" onChange={handleChange} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100">
                <option value="MALE">Homme</option>
                <option value="FEMALE">Femme</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-400 block mb-1">Âge</label>
              <input type="number" name="age" required onChange={handleChange} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-400 block mb-1">Poids (kg)</label>
              <input type="number" step="0.1" name="weight" required onChange={handleChange} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-400 block mb-1">Taille (m/cm)</label>
              <input type="number" step="0.01" name="height" required onChange={handleChange} placeholder="ex: 1.75" className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100" />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-slate-400 block mb-1">Objectif</label>
            <select name="goal" onChange={handleChange} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100">
              <option value="WEIGHT_LOSS">Perte de poids</option>
              <option value="MUSCLE_GAIN">Prise de masse</option>
            </select>
          </div>

          <button 
            type="submit"
            disabled={isLoading}
            className="w-full mt-4 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold py-3 rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <UserPlus className="w-5 h-5" />}
            Créer le compte
          </button>
        </form>
      )}
    </div>
  );
}
