import type { MealType, Prisma } from '@prisma/client';
import { prisma } from './prisma';
import type { RationPlanData } from './ration';

// Calendrier hebdomadaire de l'Historique (patient et fiche de Clara) : journal de 7 jours (lundi → dimanche),
// avis de Clara par repas et repas des rations envoyées au patient (lignes du calendrier, colonne de référence).

const MEAL_TYPES: MealType[] = ['BREAKFAST', 'LUNCH', 'SNACK', 'DINNER'];

// Emojis proposés à Clara pour son avis sur un repas (le front affiche la même liste)
export const MEAL_EMOJIS = ['👍', '👏', '😋', '💪', '🙂', '😐', '🤔', '⚠️', '👎'];
export const MEAL_COMMENT_MAX = 200;

const DAY_MS = 864e5;

// Lundi de la semaine d'un jour (dates à minuit UTC, convention de parseDay)
export function mondayOf(day: Date) {
  return new Date(day.getTime() - ((day.getUTCDay() + 6) % 7) * DAY_MS);
}

const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export const isMealType = (v: unknown): v is MealType => typeof v === 'string' && (MEAL_TYPES as string[]).includes(v);

// Avis envoyé par Clara : emoji de la liste et/ou commentaire (200 caractères au plus) ; les deux vides = suppression
export function parseMealComment(body: any): { emoji: string | null; comment: string | null } | { error: string } {
  const emoji = typeof body?.emoji === 'string' && body.emoji ? body.emoji : null;
  if (emoji !== null && !MEAL_EMOJIS.includes(emoji)) return { error: 'Emoji non proposé.' };
  const comment = typeof body?.comment === 'string' ? body.comment.trim().replace(/\s+/g, ' ') : '';
  if (comment.length > MEAL_COMMENT_MAX) return { error: `Commentaire trop long (${MEAL_COMMENT_MAX} caractères au plus).` };
  return { emoji, comment: comment || null };
}

export const mealCommentSelect = {
  id: true,
  date: true,
  mealType: true,
  emoji: true,
  comment: true,
  readAt: true,
  updatedAt: true,
} satisfies Prisma.MealCommentSelect;

// Date de l'avis en AAAA-MM-JJ (le front travaille en clés de jour locales)
export const publicMealComment = <T extends { date: Date }>(c: T) => ({ ...c, date: dayKey(c.date) });

// Semaine du patient à partir du lundi `monday`. `until` : archive (rien après la date de fin de prise en charge).
export async function weekOf(userId: string, monday: Date, mealItemInclude: Prisma.MealItemInclude, until?: Date | null) {
  const sunday = new Date(monday.getTime() + 6 * DAY_MS);
  const end = until && until < sunday ? until : sunday;
  const range = { gte: monday, lte: end };
  const [logs, activities, comments, plans] = await Promise.all([
    end < monday
      ? []
      : prisma.dailyLog.findMany({ where: { userId, date: range }, include: { items: { include: mealItemInclude, orderBy: { createdAt: 'asc' } } } }),
    end < monday
      ? []
      : prisma.activity.findMany({ where: { userId, date: range }, orderBy: { createdAt: 'asc' }, select: { id: true, name: true, minutes: true, date: true } }),
    end < monday ? [] : prisma.mealComment.findMany({ where: { patientId: userId, date: range }, select: mealCommentSelect }),
    prisma.rationPlan.findMany({ where: { patientId: userId, sentAt: { not: null } }, orderBy: { sentAt: 'asc' }, select: { id: true, sentAt: true, data: true } }),
  ]);

  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(monday.getTime() + i * DAY_MS);
    const key = dayKey(date);
    const log = logs.find((l) => dayKey(l.date) === key);
    return {
      date: key,
      items: log?.items ?? [],
      water: log?.waterLiters ?? null,
      activities: activities.filter((a) => dayKey(a.date) === key).map(({ date: _d, ...a }) => a),
    };
  });

  // Rations envoyées : leurs repas non vides (nom donné par Clara, kcal figées au moment de l'enregistrement)
  const rations = plans.map((p) => ({
    id: p.id,
    sentAt: p.sentAt,
    meals: (p.data as unknown as RationPlanData).meals.filter((m) => m.items.length > 0).map((m) => ({ name: m.name, kcal: Math.round(m.kcal) })),
  }));

  return { start: dayKey(monday), days, comments: comments.map(publicMealComment), rations };
}
