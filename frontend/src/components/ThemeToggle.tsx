'use client';

import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

// Interrupteur thème sombre / clair du bandeau. Le sombre est le thème par défaut ;
// le clair est posé par l'attribut data-theme="light" sur <html> (variables de theme.css),
// avant l'affichage par THEME_SCRIPT (layout), puis gardé en localStorage.
const KEY = 'nutriapp_theme';

export const THEME_SCRIPT = `try{if(localStorage.getItem('${KEY}')==='light')document.documentElement.dataset.theme='light'}catch(e){}`;

export default function ThemeToggle() {
  const [light, setLight] = useState(false);

  useEffect(() => {
    setLight(document.documentElement.dataset.theme === 'light');
  }, []);

  const toggle = () => {
    const next = !light;
    setLight(next);
    if (next) document.documentElement.dataset.theme = 'light';
    else delete document.documentElement.dataset.theme;
    try {
      localStorage.setItem(KEY, next ? 'light' : 'dark');
    } catch {}
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={light}
      aria-label="Thème clair"
      title={light ? 'Passer au thème sombre' : 'Passer au thème clair'}
      onClick={toggle}
      data-theme-toggle
      className="relative w-14 h-7 shrink-0 rounded-full bg-slate-800 border border-slate-700 transition-colors"
    >
      <Sun className="absolute left-1.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 opacity-60" />
      <Moon className="absolute right-1.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 opacity-60" />
      {/* Pastille glissante : à gauche (soleil) en clair, à droite (lune) en sombre */}
      <span
        data-knob
        className={`absolute top-0.5 left-0.5 w-[22px] h-[22px] rounded-full bg-slate-100 text-slate-900 flex items-center justify-center shadow transition-transform duration-200 ${
          light ? '' : 'translate-x-7'
        }`}
      >
        {light ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
      </span>
    </button>
  );
}
