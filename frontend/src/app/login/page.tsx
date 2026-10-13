'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, LogIn, Loader2 } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');
    
    try {
      const res = await fetch('http://localhost:4000/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur de connexion');
      
      // Sauvegarder dans le localStorage (Mock de session)
      localStorage.setItem('currentUser', JSON.stringify(data.user));
      
      // Redirection selon le rôle
      if (data.user.role === 'DIETITIAN') {
        router.push('/diet-dashboard');
      } else {
        router.push('/');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto space-y-6 p-6 mt-12">
      <div className="flex items-center gap-4 mb-8">
        <Link href="/" className="text-slate-400 hover:text-emerald-400 transition-colors p-2 bg-slate-900 rounded-lg">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
          <LogIn className="w-6 h-6 text-emerald-400" />
          Connexion
        </h1>
      </div>

      <form onSubmit={handleSubmit} className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-4">
        {error && <div className="bg-rose-500/10 text-rose-400 p-3 rounded-lg text-sm font-medium">{error}</div>}
        
        <div>
          <label className="text-xs font-medium text-slate-400 block mb-1">Email</label>
          <input 
            type="email" 
            required 
            value={formData.email}
            onChange={(e) => setFormData({...formData, email: e.target.value})} 
            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100" 
          />
        </div>

        <div>
          <label className="text-xs font-medium text-slate-400 block mb-1">Mot de passe</label>
          <input 
            type="password" 
            required 
            value={formData.password}
            onChange={(e) => setFormData({...formData, password: e.target.value})} 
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
        Diététicienne de test : <br />
        <span className="text-slate-300">admin@diet.com / password123</span>
      </p>
    </div>
  );
}
