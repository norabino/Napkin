export type Sex = 'MALE' | 'FEMALE';
export type Goal = 'WEIGHT_LOSS' | 'MUSCLE_GAIN';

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

// Objectifs journaliers à partir de l'AET (= MB × NAP) :
// - protéines : 1,6 g/kg en perte de poids, 2,0 g/kg en prise de masse (plafonnées à 30 % de l'AET)
// - lipides : 30 % de l'AET
// - glucides : le reste des calories
export function computeTargets(aet: number, weightKg: number, goal: Goal) {
  const proteinPerKg = goal === 'MUSCLE_GAIN' ? 2.0 : 1.6;
  const proteins = Math.min(weightKg * proteinPerKg, (aet * 0.3) / 4);
  const fats = (aet * 0.3) / 9;
  const carbs = Math.max(0, (aet - proteins * 4 - fats * 9) / 4);

  return {
    targetCalories: Math.round(aet),
    targetProteins: round1(proteins),
    targetCarbs: round1(carbs),
    targetFats: round1(fats),
  };
}

// Recalcul complet après un changement de poids ou de NAP : MB (formule de Black),
// puis, si un NAP est attribué, AET = MB × NAP et objectifs macros.
export function recomputeProfile(p: { weightKg: number; heightM: number; age: number; sex: Sex; goal: Goal; nap: number | null }) {
  const baseMetabolism = baseMetabolismKcal({ weightKg: p.weightKg, heightM: p.heightM, age: p.age, sex: p.sex });
  return {
    weight: p.weightKg,
    baseMetabolism,
    nap: p.nap,
    ...(p.nap ? computeTargets(baseMetabolism * p.nap, p.weightKg, p.goal) : {}),
  };
}
