import PDFDocument from 'pdfkit';
import { safe } from './invoicePdf';

// ---------------------------------------------------------------------------
// Questionnaire de la semaine (« QCM ») : envoyé à chaque patient suivi le dimanche à 20 h (heure de Paris),
// rempli avec des jauges de satisfaction, puis lu par Clara (sous-onglet « Questions » de la fiche) qui peut
// répondre par écrit. Le rapport (réponses + retour de Clara) se télécharge en PDF.
// ---------------------------------------------------------------------------

export type ScaleQuestion = { id: string; kind: 'scale'; label: string; min: number; max: number; low: string; high: string };
export type TextQuestion = { id: string; kind: 'text'; label: string; optional: true };
export type Question = ScaleQuestion | TextQuestion;
export type Answers = Record<string, number | string>;

// PROVISOIRE : questions d'exemple, en attendant celles de Clara. Chaque questionnaire garde une copie
// des questions posées : les modifier ici ne change pas les rapports déjà envoyés.
export const QUESTIONS: Question[] = [
  { id: 'q1', kind: 'scale', label: 'Êtes-vous satisfait(e) de votre alimentation cette semaine ?', min: 0, max: 10, low: 'Pas du tout', high: 'Tout à fait' },
  { id: 'q2', kind: 'scale', label: 'Avez-vous réussi à suivre les conseils de Clara ?', min: 0, max: 10, low: 'Pas du tout', high: 'Tout à fait' },
  { id: 'q3', kind: 'scale', label: 'Comment évaluez-vous votre niveau d’énergie ?', min: 0, max: 10, low: 'Très faible', high: 'Excellent' },
  { id: 'q4', kind: 'scale', label: 'Comment évaluez-vous votre sommeil ?', min: 0, max: 10, low: 'Très mauvais', high: 'Excellent' },
  { id: 'q5', kind: 'scale', label: 'Votre moral général cette semaine ?', min: 0, max: 10, low: 'Très bas', high: 'Excellent' },
  { id: 'comment', kind: 'text', label: 'Un mot sur votre semaine pour Clara ?', optional: true },
];

export const FEEDBACK_MAX = 3000;
const COMMENT_MAX = 1000;

// Réponses envoyées par le patient → réponses validées (toutes les jauges obligatoires, texte facultatif)
export function parseAnswers(questions: Question[], raw: unknown): Answers | { error: string } {
  if (!raw || typeof raw !== 'object') return { error: 'Réponses manquantes.' };
  const input = raw as Record<string, unknown>;
  const answers: Answers = {};
  for (const q of questions) {
    const v = input[q.id];
    if (q.kind === 'scale') {
      const n = typeof v === 'number' ? v : Number.NaN;
      if (!Number.isInteger(n) || n < q.min || n > q.max) return { error: `Répondez à toutes les questions (« ${q.label} »).` };
      answers[q.id] = n;
    } else if (typeof v === 'string' && v.trim()) {
      answers[q.id] = v.trim().slice(0, COMMENT_MAX);
    }
  }
  return answers;
}

// --- Calendrier (heure de Paris) ---------------------------------------------

const TZ = 'Europe/Paris';
const SEND_WEEKDAY = 0; // dimanche
const SEND_HOUR = 20;

// Date et heure de Paris d'un instant
function parisParts(d: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23', weekday: 'short' })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday!);
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour), weekday };
}

