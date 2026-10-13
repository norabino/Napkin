'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

export default function Header() {
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    const stored = localStorage.getItem('currentUser');
    if (stored) {
      setUser(JSON.parse(stored));
    }
  }, []);

  if (!user) return null;

  const initials = `${user.firstName?.charAt(0) || ''}${user.lastName?.charAt(0) || ''}`.toUpperCase();

  return (
    <header className="bg-slate-900 border-b border-slate-800 px-6 py-4 flex justify-between items-center mb-6">
      <Link href={user.role === 'DIETITIAN' ? '/diet-dashboard' : '/'} className="font-bold text-lg text-emerald-400">
        NutriApp
      </Link>
      
      <div className="flex items-center gap-3">
        <div className="text-right hidden sm:block">
          <p className="text-sm font-bold text-slate-100">{user.firstName} {user.lastName}</p>
          <p className="text-xs text-slate-400">{user.role === 'DIETITIAN' ? 'Diététicienne' : 'Patient'}</p>
        </div>
        <div className="w-10 h-10 rounded-full bg-emerald-500/20 border-2 border-emerald-500 flex items-center justify-center text-emerald-400 font-bold">
          {initials}
        </div>
      </div>
    </header>
  );
}
