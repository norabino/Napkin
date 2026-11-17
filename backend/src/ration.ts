import PDFDocument from 'pdfkit';
import type { Food, Prisma } from '@prisma/client';

// ---------------------------------------------------------------------------
// « Ration et répartition » (fiche patient, Clara) : table de composition simplifiée, grammages,
// répartition sur les repas, totaux comparés à l'AET, plan alimentaire en PDF.
// Le front refait le même calcul en direct (frontend/src/lib/ration.ts) ; le serveur recalcule
// tout lui-même pour l'enregistrement et le PDF (on ne fait pas confiance aux valeurs envoyées).
// ---------------------------------------------------------------------------

// Colonnes de nutriments proposées (clés = colonnes de la table foods, valeurs pour 100 g)
export const RATION_COLUMNS = {
  proteins: { label: 'Protides', unit: 'g' },
  fats: { label: 'Lipides', unit: 'g' },
  carbs: { label: 'Glucides', unit: 'g' },
  calcium: { label: 'Calcium', unit: 'mg' },
  iron: { label: 'Fer', unit: 'mg' },
  fiber: { label: 'Fibres', unit: 'g' },
  saturatedFat: { label: 'AGS', unit: 'g' },
  sugars: { label: 'Sucres', unit: 'g' },
  salt: { label: 'Sel', unit: 'g' },
  potassium: { label: 'Potassium', unit: 'mg' },
  vitaminC: { label: 'Vitamine C', unit: 'mg' },
  folate: { label: 'Vitamine B9', unit: 'µg' },
  vitaminD: { label: 'Vitamine D', unit: 'µg' },
} as const satisfies Record<string, { label: string; unit: string }>;

export type RationColumn = keyof typeof RATION_COLUMNS;
export const RATION_COLUMN_KEYS = Object.keys(RATION_COLUMNS) as RationColumn[];
export const isRationColumn = (v: unknown): v is RationColumn => typeof v === 'string' && (RATION_COLUMN_KEYS as string[]).includes(v);
// Protides, lipides, glucides et fibres servent au calcul des calories : colonnes non supprimables
export const FIXED_COLUMNS: RationColumn[] = ['proteins', 'fats', 'carbs', 'fiber'];
// Colonnes du tableau d'un patient, colonnes fixes toujours présentes (tableaux créés avant que les fibres soient fixes)
export const sheetColumns = (keys: string[]): RationColumn[] => {
  const cols = keys.filter(isRationColumn);
  return [...cols, ...FIXED_COLUMNS.filter((k) => !cols.includes(k))];
};
export const DEFAULT_COLUMNS: RationColumn[] = ['proteins', 'fats', 'carbs', 'calcium', 'iron', 'fiber'];
export const DEFAULT_MEALS = ['Petit-déjeuner', 'Déjeuner', 'Goûter', 'Dîner'];


// Table de composition simplifiée de Clara (MAJ novembre 2024, avec Mmes Baches et Mailloles), valeurs pour 100 g.
// Chaque aliment est rattaché à une fiche CIQUAL qui fournit les colonnes ajoutées (sel, AGS…) ;
// les six valeurs ci-dessous restent prioritaires. Rattachement à valider avec Clara.
type Reference = Partial<Record<RationColumn, number>>;
const ref = (proteins: number, fats: number, carbs: number, calcium: number, iron: number, fiber: number): Reference => ({
  proteins,
  fats,
  carbs,
  calcium,
  iron,
  fiber,
});
export const DEFAULT_ROWS: { name: string; ciqualCode: string; reference: Reference }[] = [
  { name: 'Lait ½ écrémé', ciqualCode: '19033', reference: ref(3.5, 1.5, 5, 120, 0, 0) },
  { name: 'Yaourt nature (aliment moyen)', ciqualCode: '19600', reference: ref(4, 1, 5, 130, 0.3, 0) },
  { name: 'Fromage (aliment moyen)', ciqualCode: '12999', reference: ref(21, 27, 0.5, 630, 0.3, 0) },
  { name: 'Viande/Poisson/Oeuf (moyenne)', ciqualCode: '6999', reference: ref(18, 8, 0, 15, 2, 0) },
  { name: 'Pain (aliment moyen)', ciqualCode: '7000', reference: ref(8, 1.5, 58, 22, 1.2, 3) },
  { name: 'Biscotte classique', ciqualCode: '7300', reference: ref(10, 6, 75, 30, 1.1, 3) },
  { name: 'Féculents cuits (moyenne)', ciqualCode: '9811', reference: ref(3, 0, 23, 15, 0.3, 1.5) },
  { name: 'Légume sec cuit (aliment moyen)', ciqualCode: '20700', reference: ref(8, 0.5, 12, 50, 1.5, 9) },
  { name: 'Légume cuit (moyenne)', ciqualCode: '20499', reference: ref(2, 0.3, 6, 30, 0.5, 2.7) },
  { name: 'Fruit cru (aliment moyen)', ciqualCode: '13999', reference: ref(0.7, 0.3, 12, 15, 0.2, 2) },
  { name: 'Beurre doux 82 % MG', ciqualCode: '16400', reference: ref(0, 82, 0, 18, 0, 0) },
  { name: 'Huile végétale (aliment moyen)', ciqualCode: '17001', reference: ref(0, 100, 0, 0, 0, 0) },
  { name: 'Margarine végétale 80 % de MG', ciqualCode: '16590', reference: ref(0, 80, 0, 10, 0, 0) },
  { name: 'Sucre blanc', ciqualCode: '31016', reference: ref(0, 0, 100, 0, 0, 0) },
];

