import { useEffect } from 'react';

// Pose --scrollbar (largeur de la barre de défilement) pour la classe .full-bleed de globals.css :
// bloc élargi à toute la fenêtre depuis un conteneur étroit (calendrier de l'Historique, patient et Clara).
export function useFullBleed(active = true) {
  useEffect(() => {
    if (!active) return;
    const root = document.documentElement;
    const update = () => root.style.setProperty('--scrollbar', `${window.innerWidth - root.clientWidth}px`);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [active]);
}
