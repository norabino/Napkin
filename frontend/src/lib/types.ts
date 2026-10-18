export type Role = 'PATIENT' | 'DIETITIAN' | 'ADMIN';
export type Sex = 'MALE' | 'FEMALE';
export type MealType = 'BREAKFAST' | 'LUNCH' | 'DINNER' | 'SNACK';
export type PatientTag = string; // clé d'étiquette (catalogue : GET /api/tags, défini dans backend/src/tags.ts)

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  age: number;
  weight: number;
  height: number;
  sex: Sex;
  role: Role;
  status: 'PENDING' | 'ACTIVE' | 'ARCHIVED'; // ARCHIVED : fin de prise en charge (plus de Discussions ni de RDV)
  archivedAt?: string | null;
  baseMetabolism: number | null;
  pinnedReminder: string | null;
  nap: number | null;
  avatarUpdatedAt: string | null; // null = pas de photo (initiales affichées)
  targetCalories: number;
  targetProteins: number;
  targetCarbs: number;
  targetFats: number;
  targetFiber: number;
  // Surcharges de Clara (null = repère standard)
  macroProteinPct: number | null;
  macroCarbPct: number | null;
  macroFatPct: number | null;
  fiberGoal: number | null;
  nutrientOverrides: Record<string, number> | null;
  tags: PatientTag[];
}

// Étiquette du catalogue (GET /api/tags)
export interface TagInfo {
  key: PatientTag;
  label: string;
  nutrients: string[]; // libellés des nutriments suivis
}

// Micronutriments pour 100 g dans Food (null = valeur inconnue)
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

// Nutriment suivi pour un patient, selon ses étiquettes (calculé par le backend)
export interface NutrientTarget {
  key: NutrientKey;
  label: string;
  unit: string;
  kind: 'max' | 'min'; // max = à ne pas dépasser, min = à atteindre
  target: number;
  reference: string;
  overridden: boolean; // repère personnalisé par Clara pour ce patient
  tags: string[]; // libellés des étiquettes à l'origine du suivi
}

// Repères et répartition des macros d'un patient (fiche, réglables par Clara)
export interface NutritionSettings {
  macros: {
    split: { protein: number; carb: number; fat: number };
    fiber: number;
    standard: { protein: number; carb: number; fat: number };
    fiberStandard: number;
    custom: boolean;
    customFiber: boolean;
  };
  nutrients: {
    key: NutrientKey;
    label: string;
    kind: 'max' | 'min';
    paramUnit: string; // 'g' | 'mg' | 'µg' | '% AET'
    standard: number | null;
    override: number | null;
  }[];
}

export interface WeightEntry {
  id: string;
  weight: number;
  date: string;
  source: 'CABINET' | 'HOME'; // cabinet (Clara) : recalcule MB / AET ; maison (patient) : affichée seulement
}

// Activité sportive régulière du patient
export interface Activity {
  id: string;
  name: string;
  minutes: number;
}