const addDays = (key: string, n: number) => {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// Dernier envoi déjà passé : le dimanche (AAAA-MM-JJ, Paris) et le lundi de sa semaine.
// Dimanche à 20 h ou plus tard → ce dimanche ; sinon le dimanche précédent.
export function lastSendWeek(now = new Date()) {
  const p = parisParts(now);
  let back = (p.weekday - SEND_WEEKDAY + 7) % 7;
  if (back === 0 && p.hour < SEND_HOUR) back = 7;
  const sunday = addDays(p.day, -back);
  return { sunday, weekStart: addDays(sunday, -6) };
}

export const weekLabel = (weekStart: Date | string) => {
  const start = new Date(typeof weekStart === 'string' ? `${weekStart}T12:00:00Z` : weekStart.getTime() + 12 * 3600 * 1000);
  const end = new Date(start.getTime() + 6 * 864e5);
  const f = (d: Date, opts: Intl.DateTimeFormatOptions) => d.toLocaleDateString('fr-FR', { timeZone: 'UTC', ...opts });
  return `du ${f(start, { day: 'numeric', month: 'long' })} au ${f(end, { day: 'numeric', month: 'long', year: 'numeric' })}`;
};

// --- PDF « Rapport hebdomadaire — Questions » ---------------------------------

const INK = '#1e293b';
const MUTED = '#64748b';
const RULE = '#cbd5e1';
const BAR = '#334155';

export interface QuestionnairePdfData {
  patientName: string;
  weekStart: Date;
  completedAt: Date | null;
  questions: Question[];
  answers: Answers | null;
  feedback: string | null;
  feedbackAt: Date | null;
}

export const questionnaireFileName = (weekStart: Date) => `Rapport-hebdomadaire-${weekStart.toISOString().slice(0, 10)}.pdf`;

export function renderQuestionnairePdf(data: QuestionnairePdfData): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: 'Rapport hebdomadaire — Questions' } });
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  const bottom = () => doc.page.height - doc.page.margins.bottom;
  const ensure = (h: number) => doc.y + h > bottom() && doc.addPage();

  doc.fillColor(INK).font('Helvetica-Bold').fontSize(20).text('Rapport hebdomadaire — Questions', left, doc.y, { width });
  doc
    .moveDown(0.3)
    .font('Helvetica')
    .fontSize(10)
    .fillColor(MUTED)
    .text(`${safe(data.patientName)} · semaine ${weekLabel(data.weekStart)}`)
    .text(data.completedAt ? `Rempli le ${data.completedAt.toLocaleString('fr-FR', { timeZone: TZ, dateStyle: 'long', timeStyle: 'short' })}` : 'Non rempli');

  doc.moveDown(1);
  for (const q of data.questions) {
    const answer = data.answers?.[q.id];
    const label = safe(q.label);
    ensure(doc.heightOfString(label, { width }) + 40);
    doc.font('Helvetica-Bold').fontSize(11).fillColor(INK).text(label, left, doc.y, { width });
    doc.moveDown(0.3);
    if (q.kind === 'scale') {
      const y = doc.y + 2;
      const barW = width - 70;
      doc.lineWidth(0.8).roundedRect(left, y, barW, 10, 5).strokeColor(RULE).stroke();
      if (typeof answer === 'number') {
        const ratio = (answer - q.min) / (q.max - q.min);
        if (ratio > 0) doc.roundedRect(left, y, Math.max(10, barW * ratio), 10, 5).fillColor(BAR).fill();
        doc.font('Helvetica-Bold').fontSize(11).fillColor(INK).text(`${answer} / ${q.max}`, left + barW + 10, y - 1, { width: 60 });
      } else {
        doc.font('Helvetica').fontSize(10).fillColor(MUTED).text('—', left + barW + 10, y - 1, { width: 60 });
      }
      doc.font('Helvetica').fontSize(8).fillColor(MUTED);
      doc.text(safe(q.low), left, y + 14, { width: barW / 2 });
      doc.text(safe(q.high), left + barW / 2, y + 14, { width: barW / 2, align: 'right' });
      doc.x = left;
      doc.moveDown(0.8);
    } else {
      doc
        .font('Helvetica')
        .fontSize(10.5)
        .fillColor(typeof answer === 'string' ? INK : MUTED)
        .text(typeof answer === 'string' ? safe(answer) : 'Pas de réponse.', left, doc.y, { width });
      doc.moveDown(0.8);
    }
  }

  doc.moveDown(0.4);
  ensure(60);
  doc.moveTo(left, doc.y).lineTo(left + width, doc.y).lineWidth(0.8).strokeColor(RULE).stroke();
  doc.moveDown(0.8).font('Helvetica-Bold').fontSize(13).fillColor(INK).text('Retour de Clara', left, doc.y, { width });
  doc.moveDown(0.3);
  if (data.feedback) {
    if (data.feedbackAt) doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(`Le ${data.feedbackAt.toLocaleDateString('fr-FR', { timeZone: TZ, dateStyle: 'long' })}`);
    doc.moveDown(0.2).font('Helvetica').fontSize(11).fillColor(INK).text(safe(data.feedback), left, doc.y, { width });
  } else {
    doc.font('Helvetica').fontSize(10.5).fillColor(MUTED).text('Pas encore de retour.');
  }

  doc.end();
  return done;
}
