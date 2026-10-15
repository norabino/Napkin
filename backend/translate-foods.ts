// Retraduit les noms des aliments CIQUAL déjà importés à partir des libellés anglais
// du CSV (utile après avoir enrichi le dictionnaire de src/ciqual/translate.ts).
// Idempotent : on repart toujours du libellé anglais d'origine, jamais du nom déjà traduit.
// Usage : npm run db:translate-ciqual  (ou tsx translate-foods.ts chemin/vers.csv)

import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { parse } from 'csv-parse/sync';
import { PrismaClient } from '@prisma/client';
import { ciqualBarcode, detectColumns, normalizeHeader, toCiqualFoods, type CiqualRow } from './src/ciqual/parse';

const prisma = new PrismaClient();

async function main() {
  const csvPath = process.argv[2] ?? './ciqual.csv';
  const rows: CiqualRow[] = parse(readFileSync(csvPath, 'utf-8'), {
    bom: true,
    columns: (headers: string[]) => headers.map(normalizeHeader),
    skip_empty_lines: true,
    relax_column_count: true,
  });
  const firstRow = rows[0];
  if (!firstRow) throw new Error('Le fichier CSV est vide.');

  const { foods } = toCiqualFoods(rows, detectColumns(Object.keys(firstRow)));
  console.log(`Traduction de ${foods.length} aliments CIQUAL...`);

  let translated = 0;
  for (const f of foods) {
    const res = await prisma.food.updateMany({
      where: { barcode: ciqualBarcode(f.code), NOT: { name: f.name } },
      data: { name: f.name },
    });
    translated += res.count;
  }
  console.log(`${translated} noms mis à jour.`);

  const samples = await prisma.food.findMany({ take: 10, where: { source: 'CIQUAL' } });
  samples.forEach((f) => console.log(' -', f.name));
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
