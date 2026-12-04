// Boissons de l'hydratation (patient) : chaque boisson s'ouvre dans une fenêtre où le patient précise
// son type, sa taille (lait, « 0 % de sucres »…) et le nombre de verres ou tasses. Le front récupère ce
// catalogue par GET /api/drinks : il ne duplique aucune valeur.
//
// Valeurs de Clara, pour UNE portion entière (`ml`), reprises telles quelles : aucune n'est recalculée
// depuis les macros (les kcal de l'alcool n'en dérivent pas). Une valeur que Clara ne donne pas (et tous
// les micronutriments) vient de la fiche CIQUAL de référence (`ref`), au prorata du volume (1 ml ≈ 1 g).
// Chaque combinaison boisson / type / taille devient une fiche `Food` (source DRINK, code `DRINK-…`),
// créée ou mise à jour à la première utilisation (src/server.ts, `drinkFood`).
// Une taille sans aucune valeur de Clara (lait) ajoute directement la fiche CIQUAL.
//
// Hydratation : seuls le café (toutes variantes), le thé et l'infusion comptent.
// Alcool : valeurs PROVISOIRES, à valider avec Clara.

export interface DrinkValues {
  kcal?: number;
  proteins?: number;
  fats?: number;
  carbs?: number;
}

export interface DrinkSize extends DrinkValues {
  key: string;
  label?: string; // ex. « Canette », « Pinte » ; absent = volume seul
  ml: number;
}

export interface DrinkVariant {
  key: string;
  label: string;
  ref: string; // code CIQUAL : valeurs absentes et micronutriments
  refZero?: string; // code CIQUAL de la version « 0 % de sucres »
  sizes: DrinkSize[]; // une seule = pas de choix
  // Café au lait : café (fiche d'une autre variante, `coffeeVariant`) + lait au choix (CIQUAL)
  milk?: { coffeeVariant: string; coffeeMl: number; milkMl: number };
  // Case à cocher dont les valeurs s'ajoutent à celles de la taille (cocktail « avec jus de fruits »)
  addon?: { key: string; label: string; values: Required<DrinkValues> };
}

export interface Drink {
  key: string;
  label: string;
  emoji: string;
  unit: string; // « tasse », « verre »… (libellé du compteur)
  hydration: boolean;
  sugar?: boolean; // morceaux de sucre ajoutés possibles (fiche CIQUAL du sucre)
  variantLabel?: string;
  variants: DrinkVariant[]; // le premier est proposé par défaut (sauf `defaultVariant`) ; un seul = pas de choix
  defaultVariant?: string;
  zero?: { label: string; values: Required<DrinkValues> }; // case « 0 % de sucres » (remplace les valeurs de la taille)
  note?: string; // ex. « Valeurs moyennes : vérifier l'étiquette »
  provisional?: boolean; // valeurs à valider (alcool)
}

export interface Milk {
  key: string;
  label: string;
  ciqualCode: string;
}

export const SUGAR_LUMP_GRAMS = 5;
export const SUGAR_CIQUAL = '31016'; // Sucre blanc
export const MAX_SUGAR_LUMPS = 6;
export const MAX_COUNT = 10;

// Lait du café au lait : ½ écrémé par défaut
export const MILKS: Milk[] = [
  { key: 'semi', label: 'Lait ½ écrémé', ciqualCode: '19033' },
  { key: 'skimmed', label: 'Lait écrémé', ciqualCode: '19050' },
  { key: 'whole', label: 'Lait entier', ciqualCode: '19016' },
  { key: 'soy', label: 'Boisson au soja', ciqualCode: '18113' },
  { key: 'almond', label: 'Boisson à l’amande', ciqualCode: '18111' },
  { key: 'oat', label: 'Boisson à l’avoine', ciqualCode: '18899' },
  { key: 'coconut', label: 'Boisson à la noix de coco', ciqualCode: '18907' },
];

