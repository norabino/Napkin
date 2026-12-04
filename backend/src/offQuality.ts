// Contrôle qualité des fiches Open Food Facts (base collaborative : valeurs saisies à la main,
// produits non alimentaires mélangés aux aliments). Utilisé à l'import (offProductToFood) et par
// le nettoyage de la base (cleanOff.ts, `make db-clean-off`).
//
// - Produit non comestible (aliment pour animaux, cosmétique, hygiène, entretien…) → rejeté.
// - Eau (minérale, de source, gazeuse, aromatisée…) → rejetée : les eaux sont retirées de l'appli
//   (CIQUAL : sous-groupe 0601 ignoré à l'import, importCiqual.ts).
// - Valeurs principales incohérentes (énergie, macros) → fiche rejetée : impossible de la corriger.
// - Micronutriment aberrant (ex. 300 g de sel pour 100 g) → valeur retirée (null = inconnue).

// Catégories Open Food Facts des produits non comestibles par l'homme
const INEDIBLE_CATEGORIES = [
  'en:pet-food',
  'en:pet-foods',
  'en:dog-food',
  'en:dog-foods',
  'en:cat-food',
  'en:cat-foods',
  'en:bird-food',
  'en:fish-food',
  'en:animal-food',
  'en:non-food-products',
  'en:cosmetics',
  'en:beauty',
  'en:hygiene',
  'en:cleaning-products',
  'en:household-products',
  'en:detergents',
  'en:open-beauty-facts',
  'en:open-pet-food-facts',
  'en:open-products-facts',
  'en:baby-care',
  'en:tobacco',
];

// Mots du nom qui trahissent un produit non comestible (fiches déjà en base, sans catégories)
const INEDIBLE_NAME = new RegExp(
  [
    'pour (?:chiens?|chats?|chatons?|chiots?|oiseaux|animaux|rongeurs|poissons|lapins?|furets?)',
    'croquettes?',
    'patee',
    'litiere',
    'friandises? pour',
    'shampo(?:o|i)ng',
    'gel douche',
    'dentifrice',
    'deodorant',
    'savon',
    'lessive',
    'adoucissant',
    'liquide vaisselle',
    'nettoyant',
    'creme (?:hydratante|solaire|mains)',
    'lingettes?',
    'cigarettes?',
    'e liquide',
  ].join('|')
);

const normalize = (s: string) =>
  ' ' +
  s
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim() +
  ' ';

export function isInedibleName(name: string): boolean {
  return INEDIBLE_NAME.test(normalize(name));
}

export function isInedibleProduct(p: { categories_tags?: unknown; product_type?: unknown }): boolean {
  if (typeof p.product_type === 'string' && p.product_type && p.product_type !== 'food') return true;
  if (!Array.isArray(p.categories_tags)) return false;
  const tags = new Set(p.categories_tags.map(String));
  return INEDIBLE_CATEGORIES.some((c) => tags.has(c));
}

// Eaux : catégories Open Food Facts et noms (« Eau minérale… », « Eau de source… ») ; pas l'eau-de-vie,
// l'eau de coco ni l'eau de fleur d'oranger / de rose (ingrédients)
const WATER_CATEGORIES = ['en:waters', 'en:mineral-waters', 'en:spring-waters', 'en:natural-mineral-waters', 'en:sparkling-waters', 'en:flavoured-waters', 'en:flavored-waters'];
const WATER_NAME = /^ eaux? (?!de vie |de coco |de fleur |de rose |de cuisson )/;

export function isWaterName(name: string): boolean {
  return WATER_NAME.test(normalize(name));
}

export function isWaterProduct(p: { categories_tags?: unknown }): boolean {
  if (!Array.isArray(p.categories_tags)) return false;
  const tags = new Set(p.categories_tags.map(String));
  return WATER_CATEGORIES.some((c) => tags.has(c));
}

interface MainValues {
  calories: number;
  proteins: number;
  carbs: number;
  fats: number;
  fiber: number;
}

// Raison du rejet des valeurs principales (pour 100 g), ou null si elles sont plausibles
export function incoherentReason(v: MainValues): string | null {
  const { calories, proteins, carbs, fats, fiber } = v;
  if (![calories, proteins, carbs, fats, fiber].every((x) => Number.isFinite(x) && x >= 0)) return 'valeur négative ou invalide';
  if (calories > 950) return 'énergie > 950 kcal / 100 g';
  if (proteins > 100 || carbs > 100 || fats > 100 || fiber > 100) return 'macro > 100 g / 100 g';
  if (proteins + carbs + fats + fiber > 105) return 'somme des macros > 100 g / 100 g';
  // Énergie déclarée vs énergie des macros (P × 4 + G × 4 + L × 9, fibres 0 à 2 kcal/g selon les étiquettes)
  const computed = proteins * 4 + carbs * 4 + fats * 9;
  const tolerance = Math.max(50, 0.3 * Math.max(calories, computed)) + fiber * 2;
  if (Math.abs(computed - calories) > tolerance) return 'énergie incohérente avec les macros';
  return null;
}

// Plafonds plausibles des micronutriments pour 100 g (au-delà : erreur de saisie ou d'unité)
const MICRO_MAX = {
  saturatedFat: 100, // g
  sugars: 100, // g
  salt: 100, // g
  potassium: 10000, // mg
  iron: 200, // mg
  vitaminC: 5000, // mg
  folate: 10000, // µg
  vitaminD: 500, // µg
  calcium: 5000, // mg
} as const;

export type MicroValues = { [K in keyof typeof MICRO_MAX]: number | null };

// Micronutriments aberrants → null ; renvoie aussi la liste des valeurs retirées
export function sanitizeMicros<T extends Partial<MicroValues>>(micros: T, fats?: number, carbs?: number): { micros: T; removed: string[] } {
  const out = { ...micros };
  const removed: string[] = [];
  for (const key of Object.keys(MICRO_MAX) as (keyof typeof MICRO_MAX)[]) {
    const v = out[key];
    if (v === null || v === undefined) continue;
    const bad =
      !Number.isFinite(v) ||
      v < 0 ||
      v > MICRO_MAX[key] ||
      (key === 'saturatedFat' && fats !== undefined && v > fats + 1) ||
      (key === 'sugars' && carbs !== undefined && v > carbs + 1);
    if (bad) {
      (out as Record<string, number | null>)[key] = null;
      removed.push(key);
    }
  }
  return { micros: out, removed };
}
