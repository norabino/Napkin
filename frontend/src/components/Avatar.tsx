'use client';

import { useAuthImage } from '@/lib/authImage';

type AvatarUser = { id: string; firstName: string; lastName: string; avatarUpdatedAt?: string | null };

const SIZES = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
  xl: 'w-20 h-20 text-2xl',
};

export default function Avatar({ user, size = 'md', className = '' }: { user: AvatarUser; size?: keyof typeof SIZES; className?: string }) {
  const src = useAuthImage(`/api/users/${user.id}/avatar`, user.avatarUpdatedAt);

  const initials = `${user.firstName?.charAt(0) || ''}${user.lastName?.charAt(0) || ''}`.toUpperCase();
  const base = `${SIZES[size]} rounded-full border-2 border-emerald-500 flex-shrink-0 ${className}`;

  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={`${user.firstName} ${user.lastName}`} className={`${base} object-cover`} />;
  }
  return <div className={`${base} bg-emerald-500/20 flex items-center justify-center text-emerald-400 font-bold`}>{initials}</div>;
}
