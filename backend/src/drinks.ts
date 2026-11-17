// Boissons de l'hydratation (patient) : chaque boisson ajoute son volume à l'hydratation du jour
// et les aliments CIQUAL correspondants au journal (codes CIQUAL, valeurs pour 100 g, 1 ml ≈ 1 g).
// Le front récupère ce catalogue par GET /api/drinks : il ne duplique aucune valeur.
//
// Alcool : saisi en doses (verre standard ≈ 10 g d'alcool pur). Volumes par dose PROVISOIRES,
// à vérifier avec Clara. L'alcool ne compte pas dans l'hydratation.

export interface DrinkVariant {
  key: string;
  label: string;
  ciqualCode: string;
  doseMl?: number; // alcool : volume d'une dose
}

export interface Drink {
  key: string;
  label: string;
  emoji: string;
  kind: 'volume' | 'doses';
  defaultMl?: number; // boissons au volume : contenance proposée
  sizes?: number[]; // contenances proposées (ml)
  sugar?: boolean; // sucre ajouté possible (morceaux de 5 g)
  hydration: boolean; // compte dans l'hydratation du jour
  variants: DrinkVariant[]; // le premier est proposé par défaut ; un seul = pas de choix
  variantLabel?: string; // ex. « Type de soda »
  provisional?: boolean; // valeurs à vérifier (alcool)
}

export const SUGAR_LUMP_GRAMS = 5;
export const SUGAR_CIQUAL = '31016'; // Sucre blanc
export const MAX_SUGAR_LUMPS = 6;
export const MAX_DOSES = 10;
export const MAX_DRINK_ML = 1500;

const CUP = [100, 150, 250, 330];
const GLASS = [150, 250, 330, 500];

export const DRINKS: Drink[] = [
  {
    key: 'tea',
    label: 'Thé',
    emoji: '🍵',
    kind: 'volume',
    defaultMl: 250,
    sizes: CUP,
    sugar: true,
    hydration: true,
    variantLabel: 'Thé',
    variants: [
      { key: 'black', label: 'Thé noir', ciqualCode: '18154' },
      { key: 'green', label: 'Thé vert', ciqualCode: '18155' },
      { key: 'plain', label: 'Thé (sans précision)', ciqualCode: '18020' },
    ],
  },
  {
    key: 'coffee',
    label: 'Café',
    emoji: '☕',
    kind: 'volume',
    defaultMl: 150,
    sizes: [40, 100, 150, 250],
    sugar: true,
    hydration: true,
    variantLabel: 'Café',
    variants: [
      { key: 'filter', label: 'Café filtre', ciqualCode: '18004' },
      { key: 'espresso', label: 'Expresso', ciqualCode: '18071' },
      { key: 'instant', label: 'Café soluble', ciqualCode: '18073' },
      { key: 'decaf', label: 'Décaféiné', ciqualCode: '18070' },
    ],
  },
  {
    key: 'latte',
    label: 'Café au lait',
    emoji: '🥛',
    kind: 'volume',
    defaultMl: 250,
    sizes: CUP,
    sugar: true,
    hydration: true,
    variants: [{ key: 'latte', label: 'Café au lait / crème / cappuccino', ciqualCode: '18151' }],
  },
  {
    key: 'chocolate',
    label: 'Chocolat chaud',
    emoji: '🍫',
    kind: 'volume',
    defaultMl: 250,
    sizes: CUP,
    hydration: true,
    variants: [{ key: 'chocolate', label: 'Chocolat chaud (lait demi-écrémé, sucré)', ciqualCode: '18104' }],
  },
  {
    key: 'syrup',
    label: 'Sirop',
    emoji: '🧃',
    kind: 'volume',
    defaultMl: 250,
    sizes: GLASS,
    hydration: true,
    variantLabel: 'Sirop',
    variants: [
      { key: 'sugared', label: 'Sirop à l’eau (sucré)', ciqualCode: '18058' },
      { key: 'zero', label: 'Sirop 0 % (édulcorants)', ciqualCode: '18057' },
    ],
  },
  {
    key: 'infusion',
    label: 'Infusion',
    emoji: '🌿',
    kind: 'volume',
    defaultMl: 250,
    sizes: CUP,
    sugar: true,
    hydration: true,
    variants: [{ key: 'infusion', label: 'Tisane / infusion', ciqualCode: '18022' }],
  },
  {
    key: 'soda',
    label: 'Soda',
    emoji: '🥤',
    kind: 'volume',
    defaultMl: 330,
    sizes: [150, 250, 330, 500],
    hydration: true,
    variantLabel: 'Type de soda',
    variants: [
      { key: 'cola', label: 'Cola', ciqualCode: '18018' },
      { key: 'cola-zero', label: 'Cola zéro / light', ciqualCode: '18060' },
      { key: 'lemonade', label: 'Limonade', ciqualCode: '18010' },
      { key: 'lemonade-zero', label: 'Limonade zéro', ciqualCode: '18035' },
      { key: 'fruit', label: 'Soda aux fruits (orange…)', ciqualCode: '18049' },
      { key: 'fruit-zero', label: 'Soda aux fruits zéro', ciqualCode: '18340' },
      { key: 'iced-tea', label: 'Thé glacé', ciqualCode: '18075' },
      { key: 'tonic', label: 'Tonic', ciqualCode: '18344' },
      { key: 'energy', label: 'Boisson énergisante', ciqualCode: '18352' },
      { key: 'diabolo', label: 'Diabolo', ciqualCode: '18039' },
    ],
  },
  {
    key: 'alcohol',
    label: 'Alcool',
    emoji: '🍷',
    kind: 'doses',
    hydration: false,
    provisional: true,
    variantLabel: 'Boisson',
    // Une dose = un verre standard (≈ 10 g d'alcool) : volumes provisoires, à vérifier avec Clara
    variants: [
      { key: 'red-wine', label: 'Vin rouge', ciqualCode: '5214', doseMl: 100 },
      { key: 'white-wine', label: 'Vin blanc', ciqualCode: '5215', doseMl: 100 },
      { key: 'rose-wine', label: 'Vin rosé', ciqualCode: '5216', doseMl: 100 },
      { key: 'champagne', label: 'Champagne', ciqualCode: '5207', doseMl: 100 },
      { key: 'beer', label: 'Bière (4-5°)', ciqualCode: '5001', doseMl: 250 },
      { key: 'strong-beer', label: 'Bière forte (> 8°)', ciqualCode: '5002', doseMl: 125 },
      { key: 'cider', label: 'Cidre', ciqualCode: '5003', doseMl: 250 },
      { key: 'aperitif', label: 'Apéritif (vermouth, porto…)', ciqualCode: '1007', doseMl: 70 },
      { key: 'pastis', label: 'Pastis', ciqualCode: '1000', doseMl: 25 },
      { key: 'whisky', label: 'Whisky', ciqualCode: '1005', doseMl: 30 },
      { key: 'vodka', label: 'Vodka', ciqualCode: '1008', doseMl: 30 },
      { key: 'rum', label: 'Rhum', ciqualCode: '1004', doseMl: 30 },
      { key: 'gin', label: 'Gin', ciqualCode: '1002', doseMl: 30 },
      { key: 'liqueur', label: 'Liqueur', ciqualCode: '1003', doseMl: 30 },
    ],
  },
];

export const findDrink = (key: unknown) => DRINKS.find((d) => d.key === key);
