// Couleurs du thème choisies par l'utilisateur (Paramètres → Thème), enregistrées sur son compte.
// Mode clair ou sombre (choix manuel) et une couleur par élément de l'interface (bandeau, onglet actif, logo,
// vagues et feuilles du fond, feuilles de papier derrière les encarts, ruban des titres, post-it, couleurs des
// macros…) ; les nuances utilisées par Tailwind (variables CSS de theme.css) en sont dérivées, et les décors
// SVG du fond (vagues, feuilles) sont redessinés avec ces couleurs. null = thème par défaut (« Papier » sombre :
// variables de theme.css et de theme-style.css telles quelles).
// Mode clair : attribut data-theme-mode="light" sur <html> ; les rampes dérivées s'y inversent (les nuances
// claires servent de texte en sombre, les foncées en clair).

export type ThemeMode = 'dark' | 'light';

export interface ThemeColors {
  mode: ThemeMode;
  // Général
  accent: string; // vert « feuille » : boutons, liens, onglet actif (rampe emerald)
  text: string; // couleur du texte (slate-100 ; nuances secondaires dérivées vers le fond)
  background: string; // fond de page (slate-950, papier nuit)
  surface: string; // encarts et cartes (slate-900)
  card: string; // petites cartes posées dans un encart
  field: string; // fond des champs de saisie et des jauges
  // Bandeau
  band: string; // bandeau d'en-tête (papier déchiré)
  bandText: string; // liens et icônes du bandeau
  highlight: string; // papier crème : onglet actif du bandeau, menu déroulant, contour des avatars
  tabText: string; // texte posé sur le papier crème (onglet actif, menu déroulant)
  logo: string; // feuille du logo
  logoShadow: string; // ombre décalée du logo
  // Décors du fond
  hill1: string; // vague du fond (la plus éloignée)
  hill2: string;
  hill3: string; // vague de devant
  leaf1: string; // feuilles découpées en haut à droite
  leaf2: string;
  leaf3: string;
  leafDot: string; // pastille ronde
  // Papiers
  sheet1: string; // feuille de travers derrière les encarts (une couleur sur quatre)
  sheet2: string;
  sheet3: string;
  sheet4: string;
  tape: string; // ruban adhésif derrière le titre de la page
  postit: string; // post-it du conseil de Clara
  // Indicateurs (rampes Tailwind)
  protein: string; // blue : protéines, informations
  carbs: string; // rose : glucides, alertes, erreurs
  fat: string; // amber : lipides, avertissements
  tags: string; // sky (lilas) : étiquettes, pesées maison
}

export type ThemeColorKey = Exclude<keyof ThemeColors, 'mode'>;

export const THEME_LABELS: Record<ThemeColorKey, { label: string; hint: string }> = {
  accent: { label: 'Couleur principale', hint: 'Boutons, liens, éléments actifs' },
  text: { label: 'Texte', hint: 'Les nuances secondaires en sont dérivées' },
  background: { label: 'Fond', hint: 'Fond de page' },
  surface: { label: 'Encarts', hint: 'Cartes, tableaux et fenêtres' },
  card: { label: 'Petites cartes', hint: 'Cartes posées dans un encart' },
  field: { label: 'Champs et jauges', hint: 'Fond des zones de saisie et des jauges' },
  band: { label: 'Bandeau', hint: 'Barre de navigation en haut' },
  bandText: { label: 'Texte du bandeau', hint: 'Liens, icônes et nom de l’appli' },
  highlight: { label: 'Onglet actif', hint: 'Onglet ouvert, menu déroulant, contour des photos' },
  tabText: { label: 'Texte de l’onglet actif', hint: 'Aussi le texte du menu déroulant' },
  logo: { label: 'Logo', hint: 'Feuille à côté du nom de l’appli' },
  logoShadow: { label: 'Ombre du logo', hint: 'Papier décalé sous la feuille' },
  hill1: { label: 'Vague du fond', hint: 'La plus éloignée' },
  hill2: { label: 'Vague du milieu', hint: 'Entre les deux autres' },
  hill3: { label: 'Vague de devant', hint: 'Au ras du bas de l’écran' },
  leaf1: { label: 'Feuille de droite', hint: 'Décor en haut à droite' },
  leaf2: { label: 'Feuille du haut', hint: 'Décor en haut à droite' },
  leaf3: { label: 'Feuille du bas', hint: 'Décor en haut à droite' },
  leafDot: { label: 'Pastille ronde', hint: 'Décor en haut à droite' },
  sheet1: { label: 'Papier derrière les encarts 1', hint: '1er, 5e, 9e… encart de la page' },
  sheet2: { label: 'Papier derrière les encarts 2', hint: '2e, 6e, 10e… encart' },
  sheet3: { label: 'Papier derrière les encarts 3', hint: '3e, 7e, 11e… encart' },
  sheet4: { label: 'Papier derrière les encarts 4', hint: '4e, 8e, 12e… encart' },
  tape: { label: 'Ruban des titres', hint: 'Bande adhésive derrière le titre de la page' },
  postit: { label: 'Post-it', hint: 'Conseil de Clara (texte ajusté tout seul)' },
  protein: { label: 'Protéines', hint: 'Et les informations en bleu' },
  carbs: { label: 'Glucides', hint: 'Et les alertes, erreurs, suppressions' },
  fat: { label: 'Lipides', hint: 'Et les avertissements' },
  tags: { label: 'Étiquettes', hint: 'Étiquettes de recettes, pesées maison' },
};

