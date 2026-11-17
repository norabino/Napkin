import { existsSync, readFileSync } from 'node:fs';
import { parse } from 'csv-parse/sync';
import { translateName } from './translate';

// Une ligne du CSV après parsing, indexée par en-tête normalisé.
export type CiqualRow = Record<string, string | undefined>;

export interface CiqualFood {
  code: string;
  name: string;
  subgroup: string | null; // alim_ssgrp_code (ex. "0201" : légumes)
  calories: number;
  proteins: number;
  carbs: number;
  fats: number;
  fiber: number;
  micros: Record<MicroKey, number | null>;
}

// Micronutriments importés (null = valeur absente dans CIQUAL, différent de 0)
export type MicroKey = 'saturatedFat' | 'sugars' | 'salt' | 'potassium' | 'iron' | 'vitaminC' | 'folate' | 'vitaminD' | 'calcium';

// En-têtes normalisés, export anglais puis français
const MICRO_PATTERNS: Record<MicroKey, RegExp[]> = {
  saturatedFat: [/^fa saturated \(g/, /^ag saturés \(g/],
  sugars: [/^sugars \(g/, /^sucres \(g/],
  salt: [/^salt \(g/, /^sel chlorure de sodium \(g/],
  potassium: [/^potassium \(mg/],
  iron: [/^iron \(mg/, /^fer \(mg/],
  vitaminC: [/^vitamin c \(mg/, /^vitamine c \(mg/],
  folate: [/^vitamin b9 or total folates \(µg/, /^vitamine b9 ou folates totaux \(µg/],
  vitaminD: [/^vitamin d \(µg/, /^vitamine d \(µg/],
  calcium: [/^calcium \(mg/],
};

export interface ColumnMap {
  code: string;
  name: string;
  subgroup: string | null;
  nameIsEnglish: boolean;
  calories: string;
  proteins: string;
  carbs: string;
  fats: string;
  fiber: string | null;
  sodium: string | null; // Sodium (mg/100 g) : sert au sel quand la colonne « Sel » est vide
  micros: Partial<Record<MicroKey, string>>;
}

// Sel (g) = sodium × 2,5 (sodium en mg/100 g dans CIQUAL)
export const SALT_PER_SODIUM = 2.5;
export const saltFromSodiumMg = (sodiumMg: number) => Math.round(((sodiumMg * SALT_PER_SODIUM) / 1000) * 1000) / 1000;

// Les en-têtes CIQUAL contiennent des retours à la ligne et des espaces multiples :
// "Energy,\nRegulation\nEU No\n1169\n2011 (kcal\n100g)" → "energy, regulation eu no 1169 2011 (kcal 100g)"
export const normalizeHeader = (h: string) => h.replace(/\s+/g, ' ').trim().toLowerCase();

function findColumn(headers: string[], patterns: RegExp[]): string | undefined {
  for (const re of patterns) {
    const found = headers.find((h) => re.test(h));
    if (found) return found;
  }
  return undefined;
}

// Gère l'export anglais (alim_nom_eng) et l'export français (alim_nom_fr) de CIQUAL.
export function detectColumns(headers: string[]): ColumnMap {
  const code = findColumn(headers, [/^alim_code$/]);
  const subgroup = findColumn(headers, [/^alim_ssgrp_code$/]);
  const nameFr = findColumn(headers, [/^alim_nom_fr$/]);
  const nameEng = findColumn(headers, [/^alim_nom_eng$/]);
  const calories = findColumn(headers, [
    /kcal.*1169|1169.*kcal/,       // énergie règlement UE 1169/2011 (référence étiquetage)
    /\(kcal/,                       // n'importe quelle autre colonne kcal
  ]);
  const proteins = findColumn(headers, [
    /^protein \(g/,
    /^protéines, n x facteur de jones/,
    /^protéines/,
  ]);
  const carbs = findColumn(headers, [/^carbohydrate \(g/, /^glucides \(g/]);
  const fats = findColumn(headers, [/^fat \(g/, /^lipides \(g/]);
  const fiber = findColumn(headers, [/^fibres? \(g/, /^fibres alimentaires/]);
  const sodium = findColumn(headers, [/^sodium \(mg/]);

  const name = nameFr ?? nameEng;
  const missing = Object.entries({ code, name, calories, proteins, carbs, fats })
    .filter(([, v]) => !v)
    .map(([k]) => k);
  if (missing.length > 0 || !code || !name || !calories || !proteins || !carbs || !fats) {
    throw new Error(`Colonnes CIQUAL introuvables : ${missing.join(', ')}`);
  }

  const micros: Partial<Record<MicroKey, string>> = {};
  for (const [key, patterns] of Object.entries(MICRO_PATTERNS) as [MicroKey, RegExp[]][]) {
    const col = findColumn(headers, patterns);
    if (col) micros[key] = col;
  }

  return { code, name, subgroup: subgroup ?? null, nameIsEnglish: !nameFr, calories, proteins, carbs, fats, fiber: fiber ?? null, sodium: sodium ?? null, micros };
}

// "4,41" → 4.41 ; "traces" / "< 0,5" → 0 (sous le seuil de détection) ; "-" ou vide → null
export function parseCiqualNumber(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const v = raw.trim().toLowerCase();
  if (v === '' || v === '-') return null;
  if (v === 'traces' || v.startsWith('<')) return 0;
  const n = Number.parseFloat(v.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

// Noms français officiels (alim_code → alim_nom_fr), extraits de alim_2025_11_03.xml de la
// table Ciqual 2025 de l'ANSES (licence Etalab 2.0). Prioritaires sur la traduction mot à mot.
export const FRENCH_NAMES_PATH = './ciqual-noms-fr.csv';

export function loadFrenchNames(path = FRENCH_NAMES_PATH): Map<string, string> {
  if (!existsSync(path)) return new Map();
  const rows: { alim_code: string; alim_nom_fr: string }[] = parse(readFileSync(path, 'utf-8'), {
    bom: true,
    columns: true,
    skip_empty_lines: true,
  });
  return new Map(rows.map((r) => [r.alim_code.trim(), r.alim_nom_fr.trim()]));
}

export function toCiqualFoods(rows: CiqualRow[], cols: ColumnMap, frenchNames = new Map<string, string>()) {
  const foods: CiqualFood[] = [];
  let skippedNoKcal = 0;

  for (const row of rows) {
    const code = row[cols.code]?.trim();
    const rawName = row[cols.name]?.trim();
    const calories = parseCiqualNumber(row[cols.calories]);

    if (!code || !rawName) continue;
    // Filtrage kcal : un aliment sans énergie connue est inutilisable pour le suivi.
    if (calories === null || calories < 0) {
      skippedNoKcal++;
      continue;
    }

    const micros = Object.fromEntries(
      (Object.keys(MICRO_PATTERNS) as MicroKey[]).map((k) => {
        const col = cols.micros[k];
        return [k, col ? parseCiqualNumber(row[col]) : null];
      })
    ) as Record<MicroKey, number | null>;
    // Sel absent mais sodium connu : conversion (sel = sodium × 2,5)
    if (micros.salt === null && cols.sodium) {
      const sodium = parseCiqualNumber(row[cols.sodium]);
      if (sodium !== null) micros.salt = saltFromSodiumMg(sodium);
    }

    foods.push({
      code,
      name: frenchNames.get(code) || (cols.nameIsEnglish ? translateName(rawName) : rawName),
      subgroup: (cols.subgroup && row[cols.subgroup]?.trim()) || null,
      calories,
      proteins: parseCiqualNumber(row[cols.proteins]) ?? 0,
      carbs: parseCiqualNumber(row[cols.carbs]) ?? 0,
      fats: parseCiqualNumber(row[cols.fats]) ?? 0,
      fiber: cols.fiber ? parseCiqualNumber(row[cols.fiber]) ?? 0 : 0,
      micros,
    });
  }

  return { foods, skippedNoKcal };
}

// Identifiant stable stocké dans Food.barcode : rend l'import ré-exécutable sans doublons.
export const ciqualBarcode = (code: string) => `CIQUAL-${code}`;
