// Recettes modèles de la diététicienne, importées par `make db-seed` (après `make db-import` : les ingrédients
// sont des fiches CIQUAL, retrouvées par leur code → foods.barcode = "CIQUAL-<code>").
// Idempotent : une recette déjà présente chez la diététicienne (même nom) n'est ni recréée ni modifiée.
// Pour en ajouter une : un objet de plus dans TEMPLATE_RECIPES (grammages pour la recette entière).
// Photos : seed-images/<fichier>.jpg (960 × 720, licences libres trouvées via Openverse), crédit dans
// seed-images/credits.json (clé = nom de la recette) ; posées sur toute recette modèle encore sans photo.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PrismaClient, RecipeCategory, RecipeTag } from '@prisma/client';

interface TemplateRecipe {
  name: string;
  category: RecipeCategory;
  servings: number;
  tags: RecipeTag[];
  instructions: string;
  ingredients: [ciqualCode: string, grams: number, label: string][]; // label : repère de lecture seulement
}

export const TEMPLATE_RECIPES: TemplateRecipe[] = [
  // ---------------------------------------------------------------- Petits-déjeuners
  {
    name: 'Porridge pomme-cannelle et noix',
    category: 'BREAKFAST',
    servings: 1,
    tags: ['AUTUMN', 'WINTER', 'HIGH_FIBER', 'LOW_GI', 'VEGETARIAN'],
    instructions:
      "Faire cuire les flocons d'avoine dans le lait 5 min à feu doux en remuant.\nAjouter la pomme coupée en dés et la cannelle, cuire encore 2 min.\nServir parsemé de noix concassées.",
    ingredients: [
      ['32140', 50, "Flocons d'avoine"],
      ['19041', 200, 'Lait demi-écrémé'],
      ['13039', 100, 'Pomme'],
      ['11025', 1, 'Cannelle'],
      ['15005', 10, 'Noix'],
    ],
  },
  {
    name: 'Bol de fromage blanc, fruits rouges et chia',
    category: 'BREAKFAST',
    servings: 1,
    tags: ['SPRING', 'SUMMER', 'QUICK', 'PROTEIN', 'LOW_GI', 'VEGETARIAN', 'GLUTEN_FREE'],
    instructions:
      'Verser le fromage blanc dans un bol.\nAjouter les fraises coupées et les myrtilles.\nParsemer de graines de chia et de noisettes concassées.',
    ingredients: [
      ['19646', 150, 'Fromage blanc 2-3 %'],
      ['13014', 80, 'Fraises'],
      ['13028', 50, 'Myrtilles'],
      ['15047', 10, 'Graines de chia'],
      ['15004', 10, 'Noisettes'],
    ],
  },
  {
    name: 'Tartine complète avocat et œuf poché',
    category: 'BREAKFAST',
    servings: 1,
    tags: ['QUICK', 'PROTEIN', 'HIGH_FIBER', 'VEGETARIAN'],
    instructions:
      "Griller le pain.\nÉcraser l'avocat à la fourchette et l'étaler sur le pain.\nPocher l'œuf 3 min dans l'eau frémissante vinaigrée, le déposer sur la tartine.\nServir avec les tomates cerises.",
    ingredients: [
      ['7110', 60, 'Pain complet'],
      ['13004', 50, 'Avocat'],
      ['22011', 60, 'Œuf poché'],
      ['20172', 50, 'Tomates cerises'],
    ],
  },

  // ---------------------------------------------------------------- Collations
  {
    name: 'Yaourt grec, kiwi et noisettes',
    category: 'SNACK',
    servings: 1,
    tags: ['WINTER', 'QUICK', 'LOW_GI', 'VEGETARIAN', 'GLUTEN_FREE'],
    instructions: 'Couper le kiwi en dés.\nLe déposer sur le yaourt et ajouter les noisettes concassées.',
    ingredients: [
      ['19860', 125, 'Yaourt à la grecque nature'],
      ['13021', 80, 'Kiwi'],
      ['15004', 15, 'Noisettes'],
    ],
  },
  {
    name: 'Houmous maison et bâtonnets de crudités',
    category: 'SNACK',
    servings: 2,
    tags: ['SUMMER', 'QUICK', 'HIGH_FIBER', 'LOW_GI', 'VEGETARIAN', 'GLUTEN_FREE'],
    instructions:
      "Mixer les pois chiches avec l'huile d'olive, le jus de citron, l'ail et 2 à 3 c. à soupe d'eau jusqu'à obtenir une crème lisse.\nCouper la carotte et le concombre en bâtonnets et les servir avec le houmous.",
    ingredients: [
      ['20507', 200, 'Pois chiches cuits'],
      ['17270', 15, "Huile d'olive"],
      ['2028', 15, 'Jus de citron'],
      ['11000', 5, 'Ail'],
      ['20009', 150, 'Carotte'],
      ['20019', 150, 'Concombre'],
    ],
  },

  // ---------------------------------------------------------------- Repas
  {
    name: 'Salade de quinoa, feta et légumes du soleil',
    category: 'MEAL',
    servings: 2,
    tags: ['SUMMER', 'QUICK', 'HIGH_FIBER', 'LOW_GI', 'VEGETARIAN', 'GLUTEN_FREE'],
    instructions:
      "Laisser refroidir le quinoa cuit.\nCouper le concombre, les tomates cerises et le poivron en dés, émietter la feta.\nMélanger le tout avec l'huile d'olive, le jus de citron et le basilic ciselé.",
    ingredients: [
      ['9341', 300, 'Quinoa cuit'],
      ['20019', 150, 'Concombre'],
      ['20172', 200, 'Tomates cerises'],
      ['20087', 100, 'Poivron rouge'],
      ['12066', 80, 'Feta'],
      ['17270', 15, "Huile d'olive"],
      ['2028', 15, 'Jus de citron'],
      ['11033', 5, 'Basilic'],
    ],
  },
  {
    name: 'Dahl de lentilles corail aux épinards et riz basmati',
    category: 'MEAL',
    servings: 4,
    tags: ['AUTUMN', 'WINTER', 'PROTEIN', 'HIGH_FIBER', 'VEGETARIAN', 'GLUTEN_FREE'],
    instructions:
      "Faire revenir l'oignon émincé et le gingembre râpé avec le curry.\nAjouter les lentilles rincées, les tomates, le lait de coco et 400 ml d'eau ; cuire 20 min à feu doux.\nIncorporer les épinards en fin de cuisson jusqu'à ce qu'ils tombent.\nServir avec le riz basmati.",
    ingredients: [
      ['20535', 240, 'Lentilles corail sèches'],
      ['20169', 400, 'Tomates concassées en conserve'],
      ['18041', 200, 'Lait de coco'],
      ['20059', 200, 'Épinards'],
      ['20034', 100, 'Oignon'],
      ['11074', 10, 'Gingembre frais'],
      ['11005', 6, 'Curry'],
      ['9125', 480, 'Riz basmati cuit'],
    ],
  },
  {
    name: 'Saumon, patate douce et brocoli au four',
    category: 'MEAL',
    servings: 2,
    tags: ['AUTUMN', 'WINTER', 'PROTEIN', 'HIGH_FIBER', 'GLUTEN_FREE'],
    instructions:
      "Préchauffer le four à 200 °C.\nCouper la patate douce en cubes, l'arroser d'huile d'olive et enfourner 15 min.\nAjouter les fleurettes de brocoli et les pavés de saumon, cuire encore 12 à 15 min.\nArroser de jus de citron avant de servir.",
    ingredients: [
      ['26036', 260, 'Saumon cru'],
      ['4101', 400, 'Patate douce crue'],
      ['20057', 300, 'Brocoli cru'],
      ['17270', 10, "Huile d'olive"],
      ['2028', 10, 'Jus de citron'],
    ],
  },
  {
    name: 'Poulet, poêlée de légumes du soleil et riz complet',
    category: 'MEAL',
    servings: 2,
    tags: ['SUMMER', 'PROTEIN', 'HIGH_FIBER', 'GLUTEN_FREE'],
    instructions:
      "Faire revenir l'oignon dans l'huile d'olive, ajouter la courgette, le poivron et les tomates en dés ; cuire 15 min.\nPendant ce temps, saisir le poulet coupé en lanières 6 à 8 min.\nServir avec le riz complet.",
    ingredients: [
      ['36017', 250, 'Filet de poulet cru'],
      ['20020', 200, 'Courgette'],
      ['20087', 150, 'Poivron rouge'],
      ['20276', 200, 'Tomate'],
      ['20034', 80, 'Oignon'],
      ['17270', 15, "Huile d'olive"],
      ['9103', 300, 'Riz complet cuit'],
    ],
  },
  {
    name: 'Velouté de potiron aux lentilles corail',
    category: 'MEAL',
    servings: 4,
    tags: ['AUTUMN', 'WINTER', 'LIGHT', 'HIGH_FIBER', 'VEGETARIAN', 'GLUTEN_FREE'],
    instructions:
      "Faire suer l'oignon dans l'huile d'olive.\nAjouter le potiron et les carottes en morceaux, les lentilles rincées et 1 l d'eau ; cuire 25 min.\nMixer avec le lait jusqu'à obtenir un velouté.",
    ingredients: [
      ['20044', 800, 'Potiron cru'],
      ['20535', 100, 'Lentilles corail sèches'],
      ['20009', 200, 'Carotte'],
      ['20034', 100, 'Oignon'],
      ['17270', 10, "Huile d'olive"],
      ['19041', 200, 'Lait demi-écrémé'],
    ],
  },
  {
    name: 'Cabillaud en papillote et haricots verts',
    category: 'MEAL',
    servings: 1,
    tags: ['SPRING', 'SUMMER', 'QUICK', 'PROTEIN', 'LIGHT', 'LOW_GI', 'GLUTEN_FREE'],
    instructions:
      "Préchauffer le four à 200 °C.\nDéposer le cabillaud sur une feuille de papier cuisson avec les tomates cerises, le persil, le jus de citron et l'huile d'olive ; fermer la papillote et cuire 15 min.\nCuire les haricots verts 10 min à la vapeur.",
    ingredients: [
      ['26043', 150, 'Cabillaud cru'],
      ['20061', 200, 'Haricots verts'],
      ['20172', 100, 'Tomates cerises'],
      ['2028', 10, 'Jus de citron'],
      ['17270', 5, "Huile d'olive"],
      ['11014', 5, 'Persil'],
    ],
  },
  {
    name: 'Omelette aux champignons et épinards',
    category: 'MEAL',
    servings: 1,
    tags: ['SPRING', 'QUICK', 'PROTEIN', 'LIGHT', 'LOW_GI', 'VEGETARIAN', 'GLUTEN_FREE'],
    instructions:
      "Faire revenir les champignons émincés dans l'huile, ajouter les épinards jusqu'à ce qu'ils tombent.\nVerser les œufs battus et cuire à feu moyen 3 à 4 min.",
    ingredients: [
      ['22000', 150, 'Œufs (3)'],
      ['20010', 100, 'Champignons'],
      ['20059', 100, 'Épinards'],
      ['17270', 5, "Huile d'olive"],
    ],
  },
  // ---------------------------------------------------------------- Petits-déjeuners (suite)
  {
    name: 'Pancakes banane-avoine',
    category: 'BREAKFAST',
    servings: 1,
    tags: ['QUICK', 'PROTEIN', 'HIGH_FIBER', 'VEGETARIAN'],
    instructions:
      "Écraser la banane, ajouter les œufs battus, les flocons d'avoine, le lait et la cannelle.\nLaisser reposer 5 min.\nCuire de petits pancakes dans une poêle antiadhésive chaude, 2 min de chaque côté.",
    ingredients: [
      ['13005', 100, 'Banane'],
      ['22000', 100, 'Œufs (2)'],
      ['32140', 40, "Flocons d'avoine"],
      ['19041', 50, 'Lait demi-écrémé'],
      ['11025', 1, 'Cannelle'],
    ],
  },
  {
    name: 'Œufs brouillés, pain de seigle et tomate',
    category: 'BREAKFAST',
    servings: 1,
    tags: ['QUICK', 'PROTEIN', 'VEGETARIAN'],
    instructions:
      "Battre les œufs et les cuire à feu doux dans l'huile en remuant sans cesse, retirer encore crémeux.\nGriller le pain de seigle.\nServir avec la tomate en tranches et le basilic ciselé.",
    ingredients: [
      ['22000', 100, 'Œufs (2)'],
      ['17270', 5, "Huile d'olive"],
      ['7106', 60, 'Pain complet au seigle'],
      ['20385', 120, 'Tomate'],
      ['11033', 2, 'Basilic'],
    ],
  },
  // ---------------------------------------------------------------- Collations (suite)
  {
    name: 'Compote pomme-poire et amandes',
    category: 'SNACK',
    servings: 1,
    tags: ['AUTUMN', 'WINTER', 'QUICK', 'LIGHT', 'VEGETARIAN', 'GLUTEN_FREE'],
    instructions: 'Couper la poire en dés et la mélanger à la compote.\nParsemer d’amandes concassées.',
    ingredients: [
      ['13187', 100, 'Compote sans sucres ajoutés'],
      ['13037', 100, 'Poire'],
      ['15000', 15, 'Amandes'],
    ],
  },
  {
    name: 'Tartine beurre de cacahuète et banane',
    category: 'SNACK',
    servings: 1,
    tags: ['QUICK', 'HIGH_FIBER', 'VEGETARIAN'],
    instructions: 'Griller le pain, tartiner de beurre de cacahuète.\nRecouvrir de rondelles de banane.',
    ingredients: [
      ['7110', 40, 'Pain complet'],
      ['15202', 15, 'Beurre de cacahuète'],
      ['13005', 80, 'Banane'],
    ],
  },
  // ---------------------------------------------------------------- Repas (suite)
  {
    name: 'Chili sin carne et riz complet',
    category: 'MEAL',
    servings: 2,
    tags: ['AUTUMN', 'WINTER', 'HIGH_FIBER', 'LOW_GI', 'VEGETARIAN', 'GLUTEN_FREE'],
    instructions:
      "Faire revenir l'oignon et le poivron émincés dans l'huile 5 min.\nAjouter le cumin, les tomates pelées, les haricots rouges et le maïs égouttés ; mijoter 20 min.\nServir avec le riz complet.",
    ingredients: [
      ['20503', 250, 'Haricots rouges cuits'],
      ['20066', 100, 'Maïs doux'],
      ['20137', 400, 'Tomates pelées'],
      ['20034', 100, 'Oignon'],
      ['20087', 150, 'Poivron rouge'],
      ['17270', 10, "Huile d'olive"],
      ['11042', 3, 'Cumin'],
      ['9103', 300, 'Riz complet cuit'],
    ],
  },
  {
    name: 'Pâtes semi-complètes à la bolognaise',
    category: 'MEAL',
    servings: 2,
    tags: ['PROTEIN', 'HIGH_FIBER'],
    instructions:
      "Faire revenir l'oignon et la carotte hachés dans l'huile, ajouter le bœuf et le faire dorer.\nAjouter les tomates pelées, mijoter 20 min à couvert.\nServir sur les pâtes, avec le basilic.",
    ingredients: [
      ['6250', 250, 'Bœuf haché 5 % MG'],
      ['20137', 400, 'Tomates pelées'],
      ['20034', 80, 'Oignon'],
      ['20009', 100, 'Carotte'],
      ['17270', 10, "Huile d'olive"],
      ['9877', 400, 'Pâtes semi-complètes cuites'],
      ['11033', 5, 'Basilic'],
    ],
  },
  {
    name: 'Wok de tofu, légumes croquants et vermicelles de riz',
    category: 'MEAL',
    servings: 1,
    tags: ['QUICK', 'PROTEIN', 'VEGETARIAN'],
    instructions:
      "Couper le tofu en dés et le dorer dans l'huile avec l'ail et le gingembre.\nAjouter le brocoli, la carotte et le poivron émincés, sauter 5 min à feu vif.\nAjouter les vermicelles et la sauce soja, mélanger 1 min.",
    ingredients: [
      ['20904', 125, 'Tofu nature'],
      ['20057', 100, 'Brocoli'],
      ['20009', 80, 'Carotte'],
      ['20087', 80, 'Poivron rouge'],
      ['9901', 150, 'Vermicelles de riz cuits'],
      ['11104', 15, 'Sauce soja'],
      ['11074', 5, 'Gingembre frais'],
      ['11000', 5, 'Ail'],
      ['17270', 5, "Huile d'olive"],
    ],
  },
  {
    name: 'Curry de pois chiches, épinards et lait de coco',
    category: 'MEAL',
    servings: 2,
    tags: ['AUTUMN', 'WINTER', 'HIGH_FIBER', 'VEGETARIAN', 'GLUTEN_FREE'],
    instructions:
      "Faire revenir l'oignon émincé avec le curry.\nAjouter les tomates, les pois chiches égouttés et le lait de coco ; mijoter 15 min.\nIncorporer les épinards 2 min avant la fin. Servir avec le riz basmati.",
    ingredients: [
      ['20532', 300, 'Pois chiches'],
      ['18041', 150, 'Lait de coco'],
      ['20137', 200, 'Tomates pelées'],
      ['20059', 150, 'Épinards'],
      ['20034', 80, 'Oignon'],
      ['11005', 5, 'Curry'],
      ['9125', 300, 'Riz basmati cuit'],
    ],
  },
  {
    name: 'Escalope de dinde, carottes et pommes de terre persillées',
    category: 'MEAL',
    servings: 1,
    tags: ['PROTEIN', 'LIGHT', 'GLUTEN_FREE'],
    instructions:
      "Cuire les pommes de terre et les carottes en rondelles 20 min à la vapeur.\nPoêler l'escalope 3 min de chaque côté dans l'huile.\nServir avec le persil ciselé.",
    ingredients: [
      ['36304', 130, 'Escalope de dinde'],
      ['4003', 200, 'Pommes de terre'],
      ['20009', 150, 'Carottes'],
      ['17270', 5, "Huile d'olive"],
      ['11014', 3, 'Persil'],
    ],
  },
  {
    name: 'Salade niçoise au thon',
    category: 'MEAL',
    servings: 1,
    tags: ['SUMMER', 'PROTEIN', 'GLUTEN_FREE'],
    instructions:
      "Cuire les haricots verts 8 min et les pommes de terre 20 min, laisser refroidir.\nDisposer sur la laitue avec la tomate en quartiers, le thon émietté, l'œuf dur et les olives.\nArroser d'huile d'olive.",
    ingredients: [
      ['26039', 100, 'Thon au naturel'],
      ['22010', 50, 'Œuf dur (1)'],
      ['20061', 100, 'Haricots verts'],
      ['20276', 150, 'Tomate'],
      ['4003', 150, 'Pommes de terre'],
      ['13032', 15, 'Olives noires'],
      ['20031', 40, 'Laitue'],
      ['17270', 10, "Huile d'olive"],
    ],
  },
];