// Familles affichées dans Paramètres (une section dépliable chacune)
export const THEME_GROUPS: { id: string; title: string; hint: string; keys: ThemeColorKey[] }[] = [
  { id: 'general', title: 'Général', hint: 'Fond, texte, encarts et couleur principale', keys: ['accent', 'text', 'background', 'surface', 'card', 'field'] },
  { id: 'band', title: 'Bandeau', hint: 'Barre de navigation et onglet actif', keys: ['band', 'bandText', 'highlight', 'tabText'] },
  { id: 'decor', title: 'Décors du fond', hint: 'Vagues en bas de l’écran, feuilles en haut à droite', keys: ['hill1', 'hill2', 'hill3', 'leaf1', 'leaf2', 'leaf3', 'leafDot'] },
  { id: 'paper', title: 'Papiers', hint: 'Feuilles derrière les encarts, ruban des titres, post-it', keys: ['sheet1', 'sheet2', 'sheet3', 'sheet4', 'tape', 'postit'] },
  { id: 'macros', title: 'Macros et alertes', hint: 'Couleurs des nutriments, des alertes et des étiquettes', keys: ['protein', 'carbs', 'fat', 'tags'] },
];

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

// Valeurs historiques du thème Papier (theme.css, theme-style.css), reprises quand une couleur n'est pas fournie
const PAPER_DECOR = {
  logo: '#f0b43c',
  logoShadow: '#e8604c',
  hill1: '#344a6e',
  hill2: '#487a5c',
  hill3: '#6cb878',
  leaf1: '#e8604c',
  leaf2: '#f0b43c',
  leaf3: '#6cb878',
  leafDot: '#f4eee4',
  sheet1: '#468c5a',
  sheet2: '#cd4e3c',
  sheet3: '#d79b28',
  sheet4: '#5591d2',
  tape: '#f0b43c',
  postit: '#f8cd6e',
  protein: '#6eaae6',
  carbs: '#e8604c',
  fat: '#f0b43c',
  tags: '#af8cdc',
} satisfies Partial<ThemeColors>;

type Core = Pick<ThemeColors, 'accent' | 'background' | 'band' | 'highlight'>;

// Complète un thème : couleurs manquantes dérivées des couleurs de base (anciens enregistrements, palettes)
function complete(mode: ThemeMode, c: Core & Partial<Omit<ThemeColors, 'mode'>>): ThemeColors {
  const isLight = mode === 'light';
  const surface = c.surface ?? (isLight ? '#ffffff' : darkSurface(c.background));
  const text = c.text ?? (isLight ? LIGHT_TEXT : DARK_TEXT);
  const bg = hexToRgb(c.background);
  return {
    ...PAPER_DECOR,
    // Petites cartes : la teinte historique (--slate-800)
    card: toHex(isLight ? mix(bg, hexToRgb(text), 0.13) : mix(bg, WHITE, 0.14)),
    field: c.background,
    bandText: c.highlight,
    tabText: c.band,
    ...c,
    mode,
    surface,
    text,
  };
}
const dark = (c: Core & Partial<Omit<ThemeColors, 'mode'>>) => complete('dark', c);
const light = (c: Core & Partial<Omit<ThemeColors, 'mode'>>) => complete('light', c);

