// Couleurs du thème choisies par l'utilisateur (Paramètres → Thème), enregistrées sur son compte.
// Quatre couleurs de base ; les nuances utilisées par Tailwind (variables CSS de theme.css) en sont dérivées.
// null = thème par défaut (variables de theme.css telles quelles).

export interface ThemeColors {
  accent: string; // vert « feuille » : boutons, liens, onglet actif (rampe emerald)
  background: string; // fond de page et feuilles (slate-950 → 700, papier nuit)
  band: string; // bandeau d'en-tête (papier déchiré)
  highlight: string; // papier crème : onglet actif du bandeau, titres surlignés
}

export const THEME_LABELS: Record<keyof ThemeColors, { label: string; hint: string }> = {
  accent: { label: 'Couleur principale', hint: 'Boutons, liens, éléments actifs' },
  background: { label: 'Fond', hint: 'Fond de page et encarts' },
  band: { label: 'Bandeau', hint: 'Barre de navigation en haut' },
  highlight: { label: 'Surlignage', hint: 'Onglet actif, titres mis en avant' },
};

export const DEFAULT_THEME: ThemeColors = { accent: '#6cb878', background: '#1b2034', band: '#2a5a38', highlight: '#ffffff' };

export const THEME_PRESETS: { name: string; colors: ThemeColors }[] = [
  { name: 'Papier (par défaut)', colors: DEFAULT_THEME },
  { name: 'Océan', colors: { accent: '#4fb3bf', background: '#14213d', band: '#1d4e89', highlight: '#ffd166' } },
  { name: 'Framboise', colors: { accent: '#e07a9b', background: '#2a1b2e', band: '#7a2848', highlight: '#ffc2d1' } },
  { name: 'Forêt', colors: { accent: '#9bc53d', background: '#1a2421', band: '#3a5a40', highlight: '#e9c46a' } },
  { name: 'Ardoise', colors: { accent: '#f4a261', background: '#22272e', band: '#3d4451', highlight: '#f6bd60' } },
];

type Rgb = [number, number, number];
const TEXT: Rgb = [244, 238, 228]; // --slate-100 (texte principal du thème sombre)

export const hexToRgb = (hex: string): Rgb => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const mix = (c: Rgb, target: Rgb, t: number): Rgb => c.map((v, i) => Math.round(v + (target[i]! - v) * t)) as Rgb;
const css = (c: Rgb) => c.join(' ');
const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

// Variables CSS (« R G B ») dérivées des quatre couleurs
export function themeVars(colors: ThemeColors): Record<string, string> {
  const accent = hexToRgb(colors.accent);
  const bg = hexToRgb(colors.background);
  const vars: Record<string, string> = {
    '--paper-night': css(bg),
    '--paper-band': css(hexToRgb(colors.band)),
    '--paper-cream': css(hexToRgb(colors.highlight)),
    '--slate-950': css(bg),
    '--slate-900': css(mix(bg, WHITE, 0.07)),
    '--slate-800': css(mix(bg, WHITE, 0.14)),
    '--slate-700': css(mix(bg, WHITE, 0.25)),
  };
  // emerald-100 reste crème (texte posé sur l'accent)
  const ramp: [string, Rgb, number][] = [
    ['50', WHITE, 0.85],
    ['200', WHITE, 0.6],
    ['300', WHITE, 0.45],
    ['400', WHITE, 0.25],
    ['500', WHITE, 0],
    ['600', BLACK, 0.2],
    ['700', BLACK, 0.35],
    ['800', BLACK, 0.5],
    ['900', BLACK, 0.65],
    ['950', BLACK, 0.8],
  ];
  for (const [k, target, t] of ramp) vars[`--emerald-${k}`] = css(mix(accent, target, t));
  return vars;
}

// Contraste WCAG entre deux couleurs
const luminance = (c: Rgb) => {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string | Rgb, b: string | Rgb) => {
  const [la, lb] = [typeof a === 'string' ? hexToRgb(a) : a, typeof b === 'string' ? hexToRgb(b) : b].map(luminance) as [number, number];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};
// Le texte du thème est clair : le fond doit rester sombre pour être lisible
export const backgroundReadable = (bg: string) => contrast(bg, TEXT) >= 4.5;

export const isThemeColors = (v: unknown): v is ThemeColors =>
  Boolean(v) && typeof v === 'object' && (Object.keys(DEFAULT_THEME) as (keyof ThemeColors)[]).every((k) => /^#[0-9a-f]{6}$/i.test(String((v as any)[k])));

// Applique les couleurs (null = thème par défaut). Les variables sont gardées en cache local pour être
// posées avant le premier affichage par le script de layout.tsx (pas de flash du thème par défaut).
export const THEME_CACHE_KEY = 'nutriapp_theme_vars';
export function applyTheme(colors: ThemeColors | null | undefined) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement.style;
  const vars = colors && isThemeColors(colors) ? themeVars(colors) : null;
  // Toutes les variables pilotées (y compris celles posées par le script de démarrage)
  for (const name of Object.keys(themeVars(DEFAULT_THEME))) root.removeProperty(name);
  if (vars) for (const [name, value] of Object.entries(vars)) root.setProperty(name, value);
  try {
    if (vars) localStorage.setItem(THEME_CACHE_KEY, JSON.stringify(vars));
    else localStorage.removeItem(THEME_CACHE_KEY);
  } catch {
    // stockage indisponible : le thème sera appliqué après le chargement
  }
}

// Script inline (layout.tsx) : pose les variables en cache avant l'hydratation
export const THEME_BOOT_SCRIPT = `try{var v=JSON.parse(localStorage.getItem('${THEME_CACHE_KEY}')||'null');if(v)for(var k in v)document.documentElement.style.setProperty(k,v[k])}catch(e){}`;
