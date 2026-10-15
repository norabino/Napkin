'use client';

import { useEffect, useState } from 'react';
import type { User } from './types';

export interface Session {
  user: User;
  token: string;
}

const STORAGE_KEY = 'nutriapp_session';
const CHANGE_EVENT = 'nutriapp:session-change';

export function getSession(): Session | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.token && parsed?.user ? (parsed as Session) : null;
  } catch {
    return null;
  }
}

export function setSession(session: Session) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    window.localStorage.removeItem('currentUser'); // ancienne clé (avant l'authentification par token)
  } catch {
    // stockage indisponible (navigation privée...) : la session ne survivra pas au rechargement
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function updateSessionUser(user: User) {
  const current = getSession();
  if (current) setSession({ ...current, user });
}

export function clearSession() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem('currentUser');
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

// Session réactive : se met à jour après connexion/déconnexion (même onglet ou autre onglet).
// `ready` passe à true après la lecture du localStorage (évite les redirections au premier rendu).
export function useSession() {
  const [session, setState] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const sync = () => setState(getSession());
    sync();
    setReady(true);
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return { session, ready };
}