// Thème par défaut : mêmes couleurs que theme.css / theme-style.css (petites cartes = --slate-800 de theme.css)
export const DEFAULT_THEME: ThemeColors = dark({ accent: '#6cb878', background: '#1b2034', band: '#2a5a38', highlight: '#ffffff', card: '#343c5a' });

// Palettes prêtes à l'emploi : chacune en version sombre et claire
export const THEME_PRESETS: { name: string; dark: ThemeColors; light: ThemeColors }[] = [
  {
    name: 'Papier (par défaut)',
    dark: DEFAULT_THEME,
    light: light({ accent: '#3f8f55', background: '#f4efe6', surface: '#fffdf8', text: LIGHT_TEXT, band: '#2a5a38', highlight: '#ffffff' }),
  },
  (() => {
    const decor = {
      logo: '#ffd166',
      logoShadow: '#ef8354',
      leaf1: '#ef8354',
      leaf2: '#ffd166',
      leaf3: '#4fb3bf',
      tape: '#ffd166',
      postit: '#ffe29a',
    };
    return {
      name: 'Océan',
      dark: dark({
        ...decor,
        accent: '#4fb3bf',
        background: '#14213d',
        band: '#1d4e89',
        highlight: '#ffd166',
        hill1: '#1f3a66',
        hill2: '#1d5c8f',
        hill3: '#4fb3bf',
        leafDot: '#eef4f8',
        sheet1: '#2a8a99',
        sheet2: '#d9704a',
        sheet3: '#e0b54e',
        sheet4: '#4f6fd6',
      }),
      light: light({
        ...decor,
        accent: '#1f7a8c',
        background: '#eef4f8',
        surface: '#ffffff',
        text: '#14213d',
        band: '#1d4e89',
        highlight: '#ffd166',
        hill1: '#b9dbe8',
        hill2: '#7fbad8',
        hill3: '#3f95ad',
        leafDot: '#1d4e89',
        sheet1: '#8ecae6',
        sheet2: '#f4a98a',
        sheet3: '#ffd98a',
        sheet4: '#9fb4f2',
      }),
    };
  })(),
  (() => {
    const decor = { logo: '#ffc2d1', logoShadow: '#b83b67', leaf1: '#e07a9b', leaf2: '#ffc2d1', leaf3: '#9b6fd6', tape: '#ffc2d1', postit: '#ffd6e0' };
    return {
      name: 'Framboise',
      dark: dark({
        ...decor,
        accent: '#e07a9b',
        background: '#2a1b2e',
        band: '#7a2848',
        highlight: '#ffc2d1',
        hill1: '#4a2440',
        hill2: '#7a2848',
        hill3: '#c45c80',
        leafDot: '#f9eef2',
        sheet1: '#b83b67',
        sheet2: '#8a5ac4',
        sheet3: '#e08a62',
        sheet4: '#d46a8e',
      }),
      light: light({
        ...decor,
        accent: '#b83b67',
        background: '#f9eef2',
        surface: '#ffffff',
        text: '#2a1b2e',
        band: '#7a2848',
        highlight: '#ffc2d1',
        hill1: '#f4cddb',
        hill2: '#e8a0b9',
        hill3: '#c9577f',
        leafDot: '#7a2848',
        sheet1: '#f4a7bf',
        sheet2: '#cdb0ec',
        sheet3: '#f7c9a6',
        sheet4: '#e98fae',
      }),
    };
  })(),
  (() => {
    const decor = { logo: '#e9c46a', logoShadow: '#bc6c25', leaf1: '#f4a261', leaf2: '#e9c46a', leaf3: '#9bc53d', tape: '#e9c46a', postit: '#f2dc9b' };
    return {
      name: 'Forêt',
      dark: dark({
        ...decor,
        accent: '#9bc53d',
        background: '#1a2421',
        band: '#3a5a40',
        highlight: '#e9c46a',
        hill1: '#2c3e34',
        hill2: '#3f6346',
        hill3: '#7fa83a',
        leafDot: '#eef2ea',
        sheet1: '#588157',
        sheet2: '#bc6c25',
        sheet3: '#c9a548',
        sheet4: '#5f8a7c',
      }),
      light: light({
        ...decor,
        accent: '#5b7f1f',
        background: '#eef2ea',
        surface: '#ffffff',
        text: '#1a2421',
        band: '#3a5a40',
        highlight: '#e9c46a',
        hill1: '#d5e5c2',
        hill2: '#a6c487',
        hill3: '#6a9133',
        leafDot: '#3a5a40',
        sheet1: '#b3d197',
        sheet2: '#e6b98a',
        sheet3: '#efd78f',
        sheet4: '#a3c4b8',
      }),
    };
  })(),
  // Pêche : terre cuite et papier abricot (d'après la capture de themes-ideas)
  (() => {
    const decor = {
      logo: '#f6b25a',
      logoShadow: '#8a3a1f',
      leaf1: '#e07a5f',
      leaf2: '#f6b25a',
      leaf3: '#94b072',
      tape: '#f4a582',
      postit: '#ffd8a8',
      carbs: '#e0655a',
      fat: '#eaa23c',
    };
    return {
      name: 'Pêche',
      dark: dark({
        ...decor,
        accent: '#f0a07a',
        background: '#2a1c19',
        text: '#fbe6dc',
        band: '#a4492a',
        bandText: '#ffe6da',
        highlight: '#ffd9cb',
        tabText: '#8a3a1f',
        hill1: '#4a2f28',
        hill2: '#8a4a35',
        hill3: '#e08a63',
        leafDot: '#ffe6da',
        sheet1: '#c4623d',
        sheet2: '#e0886a',
        sheet3: '#d9a04a',
        sheet4: '#8fa56b',
      }),
      light: light({
        ...decor,
        accent: '#5a2e1f',
        background: '#fbd9c8',
        surface: '#fffaf6',
        text: '#2e1a12',
        card: '#fbe6da',
        field: '#fdeee5',
        band: '#c4623d',
        bandText: '#fff1ea',
        highlight: '#ffd9cb',
        tabText: '#8a3a1f',
        hill1: '#f6c2aa',
        hill2: '#eb9c7c',
        hill3: '#c4623d',
        leafDot: '#fff1ea',
        sheet1: '#f0a587',
        sheet2: '#d97a56',
        sheet3: '#f6c27a',
        sheet4: '#c2d1a4',
      }),
    };
  })(),
  // Pastel : lavande, rose dragée, menthe et beurre frais ; texte prune foncé pour rester lisible
  (() => {
    const decor = {
      logo: '#ffd98a',
      logoShadow: '#f2a7c3',
      leaf1: '#f4b6cb',
      leaf2: '#ffe08a',
      leaf3: '#a8dcc5',
      tape: '#ffe08a',
      postit: '#fff1a8',
      protein: '#7fb2e5',
      carbs: '#e98aa8',
      fat: '#ecb65a',
      tags: '#a88ee0',
    };
    return {
      name: 'Pastel',
      dark: dark({
        ...decor,
        accent: '#b9a6f0',
        background: '#26223a',
        text: '#f4effc',
        band: '#5b4d86',
        bandText: '#fdf8ff',
        highlight: '#ffd6e5',
        tabText: '#4a3d73',
        hill1: '#3a3458',
        hill2: '#5e5a8e',
        hill3: '#8fcfb6',
        leafDot: '#c9b8f0',
        sheet1: '#9c88d9',
        sheet2: '#e08fae',
        sheet3: '#e6c26e',
        sheet4: '#7fbfa6',
      }),
      light: light({
        ...decor,
        accent: '#7461bd',
        background: '#faf5fd',
        surface: '#ffffff',
        text: '#40355c',
        card: '#f5effb',
        field: '#f3eef9',
        band: '#f6cadb',
        bandText: '#4a3d73',
        highlight: '#fff6d4',
        tabText: '#4a3d73',
        hill1: '#e3dbf7',
        hill2: '#f6d3e2',
        hill3: '#bfe6d6',
        leafDot: '#c9b8f0',
        sheet1: '#d6cbf5',
        sheet2: '#f7c6d8',
        sheet3: '#ffe7a3',
        sheet4: '#bfe6d6',
      }),
    };
  })(),
  // Biscuit : vert pistache, crème de biscuit et brun cookie (d'après le paquet Ted's Favorites)
  (() => {
    const decor = {
      logo: '#ece5ce',
      logoShadow: '#74a11d',
      leaf1: '#74a11d',
      leaf2: '#d9b77a',
      leaf3: '#a3c95a',
      tape: '#d9b77a',
      postit: '#f1e3b5',
      protein: '#6f9fd8',
      carbs: '#d0584a',
      fat: '#d99a3a',
      tags: '#a3c95a',
    };
    return {
      name: 'Biscuit',
      dark: dark({
        ...decor,
        accent: '#9cc64a',
        background: '#261a10',
        text: '#ece5ce',
        band: '#74a11d',
        bandText: '#22160d',
        highlight: '#ece5ce',
        tabText: '#332215',
        hill1: '#3d2a1a',
        hill2: '#5a4026',
        hill3: '#74a11d',
        leafDot: '#ece5ce',
        sheet1: '#74a11d',
        sheet2: '#9a6a3c',
        sheet3: '#c9a35e',
        sheet4: '#5e7a2c',
      }),
      light: light({
        ...decor,
        accent: '#4f7314',
        background: '#ece5ce',
        surface: '#fbf8ee',
        text: '#332215',
        card: '#f3edd9',
        field: '#f6f1e2',
        band: '#74a11d',
        bandText: '#22160d',
        highlight: '#332215',
        tabText: '#ece5ce',
        hill1: '#ddd2b0',
        hill2: '#c9b07c',
        hill3: '#74a11d',
        leafDot: '#332215',
        sheet1: '#b9d185',
        sheet2: '#d9b77a',
        sheet3: '#f1e3b5',
        sheet4: '#c9a57e',
      }),
    };
  })(),
  // Muffin : rouge framboise, turquoise et brun chocolat (d'après le paquet Dulcesol)
  (() => {
    const decor = {
      logo: '#69cec3',
      logoShadow: '#da494e',
      leaf1: '#da494e',
      leaf2: '#69cec3',
      leaf3: '#f2b8a0',
      tape: '#69cec3',
      postit: '#fde2c8',
      protein: '#5aa7e0',
      carbs: '#da494e',
      fat: '#e8a33c',
      tags: '#4fb8ac',
    };
    return {
      name: 'Muffin',
      dark: dark({
        ...decor,
        accent: '#69cec3',
        background: '#2a1b15',
        text: '#f7ece4',
        band: '#da494e',
        bandText: '#ffffff',
        highlight: '#69cec3',
        tabText: '#3d2820',
        hill1: '#3d2820',
        hill2: '#7a3236',
        hill3: '#69cec3',
        leafDot: '#f7ece4',
        sheet1: '#da494e',
        sheet2: '#3f9e94',
        sheet3: '#c98a5a',
        sheet4: '#69cec3',
      }),
      light: light({
        ...decor,
        accent: '#b8323a',
        background: '#e6f6f3',
        surface: '#ffffff',
        text: '#3d2820',
        card: '#f2faf8',
        field: '#f2faf8',
        band: '#69cec3',
        bandText: '#3d2820',
        highlight: '#da494e',
        tabText: '#ffffff',
        hill1: '#c4ece6',
        hill2: '#8fdcd2',
        hill3: '#da494e',
        leafDot: '#3d2820',
        sheet1: '#9fe0d8',
        sheet2: '#f2a5a8',
        sheet3: '#f5cfa8',
        sheet4: '#69cec3',
      }),
    };
  })(),
];

