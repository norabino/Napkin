// Étiquettes cliniques attribuées par Clara à un patient, et nutriments que chacune fait suivre.
// Source unique : le front récupère le catalogue (GET /api/tags) et les objectifs calculés
// (nutrientTargets) depuis l'API, il ne duplique aucune valeur.
//
// Repères standard validés par Clara (18/10/2026). Elle peut les surcharger pour un patient
// (users.nutrientOverrides) : AGS et sucres en % de l'AET, les autres dans leur unité.

import type { PatientTag, Prisma, Sex } from '@prisma/client';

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
  targetCalories: number | null;
  targetCarbs: number | null;
  nutrientOverrides: Prisma.JsonValue;
}

interface NutrientDef {
  label: string;
  unit: 'g' | 'mg' | 'µg';
  kind: Kind;
  // Paramètre réglable : valeur absolue (dans `unit`) ou pourcentage de l'AET (converti en g)
  param: { type: 'abs' } | { type: 'pctAet'; kcalPerGram: number } | { type: 'macro' };
  standard: (p: Profile) => number | null; // dans l'unité du paramètre
  reference: string;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export const NUTRIENTS: Record<NutrientKey, NutrientDef> = {
  carbs: {
    label: 'Glucides',
    unit: 'g',
    kind: 'max',
    param: { type: 'macro' },
    standard: (p) => p.targetCarbs,
    reference: 'objectif glucides du patient (répartition des macros)',
  },
  sugars: { label: 'Sucres', unit: 'g', kind: 'max', param: { type: 'pctAet', kcalPerGram: 4 }, standard: () => 10, reference: '% de l’AET' },
  saturatedFat: {
    label: 'Acides gras saturés',
    unit: 'g',
    kind: 'max',
    param: { type: 'pctAet', kcalPerGram: 9 },
    standard: () => 12,
    reference: '% de l’AET',
  },
  salt: { label: 'Sel', unit: 'g', kind: 'max', param: { type: 'abs' }, standard: () => 5, reference: 'plafond' },
  potassium: { label: 'Potassium', unit: 'mg', kind: 'max', param: { type: 'abs' }, standard: () => 3500, reference: 'plafond à ne pas dépasser' },
  iron: {
    label: 'Fer',
    unit: 'mg',
    kind: 'min',
    param: { type: 'abs' },
    standard: (p) => (p.sex === 'FEMALE' ? 16 : 11),
    reference: '11 mg (homme) / 16 mg (femme)',
  },
  vitaminC: { label: 'Vitamine C', unit: 'mg', kind: 'min', param: { type: 'abs' }, standard: () => 110, reference: 'minimum' },
  folate: { label: 'Vitamine B9 (folates)', unit: 'µg', kind: 'min', param: { type: 'abs' }, standard: () => 330, reference: 'minimum' },
  vitaminD: { label: 'Vitamine D', unit: 'µg', kind: 'min', param: { type: 'abs' }, standard: () => 15, reference: 'minimum' },
  calcium: { label: 'Calcium', unit: 'mg', kind: 'min', param: { type: 'abs' }, standard: () => 950, reference: 'minimum, quel que soit l’âge' },
};

export const OVERRIDABLE_NUTRIENTS = (Object.keys(NUTRIENTS) as NutrientKey[]).filter((k) => NUTRIENTS[k].param.type !== 'macro');

// Surcharge posée par Clara pour ce nutriment (null = standard)
function overrideOf(p: Profile, key: NutrientKey): number | null {
  const o = p.nutrientOverrides;
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const v = (o as Record<string, unknown>)[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

// Valeur du paramètre (surcharge ou standard) → objectif dans l'unité du nutriment
function resolve(p: Profile, key: NutrientKey) {
  const def = NUTRIENTS[key];
  const override = def.param.type === 'macro' ? null : overrideOf(p, key);
  const value = override ?? def.standard(p);
  let target: number | null = value;
  if (value !== null && def.param.type === 'pctAet') {
    target = p.targetCalories ? round1((p.targetCalories * value) / 100 / def.param.kcalPerGram) : null;
  }
  return { value, override, target };
}

// Réglages éditables par Clara sur la fiche (tous les nutriments surchargeables)
export function nutrientSettings(p: Profile) {
  return OVERRIDABLE_NUTRIENTS.map((key) => {
    const def = NUTRIENTS[key];
    return {
      key,
      label: def.label,
      kind: def.kind,
      paramUnit: def.param.type === 'pctAet' ? '% AET' : def.unit,
      standard: def.standard(p),
      override: overrideOf(p, key),
    };
  });
}

export const TAGS: Record<PatientTag, { label: string; nutrients: NutrientKey[] }> = {
  MCV: { label: 'Maladie cardiovasculaire', nutrients: ['salt', 'saturatedFat'] },
  RENAL_FAILURE: { label: 'Insuffisance rénale / DFG', nutrients: ['salt', 'potassium'] },
  DIABETES: { label: 'Diabète', nutrients: ['carbs', 'sugars'] },
  CHOLESTEROL: { label: 'Cholestérol / Triglycérides', nutrients: ['saturatedFat'] },
  CYCLE_DISORDERS: { label: 'Troubles du cycle', nutrients: ['iron'] },
  VEGETARIAN: { label: 'Végétarien', nutrients: ['iron'] },
  VEGAN: { label: 'Végan', nutrients: ['iron'] },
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
  overridden: boolean; // repère personnalisé par Clara
  tags: string[]; // libellés des étiquettes qui ont activé ce suivi (vide côté patient, ou repère posé sans étiquette)
}

// Nutriments suivis pour un patient, dans l'ordre du catalogue : ceux de ses étiquettes, plus ceux
// dont Clara a posé un repère personnalisé (un repère posé = un nutriment suivi).
export function nutrientTargets(user: Profile & { tags: PatientTag[] }): NutrientTarget[] {
  return (Object.keys(NUTRIENTS) as NutrientKey[]).flatMap((key) => {
    const tags = user.tags.filter((t) => TAGS[t].nutrients.includes(key)).map((t) => TAGS[t].label);
    const def = NUTRIENTS[key];
    const { value, override, target } = resolve(user, key);
    if ((tags.length === 0 && override === null) || target === null || value === null) return [];
    const reference = def.param.type === 'pctAet' ? `${value} % de l’AET` : def.reference;
    return [{ key, label: def.label, unit: def.unit, kind: def.kind, target, reference, overridden: override !== null, tags }];
  });
}

// Version envoyée au patient : sans les libellés de pathologie des étiquettes
export const patientNutrientTargets = (user: Profile & { tags: PatientTag[] }) => nutrientTargets(user).map((t) => ({ ...t, tags: [] }));

// Catalogue envoyé au front (éditeur d'étiquettes de Clara)
export const tagCatalog = () =>
  TAG_KEYS.map((key) => ({ key, label: TAGS[key].label, nutrients: TAGS[key].nutrients.map((n) => NUTRIENTS[n].label) }));
