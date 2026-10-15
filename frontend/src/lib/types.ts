export type Role = 'PATIENT' | 'DIETITIAN' | 'ADMIN';
export type Goal = 'WEIGHT_LOSS' | 'MUSCLE_GAIN';
export type Sex = 'MALE' | 'FEMALE';
export type MealType = 'BREAKFAST' | 'LUNCH' | 'DINNER' | 'SNACK';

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
  goal: Goal;
  status: 'PENDING' | 'ACTIVE';
  baseMetabolism: number | null;
  pinnedReminder: string | null;
  nap: number | null;
  avatarUpdatedAt: string | null; // null = pas de photo (initiales affichées)
  targetCalories: number;
  targetProteins: number;
  targetCarbs: number;
  targetFats: number;
}

export interface WeightEntry {
  id: string;
  weight: number;
  date: string;
}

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
}

export interface Food {
  id: string;
  name: string;
  brand?: string | null;
  calories: number;
  proteins: number;
  carbs: number;
  fats: number;
  source: string;
}

export interface MealItem {
  id: string;
  mealType: MealType;
  weightInGrams: number;
  food: Food;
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
  };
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

export const GOAL_LABELS: Record<Goal, string> = {
  WEIGHT_LOSS: 'Perte de poids',
  MUSCLE_GAIN: 'Prise de masse',
};
