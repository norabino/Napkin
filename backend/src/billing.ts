import type { Invoice, PaymentMethod, Prisma } from '@prisma/client';
import { prisma } from './prisma';

// ---------------------------------------------------------------------------
// Facturation de Clara (micro-entreprise) : numérotation, chiffre d'affaires, livre des recettes.
// Montants en centimes. Une facture émise est figée (trigger SQL invoices_immutable).
// ---------------------------------------------------------------------------

export interface InvoiceIssuer {
  fullName: string;
  status: string;
  address: string;
  email: string;
  rpps: string;
  siret: string;
}

export interface InvoiceRecipient {
  name: string;
  email: string;
}

export interface InvoiceLine {
  description: string;
  quantity: number;
  unitPriceCents: number;
  amountCents: number;
}

export const PAYMENT_METHODS = ['CARD', 'CHECK', 'CASH', 'TRANSFER'] as const satisfies readonly PaymentMethod[];
export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  CARD: 'Carte bancaire',
  CHECK: 'Chèque',
  CASH: 'Espèces',
  TRANSFER: 'Virement',
};

const MAX_LINES = 20;
const MAX_UNIT_CENTS = 100_000_00; // 100 000 € : garde-fou de saisie
const MAX_QUANTITY = 100;

export const ISSUER_FIELDS = ['fullName', 'status', 'address', 'email', 'rpps', 'siret'] as const;
export const ISSUER_LABELS: Record<(typeof ISSUER_FIELDS)[number], string> = {
  fullName: 'Nom et prénom',
  status: 'Statut',
  address: 'Adresse',
  email: 'Email',
  rpps: 'N° RPPS',
  siret: 'N° SIRET',
};

// "AAAA-NNNN" (au-delà de 9999 factures dans l'année, le numéro s'allonge sans casser l'ordre)
export const formatInvoiceNumber = (year: number, seq: number) => `${year}-${String(seq).padStart(4, '0')}`;

// 6000 → "60,00 €" (espaces simples : les polices standard du PDF n'ont pas l'espace fine insécable)
export function formatEuros(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const euros = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${sign}${euros},${String(abs % 100).padStart(2, '0')} €`;
}

// Date du jour à Paris, en clé AAAA-MM-JJ (le cabinet est en France, le serveur peut être en UTC)
export const parisDayKey = (d = new Date()) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
export const dayKeyOf = (d: Date) => d.toISOString().slice(0, 10);
// Date @db.Date → "4 novembre 2026"
export const formatDay = (d: Date) => d.toLocaleDateString('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });

// "60", "60,5", 60.5 → 6050 centimes (null si invalide, négatif ou hors bornes)
export function parseCents(v: unknown): number | null {
  const n = typeof v === 'number' ? v : Number.parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) return null;
  const cents = Math.round(n * 100);
  return cents <= MAX_UNIT_CENTS ? cents : null;
}

// Lignes saisies par Clara → lignes figées (montant recalculé côté serveur, jamais repris du client)
export function parseLines(value: unknown): InvoiceLine[] | { error: string } {
  if (!Array.isArray(value) || value.length === 0) return { error: 'La facture doit avoir au moins une ligne.' };
  if (value.length > MAX_LINES) return { error: `${MAX_LINES} lignes au maximum.` };
  const lines: InvoiceLine[] = [];
  for (const raw of value) {
    const description = typeof raw?.description === 'string' ? raw.description.trim().slice(0, 200) : '';
    if (!description) return { error: 'Chaque ligne doit avoir une description.' };
    const quantity = Number(raw?.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) return { error: `Quantité invalide pour « ${description} ».` };
    const unitPriceCents = Number(raw?.unitPriceCents);
    if (!Number.isInteger(unitPriceCents) || unitPriceCents < 0 || unitPriceCents > MAX_UNIT_CENTS) {
      return { error: `Prix unitaire invalide pour « ${description} ».` };
    }
    lines.push({ description, quantity, unitPriceCents, amountCents: quantity * unitPriceCents });
  }
  if (lines.every((l) => l.amountCents === 0)) return { error: 'Le total de la facture est nul.' };
  return lines;
}

// ---------------------------------------------------------------------------
// Réglages (émetteur) et numérotation
// ---------------------------------------------------------------------------
export async function getIssuer(): Promise<InvoiceIssuer> {
  const s = await prisma.billingSettings.findUnique({ where: { id: 'default' } });
  return {
    fullName: s?.fullName ?? '',
    status: s?.status ?? '',
    address: s?.address ?? '',
    email: s?.email ?? '',
    rpps: s?.rpps ?? '',
    siret: s?.siret ?? '',
  };
}

// Champs de l'émetteur encore vides : une facture ne peut pas être émise sans eux
export const missingIssuerFields = (issuer: InvoiceIssuer) => ISSUER_FIELDS.filter((f) => !issuer[f].trim()).map((f) => ISSUER_LABELS[f]);

// Numéro qu'aura la prochaine facture de l'année, et plus petit numéro que Clara peut encore choisir
export async function sequenceState(year: number) {
  const [seq, last] = await Promise.all([
    prisma.invoiceSequence.findUnique({ where: { year } }),
    prisma.invoice.findFirst({ where: { year }, orderBy: { seq: 'desc' }, select: { seq: true, date: true } }),
  ]);
  const minNext = (last?.seq ?? 0) + 1;
  return { year, next: Math.max(seq?.next ?? 1, minNext), minNext, lastDate: last ? dayKeyOf(last.date) : null };
}

// Clara règle le prochain numéro (reprise d'une numérotation commencée ailleurs) : jamais en arrière
export async function setNextNumber(year: number, next: number) {
  const { minNext } = await sequenceState(year);
  if (!Number.isInteger(next) || next < minNext || next > 99_999) return { error: `Le prochain numéro doit être au moins ${minNext}.` };
  await prisma.invoiceSequence.upsert({ where: { year }, create: { year, next }, update: { next } });
  return { ok: true as const };
}

export class InvoiceError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

// Émet la facture : numéro attribué dans la même transaction que la création (si la création échoue,
// le compteur n'avance pas → pas de trou). La ligne de compteur est verrouillée (UPDATE) jusqu'au commit,
// et les dates restent chronologiques : une facture ne peut pas être antidatée avant la précédente.
export async function issueInvoice(input: {
  date: Date;
  patientId: string;
  recipient: InvoiceRecipient;
  lines: InvoiceLine[];
  appointmentId: string | null;
}): Promise<Invoice> {
  const issuer = await getIssuer();
  const missing = missingIssuerFields(issuer);
  if (missing.length) throw new InvoiceError(`Complétez d'abord vos réglages de facturation : ${missing.join(', ')}.`, 409);
  const year = input.date.getUTCFullYear();
  const totalCents = input.lines.reduce((s, l) => s + l.amountCents, 0);

  return prisma.$transaction(async (tx) => {
    await tx.invoiceSequence.upsert({ where: { year }, create: { year, next: 1 }, update: {} });
    const [locked] = await tx.$queryRaw<{ next: number }[]>`SELECT "next" FROM "invoice_sequences" WHERE "year" = ${year} FOR UPDATE`;
    const last = await tx.invoice.findFirst({ where: { year }, orderBy: { seq: 'desc' }, select: { seq: true, date: true } });
    if (last && input.date < last.date) {
      throw new InvoiceError(`La date ne peut pas précéder celle de la dernière facture (${formatDay(last.date)}).`);
    }
    const seq = Math.max(locked?.next ?? 1, (last?.seq ?? 0) + 1);
    await tx.invoiceSequence.update({ where: { year }, data: { next: seq + 1 } });
    return tx.invoice.create({
      data: {
        number: formatInvoiceNumber(year, seq),
        year,
        seq,
        date: input.date,
        issuer: issuer as unknown as Prisma.InputJsonObject,
        recipient: input.recipient as unknown as Prisma.InputJsonObject,
        lines: input.lines as unknown as Prisma.InputJsonArray,
        totalCents,
        patientId: input.patientId,
        appointmentId: input.appointmentId,
      },
    });
  });
}