export const DRINKS: Drink[] = [
  {
    key: 'coffee',
    label: 'Café',
    emoji: '☕',
    unit: 'tasse',
    hydration: true,
    sugar: true,
    variantLabel: 'Café',
    variants: [
      { key: 'espresso', label: 'Expresso', ref: '18071', sizes: [{ key: 'cup', ml: 40, kcal: 0 }] },
      { key: 'long', label: 'Café allongé', ref: '18004', sizes: [{ key: 'cup', ml: 90, kcal: 0 }] },
      { key: 'noisette', label: 'Noisette', ref: '18071', sizes: [{ key: 'cup', ml: 60, kcal: 0 }] },
      // 50 ml de café + 110 ml de lait ½ écrémé
      { key: 'cappuccino', label: 'Cappuccino', ref: '18151', sizes: [{ key: 'cup', ml: 160, kcal: 55, proteins: 3.8, fats: 1.6, carbs: 5.5 }] },
      // 90 ml de café allongé + 110 ml de lait au choix
      { key: 'latte', label: 'Café au lait', ref: '18151', sizes: [{ key: 'cup', ml: 200 }], milk: { coffeeVariant: 'long', coffeeMl: 90, milkMl: 110 } },
    ],
  },
  {
    key: 'tea',
    label: 'Thé',
    emoji: '🍵',
    unit: 'tasse',
    hydration: true,
    sugar: true,
    variants: [{ key: 'tea', label: 'Thé', ref: '18020', sizes: [{ key: 'cup', ml: 250, kcal: 0 }] }],
  },
  {
    key: 'infusion',
    label: 'Infusion',
    emoji: '🌿',
    unit: 'tasse',
    hydration: true,
    sugar: true,
    variants: [{ key: 'infusion', label: 'Infusion', ref: '18022', sizes: [{ key: 'cup', ml: 250, kcal: 0 }] }],
  },
  {
    key: 'chocolate',
    label: 'Chocolat chaud',
    emoji: '🍫',
    unit: 'tasse',
    hydration: false,
    // 250 ml de lait ½ écrémé + 15 g de cacao (1 c. à soupe)
    variants: [{ key: 'chocolate', label: 'Chocolat chaud', ref: '18104', sizes: [{ key: 'cup', ml: 250, kcal: 230, proteins: 6.65, fats: 4.3, carbs: 41.4 }] }],
  },
  {
    key: 'milk',
    label: 'Lait',
    emoji: '🥛',
    unit: 'tasse',
    hydration: false,
    variantLabel: 'Lait',
    defaultVariant: 'semi',
    variants: (
      [
        ['skimmed', 'Lait écrémé', '19050'],
        ['semi', 'Lait ½ écrémé', '19033'],
        ['whole', 'Lait entier', '19016'],
      ] as const
    ).map(([key, label, ref]) => ({
      key,
      label,
      ref,
      sizes: [
        { key: 'cup', label: 'Tasse', ml: 250 },
        { key: 'bowl', label: 'Bol', ml: 400 },
      ],
    })),
  },
  {
    key: 'soda',
    label: 'Soda',
    emoji: '🥤',
    unit: 'verre',
    hydration: false,
    variantLabel: 'Type de soda',
    note: 'Valeurs moyennes : vérifiez l’étiquette.',
    zero: { label: '0 % de sucres', values: { kcal: 0, proteins: 0, fats: 0, carbs: 0 } },
    variants: (
      [
        ['cola', 'Cola', '18018', '18060'],
        ['lemonade', 'Limonade', '18010', '18035'],
        ['fruit', 'Soda aux fruits', '18049', '18340'],
        ['iced-tea', 'Thé glacé', '18075', '18065'],
      ] as const
    ).map(([key, label, ref, refZero]) => ({
      key,
      label,
      ref,
      refZero,
      sizes: [
        { key: 'glass', label: 'Verre', ml: 200, kcal: 85, carbs: 21 },
        { key: 'can', label: 'Canette', ml: 330, kcal: 140, carbs: 35 },
      ],
    })),
  },
  {
    key: 'juice',
    label: 'Jus de fruit',
    emoji: '🧃',
    unit: 'verre',
    hydration: false,
    note: 'Valeur moyenne : varie selon le fruit.',
    variants: [{ key: 'juice', label: 'Jus de fruit', ref: '2004', sizes: [{ key: 'glass', label: 'Verre', ml: 200, kcal: 100, proteins: 1, fats: 0, carbs: 20 }] }],
  },
  {
    key: 'chicory',
    label: 'Chicorée',
    emoji: '🫖',
    unit: 'tasse',
    hydration: false,
    // 250 ml d'eau + 10 g de chicorée
    variants: [{ key: 'chicory', label: 'Chicorée', ref: '18162', sizes: [{ key: 'cup', ml: 250, kcal: 22, proteins: 0, fats: 0, carbs: 5 }] }],
  },
  {
    key: 'energy',
    label: 'Boisson énergisante',
    emoji: '⚡',
    unit: 'canette',
    hydration: false,
    variants: [
      {
        key: 'energy',
        label: 'Boisson énergisante',
        ref: '18352',
        sizes: [
          { key: 'redbull', label: 'Red Bull', ml: 250, kcal: 110, carbs: 28 },
          { key: 'monster', label: 'Monster', ml: 500, kcal: 220, carbs: 60 },
        ],
      },
    ],
  },
  {
    key: 'syrup',
    label: 'Sirop',
    emoji: '🍹',
    unit: 'verre',
    hydration: false,
    zero: { label: '0 % de sucres', values: { kcal: 0, proteins: 0, fats: 0, carbs: 0 } },
    // 200 ml d'eau + 20 g de sirop
    variants: [{ key: 'syrup', label: 'Sirop à l’eau', ref: '18058', refZero: '18057', sizes: [{ key: 'glass', label: 'Verre', ml: 220, kcal: 70, proteins: 0, fats: 0, carbs: 17 }] }],
  },
  {
    key: 'alcohol',
    label: 'Alcool',
    emoji: '🍷',
    unit: 'verre',
    hydration: false,
    provisional: true,
    variantLabel: 'Boisson',
    variants: [
      { key: 'wine', label: 'Vin', ref: '5210', sizes: [{ key: 'glass', label: 'Verre', ml: 100, kcal: 70 }] },
      {
        key: 'beer',
        label: 'Bière ≈ 6 %',
        ref: '5010',
        sizes: [
          { key: 'half', label: 'Demi', ml: 250, kcal: 140, carbs: 10 },
          { key: 'pint', label: 'Pinte', ml: 500, kcal: 275, carbs: 20 },
          { key: 'bottle', label: 'Bouteille', ml: 330, kcal: 180, carbs: 13 },
        ],
      },
      { key: 'whisky', label: 'Whisky', ref: '1005', sizes: [{ key: 'shot', ml: 25, kcal: 70 }] },
      { key: 'champagne', label: 'Champagne', ref: '5207', sizes: [{ key: 'flute', label: 'Flûte', ml: 100, kcal: 70 }] },
      { key: 'digestif', label: 'Digestif', ref: '1023', sizes: [{ key: 'shot', ml: 25, kcal: 70 }] },
      {
        key: 'cocktail',
        label: 'Cocktail',
        ref: '1012',
        sizes: [{ key: 'glass', label: 'Verre', ml: 200, kcal: 200, carbs: 20 }],
        addon: { key: 'juice', label: 'Avec jus de fruits', values: { kcal: 100, proteins: 1, fats: 0, carbs: 20 } },
      },
    ],
  },
];

