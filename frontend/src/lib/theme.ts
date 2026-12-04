// Couleurs du thème choisies par l'utilisateur (Paramètres → Thème), enregistrées sur son compte.
// Mode clair ou sombre (choix manuel), six couleurs de base ; les nuances utilisées par Tailwind (variables CSS
// de theme.css) en sont dérivées. null = thème par défaut (« Papier » sombre : variables de theme.css telles quelles).
// Mode clair : attribut data-theme-mode="light" sur <html> ; les palettes d'alerte (rose, amber, sky, blue) y sont
// inversées par theme.css (les nuances claires servent de texte en sombre, les foncées en clair).

export type ThemeMode = 'dark' | 'light';

export interface ThemeColors {
  mode: ThemeMode;
  accent: string; // vert « feuille » : boutons, liens, onglet actif (rampe emerald)
  background: string; // fond de page (slate-950, papier nuit)
  surface: string; // encarts et cartes (slate-900)
  text: string; // couleur du texte (slate-100 ; nuances secondaires dérivées vers le fond)
  band: string; // bandeau d'en-tête (papier déchiré)
  highlight: string; // papier crème : onglet actif du bandeau, titres surlignés
}

export type ThemeColorKey = Exclude<keyof ThemeColors, 'mode'>;

export const THEME_LABELS: Record<ThemeColorKey, { label: string; hint: string }> = {
  accent: { label: 'Couleur principale', hint: 'Boutons, liens, éléments actifs' },
  text: { label: 'Couleur du texte', hint: 'Texte ; les nuances secondaires en sont dérivées' },
  background: { label: 'Fond', hint: 'Fond de page' },
  surface: { label: 'Encarts', hint: 'Cartes, tableaux et fenêtres' },
  band: { label: 'Bandeau', hint: 'Barre de navigation en haut' },
  highlight: { label: 'Surlignage', hint: 'Onglet actif, titres mis en avant' },
};

type Rgb = [number, number, number];
export const hexToRgb = (hex: string): Rgb => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const toHex = (c: Rgb) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
const mix = (c: Rgb, target: Rgb, t: number): Rgb => c.map((v, i) => Math.round(v + (target[i]! - v) * t)) as Rgb;
const css = (c: Rgb) => c.join(' ');
const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

// Encarts d'un thème sombre : le fond éclairci (rendu historique du thème Papier)
const darkSurface = (bg: string) => toHex(mix(hexToRgb(bg), WHITE, 0.07));
const DARK_TEXT = '#f4eee4'; // --slate-100 de theme.css
const LIGHT_TEXT = '#1f2433';

const dark = (c: Omit<ThemeColors, 'mode' | 'surface' | 'text'>): ThemeColors => ({ mode: 'dark', surface: darkSurface(c.background), text: DARK_TEXT, ...c });
const light = (c: Omit<ThemeColors, 'mode'>): ThemeColors => ({ mode: 'light', ...c });

export const DEFAULT_THEME: ThemeColors = dark({ accent: '#6cb878', background: '#1b2034', band: '#2a5a38', highlight: '#ffffff' });

// Palettes prêtes à l'emploi : chacune en version sombre et claire
export const THEME_PRESETS: { name: string; dark: ThemeColors; light: ThemeColors }[] = [
  {
    name: 'Papier (par défaut)',
    dark: DEFAULT_THEME,
    light: light({ accent: '#3f8f55', background: '#f4efe6', surface: '#fffdf8', text: LIGHT_TEXT, band: '#2a5a38', highlight: '#ffffff' }),
  },
  {
    name: 'Océan',
    dark: dark({ accent: '#4fb3bf', background: '#14213d', band: '#1d4e89', highlight: '#ffd166' }),
    light: light({ accent: '#1f7a8c', background: '#eef4f8', surface: '#ffffff', text: '#14213d', band: '#1d4e89', highlight: '#ffd166' }),
  },
  {
    name: 'Framboise',
    dark: dark({ accent: '#e07a9b', background: '#2a1b2e', band: '#7a2848', highlight: '#ffc2d1' }),
    light: light({ accent: '#b83b67', background: '#f9eef2', surface: '#ffffff', text: '#2a1b2e', band: '#7a2848', highlight: '#ffc2d1' }),
  },
  {
    name: 'Forêt',
    dark: dark({ accent: '#9bc53d', background: '#1a2421', band: '#3a5a40', highlight: '#e9c46a' }),
    light: light({ accent: '#5b7f1f', background: '#eef2ea', surface: '#ffffff', text: '#1a2421', band: '#3a5a40', highlight: '#e9c46a' }),
  },
  {
    name: 'Ardoise',
    dark: dark({ accent: '#f4a261', background: '#22272e', band: '#3d4451', highlight: '#f6bd60' }),
    light: light({ accent: '#c4661f', background: '#eff1f4', surface: '#ffffff', text: '#22272e', band: '#3d4451', highlight: '#f6bd60' }),
  },
];

const COLOR_KEYS = Object.keys(THEME_LABELS) as ThemeColorKey[];
export const sameColors = (a: ThemeColors, b: ThemeColors) => a.mode === b.mode && COLOR_KEYS.every((k) => a[k].toLowerCase() === b[k].toLowerCase());

