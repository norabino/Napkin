import { MEAL_LABELS, todayKey, type Activity, type MealItem, type MealType } from './types';

// Calendrier hebdomadaire de l'Historique (patient : /history ; Clara : fiche → Journal → Historique).
// Données : GET /api/week/:date (patient) ou /api/users/:id/week/:date (Clara), backend/src/week.ts.

export interface MealComment {
  id: string;
  date: string; // AAAA-MM-JJ
  mealType: MealType;
  emoji: string | null;
  comment: string | null;
  readAt: string | null;
  updatedAt: string;
}

export interface WeekDay {
  date: string; // AAAA-MM-JJ
  items: MealItem[];
  water: number | null;
  activities: Activity[];
}

// Ration envoyée au patient : ses repas non vides (nom donné par Clara, kcal figées)
export interface WeekRation {
  id: string;
  sentAt: string;
  meals: { name: string; kcal: number }[];
}

export interface WeekData {
  start: string; // lundi
  days: WeekDay[];
  comments: MealComment[];
  rations: WeekRation[];
}

// Emojis proposés à Clara (même liste que MEAL_EMOJIS de backend/src/week.ts)
export const MEAL_EMOJIS = ['👍', '👏', '😋', '💪', '🙂', '😐', '🤔', '⚠️', '👎'];
export const MEAL_COMMENT_MAX = 200;

// Couleur d'un jour : AET atteint (à ±5 %) = vert, au-delà = rouge, en dessous = neutre.
// Tolérance provisoire, à valider avec Clara.
export const DAY_TOLERANCE = 0.05;
export type DayStatus = 'full' | 'over' | 'none';
export function dayStatus(kcal: number, aet: number): DayStatus {
  if (aet <= 0) return 'none';
  if (kcal > aet * (1 + DAY_TOLERANCE)) return 'over';
  if (kcal >= aet * (1 - DAY_TOLERANCE)) return 'full';
  return 'none';
}

const MEAL_ORDER: MealType[] = ['BREAKFAST', 'LUNCH', 'SNACK', 'DINNER'];

// Repas du journal correspondant à un repas de la ration (noms libres de Clara) : « Goûter », « Collation »
// et tout autre nom vont dans la collation, seul repas libre du journal.
export function mealTypeOfName(name: string): MealType {
  const n = name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (n.includes('petit')) return 'BREAKFAST';
  if (n.includes('dejeuner') || n.includes('midi')) return 'LUNCH';
  if (n.includes('diner') || n.includes('souper') || n.includes('soir')) return 'DINNER';
  return 'SNACK';
}

export interface WeekRow {
  mealType: MealType;
  label: string;
  refs: number[]; // kcal de référence, une valeur par ration différente (« 300 ou 400 »)
}

// Lignes repas du calendrier. Sans ration envoyée : les 4 repas du journal. Avec : les repas des rations de Clara
// (sous leurs noms), plus tout repas saisi par le patient cette semaine qui n'y figure pas.
export function weekRows(rations: WeekRation[], days: WeekDay[]): WeekRow[] {
  if (rations.length === 0) return MEAL_ORDER.map((t) => ({ mealType: t, label: MEAL_LABELS[t], refs: [] }));
  const names = new Map<MealType, string[]>();
  const refs = new Map<MealType, number[]>();
  for (const r of rations) {
    const sums = new Map<MealType, number>();
    for (const m of r.meals) {
      const t = mealTypeOfName(m.name);
      sums.set(t, (sums.get(t) ?? 0) + m.kcal);
      const list = names.get(t) ?? [];
      if (!list.includes(m.name)) names.set(t, [...list, m.name]);
    }
    sums.forEach((kcal, t) => {
      const list = refs.get(t) ?? [];
      if (!list.includes(kcal)) refs.set(t, [...list, kcal]);
    });
  }
  return MEAL_ORDER.filter((t) => names.has(t) || days.some((d) => d.items.some((i) => i.mealType === t))).map((t) => ({
    mealType: t,
    label: names.get(t)?.join(' / ') ?? MEAL_LABELS[t],
    refs: refs.get(t) ?? [],
  }));
}

// Dates en clés AAAA-MM-JJ locales (midi : pas de bascule au changement d'heure)
export const parseKey = (key: string) => new Date(`${key}T12:00:00`);
export function shiftKey(key: string, days: number) {
  const d = parseKey(key);
  d.setDate(d.getDate() + days);
  return todayKey(d);
}
export function mondayKey(key: string) {
  const d = parseKey(key);
  return shiftKey(key, -((d.getDay() + 6) % 7));
}
