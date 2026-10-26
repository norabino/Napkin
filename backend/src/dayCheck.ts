import { Prisma } from '@prisma/client';
import { prisma } from './prisma';

// Pastille du tableau de Clara : le journal de la veille du patient est-il complet et raisonnable ?
// Seuils provisoires, à valider avec Clara.
export const DAY_CHECK = {
  minRatio: 0.6, // moins de 60 % de l'AET : journal incomplet
  maxRatio: 1.2, // plus de 120 % de l'AET : dépassement
  macroMaxRatio: 1.5, // une macro à plus de 150 % de son objectif
};
const TIME_ZONE = 'Europe/Paris'; // jour local du cabinet (et des patients)

export interface DayCheck {
  status: 'ok' | 'alert' | 'none'; // verte, rouge, grise (pas encore de journal attendu)
  date: string; // AAAA-MM-JJ : la veille
  calories: number;
  reasons: string[]; // pourquoi la pastille est rouge (phrases courtes)
}

type Target = { id: string; createdAt: Date; targetCalories: number; targetProteins: number; targetCarbs: number; targetFats: number };

// Veille du jour local de Paris, à minuit UTC (même convention que parseDay)
export function yesterdayKey(now = new Date()) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(now); // AAAA-MM-JJ
  const d = new Date(`${today}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return { key: d.toISOString().slice(0, 10), date: d, todayStart: new Date(`${today}T00:00:00.000Z`) };
}

const pct = (value: number, of: number) => Math.round((value / of) * 100);
const kcal = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} kcal`;

export async function checkYesterday(patients: Target[]): Promise<Map<string, DayCheck>> {
  const { key, date, todayStart } = yesterdayKey();
  const result = new Map<string, DayCheck>();
  if (patients.length === 0) return result;

  const rows = await prisma.$queryRaw<{ userId: string; items: number; calories: number; proteins: number; carbs: number; fats: number }[]>`
    SELECT l."userId",
           COUNT(i."id")::int AS "items",
           COALESCE(SUM(f."calories" * i."weightInGrams" / 100), 0)::float AS "calories",
           COALESCE(SUM(f."proteins" * i."weightInGrams" / 100), 0)::float AS "proteins",
           COALESCE(SUM(f."carbs" * i."weightInGrams" / 100), 0)::float AS "carbs",
           COALESCE(SUM(f."fats" * i."weightInGrams" / 100), 0)::float AS "fats"
    FROM "daily_logs" l
    JOIN "meal_items" i ON i."dailyLogId" = l."id"
    JOIN "foods" f ON f."id" = i."foodId"
    WHERE l."date" = ${date} AND l."userId" IN (${Prisma.join(patients.map((p) => p.id))})
    GROUP BY l."userId"
  `;
  const byUser = new Map(rows.map((r) => [r.userId, r]));

  for (const p of patients) {
    // Inscrit aujourd'hui : rien à vérifier pour hier
    if (p.createdAt >= todayStart) {
      result.set(p.id, { status: 'none', date: key, calories: 0, reasons: [] });
      continue;
    }
    const day = byUser.get(p.id);
    const reasons: string[] = [];
    if (!day || day.items === 0) {
      reasons.push('Aucun aliment saisi hier.');
    } else if (p.targetCalories > 0) {
      const ratio = day.calories / p.targetCalories;
      if (ratio < DAY_CHECK.minRatio) reasons.push(`Journal incomplet : ${kcal(day.calories)} sur ${kcal(p.targetCalories)} (${pct(day.calories, p.targetCalories)} %).`);
      if (ratio > DAY_CHECK.maxRatio) reasons.push(`Dépassement : ${kcal(day.calories)} pour ${kcal(p.targetCalories)} (+${pct(day.calories, p.targetCalories) - 100} %).`);
      for (const [label, grams, target] of [
        ['Protéines', day.proteins, p.targetProteins],
        ['Glucides', day.carbs, p.targetCarbs],
        ['Lipides', day.fats, p.targetFats],
      ] as const) {
        if (target > 0 && grams / target > DAY_CHECK.macroMaxRatio) reasons.push(`${label} : ${Math.round(grams)} g pour ${Math.round(target)} g (${pct(grams, target)} %).`);
      }
    }
    result.set(p.id, { status: reasons.length ? 'alert' : 'ok', date: key, calories: day ? Math.round(day.calories) : 0, reasons });
  }
  return result;
}
