import PDFDocument from 'pdfkit';
import { safe } from './invoicePdf';

// ---------------------------------------------------------------------------
// PDF d'une recette (bouton « Télécharger / Imprimer », Clara et patient) : titre, portions,
// ingrédients avec leurs grammages, étapes. Tableau simple sans couleur, généré à la volée.
// ---------------------------------------------------------------------------

const INK = '#1e293b';
const MUTED = '#64748b';
const RULE = '#cbd5e1';

export interface RecipePdfData {
  name: string;
  servings: number;
  instructions: string | null;
  ingredients: { name: string; grams: number }[];
}

export const recipeFileName = (name: string) =>
  `Recette-${
    name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'sans-titre'
  }.pdf`;

const grams = (g: number) => `${g.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} g`;

export function renderRecipePdf(recipe: RecipePdfData): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: safe(recipe.name) } });
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  const bottom = () => doc.page.height - doc.page.margins.bottom;

  doc.fillColor(INK).font('Helvetica-Bold').fontSize(20).text(safe(recipe.name), left, doc.y, { width });
  doc
    .moveDown(0.3)
    .font('Helvetica')
    .fontSize(10)
    .fillColor(MUTED)
    .text(`${recipe.servings} portion${recipe.servings > 1 ? 's' : ''}`);

  // Ingrédients : nom à gauche, grammage aligné à droite
  doc.moveDown(1.2).font('Helvetica-Bold').fontSize(13).fillColor(INK).text('Ingrédients');
  doc.moveDown(0.4).font('Helvetica').fontSize(11);
  const gramsW = 80;
  for (const i of recipe.ingredients) {
    const name = safe(i.name);
    const h = doc.heightOfString(name, { width: width - gramsW - 10 });
    if (doc.y + h + 6 > bottom()) doc.addPage();
    const y = doc.y;
    doc.fillColor(INK).text(name, left, y, { width: width - gramsW - 10 });
    doc.text(grams(i.grams), left + width - gramsW, y, { width: gramsW, align: 'right' });
    doc.y = y + h + 3;
    doc.moveTo(left, doc.y).lineTo(left + width, doc.y).lineWidth(0.5).strokeColor(RULE).stroke();
    doc.y += 3;
  }

  // Étapes : une par ligne non vide des instructions, numérotées
  const steps = (recipe.instructions ?? '')
    .split(/\r?\n/)
    .map((s) => s.trim().replace(/^(\d+[.)-]|[-•*])\s*/, ''))
    .filter(Boolean);
  doc.x = left;
  doc.moveDown(1.2).font('Helvetica-Bold').fontSize(13).fillColor(INK).text('Étapes', left, doc.y, { width });
  doc.moveDown(0.4).font('Helvetica').fontSize(11);
  if (steps.length === 0) doc.fillColor(MUTED).text('Pas d’étapes renseignées.', left, doc.y, { width });
  steps.forEach((step, n) => {
    const text = safe(step);
    if (doc.y + doc.heightOfString(text, { width: width - 24 }) + 6 > bottom()) doc.addPage();
    const y = doc.y;
    doc.fillColor(INK).font('Helvetica-Bold').text(`${n + 1}.`, left, y, { width: 20 });
    doc.font('Helvetica').text(text, left + 24, y, { width: width - 24 });
    doc.moveDown(0.4);
  });

  doc.end();
  return done;
}