export async function seedTemplateRecipes(prisma: PrismaClient, dietitianId: string) {
  const codes = [...new Set(TEMPLATE_RECIPES.flatMap((r) => r.ingredients.map(([code]) => `CIQUAL-${code}`)))];
  const foods = await prisma.food.findMany({ where: { barcode: { in: codes } }, select: { id: true, barcode: true } });
  const foodId = new Map(foods.map((f) => [f.barcode, f.id]));
  if (foods.length === 0) {
    console.warn('Base CIQUAL vide : lancez `make db-import` avant `make db-seed` pour importer les recettes modèles.');
    return;
  }

  const existing = new Set(
    (await prisma.recipe.findMany({ where: { creatorId: dietitianId }, select: { name: true } })).map((r) => r.name)
  );
  let created = 0;
  for (const recipe of TEMPLATE_RECIPES) {
    if (existing.has(recipe.name)) continue;
    const missing = recipe.ingredients.filter(([code]) => !foodId.has(`CIQUAL-${code}`));
    if (missing.length) {
      console.warn(`Recette « ${recipe.name} » ignorée : fiche(s) CIQUAL absente(s) ${missing.map(([c, , l]) => `${c} (${l})`).join(', ')}`);
      continue;
    }
    await prisma.recipe.create({
      data: {
        name: recipe.name,
        category: recipe.category,
        servings: recipe.servings,
        tags: recipe.tags,
        instructions: recipe.instructions,
        creatorId: dietitianId,
        ingredients: {
          create: recipe.ingredients.map(([code, grams]) => ({ foodId: foodId.get(`CIQUAL-${code}`)!, weightInGrams: grams })),
        },
      },
    });
    created++;
  }
  console.log(`${created} recette(s) modèle(s) créée(s), ${TEMPLATE_RECIPES.length - created} déjà présente(s) ou ignorée(s).`);
  await seedTemplatePhotos(prisma, dietitianId);
}