const COLOR_KEYS = Object.keys(THEME_LABELS) as ThemeColorKey[];
export const sameColors = (a: ThemeColors, b: ThemeColors) => a.mode === b.mode && COLOR_KEYS.every((k) => a[k].toLowerCase() === b[k].toLowerCase());

// Passage clair ↔ sombre : la même palette dans l'autre mode, sinon la palette par défaut de ce mode
export function switchMode(colors: ThemeColors, mode: ThemeMode): ThemeColors {
  if (colors.mode === mode) return colors;
  const preset = THEME_PRESETS.find((p) => sameColors(p[colors.mode], colors));
  return (preset ?? THEME_PRESETS[0]!)[mode];
}

// Décors SVG du fond redessinés avec les couleurs du thème (mêmes formes que theme-style.css)
const svgUrl = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
function hillsSvg(c: ThemeColors) {
  const shadow = c.mode === 'light' ? '.2' : '.45';
  return svgUrl(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1440 260' preserveAspectRatio='none'><defs><filter id='s' x='-5%' y='-30%' width='110%' height='160%'><feDropShadow dx='0' dy='-4' stdDeviation='6' flood-color='#000' flood-opacity='${shadow}'/></filter></defs>` +
      `<path filter='url(#s)' fill='${c.hill1}' d='M0 120 C 180 60 320 150 520 100 S 860 40 1040 110 S 1320 70 1440 90 V260 H0Z'/>` +
      `<path filter='url(#s)' fill='${c.hill2}' d='M0 170 C 200 120 380 200 600 160 S 980 110 1180 170 S 1380 150 1440 160 V260 H0Z'/>` +
      `<path filter='url(#s)' fill='${c.hill3}' d='M0 215 C 240 180 420 240 700 210 S 1120 180 1440 220 V260 H0Z'/></svg>`,
  );
}
function leavesSvg(c: ThemeColors) {
  const shadow = c.mode === 'light' ? '.25' : '.5';
  return svgUrl(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 260'><defs><filter id='s' x='-30%' y='-30%' width='160%' height='160%'><feDropShadow dx='3' dy='6' stdDeviation='5' flood-color='#000' flood-opacity='${shadow}'/></filter></defs><g filter='url(#s)'>` +
      `<path fill='${c.leaf1}' d='M200 30 C 250 60 250 130 200 160 C 150 130 150 60 200 30Z'/>` +
      `<path fill='${c.leaf2}' d='M120 20 C 190 40 210 110 170 150 C 110 130 90 60 120 20Z' transform='rotate(-25 150 85)'/>` +
      `<path fill='${c.leaf3}' d='M220 120 C 270 170 240 240 180 250 C 160 190 180 140 220 120Z'/>` +
      `<circle fill='${c.leafDot}' cx='150' cy='190' r='26'/></g></svg>`,
  );
}

