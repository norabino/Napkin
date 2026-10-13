import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Dictionnaire de traduction des termes Ciqual anglais → français
const DICT: Record<string, string> = {
  // Cuissons
  'raw': 'cru', 'cooked': 'cuit', 'boiled': 'bouilli', 'steamed': 'à la vapeur',
  'roasted': 'rôti', 'baked': 'au four', 'grilled': 'grillé', 'fried': 'frit',
  'deep-fried': 'frit', 'sauteed': 'sauté', 'sautéed': 'sauté', 'braised': 'braisé',
  'stewed': 'en ragoût', 'smoked': 'fumé', 'dried': 'séché', 'dehydrated': 'déshydraté',
  'frozen': 'surgelé', 'canned': 'en conserve', 'preserved': 'conservé',
  'microwaved': 'au micro-ondes', 'pan-fried': 'poêlé',
  'roasted/baked': 'rôti/cuit au four',

  // Parties
  'flesh': 'chair', 'skin': 'peau', 'without skin': 'sans peau', 'with skin': 'avec peau',
  'meat': 'viande', 'fat': 'gras', 'lean': 'maigre', 'bone': 'os',
  'whole': 'entier', 'fillet': 'filet', 'steak': 'steak', 'cutlet': 'côtelette',
  'breast': 'blanc', 'thigh': 'cuisse', 'wing': 'aile', 'leg': 'cuisse',

  // Viandes
  'chicken': 'poulet', 'turkey': 'dinde', 'duck': 'canard', 'goose': 'oie',
  'beef': 'bœuf', 'veal': 'veau', 'pork': 'porc', 'lamb': 'agneau',
  'mutton': 'mouton', 'rabbit': 'lapin', 'horse': 'cheval', 'venison': 'venaison',
  'guinea fowl': 'pintade', 'pigeon': 'pigeon', 'quail': 'caille',
  'ham': 'jambon', 'bacon': 'lard', 'sausage': 'saucisse',

  // Poissons
  'fish': 'poisson', 'salmon': 'saumon', 'trout': 'truite', 'tuna': 'thon',
  'cod': 'cabillaud', 'sardine': 'sardine', 'mackerel': 'maquereau',
  'herring': 'hareng', 'anchovy': 'anchois', 'sole': 'sole', 'bass': 'bar',
  'sea bass': 'bar', 'sea bream': 'daurade', 'hake': 'merlu', 'perch': 'perche',
  'pike': 'brochet', 'carp': 'carpe', 'eel': 'anguille', 'swordfish': 'espadon',
  'halibut': 'flétan', 'monkfish': 'lotte', 'plaice': 'plie',
  'rainbow trout': 'truite arc-en-ciel',
  'shrimp': 'crevette', 'prawn': 'crevette', 'crab': 'crabe', 'lobster': 'homard',
  'mussel': 'moule', 'oyster': 'huître', 'squid': 'calamar', 'octopus': 'poulpe',
  'scallop': 'coquille Saint-Jacques', 'clam': 'palourde',

  // Fruits
  'apple': 'pomme', 'pear': 'poire', 'banana': 'banane', 'orange': 'orange',
  'lemon': 'citron', 'lime': 'citron vert', 'grape': 'raisin', 'strawberry': 'fraise',
  'raspberry': 'framboise', 'blueberry': 'myrtille', 'blackberry': 'mûre',
  'cherry': 'cerise', 'peach': 'pêche', 'apricot': 'abricot', 'plum': 'prune',
  'melon': 'melon', 'watermelon': 'pastèque', 'mango': 'mangue',
  'pineapple': 'ananas', 'kiwi': 'kiwi', 'fig': 'figue', 'date': 'datte',
  'pomegranate': 'grenade', 'grapefruit': 'pamplemousse',
  'clementine': 'clémentine', 'tangerine': 'mandarine',
  'passion fruit': 'fruit de la passion', 'coconut': 'noix de coco',
  'avocado': 'avocat', 'olive': 'olive',
  'fruit': 'fruit', 'fruits': 'fruits', 'berries': 'baies',

  // Légumes
  'vegetable': 'légume', 'vegetables': 'légumes',
  'potato': 'pomme de terre', 'potatoes': 'pommes de terre',
  'tomato': 'tomate', 'carrot': 'carotte', 'onion': 'oignon', 'garlic': 'ail',
  'pepper': 'poivron', 'bell pepper': 'poivron', 'chili pepper': 'piment',
  'cucumber': 'concombre', 'zucchini': 'courgette', 'courgette': 'courgette',
  'eggplant': 'aubergine', 'aubergine': 'aubergine', 'lettuce': 'laitue',
  'spinach': 'épinard', 'broccoli': 'brocoli', 'cauliflower': 'chou-fleur',
  'cabbage': 'chou', 'leek': 'poireau', 'celery': 'céleri',
  'asparagus': 'asperge', 'artichoke': 'artichaut', 'beetroot': 'betterave',
  'radish': 'radis', 'turnip': 'navet', 'parsnip': 'panais',
  'sweet potato': 'patate douce', 'corn': 'maïs', 'peas': 'petits pois',
  'green beans': 'haricots verts', 'beans': 'haricots', 'lentils': 'lentilles',
  'chickpeas': 'pois chiches', 'mushroom': 'champignon', 'mushrooms': 'champignons',
  'pumpkin': 'citrouille', 'squash': 'courge', 'fennel': 'fenouil',
  'endive': 'endive', 'watercress': 'cresson', 'arugula': 'roquette',
  'kale': 'chou frisé', 'sorrel': 'oseille',

  // Céréales
  'rice': 'riz', 'wheat': 'blé', 'oat': 'avoine', 'oats': 'avoine',
  'barley': 'orge', 'rye': 'seigle', 'corn': 'maïs', 'millet': 'millet',
  'quinoa': 'quinoa', 'buckwheat': 'sarrasin', 'semolina': 'semoule',
  'pasta': 'pâtes', 'noodles': 'nouilles', 'bread': 'pain',
  'flour': 'farine', 'cereal': 'céréale', 'cereals': 'céréales',
  'biscuit': 'biscuit', 'cookie': 'cookie', 'cake': 'gâteau',
  'pastry': 'pâtisserie', 'croissant': 'croissant', 'brioche': 'brioche',

  // Produits laitiers
  'milk': 'lait', 'cheese': 'fromage', 'yogurt': 'yaourt', 'yoghurt': 'yaourt',
  'butter': 'beurre', 'cream': 'crème', 'whipped cream': 'crème fouettée',
  'ice cream': 'glace', 'egg': 'œuf', 'eggs': 'œufs',

  // Boissons
  'water': 'eau', 'juice': 'jus', 'coffee': 'café', 'tea': 'thé',
  'wine': 'vin', 'beer': 'bière', 'cider': 'cidre', 'spirit': 'spiritueux',
  'soda': 'soda', 'nectar': 'nectar', 'syrup': 'sirop',

  // Divers
  'oil': 'huile', 'vinegar': 'vinaigre', 'salt': 'sel', 'sugar': 'sucre',
  'honey': 'miel', 'jam': 'confiture', 'chocolate': 'chocolat',
  'cocoa': 'cacao', 'vanilla': 'vanille', 'cinnamon': 'cannelle',
  'pepper': 'poivre', 'mustard': 'moutarde', 'mayonnaise': 'mayonnaise',
  'ketchup': 'ketchup', 'sauce': 'sauce', 'soup': 'soupe',
  'broth': 'bouillon', 'stock': 'bouillon',
  'nut': 'noix', 'nuts': 'noix', 'almond': 'amande', 'almonds': 'amandes',
  'walnut': 'noix', 'hazelnut': 'noisette', 'peanut': 'cacahuète',
  'pistachio': 'pistache', 'cashew': 'noix de cajou',
  'chestnut': 'châtaigne', 'seed': 'graine', 'seeds': 'graines',
  'sandwich': 'sandwich', 'salad': 'salade', 'pizza': 'pizza',
  'burger': 'burger', 'wrap': 'wrap',
  'prepacked': 'pré-emballé', 'homemade': 'fait maison',
  'organic': 'bio', 'light': 'allégé', 'low-fat': 'allégé',
  'semi-skimmed': 'demi-écrémé', 'skimmed': 'écrémé',
  'full-fat': 'entier', 'unsweetened': 'non sucré',
  'sweetened': 'sucré', 'salted': 'salé', 'unsalted': 'non salé',
  'fortified': 'enrichi', 'enriched': 'enrichi',
  'plain': 'nature', 'flavoured': 'aromatisé',
  'with vitamins and minerals': 'enrichi en vitamines et minéraux',
  'wholemeal': 'complet', 'wholegrain': 'complet', 'white': 'blanc',
  'mixed': 'mélangé', 'assorted': 'assorti', 'various': 'divers',
  'average': 'moyenne', 'typical': 'typique',
  'infant': 'nourrisson', 'baby': 'bébé', 'child': 'enfant',
  'ground': 'moulu', 'powder': 'en poudre', 'instant': 'instantané',
  'concentrated': 'concentré', 'diluted': 'dilué',
  'fresh': 'frais', 'ripe': 'mûr', 'unripe': 'pas mûr',
  'peeled': 'pelé', 'unpeeled': 'non pelé',
  'minced': 'haché', 'sliced': 'tranché', 'diced': 'en dés',
  'stuffed': 'farci', 'marinated': 'mariné', 'breaded': 'pané',
  'glazed': 'glacé', 'caramelized': 'caramélisé',
  'club': 'club',
  'farmed': 'élevage', 'wild': 'sauvage',
  'soy': 'soja', 'soy-based': 'à base de soja',
  'plant-based': 'à base de plantes',
  'minced meat imitate': 'simili viande hachée',
  'bar': 'barre',
  "mare's milk": 'lait de jument',
  'chou pastry': 'pâte à chou',
  'filled with': 'garni de',

  // Mots de liaison
  'and': 'et', 'with': 'avec', 'without': 'sans', 'or': 'ou',
  'from': 'de', 'in': 'en', 'on': 'sur', 'for': 'pour',
  'type': 'type', 'style': 'style', 'based': 'à base',
  'not': 'non', 'pure': 'pur',
};

function translateName(eng: string): string {
  let result = eng;

  // Sort keys by length (longest first) to avoid partial replacements
  const sortedKeys = Object.keys(DICT).sort((a, b) => b.length - a.length);

  for (const key of sortedKeys) {
    const regex = new RegExp(`\\b${key}\\b`, 'gi');
    result = result.replace(regex, DICT[key]);
  }

  // Capitalize first letter
  result = result.charAt(0).toUpperCase() + result.slice(1);

  return result;
}

async function main() {
  const foods = await prisma.food.findMany({ where: { source: 'CIQUAL' } });
  console.log(`Traduction de ${foods.length} aliments Ciqual...`);

  let translated = 0;
  for (const food of foods) {
    const newName = translateName(food.name);
    if (newName !== food.name) {
      await prisma.food.update({
        where: { id: food.id },
        data: { name: newName }
      });
      translated++;
    }
  }

  console.log(`${translated} aliments traduits avec succès.`);

  // Afficher quelques exemples
  const samples = await prisma.food.findMany({ take: 10, where: { source: 'CIQUAL' } });
  samples.forEach(f => console.log(' -', f.name));
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
