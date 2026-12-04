// Nettoyage des fiches Open Food Facts déjà en base (`make db-clean-off`), mêmes règles qu'à l'import
// (src/offQuality.ts) :
// - produit non comestible, eau ou valeurs principales incohérentes → fiche supprimée, avec ce qui la
//   référence en cascade (liste de courses, planning) ; si elle est dans un journal ou une recette,
//   elle est gardée (historique du patient) et signalée dans le rapport ;
// - micronutriment aberrant → valeur retirée (null = inconnue). (Le sel repris du sodium se fait à
//   l'import : le sodium n'est pas stocké.)
// `--dry-run` : rapport seulement, rien n'est modifié.
import { prisma } from './src/prisma';
import { incoherentReason, isInedibleName, isWaterName, sanitizeMicros } from './src/offQuality';

const dryRun = process.argv.includes('--dry-run');

async function main() {
  const foods = await prisma.food.findMany({ where: { source: 'OPEN_FOOD_FACTS' } });
  let deleted = 0;
  let kept = 0;
  let fixed = 0;

  for (const f of foods) {
    const reason = isInedibleName(`${f.name} ${f.brand ?? ''}`)
      ? 'non comestible'
      : isWaterName(f.name)
        ? 'eau (retirée de l’appli)'
        : incoherentReason({ ...f, fiber: f.fiber ?? 0 });
    if (reason) {
      const [inLogs, inRecipes] = await Promise.all([
        prisma.mealItem.count({ where: { foodId: f.id } }),
        prisma.recipeIngredient.count({ where: { foodId: f.id } }),
      ]);
      if (inLogs || inRecipes) {
        kept++;
        console.log(`À vérifier (utilisé dans ${inLogs} journal(s) / ${inRecipes} recette(s)) : ${f.name} [${f.barcode}] — ${reason}`);
        continue;
      }
      deleted++;
      console.log(`Supprimé : ${f.name} [${f.barcode}] — ${reason}`);
      if (!dryRun) await prisma.food.delete({ where: { id: f.id } });
      continue;
    }

    const { micros, removed } = sanitizeMicros(
      {
        saturatedFat: f.saturatedFat,
        sugars: f.sugars,
        salt: f.salt,
        potassium: f.potassium,
        iron: f.iron,
        vitaminC: f.vitaminC,
        folate: f.folate,
        vitaminD: f.vitaminD,
        calcium: f.calcium,
      },
      f.fats,
      f.carbs
    );
    if (removed.length) {
      fixed++;
      console.log(`Valeurs retirées (${removed.join(', ')}) : ${f.name} [${f.barcode}]`);
      if (!dryRun) await prisma.food.update({ where: { id: f.id }, data: micros });
    }
  }

  console.log(
    `${foods.length} fiche(s) Open Food Facts : ${deleted} supprimée(s), ${fixed} corrigée(s), ${kept} à vérifier à la main${dryRun ? ' (simulation, rien n’a été modifié)' : ''}.`
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