// 90 → « 1 h 30 », 45 → « 45 min »
export const formatDuration = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`;
};

export interface PatientNote {
  id: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

// Fiche patient vue par la diététicienne (GET /api/users/:id)
export interface PatientDetail {
  patient: User & { createdAt: string };
  weights: WeightEntry[];
  notes: PatientNote[];
  activities: Activity[];
  nutrientTargets: NutrientTarget[];
  settings: NutritionSettings;
}

export interface Food {
  id: string;
  name: string;
  brand?: string | null;
  calories: number;
  proteins: number;
  carbs: number;
  fats: number;
  fiber?: number | null; // g/100 g (0 si inconnu)
  source: string;
  saturatedFat?: number | null;
  sugars?: number | null;
  salt?: number | null;
  potassium?: number | null;
  iron?: number | null;
  vitaminC?: number | null;
  folate?: number | null;
  vitaminD?: number | null;
  calcium?: number | null;
}

export interface MealItem {
  id: string;
  mealType: MealType;
  weightInGrams: number;
  food: Food;
  // Ingrédient d'une recette consommée (null = aliment ajouté seul)
  loggedRecipe: { id: string; name: string; portions: number; recipeId: string | null } | null;
}

export interface Notification {
  id: string;
  message: string;
  type: string;
  patientId: string | null;
  read: boolean;
  createdAt: string;
}

export const MEAL_LABELS: Record<MealType, string> = {
  BREAKFAST: 'Petit-déjeuner',
  LUNCH: 'Déjeuner',
  DINNER: 'Dîner',
  SNACK: 'Collation',
};

// Macros d'une portion à partir des valeurs pour 100 g
export function portionMacros(food: Food, grams: number) {
  const r = grams / 100;
  return {
    calories: food.calories * r,
    proteins: food.proteins * r,
    carbs: food.carbs * r,
    fats: food.fats * r,
    fiber: (food.fiber ?? 0) * r,
  };
}

// Totaux d'une liste de lignes du journal (kcal, macros, fibres)
export function sumMacros(items: { food: Food; weightInGrams: number }[]) {
  return items.reduce(
    (acc, i) => {
      const m = portionMacros(i.food, i.weightInGrams);
      return {
        calories: acc.calories + m.calories,
        proteins: acc.proteins + m.proteins,
        carbs: acc.carbs + m.carbs,
        fats: acc.fats + m.fats,
        fiber: acc.fiber + m.fiber,
      };
    },
    { calories: 0, proteins: 0, carbs: 0, fats: 0, fiber: 0 }
  );
}

// Ligne de la liste de courses (GET /api/shopping)
export interface ShoppingItem {
  id: string;
  grams: number;
  checked: boolean;
  food: { id: string; name: string; brand: string | null };
}

// 850 g → « 850 g », 1 250 g → « 1,25 kg »
export const formatGrams = (g: number) =>
  g >= 1000 ? `${(g / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} kg` : `${Math.round(g).toLocaleString('fr-FR')} g`;

// Résumé d'un jour renseigné (GET /api/history, GET /api/users/:id/history)
export interface HistoryDay {
  date: string; // AAAA-MM-JJ
  water: number | null;
  items: number;
  calories: number;
  proteins: number;
  carbs: number;
  fats: number;
  fiber: number;
}

// Appréciation de l'hydratation (repères de Clara) : < 1 L insuffisant, ≥ 1 L correct, ≥ 1,5 L satisfaisant
export function hydrationLevel(liters: number | null) {
  if (liters === null) return null;
  if (liters >= 1.5) return { label: 'Satisfaisant', tone: 'ok' as const };
  if (liters >= 1) return { label: 'Correct', tone: 'warn' as const };
  return { label: 'Insuffisant', tone: 'bad' as const };
}

// Date locale du jour au format AAAA-MM-JJ (et non UTC, sinon décalage après 22 h/minuit)
export function todayKey(d = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function defaultMealType(d = new Date()): MealType {
  const h = d.getHours();
  if (h < 11) return 'BREAKFAST';
  if (h < 15) return 'LUNCH';
  if (h < 18) return 'SNACK';
  return 'DINNER';
}

// IMC = poids (kg) / taille² (m) et classes de l'OMS
export function bmi(weightKg: number, heightM: number) {
  return weightKg / (heightM * heightM);
}

export function bmiCategory(value: number) {
  if (value < 18.5) return 'Maigreur';
  if (value < 25) return 'Corpulence normale';
  if (value < 30) return 'Surpoids';
  if (value < 35) return 'Obésité modérée';
  if (value < 40) return 'Obésité sévère';
  return 'Obésité morbide';
}

// Quantité consommée d'un nutriment sur la journée ; `missing` = aliments sans valeur connue
// (comptés pour 0, signalés pour ne pas faire croire à un apport nul).
export function nutrientIntake(items: MealItem[], key: NutrientKey) {
  let total = 0;
  let missing = 0;
  for (const item of items) {
    const per100 = item.food[key];
    if (per100 === null || per100 === undefined) missing++;
    else total += (per100 * item.weightInGrams) / 100;
  }
  return { total, missing };
}

// Personne affichée dans les discussions et les rendez-vous
export interface Person {
  id: string;
  firstName: string;
  lastName: string;
  role: Role;
  avatarUpdatedAt: string | null;
}

export interface Message {
  id: string;
  senderId: string;
  receiverId: string;
  content: string;
  createdAt: string;
  readAt: string | null;
  sender: Person;
  recipeId: string | null;
  recipe: Recipe | null; // recette partagée par Clara (null si supprimée depuis)
}

// GET /api/messages/conversations
export interface Conversation {
  user: Person;
  lastMessage: (Omit<Message, 'sender' | 'recipe'> & { recipe: { name: string } | null }) | null;
  unread: number;
}

export interface RecipeIngredient {
  id: string;
  foodId: string;
  weightInGrams: number;
  food: Food;
}

export type RecipeCategory = 'BREAKFAST' | 'SNACK' | 'MEAL';

export const RECIPE_CATEGORY_LABELS: Record<RecipeCategory, string> = {
  BREAKFAST: 'Petit-déjeuner',
  SNACK: 'Collation',
  MEAL: 'Repas',
};

// Repas proposé par défaut quand on consomme une recette de cette catégorie
export function mealTypeForCategory(category: RecipeCategory, d = new Date()): MealType {
  if (category === 'BREAKFAST') return 'BREAKFAST';
  if (category === 'SNACK') return 'SNACK';
  return d.getHours() < 16 ? 'LUNCH' : 'DINNER';
}

export interface Recipe {
  id: string;
  name: string;
  instructions: string | null;
  servings: number;
  category: RecipeCategory;
  photoUpdatedAt: string | null; // null = pas de photo
  creatorId: string;
  ingredients: RecipeIngredient[];
}

// Macros totales d'une recette (somme des ingrédients)
export function recipeTotals(recipe: Pick<Recipe, 'ingredients'>) {
  return recipe.ingredients.reduce(
    (acc, i) => {
      const m = portionMacros(i.food, i.weightInGrams);
      return { calories: acc.calories + m.calories, proteins: acc.proteins + m.proteins, carbs: acc.carbs + m.carbs, fats: acc.fats + m.fats };
    },
    { calories: 0, proteins: 0, carbs: 0, fats: 0 }
  );
}

// Double accord : PROPOSED attend la réponse de l'autre partie que proposedById
export type AppointmentStatus = 'PROPOSED' | 'CONFIRMED' | 'DECLINED' | 'CANCELLED';

export interface Appointment {
  id: string;
  patientId: string;
  dietitianId: string;
  proposedById: string;
  date: string;
  status: AppointmentStatus;
  notes: string | null;
  objectives: string | null;
  patient: Person;
  dietitian: Person;
}

export const formatAppointmentDate = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

// Prochain rendez-vous confirmé (à venir)
export const nextConfirmed = (appointments: Appointment[]) =>
  appointments.find((a) => a.status === 'CONFIRMED' && new Date(a.date).getTime() > Date.now()) ?? null;
