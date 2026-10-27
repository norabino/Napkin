'use client';

import { useEffect, useState } from 'react';

// Comparaison des deux palettes du thème Alpage (branche de design, à retirer une fois le choix fait).
// La palette est posée sur <html data-palette> avant l'affichage par PALETTE_SCRIPT (layout), puis gardée en localStorage.
const KEY = 'nutriapp_palette';
const PALETTES = [
  { id: 'optimise', label: 'Optimisé' },
  { id: 'glacier', label: 'Glacier en accent' },
] as const;
type PaletteId = (typeof PALETTES)[number]['id'];

export const PALETTE_SCRIPT = `try{var p=localStorage.getItem('${KEY}');if(p==='glacier')document.documentElement.dataset.palette=p}catch(e){}`;

export default function PaletteSwitch() {
  const [palette, setPalette] = useState<PaletteId>('optimise');

  useEffect(() => {
    if (document.documentElement.dataset.palette === 'glacier') setPalette('glacier');
  }, []);

  const choose = (id: PaletteId) => {
    setPalette(id);
    if (id === 'glacier') document.documentElement.dataset.palette = id;
    else delete document.documentElement.dataset.palette;
    try {
      localStorage.setItem(KEY, id);
    } catch {}
  };

  return (
    <div
      role="radiogroup"
      aria-label="Palette du thème"
      className="fixed bottom-3 left-3 z-50 flex gap-1 rounded-full bg-slate-900 border border-slate-700 p-1 text-xs shadow-lg"
    >
      {PALETTES.map((p) => (
        <button
          key={p.id}
          role="radio"
          aria-checked={palette === p.id}
          onClick={() => choose(p.id)}
          className={`rounded-full px-3 py-1.5 font-semibold ${palette === p.id ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-slate-100'}`}
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}
