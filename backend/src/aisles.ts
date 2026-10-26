import type { ShoppingAisle } from '@prisma/client';

// Rayon de la liste de courses d'un aliment, dans l'ordre d'affichage :
// Protéines, Légumes, Fruits, Épicerie (féculents secs, huiles, épices…), Crémerie (lait, yaourts, fromages, beurre), Autres.

// CIQUAL : sous-groupe (alim_ssgrp_code, ex. "0201" = légumes), sinon groupe (2 premiers chiffres)
const CIQUAL_SUBGROUPS: Record<string, ShoppingAisle> = {
  '0201': 'VEGETABLES', // légumes
  '0202': 'VEGETABLES', // pommes de terre et autres tubercules
  '0203': 'GROCERY', // légumineuses
  '0204': 'FRUITS',
  '0205': 'GROCERY', // fruits à coque et graines
  '0901': 'DAIRY', // beurres
  '0903': 'DAIRY', // margarines (rayon frais)
  '1008': 'OTHER', // aliments destinés à une alimentation particulière
  '1009': 'PROTEIN', // ingrédients végétariens (tofu, seitan…)
};
const CIQUAL_GROUPS: Record<string, ShoppingAisle> = {
  '03': 'GROCERY', // produits céréaliers (pâtes, riz, farines, pains…)
  '04': 'PROTEIN', // viandes, œufs, poissons
  '05': 'DAIRY', // lait et produits laitiers
  '07': 'GROCERY', // sucres, confiseries, céréales du petit-déjeuner, biscuits
  '09': 'GROCERY', // matières grasses (huiles)
  '10': 'GROCERY', // sauces, condiments, épices, herbes, algues
};

export function ciqualAisle(subgroup: string | null | undefined): ShoppingAisle {
  if (!subgroup) return 'OTHER';
  return CIQUAL_SUBGROUPS[subgroup] ?? CIQUAL_GROUPS[subgroup.slice(0, 2)] ?? 'OTHER';
}

// Open Food Facts : catégories (categories_tags, ex. "en:yogurts"), testées dans cet ordre
// (un jus de fruits est une boisson, une confiture une épicerie, avant d'être des fruits)
const OFF_RULES: [ShoppingAisle, string[]][] = [
  ['OTHER', ['en:beverages', 'en:meals', 'en:frozen-desserts', 'en:ice-creams']],
  ['DAIRY', ['en:dairies', 'en:milks', 'en:yogurts', 'en:cheeses', 'en:butters', 'en:creams', 'en:margarines', 'en:dairy-substitutes']],
  ['PROTEIN', ['en:meats', 'en:poultries', 'en:fishes', 'en:seafood', 'en:eggs', 'en:meat-alternatives', 'en:tofu', 'en:hams', 'en:sausages']],
  ['GROCERY', ['en:jams', 'en:fruit-preserves', 'en:dried-fruits', 'en:nuts', 'en:compotes', 'en:fruit-juices']],
  ['FRUITS', ['en:fruits', 'en:fresh-fruits']],
  ['VEGETABLES', ['en:vegetables', 'en:fresh-vegetables', 'en:potatoes', 'en:mushrooms']],
  [
    'GROCERY',
    [
      'en:cereals-and-their-products', 'en:pastas', 'en:rices', 'en:flours', 'en:legumes', 'en:breakfast-cereals', 'en:breads',
      'en:fats', 'en:vegetable-oils', 'en:spices', 'en:condiments', 'en:sauces', 'en:sweeteners', 'en:sugars', 'en:honeys',
      'en:snacks', 'en:biscuits-and-cakes', 'en:chocolates', 'en:canned-foods', 'en:spreads',
    ],
  ],
];

export function offAisle(categories: unknown): ShoppingAisle {
  if (!Array.isArray(categories)) return 'OTHER';
  const tags = new Set(categories.map(String));
  for (const [aisle, keys] of OFF_RULES) if (keys.some((k) => tags.has(k))) return aisle;
  return 'OTHER';
}