interface PhotoCredit {
  file: string;
  title: string | null;
  author: string;
  license: string;
  source: string | null;
  licenseUrl: string | null;
}

// Photo des recettes modèles qui n'en ont pas (une photo changée ou retirée par Clara n'est pas remise)
async function seedTemplatePhotos(prisma: PrismaClient, dietitianId: string) {
  const dir = join(__dirname, 'seed-images');
  const creditsPath = join(dir, 'credits.json');
  if (!existsSync(creditsPath)) return;
  const credits = JSON.parse(readFileSync(creditsPath, 'utf8')) as Record<string, PhotoCredit>;
  const recipes = await prisma.recipe.findMany({
    where: { creatorId: dietitianId, photoUpdatedAt: null, name: { in: Object.keys(credits) } },
    select: { id: true, name: true },
  });
  for (const recipe of recipes) {
    const { file, ...credit } = credits[recipe.name]!;
    const path = join(dir, file);
    if (!existsSync(path)) continue;
    await prisma.recipe.update({
      where: { id: recipe.id },
      data: { photo: readFileSync(path), photoMime: 'image/jpeg', photoUpdatedAt: new Date(), photoCredit: { ...credit } },
    });
  }
  console.log(`${recipes.length} photo(s) de recette modèle ajoutée(s).`);
}