export const findDrink = (key: unknown) => DRINKS.find((d) => d.key === key);
export const defaultVariant = (d: Drink) => d.variants.find((v) => v.key === d.defaultVariant) ?? d.variants[0];
export const findMilk = (key: unknown) => MILKS.find((m) => m.key === key);

const sizeText = (s: DrinkSize) => (s.label ? `${s.label} ${s.ml} ml` : `${s.ml} ml`);

// Nom de la fiche au journal, ex. « Cola 0 % de sucres (Canette 330 ml) », « Cocktail avec jus de fruits (Verre 200 ml) »
export const drinkFoodName = (drink: Drink, variant: DrinkVariant, size: DrinkSize, zero: boolean, addon = false) =>
  `${variant.label}${zero && drink.zero ? ` ${drink.zero.label}` : ''}${addon && variant.addon ? ` ${variant.addon.label.toLowerCase()}` : ''} (${sizeText(size)})`;

export const drinkBarcode = (drink: Drink, variant: DrinkVariant, size: DrinkSize, zero: boolean, addon = false) =>
  `DRINK-${drink.key}-${variant.key}-${size.key}${zero ? '-zero' : ''}${addon && variant.addon ? `-${variant.addon.key}` : ''}`;

// Valeurs de Clara pour la portion (« 0 % de sucres » : celles de la case ; option cochée : ses valeurs
// s'ajoutent), clés absentes = non fournies
export const drinkValues = (drink: Drink, size: DrinkSize, zero: boolean, addon?: DrinkVariant['addon']): DrinkValues => {
  if (zero && drink.zero) return drink.zero.values;
  const { kcal, proteins, fats, carbs } = size;
  const base: DrinkValues = Object.fromEntries(Object.entries({ kcal, proteins, fats, carbs }).filter(([, v]) => v !== undefined));
  if (!addon) return base;
  const keys = ['kcal', 'proteins', 'fats', 'carbs'] as const;
  return Object.fromEntries(keys.map((k) => [k, (base[k] ?? 0) + addon.values[k]]));
};
