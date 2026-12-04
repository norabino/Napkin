import PDFDocument from 'pdfkit';
import type { Invoice } from '@prisma/client';
import { PAYMENT_LABELS, formatDay, formatEuros, type InvoiceIssuer, type InvoiceLine, type InvoiceRecipient } from './billing';

// ---------------------------------------------------------------------------
// PDF d'une facture (A4), généré à la volée à partir des données figées de la facture :
// téléchargé par Clara et par le patient, joint à l'email envoyé au patient.
// Polices standard (Helvetica, encodage WinAnsi : accents français et « € » pris en charge).
// ---------------------------------------------------------------------------

const INK = '#1e293b';
const MUTED = '#64748b';
const RULE = '#cbd5e1';
const ACCENT = '#047857';
const PAID = '#047857';
const PENDING = '#b45309';

// Caractères hors WinAnsi (espaces fines, tirets typographiques rares…) remplacés par un équivalent sûr
export const safe = (s: string) =>
  s
    .replace(/[   ]/g, ' ')
    .replace(/[‐-‒]/g, '-')
    .replace(/[^\x09\x0A\x0D\x20-\x7E -ÿŒœŠšŸŽžƒˆ˜–—‘-‚“-„†-•…‰‹›€™]/g, '?');

export function invoiceFileName(invoice: Pick<Invoice, 'number'>) {
  return `Facture-${invoice.number}.pdf`;
}

export function renderInvoicePdf(invoice: Invoice): Promise<Buffer> {
  const issuer = invoice.issuer as unknown as InvoiceIssuer;
  const recipient = invoice.recipient as unknown as InvoiceRecipient;
  const lines = invoice.lines as unknown as InvoiceLine[];

  const doc = new PDFDocument({
    size: 'A4',
    margin: 50,
    info: { Title: `Facture ${invoice.number}`, Author: safe(issuer.fullName), Subject: `Facture ${invoice.number}` },
  });
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const left = doc.page.margins.left;
  const right = doc.page.width - doc.page.margins.right;
  const width = right - left;

  // Bandeau d'accent
  doc.rect(0, 0, doc.page.width, 6).fill(ACCENT);

  // Émetteur (gauche)
  const top = 60;
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(13).text(safe(issuer.fullName), left, top, { width: width * 0.55 });
  doc.font('Helvetica').fontSize(9.5).fillColor(MUTED);
  const issuerLines = [issuer.status, ...issuer.address.split(/\r?\n/), issuer.email, `N° RPPS : ${issuer.rpps}`, `N° SIRET : ${issuer.siret}`];
  for (const line of issuerLines.map((l) => l.trim()).filter(Boolean)) doc.text(safe(line), { width: width * 0.55 });
  const issuerBottom = doc.y;

  // Titre, numéro et date (droite)
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(22).text('FACTURE', left, top, { width, align: 'right' });
  doc.font('Helvetica').fontSize(10.5).fillColor(INK);
  doc.text(`N° ${invoice.number}`, left, doc.y + 4, { width, align: 'right' });
  doc.fillColor(MUTED).text(`du : ${formatDay(invoice.date)}`, { width, align: 'right' });

  // Statut
  const paid = invoice.status === 'PAID' && invoice.paidAt && invoice.paymentMethod;
  const statusText = paid ? `Réglée le ${formatDay(invoice.paidAt!)} · ${PAYMENT_LABELS[invoice.paymentMethod!]}` : 'En attente de paiement';
  doc.moveDown(0.6).font('Helvetica-Bold').fontSize(10).fillColor(paid ? PAID : PENDING).text(safe(statusText), { width, align: 'right' });
  const headerBottom = Math.max(issuerBottom, doc.y);

  // Facturé à
  let y = headerBottom + 28;
  const boxW = width * 0.5;
  doc.font('Helvetica').fontSize(8.5).fillColor(MUTED).text('FACTURÉ À', left, y, { characterSpacing: 0.8 });
  y = doc.y + 4;
  doc.font('Helvetica-Bold').fontSize(11).fillColor(INK).text(safe(recipient.name), left, y, { width: boxW });
  doc.font('Helvetica').fontSize(9.5).fillColor(MUTED).text(safe(recipient.email), { width: boxW });

  // Lignes
  y = doc.y + 30;
  const col = { desc: left, qty: left + width * 0.56, unit: left + width * 0.66, amount: left + width * 0.83 };
  const colW = { desc: width * 0.54, qty: width * 0.1, unit: width * 0.17, amount: width * 0.17 };
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(MUTED);
  doc.text('DESCRIPTION', col.desc, y, { width: colW.desc, characterSpacing: 0.6 });
  doc.text('QTÉ', col.qty, y, { width: colW.qty, align: 'right', characterSpacing: 0.6 });
  doc.text('PRIX UNITAIRE', col.unit, y, { width: colW.unit, align: 'right', characterSpacing: 0.6 });
  doc.text('MONTANT', col.amount, y, { width: colW.amount, align: 'right', characterSpacing: 0.6 });
  y = doc.y + 6;
  doc.moveTo(left, y).lineTo(right, y).lineWidth(0.8).strokeColor(INK).stroke();
  y += 8;

  doc.font('Helvetica').fontSize(10).fillColor(INK);
  for (const line of lines) {
    const rowTop = y;
    doc.text(safe(line.description), col.desc, rowTop, { width: colW.desc });
    const rowBottom = doc.y;
    doc.text(String(line.quantity), col.qty, rowTop, { width: colW.qty, align: 'right' });
    doc.text(formatEuros(line.unitPriceCents), col.unit, rowTop, { width: colW.unit, align: 'right' });
    doc.text(formatEuros(line.amountCents), col.amount, rowTop, { width: colW.amount, align: 'right' });
    y = Math.max(rowBottom, doc.y) + 8;
    doc.moveTo(left, y - 4).lineTo(right, y - 4).lineWidth(0.5).strokeColor(RULE).stroke();
    y += 4;
  }

  // Total
  y += 6;
  doc.font('Helvetica-Bold').fontSize(12).fillColor(INK);
  doc.text('Total', col.unit - width * 0.1, y, { width: colW.unit + width * 0.1, align: 'right' });
  doc.text(formatEuros(invoice.totalCents), col.amount, y, { width: colW.amount, align: 'right' });

  // Pied de page
  const footerY = doc.page.height - doc.page.margins.bottom - 20;
  doc.moveTo(left, footerY - 8).lineTo(right, footerY - 8).lineWidth(0.5).strokeColor(RULE).stroke();
  doc.font('Helvetica').fontSize(8).fillColor(MUTED);
  doc.text(safe(`${issuer.fullName} · ${issuer.status} · SIRET ${issuer.siret}`), left, footerY, { width, align: 'center', lineBreak: false });

  doc.end();
  return done;
}