export const ciqualBarcode = (code: string) => `CIQUAL-${code}`;

// Valeurs pour 100 g d'une ligne (null = inconnue : comptée 0 mais signalée)
export type Per100 = Record<RationColumn, number | null>;

export function rowValues(reference: Prisma.JsonValue | null, food: Food | null): Per100 {
  const r = reference && typeof reference === 'object' && !Array.isArray(reference) ? (reference as Record<string, unknown>) : {};
  const out = {} as Per100;
  for (const key of RATION_COLUMN_KEYS) {
    const own = r[key];
    out[key] = typeof own === 'number' && Number.isFinite(own) ? own : (food?.[key] ?? null);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Calcul
// ---------------------------------------------------------------------------
export interface RationInput {
  grams: Record<string, number>; // rowId → grammage de la journée
  meals: Record<string, Record<string, number>>; // rowId → repas → grammes
}

const MAX_GRAMS = 10000;
const gramsOf = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= MAX_GRAMS ? v : 0);

// { grams, meals } envoyé par le front : entiers en grammes, lignes et repas inconnus ignorés
export function parseRationInput(body: any, rowIds: string[], meals: string[]): RationInput | { error: string } {
  const grams: Record<string, number> = {};
  const split: Record<string, Record<string, number>> = {};
  const rawGrams = body?.grams && typeof body.grams === 'object' ? body.grams : {};
  const rawMeals = body?.meals && typeof body.meals === 'object' ? body.meals : {};
  for (const id of rowIds) {
    const g = rawGrams[id];
    if (g !== undefined && g !== null && g !== 0 && gramsOf(g) === 0) return { error: 'Grammage invalide : nombre entier de grammes attendu.' };
    if (gramsOf(g)) grams[id] = g;
    const m = rawMeals[id] && typeof rawMeals[id] === 'object' ? rawMeals[id] : {};
    for (const meal of meals) {
      const v = m[meal];
      if (v !== undefined && v !== null && v !== 0 && gramsOf(v) === 0) return { error: 'Quantité invalide : nombre entier de grammes attendu.' };
      if (gramsOf(v)) (split[id] ??= {})[meal] = v;
    }
  }
  return { grams, meals: split };
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const scale = (per100: number | null, grams: number) => (per100 === null ? null : (per100 * grams) / 100);
// Calories : protides et glucides 4 kcal/g, lipides 9 kcal/g ; les fibres ne comptent pas dans les calories
export const kcalOf = (v: { proteins: number; fats: number; carbs: number }) => v.proteins * 4 + v.carbs * 4 + v.fats * 9;
// Arrondi d'affichage / d'enregistrement : 0,1 pour les macros, plus fin pour les petites valeurs (sel, vitamines)
export const roundNutrient = (n: number, key?: string) => {
  if (key && (MACROS as readonly string[]).includes(key)) return Math.round(n * 10) / 10;
  const a = Math.abs(n);
  const step = a >= 10 ? 10 : a >= 1 ? 100 : 1000;
  return Math.round(n * step) / step;
};
const MACROS = ['proteins', 'fats', 'carbs', 'fiber'] as const;

export interface RationRowData {
  id: string;
  name: string;
  per100: Per100;
}

export interface MealTotal {
  name: string;
  items: { name: string; grams: number }[];
  grams: number;
  kcal: number;
  proteins: number;
  fats: number;
  carbs: number;
  fiber: number; // absent des répartitions enregistrées avant l'ajout des fibres (lire `?? 0`)
  // Toutes les colonnes du tableau pour ce repas (micronutriments compris) ; absent des anciennes répartitions
  values?: Partial<Record<RationColumn, number>>;
}

// Calcul figé enregistré avec une répartition (ration_plans.data)
export interface RationPlanData {
  patient: { firstName: string; lastName: string };
  columns: { key: RationColumn; label: string; unit: string }[];
  rows: { name: string; grams: number; values: Partial<Record<RationColumn, number | null>>; meals: Record<string, number> }[];
  total: { grams: number; values: Partial<Record<RationColumn, number>>; missing: RationColumn[]; kcal: number };
  meals: MealTotal[];
  objectives: { aet: number; split: { protein: number; carb: number; fat: number }; proteins: number; carbs: number; fats: number; fiber: number };
}

export function computeRation(
  rows: RationRowData[],
  columns: RationColumn[],
  meals: string[],
  input: RationInput
): Pick<RationPlanData, 'rows' | 'total' | 'meals'> {
  const outRows: RationPlanData['rows'] = [];
  const totals: Partial<Record<RationColumn, number>> = {};
  const missing = new Set<RationColumn>();
  let totalGrams = 0;
  const macro = { proteins: 0, fats: 0, carbs: 0, fiber: 0 };

  for (const row of rows) {
    const grams = input.grams[row.id] ?? 0;
    const mealGrams = input.meals[row.id] ?? {};
    if (!grams && Object.keys(mealGrams).length === 0) continue;
    const values: Partial<Record<RationColumn, number | null>> = {};
    for (const key of columns) {
      const v = scale(row.per100[key], grams);
      values[key] = v === null ? null : roundNutrient(v, key);
      if (grams) {
        totals[key] = (totals[key] ?? 0) + (v ?? 0);
        if (v === null) missing.add(key);
      }
    }
    for (const key of MACROS) macro[key] += scale(row.per100[key], grams) ?? 0;
    totalGrams += grams;
    outRows.push({ name: row.name, grams, values, meals: mealGrams });
  }

  const mealTotals: MealTotal[] = meals.map((name) => {
    const t: MealTotal = { name, items: [], grams: 0, kcal: 0, proteins: 0, fats: 0, carbs: 0, fiber: 0 };
    const values: Partial<Record<RationColumn, number>> = {};
    for (const row of rows) {
      const g = input.meals[row.id]?.[name] ?? 0;
      if (!g) continue;
      t.items.push({ name: row.name, grams: g });
      t.grams += g;
      for (const key of MACROS) t[key] += scale(row.per100[key], g) ?? 0;
      for (const key of columns) values[key] = (values[key] ?? 0) + (scale(row.per100[key], g) ?? 0);
    }
    for (const key of Object.keys(values) as RationColumn[]) values[key] = roundNutrient(values[key]!, key);
    return { ...t, kcal: Math.round(kcalOf(t)), proteins: round1(t.proteins), fats: round1(t.fats), carbs: round1(t.carbs), fiber: round1(t.fiber), values };
  });

  for (const key of Object.keys(totals) as RationColumn[]) totals[key] = roundNutrient(totals[key]!, key);
  return {
    rows: outRows,
    total: { grams: totalGrams, values: totals, missing: [...missing], kcal: Math.round(kcalOf(macro)) },
    meals: mealTotals,
  };
}

// ---------------------------------------------------------------------------
// PDF du plan alimentaire : récapitulatif des macros (calories, protéines, lipides, glucides, fibres)
// par repas et pour la journée, puis un tableau par repas (aliment, quantité). Version simple, sans couleur.
// ---------------------------------------------------------------------------
const safe = (s: string) =>
  s
    .replace(/[   ]/g, ' ')
    .replace(/[‐-‒]/g, '-')
    .replace(/½/g, '1/2')
    .replace(/[^\x09\x0A\x0D\x20-\x7E -ÿŒœŠšŸŽžƒˆ˜–—‘-‚“-„†-•…‰‹›€™]/g, '?');

const fr = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 0 }).replace(/ | /g, ' ');

