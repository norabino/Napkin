// Import de la table CIQUAL dans la table foods.
// Usage : npm run db:import-ciqual            (lit ./ciqual.csv)
//         tsx importCiqual.ts chemin/vers.csv
//
// - normalise les en-têtes (retours à la ligne, espaces, casse)
// - ignore les aliments sans valeur énergétique (filtrage kcal)
// - importe les micronutriments suivis par les étiquettes (AGS, sucres, sel, K, Fe, vit. C, B9, D, Ca)
// - rayon de la liste de courses dérivé du sous-groupe CIQUAL (src/aisles.ts)
// - noms français officiels (ciqual-noms-fr.csv), sinon traduction mot à mot des libellés anglais
// - eaux (sous-groupe 0601) ignorées : retirées de l'appli
// - upsert par code CIQUAL (stocké dans barcode = "CIQUAL-<code>") : on peut relancer l'import sans doublons

import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { parse } from 'csv-parse/sync';
import { PrismaClient } from '@prisma/client';
import { ciqualBarcode, detectColumns, loadFrenchNames, normalizeHeader, toCiqualFoods, type CiqualRow } from './src/ciqual/parse';
import { normalizeSearch } from './src/search';
import { ciqualAisle } from './src/aisles';

const prisma = new PrismaClient();
const BATCH_SIZE = 200;
// Sous-groupes CIQUAL jamais importés : 0601 = eaux (retirées de l'appli)
const EXCLUDED_SUBGROUPS = ['0601'];

async function main() {
  const csvPath = process.argv[2] ?? './ciqual.csv';
  console.log(`Lecture de ${csvPath}...`);

  const rows: CiqualRow[] = parse(readFileSync(csvPath, 'utf-8'), {
    bom: true,
    columns: (headers: string[]) => headers.map(normalizeHeader),
    skip_empty_lines: true,
    relax_column_count: true,
  });

  const firstRow = rows[0];
  if (!firstRow) throw new Error('Le fichier CSV est vide.');

  const cols = detectColumns(Object.keys(firstRow));
  const parsed = toCiqualFoods(rows, cols, loadFrenchNames());
  const foods = parsed.foods.filter((f) => !EXCLUDED_SUBGROUPS.includes(f.subgroup ?? ''));
  console.log(
    `${rows.length} lignes lues, ${foods.length} aliments retenus, ${parsed.skippedNoKcal} ignorés (kcal manquantes), ${parsed.foods.length - foods.length} eaux ignorées.`
  );

  // Les anciens imports CIQUAL n'avaient pas d'identifiant : on supprime ceux qui ne sont
  // référencés nulle part pour éviter les doublons.
  const legacy = await prisma.food.deleteMany({
    where: {
      source: 'CIQUAL',
      barcode: null,
      mealItems: { none: {} },
      recipeIngredients: { none: {} },
    },
  });
  if (legacy.count > 0) console.log(`${legacy.count} anciens aliments CIQUAL sans code supprimés.`);

  let done = 0;
  for (let i = 0; i < foods.length; i += BATCH_SIZE) {
    const batch = foods.slice(i, i + BATCH_SIZE);
    await prisma.$transaction(
      batch.map((f) => {
        const data = {
          name: f.name,
          searchName: normalizeSearch(f.name),
          calories: f.calories,
          proteins: f.proteins,
          carbs: f.carbs,
          fats: f.fats,
          fiber: f.fiber,
          ciqualGroup: f.subgroup,
          aisle: ciqualAisle(f.subgroup),
          ...f.micros,
        };
        return prisma.food.upsert({
          where: { barcode: ciqualBarcode(f.code) },
          create: { ...data, barcode: ciqualBarcode(f.code), source: 'CIQUAL' },
          update: data,
        });
      })
    );
    done += batch.length;
    process.stdout.write(`\r${done}/${foods.length} aliments importés`);
  }
  process.stdout.write('\n');

  const total = await prisma.food.count({ where: { source: 'CIQUAL' } });
  console.log(`Import terminé : ${total} aliments CIQUAL en base.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
