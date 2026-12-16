// Questionnaire de la semaine (« QCM ») : envoyé le dimanche à 20 h, rempli avec des jauges, lu par Clara
// qui peut répondre par écrit. Les questions viennent du serveur (copie gardée avec chaque questionnaire).

export type ScaleQuestion = { id: string; kind: 'scale'; label: string; min: number; max: number; low: string; high: string };
export type TextQuestion = { id: string; kind: 'text'; label: string; optional: true };
export type Question = ScaleQuestion | TextQuestion;
export type Answers = Record<string, number | string>;

export interface Questionnaire {
  id: string;
  patientId: string;
  weekStart: string; // AAAA-MM-JJ, lundi de la semaine
  questions: Question[];
  answers: Answers | null;
  sentAt: string;
  completedAt: string | null;
  feedback: string | null;
  feedbackAt: string | null;
  feedbackReadAt: string | null;
  answerable: boolean; // dernier questionnaire, pas encore rempli
}

export const weekRange = (weekStart: string) => {
  const start = new Date(`${weekStart}T12:00:00`);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const f = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('fr-FR', o);
  return `du ${f(start, { day: 'numeric', month: 'long' })} au ${f(end, { day: 'numeric', month: 'long' })}`;
};

// Couleur d'une jauge : rouge → ambre → vert selon la position (classes de la rampe du thème)
export function gaugeTone(value: number, min: number, max: number) {
  const r = (value - min) / (max - min || 1);
  if (r < 0.4) return { bar: 'bg-rose-500', text: 'text-rose-400' };
  if (r < 0.7) return { bar: 'bg-amber-500', text: 'text-amber-400' };
  return { bar: 'bg-emerald-500', text: 'text-emerald-400' };
}

export const GAUGE_EMOJIS = ['😣', '🙁', '😐', '🙂', '😄'];
export const gaugeEmoji = (value: number, min: number, max: number) =>
  GAUGE_EMOJIS[Math.min(GAUGE_EMOJIS.length - 1, Math.floor(((value - min) / (max - min || 1)) * GAUGE_EMOJIS.length))]!;
