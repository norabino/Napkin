import { useEffect, useState } from 'react';

// Même normalisation que le backend (src/search.ts) : minuscules, sans accents, œ → oe, ponctuation → espace.
// Ex. "Œufs brouillés, ciboulette" → " oeufs brouilles ciboulette"
export function normalizeSearch(s: string): string {
  const words = s
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9%]+/)
    .filter(Boolean);
  return words.length ? ' ' + words.join(' ') : '';
}

// Chaque mot de la saisie (déjà normalisée) doit se retrouver dans le nom : « gratin courg » trouve « Gratin de courgettes »
export function matchesSearch(name: string, query: string) {
  if (!query) return true;
  const haystack = normalizeSearch(name);
  return query.trim().split(' ').every((word) => haystack.includes(word));
}

// Valeur recopiée après `delay` ms sans changement (saisie au clavier)
export function useDebounced<T>(value: T, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}
