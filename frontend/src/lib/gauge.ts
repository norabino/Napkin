import { useEffect, useRef, useState, type CSSProperties } from 'react';

// Couleur de remplissage d'une bulle (variable du thème, cf. `.gauge-full` dans globals.css)
export const gaugeStyle = (color: string) => ({ '--gauge': `var(--${color})` }) as CSSProperties;

// Bulle d'une jauge : `pop` vaut true le temps de l'animation quand la jauge vient de se remplir
// (pas au premier affichage d'une jauge déjà pleine).
export function useGaugePop(full: boolean) {
  const prev = useRef(full);
  const [pop, setPop] = useState(false);
  useEffect(() => {
    if (full && !prev.current) setPop(true);
    if (!full) setPop(false);
    prev.current = full;
  }, [full]);
  return { pop, onAnimationEnd: () => setPop(false) };
}
