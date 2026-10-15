// Étiquettes cliniques attribuées par Clara à un patient, et nutriments que chacune fait suivre.
// Source unique : le front récupère le catalogue (GET /api/tags) et les objectifs calculés
// (nutrientTargets) depuis l'API, il ne duplique aucune valeur.
//
// Les valeurs de référence sont des valeurs par défaut (ANSES / OMS) À FAIRE CONFIRMER par Clara.

import type { PatientTag, Sex } from '@prisma/client';

// Clés = colonnes de la table foods (valeurs pour 100 g), sauf carbs qui existe déjà.
export type NutrientKey =
  | 'carbs'
  | 'sugars'
  | 'saturatedFat'
  | 'salt'
  | 'potassium'
  | 'iron'
  | 'vitaminC'
  | 'folate'
  | 'vitaminD'
  | 'calcium';

// max = à ne pas dépasser, min = à atteindre
type Kind = 'max' | 'min';

interface Profile {
  sex: Sex;
  age: number;
  targetCalories: number | null;
  targetCarbs: number | null;
}

interface NutrientDef {
  label: string;
  unit: 'g' | 'mg' | 'µg';
  kind: Kind;
  target: (p: Profile) => number | null;
  reference: string;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export const NUTRIENTS: Record<NutrientKey, NutrientDef> = {
  carbs: {
    label: 'Glucides',
    unit: 'g',
    kind: 'max',
    target: (p) => p.targetCarbs,
    reference: 'objectif glucides du patient (AET)',
  },
  sugars: {
    label: 'Sucres',
    unit: 'g',
    kind: 'max',
    target: (p) => (p.targetCalories ? round1((p.targetCalories * 0.1) / 4) : null),
    reference: '≤ 10 % de l’AET (OMS)',
  },
  saturatedFat: {
    label: 'Acides gras saturés',
    unit: 'g',
    kind: 'max',
    target: (p) => (p.targetCalories ? round1((p.targetCalories * 0.1) / 9) : null),
    reference: '≤ 10 % de l’AET',
  },
  salt: { label: 'Sel', unit: 'g', kind: 'max', target: () => 5, reference: '≤ 5 g/j (OMS)' },
  potassium: { label: 'Potassium', unit: 'mg', kind: 'max', target: () => 2500, reference: 'restriction ≤ 2 500 mg/j (à adapter au DFG)' },
  iron: {
    label: 'Fer',
    unit: 'mg',
    kind: 'min',
    target: (p) => (p.sex === 'FEMALE' ? 16 : 11),
    reference: 'ANSES : 16 mg (femme), 11 mg (homme)',
  },
  vitaminC: { label: 'Vitamine C', unit: 'mg', kind: 'min', target: () => 130, reference: 'ANSES : 130 mg/j chez le fumeur' },
  folate: { label: 'Vitamine B9 (folates)', unit: 'µg', kind: 'min', target: () => 400, reference: '400 µg/j avant et pendant la grossesse' },
  vitaminD: { label: 'Vitamine D', unit: 'µg', kind: 'min', target: () => 15, reference: 'ANSES : 15 µg/j' },
  calcium: {
    label: 'Calcium',
    unit: 'mg',
    kind: 'min',
    target: (p) => (p.age < 18 ? 1150 : p.age < 25 ? 1000 : 950),
    reference: 'ANSES : 1 150 mg (< 18 ans), 1 000 mg (18-24 ans), 950 mg ensuite',
  },
};

export const TAGS: Record<PatientTag, { label: string; nutrients: NutrientKey[] }> = {
  MCV: { label: 'Maladie cardiovasculaire', nutrients: ['salt', 'saturatedFat'] },
  RENAL_FAILURE: { label: 'Insuffisance rénale / DFG', nutrients: ['salt', 'potassium'] },
  DIABETES: { label: 'Diabète', nutrients: ['carbs', 'sugars'] },
  CHOLESTEROL: { label: 'Cholestérol / Triglycérides', nutrients: ['saturatedFat'] },
  CYCLE_DISORDERS: { label: 'Troubles du cycle', nutrients: ['iron'] },
  VEGETARIAN: { label: 'Végétarien', nutrients: ['iron'] },
  VEGAN: { label: 'Végane', nutrients: ['iron'] },
  SMOKER: { label: 'Fumeur', nutrients: ['vitaminC'] },
  PRECONCEPTION: { label: 'Pré-conception', nutrients: ['folate'] },
  PREGNANT: { label: 'Femme enceinte', nutrients: ['folate', 'iron'] },
  CHILD: { label: 'Enfant', nutrients: ['vitaminD', 'calcium'] },
  OSTEOPOROSIS: { label: 'Ostéoporose', nutrients: ['vitaminD', 'calcium'] },
  MENOPAUSE: { label: 'Ménopause', nutrients: ['vitaminD', 'calcium'] },
  ATHLETE: { label: 'Sportif', nutrients: ['vitaminD', 'calcium'] },
};

export const TAG_KEYS = Object.keys(TAGS) as PatientTag[];

export interface NutrientTarget {
  key: NutrientKey;
  label: string;
  unit: string;
  kind: Kind;
  target: number;
  reference: string;
  tags: string[]; // libellés des étiquettes qui ont activé ce suivi
}

// Nutriments suivis pour un patient : union des nutriments de ses étiquettes, dans l'ordre du catalogue.
export function nutrientTargets(user: Profile & { tags: PatientTag[] }): NutrientTarget[] {
  return (Object.keys(NUTRIENTS) as NutrientKey[]).flatMap((key) => {
    const tags = user.tags.filter((t) => TAGS[t].nutrients.includes(key)).map((t) => TAGS[t].label);
    const def = NUTRIENTS[key];
    const target = def.target(user);
    if (tags.length === 0 || target === null) return [];
    return [{ key, label: def.label, unit: def.unit, kind: def.kind, target, reference: def.reference, tags }];
  });
}

// Catalogue envoyé au front (éditeur d'étiquettes de Clara)
export const tagCatalog = () =>
  TAG_KEYS.map((key) => ({ key, label: TAGS[key].label, nutrients: TAGS[key].nutrients.map((n) => NUTRIENTS[n].label) }));