export function rationPlanFileName(createdAt: Date) {
  return `Plan-alimentaire-${createdAt.toISOString().slice(0, 10)}.pdf`;
}

const fr1 = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 }).replace(/ | /g, ' ');

// Colonnes du récapitulatif (macros principales) ; `fiber` vaut 0 pour une répartition enregistrée avant les fibres
const SUMMARY_COLUMNS: { label: string; value: (m: MealTotal) => string }[] = [
  { label: 'Calories', value: (m) => `${fr(m.kcal)} kcal` },
  { label: 'Protéines', value: (m) => `${fr1(m.proteins)} g` },
  { label: 'Lipides', value: (m) => `${fr1(m.fats)} g` },
  { label: 'Glucides', value: (m) => `${fr1(m.carbs)} g` },
  { label: 'Fibres', value: (m) => `${fr1(m.fiber ?? 0)} g` },
];

export function renderRationPdf(data: Pick<RationPlanData, 'patient' | 'meals'>, date: Date): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: 'Plan alimentaire' } });
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  const bottomLimit = () => doc.page.height - doc.page.margins.bottom - 20;
  const meals = data.meals.filter((m) => m.items.length > 0);
  const total: MealTotal = { name: 'Total', items: [], grams: 0, kcal: 0, proteins: 0, fats: 0, carbs: 0, fiber: 0 };
  for (const m of meals) {
    total.kcal += m.kcal;
    total.proteins += m.proteins;
    total.fats += m.fats;
    total.carbs += m.carbs;
    total.fiber += m.fiber ?? 0;
  }
  const day = date.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' });

  // Tableau simple : première colonne à gauche (largeur restante), les autres à droite
  const table = (headers: string[], widths: number[], rows: string[][], boldLast = false) => {
    const firstW = width - widths.reduce((a, b) => a + b, 0);
    const xs = [left, ...widths.map((_, i) => left + firstW + widths.slice(0, i).reduce((a, b) => a + b, 0))];
    const ws = [firstW, ...widths];
    let y = doc.y;
    const line = () => doc.moveTo(left, y).lineTo(left + width, y).lineWidth(0.5).stroke();
    const drawRow = (cells: string[], bold: boolean) => {
      if (y > bottomLimit()) {
        doc.addPage();
        y = doc.page.margins.top;
        line();
      }
      y += 4;
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(10);
      let bottom = y;
      cells.forEach((c, i) => {
        doc.text(safe(c), xs[i]! + 4, y, { width: ws[i]! - 8, align: i === 0 ? 'left' : 'right' });
        bottom = Math.max(bottom, doc.y);
      });
      y = bottom + 4;
      line();
    };
    line();
    drawRow(headers, true);
    rows.forEach((r, i) => drawRow(r, boldLast && i === rows.length - 1));
    doc.y = y;
  };

  doc.font('Helvetica-Bold').fontSize(16).text(safe(`Plan alimentaire - ${data.patient.firstName} ${data.patient.lastName}`.trim()), left);
  doc.font('Helvetica').fontSize(10).text(`du ${day}`, left);
  doc
    .moveDown(0.5)
    .font('Helvetica-Bold')
    .fontSize(12)
    .text(safe(SUMMARY_COLUMNS.map((c) => `${c.label} : ${c.value(total)}`).join(' · ')), left, doc.y, { width });

  // Récapitulatif : macros principales par repas et pour la journée
  doc.moveDown(1).font('Helvetica-Bold').fontSize(12).text('Récapitulatif', left);
  doc.moveDown(0.3);
  table(
    ['Repas', ...SUMMARY_COLUMNS.map((c) => c.label)],
    SUMMARY_COLUMNS.map(() => 68),
    [...meals, total].map((m) => [m.name, ...SUMMARY_COLUMNS.map((c) => c.value(m))]),
    true
  );
  doc.font('Helvetica').fontSize(8).text('Calories = protéines × 4 + glucides × 4 + lipides × 9 (les fibres ne comptent pas).', left, doc.y + 4, { width });

  // Un tableau aliment / quantité par repas
  for (const meal of meals) {
    doc.moveDown(1.2);
    if (doc.y > doc.page.height - 150) doc.addPage();
    doc.font('Helvetica-Bold').fontSize(12).text(safe(meal.name), left);
    doc.moveDown(0.3);
    table(['Aliment', 'Quantité'], [90], meal.items.map((item) => [item.name, `${fr(item.grams)} g`]));
    doc
      .font('Helvetica')
      .fontSize(9)
      .text(safe(SUMMARY_COLUMNS.map((c, i) => (i === 0 ? c.value(meal) : `${c.label} ${c.value(meal)}`)).join(' · ')), left, doc.y + 4, { width, align: 'right' });
  }

  doc.end();
  return done;
}
