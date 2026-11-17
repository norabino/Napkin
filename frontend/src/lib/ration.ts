import { apiUrl } from './api';
import { clearSession, getSession } from './session';

// « Ration et répartition » (Clara) : types de l'API et calcul en direct du tableau.
// Même calcul que le backend (backend/src/ration.ts), qui recalcule tout pour l'enregistrement et le PDF.

export type RationColumnKey = string; // proteins, fats, carbs, calcium, iron, fiber, salt…

export interface RationColumn {
  key: RationColumnKey;
  label: string;
  unit: string;
  fixed: boolean; // protides, lipides, glucides, fibres : servent aux calories, non supprimables
}

export interface RationRow {
  id: string;
  name: string;
  ciqualCode: string;
  per100: Record<RationColumnKey, number | null>; // null = absent de la base (compté 0, signalé)
}

export interface RationSheet {
  nutrients: RationColumnKey[];
  meals: string[];
  rows: RationRow[];
}

export interface RationObjectives {
  aet: number;
  split: { protein: number; carb: number; fat: number };
  proteins: number;
  carbs: number;
  fats: number;
  fiber: number;
}

export interface MealTotal {
  name: string;
  items: { name: string; grams: number }[];
  grams: number;
  kcal: number;
  proteins: number;
  fats: number;
  carbs: number;
  fiber?: number; // absent des répartitions enregistrées avant l'ajout des fibres
  values?: Record<RationColumnKey, number>; // toutes les colonnes pour ce repas (absent des anciennes répartitions)
}

// Répartition enregistrée (calcul figé)
export interface RationPlan {
  id: string;
  createdAt: string;
  sentAt: string | null;
  data: {
    columns: { key: RationColumnKey; label: string; unit: string }[];
    total: { grams: number; values: Record<RationColumnKey, number>; missing: RationColumnKey[]; kcal: number };
    meals: MealTotal[];
  };
}

// Plan reçu par le patient (GET /api/me/ration-plans)
export interface ReceivedRationPlan {
  id: string;
  createdAt: string;
  sentAt: string;
  meals: MealTotal[];
}

export interface RationState {
  patient: { id: string; firstName: string; lastName: string; archivedAt: string | null };
  readOnly: boolean;
  sheet: RationSheet | null;
  columns: RationColumn[];
  objectives: RationObjectives;
  plans: RationPlan[];
}

// Saisie en cours (non enregistrée) : rowId → grammes, rowId → repas → grammes
export interface RationInput {
  grams: Record<string, number>;
  meals: Record<string, Record<string, number>>;
}

// Calories : protides et glucides 4 kcal/g, lipides 9 kcal/g ; les fibres ne comptent pas dans les calories
export const kcalOf = (v: { proteins: number; fats: number; carbs: number }) => v.proteins * 4 + v.carbs * 4 + v.fats * 9;
export const MACRO_KEYS = ['proteins', 'fats', 'carbs', 'fiber'] as const;

// Affichage d'une valeur : 1 décimale pour les macros et les valeurs ≥ 10, plus fin pour les petites
// valeurs (0,04 g de sel ne s'affiche pas « 0 »)
export function formatNutrient(n: number, key?: string) {
  const a = Math.abs(n);
  const digits = key && (MACRO_KEYS as readonly string[]).includes(key) ? 1 : a === 0 || a >= 10 ? 1 : a >= 1 ? 2 : 3;
  return n.toLocaleString('fr-FR', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}

// Totaux des macros (calories comprises) d'une liste de repas ; `fiber` absent = 0 (anciennes répartitions)
export function sumMeals(meals: MealTotal[]) {
  const t = { kcal: 0, proteins: 0, fats: 0, carbs: 0, fiber: 0 };
  for (const m of meals) {
    t.kcal += m.kcal;
    t.proteins += m.proteins;
    t.fats += m.fats;
    t.carbs += m.carbs;
    t.fiber += m.fiber ?? 0;
  }
  return t;
}

export const scaled = (per100: number | null | undefined, grams: number) => (per100 === null || per100 === undefined ? null : (per100 * grams) / 100);

// Totaux de la journée (aliments dont le grammage est renseigné) et par repas
export function computeTotals(sheet: RationSheet, input: RationInput) {
  const values: Record<RationColumnKey, number> = {};
  const missing = new Set<RationColumnKey>();
  let grams = 0;
  for (const row of sheet.rows) {
    const g = input.grams[row.id] ?? 0;
    if (!g) continue;
    grams += g;
    for (const key of Array.from(new Set([...sheet.nutrients, ...MACRO_KEYS]))) {
      const v = scaled(row.per100[key], g);
      values[key] = (values[key] ?? 0) + (v ?? 0);
      if (v === null) missing.add(key);
    }
  }
  const macros = { proteins: values.proteins ?? 0, fats: values.fats ?? 0, carbs: values.carbs ?? 0, fiber: values.fiber ?? 0 };

  // Par repas : toutes les colonnes du tableau (micronutriments compris), valeurs absentes signalées
  const keys = Array.from(new Set([...sheet.nutrients, ...MACRO_KEYS]));
  const meals = sheet.meals.map((name) => {
    const t = { name, grams: 0, proteins: 0, fats: 0, carbs: 0, fiber: 0 };
    const mealValues: Record<RationColumnKey, number> = {};
    const mealMissing = new Set<RationColumnKey>();
    for (const row of sheet.rows) {
      const g = input.meals[row.id]?.[name] ?? 0;
      if (!g) continue;
      t.grams += g;
      for (const key of MACRO_KEYS) t[key] += scaled(row.per100[key], g) ?? 0;
      for (const key of keys) {
        const v = scaled(row.per100[key], g);
        mealValues[key] = (mealValues[key] ?? 0) + (v ?? 0);
        if (v === null) mealMissing.add(key);
      }
    }
    return { ...t, kcal: kcalOf(t), values: mealValues, missing: mealMissing };
  });

  return { grams, values, missing, macros, kcal: kcalOf(macros), meals };
}

// PDF calculé par le serveur à partir de la saisie (POST), enregistré sous `filename`
export async function downloadRationPdf(path: string, body: unknown, filename: string) {
  const token = getSession()?.token;
  const res = await fetch(apiUrl(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  if (res.status === 401) {
    clearSession();
    window.location.href = '/login';
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.error || `Erreur HTTP ${res.status}`);
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const rationPlanPdfPath = (plan: { id: string }) => `/api/ration-plans/${plan.id}/pdf`;
export const rationPlanFileName = (iso: string) => `Plan-alimentaire-${iso.slice(0, 10)}.pdf`;