// Passage clair ↔ sombre : la même palette dans l'autre mode, sinon la palette par défaut de ce mode
export function switchMode(colors: ThemeColors, mode: ThemeMode): ThemeColors {
  if (colors.mode === mode) return colors;
  const preset = THEME_PRESETS.find((p) => sameColors(p[colors.mode], colors));
  return (preset ?? THEME_PRESETS[0]!)[mode];
}

// Variables CSS (« R G B ») dérivées des couleurs
export function themeVars(colors: ThemeColors): Record<string, string> {
  const accent = hexToRgb(colors.accent);
  const bg = hexToRgb(colors.background);
  const text = hexToRgb(colors.text);
  const isLight = colors.mode === 'light';
  const vars: Record<string, string> = {
    '--paper-night': css(bg),
    '--paper-band': css(hexToRgb(colors.band)),
    '--paper-cream': css(hexToRgb(colors.highlight)),
    '--slate-950': css(bg),
    '--slate-900': css(hexToRgb(colors.surface)),
    // Bordures : du fond vers le texte (sombre : vers le blanc, rendu historique)
    '--slate-800': css(isLight ? mix(bg, text, 0.13) : mix(bg, WHITE, 0.14)),
    '--slate-700': css(isLight ? mix(bg, text, 0.24) : mix(bg, WHITE, 0.25)),
    // Texte et ses nuances secondaires, de plus en plus proches du fond
    '--slate-50': css(mix(text, isLight ? BLACK : WHITE, 0.4)),
    '--slate-100': css(text),
    '--slate-200': css(mix(text, bg, 0.08)),
    '--slate-300': css(mix(text, bg, 0.17)),
    '--slate-400': css(mix(text, bg, 0.3)),
    '--slate-500': css(mix(text, bg, 0.45)),
    '--slate-600': css(mix(text, bg, 0.58)),
  };
  // Rampe de l'accent. Sombre : 50 → 400 éclaircis (texte, icônes), 600 → 950 assombris. Clair : l'inverse,
  // les nuances servant de texte (300, 400) doivent être plus foncées que l'accent. emerald-100 reste clair
  // (texte posé sur l'accent).
  const ramp: [string, number][] = [
    ['50', 0.85],
    ['200', 0.6],
    ['300', 0.45],
    ['400', 0.25],
    ['500', 0],
    ['600', -0.2],
    ['700', -0.35],
    ['800', -0.5],
    ['900', -0.65],
    ['950', -0.8],
  ];
  for (const [k, t] of ramp) {
    const lighten = isLight ? t < 0 : t > 0;
    vars[`--emerald-${k}`] = css(t === 0 ? accent : mix(accent, lighten ? WHITE : BLACK, Math.abs(t)));
  }
  if (isLight) vars['--emerald-100'] = css(mix(accent, WHITE, 0.92));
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
// Texte lisible sur le fond et sur les encarts (contraste ≥ 4,5)
export const colorsReadable = (c: ThemeColors) => contrast(c.background, c.text) >= 4.5 && contrast(c.surface, c.text) >= 4.5;

const HEX = /^#[0-9a-f]{6}$/i;
// Couleurs enregistrées (les comptes d'avant le mode clair n'ont que accent, background, band, highlight :
// mode sombre, texte et encarts par défaut)
export function normalizeTheme(v: unknown): ThemeColors | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (!(['accent', 'background', 'band', 'highlight'] as const).every((k) => HEX.test(String(o[k])))) return null;
  const mode: ThemeMode = o.mode === 'light' ? 'light' : 'dark';
  const background = String(o.background);
  return {
    mode,
    accent: String(o.accent),
    background,
    band: String(o.band),
    highlight: String(o.highlight),
    surface: HEX.test(String(o.surface)) ? String(o.surface) : mode === 'light' ? '#ffffff' : darkSurface(background),
    text: HEX.test(String(o.text)) ? String(o.text) : mode === 'light' ? LIGHT_TEXT : DARK_TEXT,
  };
}

// Applique les couleurs (null = thème par défaut). Les variables sont gardées en cache local pour être
// posées avant le premier affichage par le script de layout.tsx (pas de flash du thème par défaut).
export const THEME_CACHE_KEY = 'nutriapp_theme_vars';
export function applyTheme(raw: ThemeColors | null | undefined) {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  const colors = normalizeTheme(raw);
  const vars = colors ? themeVars(colors) : null;
  // Toutes les variables pilotées (y compris celles posées par le script de démarrage)
  for (const name of Object.keys(themeVars(THEME_PRESETS[0]!.light))) html.style.removeProperty(name);
  if (vars) for (const [name, value] of Object.entries(vars)) html.style.setProperty(name, value);
  if (colors?.mode === 'light') html.dataset.themeMode = 'light';
  else delete html.dataset.themeMode;
  try {
    if (vars) localStorage.setItem(THEME_CACHE_KEY, JSON.stringify({ mode: colors!.mode, vars }));
    else localStorage.removeItem(THEME_CACHE_KEY);
  } catch {
    // stockage indisponible : le thème sera appliqué après le chargement
  }
}

// Script inline (layout.tsx) : pose les variables en cache et le mode avant l'hydratation
// (ancien format du cache : directement les variables)
export const THEME_BOOT_SCRIPT = `try{var c=JSON.parse(localStorage.getItem('${THEME_CACHE_KEY}')||'null');if(c){var v=c.vars||c,d=document.documentElement;for(var k in v)d.style.setProperty(k,v[k]);if(c.mode==='light')d.setAttribute('data-theme-mode','light')}}catch(e){}`;
