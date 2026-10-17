export type Sex = 'MALE' | 'FEMALE';

const round1 = (n: number) => Math.round(n * 10) / 10;

// La taille peut être saisie en cm (175) ou en m (1.75).
export const heightToMeters = (height: number) => (height > 3 ? height / 100 : height);

// Métabolisme de base, formule de Black et al. (1996), résultat en kcal/jour.
export function baseMetabolismKcal(params: { weightKg: number; heightM: number; age: number; sex: Sex }): number {
  const { weightKg, heightM, age, sex } = params;
  const coeff = sex === 'FEMALE' ? 0.963 : 1.083;
  const mbMj = coeff * Math.pow(weightKg, 0.48) * Math.pow(heightM, 0.5) * Math.pow(age, -0.13);
  return mbMj / 0.004184;
}

// Répartition standard validée par Clara (en % de l'AET) et objectif fibres (g/j)
export const MACRO_STANDARD = { protein: 15, carb: 50, fat: 35 };
export const FIBER_STANDARD = 25;

export type MacroSplit = typeof MACRO_STANDARD;

// Réglages d'un patient : surcharges de Clara, sinon valeurs standard
export interface MacroSettings {
  macroProteinPct: number | null;
  macroCarbPct: number | null;
  macroFatPct: number | null;
  fiberGoal: number | null;
}

export function macroSettings(u: MacroSettings): { split: MacroSplit; fiber: number } {
  const custom = u.macroProteinPct !== null && u.macroCarbPct !== null && u.macroFatPct !== null;
  return {
    split: custom ? { protein: u.macroProteinPct!, carb: u.macroCarbPct!, fat: u.macroFatPct! } : MACRO_STANDARD,
    fiber: u.fiberGoal ?? FIBER_STANDARD,
  };
}

// Objectifs journaliers à partir de l'AET (= MB × NAP) :
// kcal × % ÷ 4 pour les protéines et les glucides, ÷ 9 pour les lipides.
export function computeTargets(aet: number, split: MacroSplit = MACRO_STANDARD, fiber = FIBER_STANDARD) {
  return {
    targetCalories: Math.round(aet),
    targetProteins: round1((aet * split.protein) / 100 / 4),
    targetCarbs: round1((aet * split.carb) / 100 / 4),
    targetFats: round1((aet * split.fat) / 100 / 9),
    targetFiber: round1(fiber),
  };
}

// Recalcul complet après un changement de poids, de NAP ou de réglages : MB (formule de Black),
// puis, si un NAP est attribué, AET = MB × NAP et objectifs macros.
export function recomputeProfile(p: {
  weightKg: number;
  heightM: number;
  age: number;
  sex: Sex;
  nap: number | null;
  settings: MacroSettings;
}) {
  const baseMetabolism = baseMetabolismKcal({ weightKg: p.weightKg, heightM: p.heightM, age: p.age, sex: p.sex });
  const { split, fiber } = macroSettings(p.settings);
  return {
    weight: p.weightKg,
    baseMetabolism,
    nap: p.nap,
    ...(p.nap ? computeTargets(baseMetabolism * p.nap, split, fiber) : {}),
  };
}