// ---------------------------------------------------------------------------
// Chiffre d'affaires : micro-entreprise → recettes comptées à la date d'encaissement (paidAt)
// ---------------------------------------------------------------------------
export async function revenueOf(year: number) {
  const paid = await prisma.invoice.findMany({
    where: { status: 'PAID', paidAt: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) } },
    select: { paidAt: true, totalCents: true },
  });
  const months = Array.from({ length: 12 }, (_, m) => ({ month: m + 1, totalCents: 0, count: 0 }));
  for (const inv of paid) {
    const m = months[inv.paidAt!.getUTCMonth()]!;
    m.totalCents += inv.totalCents;
    m.count += 1;
  }
  const quarters = [0, 1, 2, 3].map((q) => ({
    quarter: q + 1,
    totalCents: months.slice(q * 3, q * 3 + 3).reduce((s, m) => s + m.totalCents, 0),
  }));
  const pending = await prisma.invoice.aggregate({ where: { status: 'PENDING' }, _sum: { totalCents: true }, _count: true });
  const years = await prisma.$queryRaw<{ year: number }[]>`
    SELECT DISTINCT EXTRACT(YEAR FROM "paidAt")::int AS year FROM "invoices" WHERE "paidAt" IS NOT NULL ORDER BY year`;
  return {
    year,
    months,
    quarters,
    totalCents: months.reduce((s, m) => s + m.totalCents, 0),
    pending: { totalCents: pending._sum.totalCents ?? 0, count: pending._count },
    years: years.map((y) => y.year),
  };
}

// Livre des recettes (CSV, séparateur « ; » et BOM pour Excel en français) : une ligne par encaissement
export async function ledgerCsv(from: Date, to: Date): Promise<string> {
  const invoices = await prisma.invoice.findMany({
    where: { status: 'PAID', paidAt: { gte: from, lte: to } },
    orderBy: [{ paidAt: 'asc' }, { seq: 'asc' }],
  });
  const cell = (v: string) => (/[;"\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const euros = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');
  const rows = [['Date d\'encaissement', 'N° de facture', 'Date de facture', 'Client', 'Nature de la prestation', 'Montant (€)', 'Mode de règlement']];
  let total = 0;
  for (const inv of invoices) {
    const recipient = inv.recipient as unknown as InvoiceRecipient;
    const lines = inv.lines as unknown as InvoiceLine[];
    total += inv.totalCents;
    rows.push([
      dayKeyOf(inv.paidAt!),
      inv.number,
      dayKeyOf(inv.date),
      recipient.name,
      lines.map((l) => (l.quantity > 1 ? `${l.description} ×${l.quantity}` : l.description)).join(' + '),
      euros(inv.totalCents),
      PAYMENT_LABELS[inv.paymentMethod!],
    ]);
  }
  rows.push(['', '', '', '', 'Total', euros(total), '']);
  return '﻿' + rows.map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n';
}
