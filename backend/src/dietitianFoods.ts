// Aliments créés par Clara (source DIETITIAN, « Mes recettes et aliments ») : nom, macros pour 100 g,
// micronutriments facultatifs (fibres, sel, fer, calcium). Publics : recherchables par tous les patients
// (encart « Aliments créés par Clara »). Kcal calculées à partir des macros : P × 4 + G × 4 + L × 9
// (les fibres ne comptent pas). Utilisé dans un journal ou une recette : archivé au lieu d'être supprimé.

export interface DietitianFoodInput {
  name: string;
  calories: number;
  proteins: number;
  carbs: number;
  fats: number;
  fiber: number | null;
  salt: number | null;
  iron: number | null;
  calcium: number | null;
}

export const kcalFromMacros = (p: number, c: number, f: number) => Math.round((p * 4 + c * 4 + f * 9) * 10) / 10;

export function parseDietitianFood(body: any): DietitianFoodInput | { error: string; field?: string } {
  const name = typeof body?.name === 'string' ? body.name.trim().replace(/\s+/g, ' ').slice(0, 120) : '';
  if (!name) return { error: 'Le nom de l’aliment est obligatoire.', field: 'name' };

  // Nombre ≥ 0 et ≤ max ; null si facultatif et vide ; undefined = invalide
  const num = (key: string, max: number, optional = false) => {
    const v = body?.[key];
    if (optional && (v === null || v === undefined || v === '')) return null;
    const x = typeof v === 'string' ? Number(v.replace(',', '.')) : Number(v);
    return Number.isFinite(x) && x >= 0 && x <= max ? Math.round(x * 1000) / 1000 : undefined;
  };
  const values = {
    proteins: num('proteins', 100),
    carbs: num('carbs', 100),
    fats: num('fats', 100),
    fiber: num('fiber', 100, true),
    salt: num('salt', 100, true),
    iron: num('iron', 1000, true), // mg
    calcium: num('calcium', 5000, true), // mg
  };
  const invalid = Object.entries(values).find(([, v]) => v === undefined);
  if (invalid) return { error: 'Valeur nutritionnelle invalide.', field: invalid[0] };
  const v = values as { [K in keyof typeof values]: number | null };
  if (v.proteins! + v.carbs! + v.fats! + (v.fiber ?? 0) > 100.5) return { error: 'Protéines + glucides + lipides + fibres dépassent 100 g pour 100 g.' };
  return {
    name,
    calories: kcalFromMacros(v.proteins!, v.carbs!, v.fats!),
    proteins: v.proteins!,
    carbs: v.carbs!,
    fats: v.fats!,
    fiber: v.fiber,
    salt: v.salt,
    iron: v.iron,
    calcium: v.calcium,
  };
}