// Rampe Tailwind d'une couleur. Sombre : 50 → 400 éclaircis (texte, icônes), 600 → 950 assombris. Clair :
// l'inverse (les nuances servant de texte doivent être plus foncées que la couleur de base).
const PALETTE_RAMP: [string, number][] = [
  ['50', 0.85],
  ['100', 0.72],
  ['200', 0.55],
  ['300', 0.4],
  ['400', 0.2],
  ['500', 0],
  ['600', -0.15],
  ['700', -0.3],
  ['800', -0.45],
  ['900', -0.6],
  ['950', -0.75],
];
function ramp(vars: Record<string, string>, name: string, base: Rgb, isLight: boolean) {
  for (const [k, t] of PALETTE_RAMP) {
    const lighten = isLight ? t < 0 : t > 0;
    vars[`--${name}-${k}`] = css(t === 0 ? base : mix(base, lighten ? WHITE : BLACK, Math.abs(t)));
  }
}

// Variables CSS (« R G B », ou url(...) pour les décors) dérivées des couleurs
export function themeVars(colors: ThemeColors): Record<string, string> {
  const accent = hexToRgb(colors.accent);
  const bg = hexToRgb(colors.background);
  const text = hexToRgb(colors.text);
  const postit = hexToRgb(colors.postit);
  const isLight = colors.mode === 'light';
  const rgb = (hex: string) => css(hexToRgb(hex));
  const vars: Record<string, string> = {
    '--paper-night': css(bg),
    '--paper-band': rgb(colors.band),
    '--paper-band-text': rgb(colors.bandText),
    '--paper-cream': rgb(colors.highlight),
    '--paper-tab-text': rgb(colors.tabText),
    '--paper-card': rgb(colors.card),
    '--paper-field': rgb(colors.field),
    '--paper-logo': rgb(colors.logo),
    '--paper-logo-shadow': rgb(colors.logoShadow),
    '--paper-sheet-1': rgb(colors.sheet1),
    '--paper-sheet-2': rgb(colors.sheet2),
    '--paper-sheet-3': rgb(colors.sheet3),
    '--paper-sheet-4': rgb(colors.sheet4),
    '--paper-tape': rgb(colors.tape),
    '--paper-postit': css(postit),
    // Texte du post-it : foncé sur un papier clair, clair sur un papier foncé
    '--paper-postit-text': css(luminance(postit) > 0.3 ? mix(postit, BLACK, 0.82) : mix(postit, WHITE, 0.88)),
    '--decor-hills': hillsSvg(colors),
    '--decor-leaves': leavesSvg(colors),
    '--slate-950': css(bg),
    '--slate-900': rgb(colors.surface),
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
  const accentRamp: [string, number][] = [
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
  for (const [k, t] of accentRamp) {
    const lighten = isLight ? t < 0 : t > 0;
    vars[`--emerald-${k}`] = css(t === 0 ? accent : mix(accent, lighten ? WHITE : BLACK, Math.abs(t)));
  }
  if (isLight) vars['--emerald-100'] = css(mix(accent, WHITE, 0.92));
  // Macros et alertes
  ramp(vars, 'blue', hexToRgb(colors.protein), isLight);
  ramp(vars, 'rose', hexToRgb(colors.carbs), isLight);
  ramp(vars, 'amber', hexToRgb(colors.fat), isLight);
  ramp(vars, 'sky', hexToRgb(colors.tags), isLight);
  return vars;
}

// Contraste WCAG entre deux couleurs
function luminance(c: Rgb) {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const contrast = (a: string | Rgb, b: string | Rgb) => {
  const [la, lb] = [typeof a === 'string' ? hexToRgb(a) : a, typeof b === 'string' ? hexToRgb(b) : b].map(luminance) as [number, number];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

// Problèmes de lisibilité : bloquants pour le texte courant (contraste < 4,5 sur le fond, les encarts, les petites
// cartes ou les champs), simples avertissements pour le bandeau, l'onglet actif et les boutons (contraste < 3)
export interface ThemeIssue {
  keys: ThemeColorKey[];
  message: string;
  blocking: boolean;
}
export function themeIssues(c: ThemeColors): ThemeIssue[] {
  const issues: ThemeIssue[] = [];
  const check = (fg: ThemeColorKey, bg: ThemeColorKey, min: number, message: string) => {
    if (contrast(c[fg], c[bg]) < min) issues.push({ keys: [fg, bg], message, blocking: min >= 4.5 });
  };
  check('text', 'background', 4.5, 'Texte peu lisible sur le fond.');
  check('text', 'surface', 4.5, 'Texte peu lisible sur les encarts.');
  check('text', 'card', 4.5, 'Texte peu lisible sur les petites cartes.');
  check('text', 'field', 4.5, 'Texte peu lisible dans les champs de saisie.');
  check('bandText', 'band', 3, 'Texte du bandeau peu lisible.');
  check('tabText', 'highlight', 3, 'Texte de l’onglet actif peu lisible.');
  // Boutons principaux : texte couleur du fond posé sur la couleur principale
  check('background', 'accent', 3, 'Texte des boutons peu lisible sur la couleur principale.');
  return issues;
}
export const colorsReadable = (c: ThemeColors) => !themeIssues(c).some((i) => i.blocking);

const HEX = /^#[0-9a-f]{6}$/i;
// Couleurs enregistrées. Les anciens comptes n'ont qu'une partie des couleurs (avant le mode clair : accent,
// background, band, highlight ; avant le menu détaillé : six couleurs) : le reste est dérivé ou repris du thème Papier.
export function normalizeTheme(v: unknown): ThemeColors | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (!(['accent', 'background', 'band', 'highlight'] as const).every((k) => HEX.test(String(o[k])))) return null;
  const mode: ThemeMode = o.mode === 'light' ? 'light' : 'dark';
  const given: Record<string, string> = {};
  for (const k of COLOR_KEYS) if (HEX.test(String(o[k]))) given[k] = String(o[k]).toLowerCase();
  return complete(mode, given as unknown as Core & Partial<ThemeColors>);
}

// Applique les couleurs (null = thème par défaut). Les variables sont gardées en cache local pour être
// posées avant le premier affichage par le script de layout.tsx (pas de flash du thème par défaut).
export const THEME_CACHE_KEY = 'napkin_theme_vars';
const ALL_VAR_NAMES = Object.keys(themeVars(THEME_PRESETS[0]!.light));
export function applyTheme(raw: ThemeColors | null | undefined) {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  const colors = normalizeTheme(raw);
  const vars = colors ? themeVars(colors) : null;
  // Toutes les variables pilotées (y compris celles posées par le script de démarrage)
  for (const name of ALL_VAR_NAMES) html.style.removeProperty(name);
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
