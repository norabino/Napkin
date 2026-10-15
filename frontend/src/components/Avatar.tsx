'use client';

import { useEffect, useState } from 'react';
import { apiUrl } from '@/lib/api';
import { getSession } from '@/lib/session';

type AvatarUser = { id: string; firstName: string; lastName: string; avatarUpdatedAt?: string | null };

// La route /api/users/:id/avatar exige le header Authorization : une balise <img src>
// ne peut pas l'envoyer, on charge donc l'image en blob. Cache par (id, date de mise à jour).
const cache = new Map<string, Promise<string | null>>();

function loadAvatar(id: string, version: string): Promise<string | null> {
  const key = `${id}:${version}`;
  let promise = cache.get(key);
  if (!promise) {
    const token = getSession()?.token;
    promise = fetch(apiUrl(`/api/users/${id}/avatar`), { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => (blob ? URL.createObjectURL(blob) : null))
      .catch(() => null);
    cache.set(key, promise);
  }
  return promise;
}

const SIZES = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
  xl: 'w-20 h-20 text-2xl',
};

export default function Avatar({ user, size = 'md', className = '' }: { user: AvatarUser; size?: keyof typeof SIZES; className?: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const version = user.avatarUpdatedAt;

  useEffect(() => {
    setSrc(null);
    if (!version) return;
    let cancelled = false;
    loadAvatar(user.id, version).then((url) => !cancelled && setSrc(url));
    return () => {
      cancelled = true;
    };
  }, [user.id, version]);

  const initials = `${user.firstName?.charAt(0) || ''}${user.lastName?.charAt(0) || ''}`.toUpperCase();
  const base = `${SIZES[size]} rounded-full border-2 border-emerald-500 flex-shrink-0 ${className}`;

  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={`${user.firstName} ${user.lastName}`} className={`${base} object-cover`} />;
  }
  return <div className={`${base} bg-emerald-500/20 flex items-center justify-center text-emerald-400 font-bold`}>{initials}</div>;
}
