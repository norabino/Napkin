// Normalisation des noms d'aliments pour la recherche : minuscules, sans accents,
// ligatures dépliées (œ → oe), ponctuation → espace. Le résultat commence par un espace
// pour qu'un « début de mot » s'écrive simplement contains(' ' + mot).
// Ex. "Œuf, dur (cuit)" → " oeuf dur cuit"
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

// Mots de la saisie, normalisés et sans marque du pluriel, utilisés comme préfixes :
// "Pâtes cuites" → ["pate", "cuite"] (trouve "pâtes", "cuites", "cuite"…)
export const searchTokens = (query: string) =>
  normalizeSearch(query)
    .split(' ')
    .filter(Boolean)
    .map((t) => (t.length > 3 && /[sx]$/.test(t) ? t.slice(0, -1) : t));

// Pertinence d'un aliment pour une recherche :
// 0 = le nom commence par la saisie, 1 = chaque mot de la saisie commence un mot du nom,
// 2 = simple sous-chaîne ; puis le plus de mots tapés retrouvés tels quels ("pâtes cuites" :
// "Pâtes …, cuites" avant "Pâte sablée, cuite"), puis les « aliments moyens » CIQUAL (les plus
// génériques : « Pain (aliment moyen) » avant « Pain pita »), puis CIQUAL avant le reste,
// puis les noms les plus courts.
export function rankFoods<T extends { name: string; searchName: string; source: string }>(foods: T[], query: string): T[] {
  const tokens = searchTokens(query);
  const typed = normalizeSearch(query).split(' ').filter(Boolean);
  const phrase = ' ' + tokens.join(' ');
  const score = (n: string) => {
    if (n.startsWith(phrase)) return 0;
    if (tokens.every((t) => n.includes(' ' + t))) return 1;
    return 2;
  };
  const exactWords = (n: string) => typed.filter((t) => (n + ' ').includes(` ${t} `)).length;
  return foods
    .map((f) => ({
      f,
      s: score(f.searchName),
      exact: exactWords(f.searchName),
      generic: f.searchName.includes(' aliment moyen') ? 0 : 1,
      ciqual: f.source === 'CIQUAL' ? 0 : 1,
    }))
    .sort(
      (a, b) =>
        a.s - b.s ||
        b.exact - a.exact ||
        a.generic - b.generic ||
        a.ciqual - b.ciqual ||
        a.f.name.length - b.f.name.length ||
        a.f.name.localeCompare(b.f.name, 'fr')
    )
    .map((x) => x.f);
}
