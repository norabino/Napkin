'use client';

import { useEffect, useState } from 'react';
import { apiUrl } from './api';
import { getSession } from './session';

// Les images protégées (avatars, photos de recette) exigent le header Authorization : une balise
// <img src> ne peut pas l'envoyer, on les charge donc en blob. Cache par (chemin, version).
const cache = new Map<string, Promise<string | null>>();

export function loadAuthImage(path: string, version: string): Promise<string | null> {
  const key = `${path}:${version}`;
  let promise = cache.get(key);
  if (!promise) {
    const token = getSession()?.token;
    promise = fetch(apiUrl(path), { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => (blob ? URL.createObjectURL(blob) : null))
      .catch(() => null);
    cache.set(key, promise);
  }
  return promise;
}

// URL locale (blob:) de l'image, ou null tant qu'elle n'est pas chargée / s'il n'y en a pas (version nulle)
export function useAuthImage(path: string, version: string | null | undefined) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    setSrc(null);
    if (!version) return;
    let cancelled = false;
    loadAuthImage(path, version).then((url) => !cancelled && setSrc(url));
    return () => {
      cancelled = true;
    };
  }, [path, version]);
  return src;
}
