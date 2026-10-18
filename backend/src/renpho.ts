// Import des pesées exportées depuis l'appli Renpho Health (pas d'API officielle).
// Le format exact de l'export varie selon la version et la langue de l'appli : on détecte
// le séparateur, la colonne de date (« Time of Measurement », « Date », « Heure de mesure »…)
// et la colonne de poids (« Weight(kg) », « Poids (kg) », « Weight(lb) »…), puis le format de date
// (AAAA-MM-JJ, AAAA.MM.JJ, JJ/MM/AAAA ou MM/JJ/AAAA, avec ou sans heure, AM/PM).
import { parse } from 'csv-parse/sync';

export interface RenphoRow {
  line: number; // numéro de ligne dans le fichier (en-tête = 1)
  date: string | null; // ISO, null si illisible
  weight: number | null; // kg
  error?: string;
}

const LB_TO_KG = 0.45359237;
const TIME_ZONE = 'Europe/Paris'; // heure locale du cabinet : les dates de l'export n'ont pas de fuseau

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

function detectDelimiter(firstLine: string) {
  const counts = [',', ';', '\t'].map((d) => [d, firstLine.split(d).length] as const);
  return counts.sort((a, b) => b[1] - a[1])[0]![0];
}

// Décalage (ms) du fuseau du cabinet à un instant donné
function zoneOffset(utcMs: number) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(new Date(utcMs))
      .map((p) => [p.type, p.value])
  );
  const asUtc = Date.UTC(+parts.year!, +parts.month! - 1, +parts.day!, +parts.hour!, +parts.minute!, +parts.second!);
  return asUtc - utcMs;
}

function localToDate(y: number, mo: number, d: number, h: number, mi: number, s: number) {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  const date = new Date(guess - zoneOffset(guess));
  // Rejette les dates impossibles (31/02…)
  const check = new Date(Date.UTC(y, mo - 1, d));
  return check.getUTCMonth() === mo - 1 && check.getUTCDate() === d ? date : null;
}

interface DateParts {
  a: number;
  b: number;
  c: number;
  yearFirst: boolean;
  h: number;
  mi: number;
  s: number;
  hasTime: boolean;
}

function splitDate(raw: string): DateParts | null {
  const m = /^\s*(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})(?:[,\sT]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?)?\s*$/.exec(raw);
  if (!m) return null;
  let h = m[4] ? +m[4] : 12;
  const ampm = m[7]?.toLowerCase();
  if (ampm === 'pm' && h < 12) h += 12;
  if (ampm === 'am' && h === 12) h = 0;
  return { a: +m[1]!, b: +m[2]!, c: +m[3]!, yearFirst: m[1]!.length === 4, h, mi: m[5] ? +m[5] : 0, s: m[6] ? +m[6] : 0, hasTime: Boolean(m[4]) };
}

// JJ/MM ou MM/JJ : décidé sur l'ensemble du fichier (un premier nombre > 12 → jour d'abord ;
// un second nombre > 12 → mois d'abord ; sinon jour d'abord, format français)
function dayFirstFor(parts: (DateParts | null)[]) {
  const dmy = parts.filter((p): p is DateParts => p !== null && !p.yearFirst);
  if (dmy.some((p) => p.a > 12)) return true;
  if (dmy.some((p) => p.b > 12)) return false;
  return true;
}

function toDate(p: DateParts, dayFirst: boolean): Date | null {
  const [y, mo, d] = p.yearFirst ? [p.a, p.b, p.c] : dayFirst ? [p.c, p.b, p.a] : [p.c, p.a, p.b];
  if (y < 2000 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31 || p.h > 23 || p.mi > 59 || p.s > 59) return null;
  // Sans heure : midi UTC, comme une pesée datée d'un jour passé (parseWeighing)
  return p.hasTime ? localToDate(y, mo, d, p.h, p.mi, p.s) : new Date(Date.UTC(y, mo - 1, d, 12));
}

const parseNumber = (raw: string | undefined) => {
  const m = /-?\d+(?:[.,]\d+)?/.exec(raw ?? '');
  return m ? Number.parseFloat(m[0].replace(',', '.')) : null;
};

export function parseRenphoCsv(text: string): { rows: RenphoRow[]; dateColumn: string; weightColumn: string } | { error: string } {
  const content = text.replace(/^﻿/, '').trim();
  if (!content) return { error: 'Fichier vide.' };
  const delimiter = detectDelimiter(content.split(/\r?\n/)[0]!);

  let records: string[][];
  try {
    records = parse(content, { delimiter, relax_column_count: true, relax_quotes: true, skip_empty_lines: true, trim: true });
  } catch {
    return { error: 'Fichier CSV illisible.' };
  }
  if (records.length < 2) return { error: 'Aucune mesure dans le fichier.' };

  const headers = records[0]!.map(norm);
  const dateIdx = headers.findIndex((h) => /time|date|heure|mesure|measure/.test(h));
  const weightIdx = headers.findIndex((h) => /weight|poids/.test(h) && !/fat|free|muscle|bone|gras|maigre|osseuse/.test(h));
  if (dateIdx < 0 || weightIdx < 0) {
    return { error: 'Colonnes introuvables : le fichier doit contenir une colonne de date et une colonne de poids (export Renpho Health).' };
  }
  const inPounds = /\blbs?\b/.test(headers[weightIdx]!);

  const body = records.slice(1);
  const parts = body.map((r) => splitDate(r[dateIdx] ?? ''));
  const dayFirst = dayFirstFor(parts);
  const now = Date.now();

  const rows = body.map((r, i): RenphoRow => {
    const line = i + 2;
    const p = parts[i];
    const date = p ? toDate(p, dayFirst) : null;
    const rawWeight = parseNumber(r[weightIdx]);
    const weight = rawWeight === null ? null : Math.round((inPounds ? rawWeight * LB_TO_KG : rawWeight) * 100) / 100;
    let error: string | undefined;
    if (!date) error = 'Date illisible';
    else if (date.getTime() > now) error = 'Date dans le futur';
    else if (weight === null || !(weight >= 20 && weight <= 400)) error = 'Poids invalide';
    return { line, date: date ? date.toISOString() : null, weight, ...(error ? { error } : {}) };
  });

  return { rows, dateColumn: records[0]![dateIdx]!, weightColumn: records[0]![weightIdx]! };
}
