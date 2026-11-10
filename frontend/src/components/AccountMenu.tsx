'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Camera, ChevronDown, LogOut, Settings } from 'lucide-react';
import type { User } from '@/lib/types';
import Avatar from './Avatar';

// Menu du compte (en haut à droite) : Paramètres (email, thème, suppression du compte),
// changement de photo (patient), déconnexion. Clavier : ↓/↑, Échap ; clic à l'extérieur : fermeture.
export default function AccountMenu({
  user,
  subtitle,
  onChangePhoto,
  onLogout,
}: {
  user: User;
  subtitle: string;
  onChangePhoto?: () => void;
  onLogout: () => void;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const items = useRef<(HTMLElement | null)[]>([]);
  const menuId = useId();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  const list = () => items.current.filter((el): el is HTMLElement => el !== null);
  const focusItem = (i: number) => {
    const els = list();
    els[(i + els.length) % els.length]?.focus();
  };
  const onButtonKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    setOpen(true);
    requestAnimationFrame(() => focusItem(e.key === 'ArrowDown' ? 0 : -1));
  };
  const onMenuKey = (e: React.KeyboardEvent) => {
    const index = list().findIndex((el) => el === document.activeElement);
    if (e.key === 'ArrowDown') focusItem(index + 1);
    else if (e.key === 'ArrowUp') focusItem(index - 1);
    else if (e.key === 'Escape') {
      setOpen(false);
      button.current?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
      return;
    } else return;
    e.preventDefault();
  };

  const itemClass =
    'w-full flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm text-slate-200 outline-none transition-colors hover:bg-slate-800 focus-visible:bg-slate-800';
  const ref = (i: number) => (el: HTMLElement | null) => {
    items.current[i] = el;
  };

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label="Mon compte"
        onClick={() => setOpen((o) => !o)}
        onKeyDown={onButtonKey}
        className={`flex items-center gap-2 sm:gap-3 rounded-lg p-1 sm:pl-2 transition-colors ${open ? 'bg-slate-800' : 'hover:bg-slate-800/60'}`}
      >
        <span className="text-right hidden lg:block">
          <span className="block text-sm font-bold text-slate-100">
            {user.firstName} {user.lastName}
          </span>
          <span className="block text-xs text-slate-400">{subtitle}</span>
        </span>
        <Avatar user={user} />
        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="Mon compte"
          onKeyDown={onMenuKey}
          className="absolute right-0 top-full mt-2 z-50 w-64 max-sm:fixed max-sm:inset-x-3 max-sm:top-[calc(var(--header-h,4rem)+0.25rem)] max-sm:mt-0 max-sm:w-auto origin-top-right rounded-xl border border-slate-800 bg-slate-900 p-1.5 shadow-lg motion-safe:animate-[menu-in_120ms_ease-out]"
        >
          <div className="px-2.5 py-2 border-b border-slate-800 mb-1">
            <p className="text-sm font-semibold text-slate-100 truncate">
              {user.firstName} {user.lastName}
            </p>
            <p className="text-xs text-slate-500 truncate">{user.email}</p>
          </div>
          <Link ref={ref(0)} href="/settings" role="menuitem" className={itemClass} onClick={() => setOpen(false)}>
            <Settings className="w-4 h-4 text-slate-400" /> Paramètres
          </Link>
          {onChangePhoto && (
            <button
              ref={ref(1)}
              type="button"
              role="menuitem"
              className={itemClass}
              onClick={() => {
                setOpen(false);
                onChangePhoto();
              }}
            >
              <Camera className="w-4 h-4 text-slate-400" /> Changer ma photo
            </button>
          )}
          <button
            ref={ref(2)}
            type="button"
            role="menuitem"
            className={`${itemClass} hover:text-rose-400 focus-visible:text-rose-400`}
            onClick={() => {
              setOpen(false);
              onLogout();
            }}
          >
            <LogOut className="w-4 h-4" /> Déconnexion
          </button>
        </div>
      )}
    </div>
  );
}
