// Traduction mot à mot des libellés CIQUAL anglais → français.
// Le remplacement se fait en UNE seule passe (une regex qui contient toutes les
// clés, les plus longues d'abord) : un mot déjà traduit n'est jamais retraduit
// (ex. "sea bass" → "bar" ne redevient pas "barre").

const DICT: Record<string, string> = {
  // Cuissons
  'raw': 'cru', 'cooked': 'cuit', 'boiled': 'bouilli', 'steamed': 'à la vapeur',
  'roasted': 'rôti', 'baked': 'au four', 'grilled': 'grillé', 'fried': 'frit',
  'deep-fried': 'frit', 'sauteed': 'sauté', 'sautéed': 'sauté', 'braised': 'braisé',
  'stewed': 'en ragoût', 'smoked': 'fumé', 'dried': 'séché', 'dehydrated': 'déshydraté',
  'frozen': 'surgelé', 'canned': 'en conserve', 'preserved': 'conservé',
  'microwaved': 'au micro-ondes', 'pan-fried': 'poêlé',
  'roasted/baked': 'rôti/cuit au four', 'drained': 'égoutté',

  // Parties
  'flesh': 'chair', 'skin': 'peau', 'without skin': 'sans peau', 'with skin': 'avec peau',
  'meat': 'viande', 'fat': 'gras', 'lean': 'maigre', 'bone': 'os',
  'whole': 'entier', 'fillet': 'filet', 'steak': 'steak', 'cutlet': 'côtelette',
  'breast': 'blanc', 'thigh': 'cuisse', 'wing': 'aile', 'leg': 'cuisse', 'liver': 'foie',

  // Viandes
  'chicken': 'poulet', 'turkey': 'dinde', 'duck': 'canard', 'goose': 'oie',
  'beef': 'bœuf', 'veal': 'veau', 'pork': 'porc', 'lamb': 'agneau',
  'mutton': 'mouton', 'rabbit': 'lapin', 'horse': 'cheval', 'venison': 'venaison',
  'guinea fowl': 'pintade', 'pigeon': 'pigeon', 'quail': 'caille',
  'ham': 'jambon', 'cured ham': 'jambon sec', 'bacon': 'lard', 'sausage': 'saucisse',

  // Poissons
  'fish': 'poisson', 'salmon': 'saumon', 'trout': 'truite', 'tuna': 'thon',
  'cod': 'cabillaud', 'sardine': 'sardine', 'mackerel': 'maquereau',
  'herring': 'hareng', 'anchovy': 'anchois', 'sole': 'sole', 'bass': 'bar',
  'sea bass': 'bar', 'sea bream': 'daurade', 'hake': 'merlu', 'perch': 'perche',
  'pike': 'brochet', 'carp': 'carpe', 'eel': 'anguille', 'swordfish': 'espadon',
  'halibut': 'flétan', 'monkfish': 'lotte', 'plaice': 'plie', 'ray': 'raie',
  'rainbow trout': 'truite arc-en-ciel',
  'shrimp': 'crevette', 'prawn': 'crevette', 'crab': 'crabe', 'lobster': 'homard',
  'mussel': 'moule', 'oyster': 'huître', 'squid': 'calamar', 'octopus': 'poulpe',
  'scallop': 'coquille Saint-Jacques', 'clam': 'palourde', 'seafood': 'fruits de mer',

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
  'bell pepper': 'poivron', 'sweet pepper': 'poivron', 'chili pepper': 'piment',
  'cucumber': 'concombre', 'zucchini': 'courgette', 'courgette': 'courgette',
  'eggplant': 'aubergine', 'aubergine': 'aubergine', 'lettuce': 'laitue',
  'spinach': 'épinard', 'broccoli': 'brocoli', 'cauliflower': 'chou-fleur',
  'cabbage': 'chou', 'green cabbage': 'chou vert', 'leek': 'poireau', 'celery': 'céleri',
  'asparagus': 'asperge', 'artichoke': 'artichaut', 'beetroot': 'betterave',
  'radish': 'radis', 'turnip': 'navet', 'parsnip': 'panais',
  'sweet potato': 'patate douce', 'peas': 'petits pois',
  'green beans': 'haricots verts', 'beans': 'haricots', 'lentils': 'lentilles', 'lentil': 'lentille',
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
  'pastry': 'pâtisserie', 'puff pastry': 'pâte feuilletée',
  'croissant': 'croissant', 'brioche': 'brioche',

  // Produits laitiers
  'milk': 'lait', 'cheese': 'fromage', 'yogurt': 'yaourt', 'yoghurt': 'yaourt',
  'butter': 'beurre', 'cream': 'crème', 'whipped cream': 'crème fouettée',
  'ice cream': 'glace', 'egg': 'œuf', 'eggs': 'œufs', "ewe's milk": 'lait de brebis',
  "goat's milk": 'lait de chèvre', "cow's milk": 'lait de vache',

  // Boissons
  'water': 'eau', 'mineral water': 'eau minérale', 'juice': 'jus', 'coffee': 'café', 'tea': 'thé',
  'wine': 'vin', 'beer': 'bière', 'cider': 'cidre', 'spirit': 'spiritueux',
  'soda': 'soda', 'nectar': 'nectar', 'syrup': 'sirop',

  // Divers
  'oil': 'huile', 'vinegar': 'vinaigre', 'salt': 'sel', 'sugar': 'sucre', 'sugars': 'sucres',
  'honey': 'miel', 'jam': 'confiture', 'chocolate': 'chocolat',
  'cocoa': 'cacao', 'vanilla': 'vanille', 'cinnamon': 'cannelle',
  'pepper': 'poivre', 'mustard': 'moutarde', 'mayonnaise': 'mayonnaise',
  'ketchup': 'ketchup', 'sauce': 'sauce', 'tomato sauce': 'sauce tomate', 'soup': 'soupe',
  'broth': 'bouillon', 'stock': 'bouillon',
  'nut': 'noix', 'nuts': 'noix', 'almond': 'amande', 'almonds': 'amandes',
  'walnut': 'noix', 'hazelnut': 'noisette', 'peanut': 'cacahuète',
  'pistachio': 'pistache', 'cashew': 'noix de cajou',
  'chestnut': 'châtaigne', 'seed': 'graine', 'seeds': 'graines',
  'sandwich': 'sandwich', 'salad': 'salade', 'pizza': 'pizza',
  'burger': 'burger', 'wrap': 'wrap', 'dessert': 'dessert',
  'prepacked': 'pré-emballé', 'homemade': 'fait maison',
  'organic': 'bio', 'light': 'allégé', 'low-fat': 'allégé', 'reduced fat': 'allégé en matières grasses',
  'semi-skimmed': 'demi-écrémé', 'skimmed': 'écrémé',
  'full-fat': 'entier', 'unsweetened': 'non sucré',
  'sweetened': 'sucré', 'salted': 'salé', 'unsalted': 'non salé',
  'no added salt': 'sans sel ajouté', 'no added sugars': 'sans sucres ajoutés',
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
  'minced': 'haché', 'sliced': 'tranché', 'diced': 'en dés', 'flaked': 'émietté',
  'stuffed': 'farci', 'marinated': 'mariné', 'breaded': 'pané',
  'glazed': 'glacé', 'caramelized': 'caramélisé',
  'club': 'club',
  'farmed': 'élevage', 'wild': 'sauvage',
  'soy': 'soja', 'soy-based': 'à base de soja', 'soybean': 'soja',
  'plant-based': 'à base de plantes',
  'minced meat imitate': 'simili viande hachée',
  'bar': 'barre',
  "mare's milk": 'lait de jument',
  'chou pastry': 'pâte à chou',
  'filled with': 'garni de',
  'to cook': 'à cuire', 'bottled': 'en bouteille',

  // Mots de liaison
  'and': 'et', 'with': 'avec', 'without': 'sans', 'or': 'ou',
  'from': 'de', 'in': 'en', 'on': 'sur', 'for': 'pour',
  'type': 'type', 'style': 'style', 'based': 'à base',
  'not': 'non', 'pure': 'pur',
};

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

const KEYS = Object.keys(DICT).sort((a, b) => b.length - a.length);
const PATTERN = new RegExp(`\\b(?:${KEYS.map(escapeRegExp).join('|')})\\b`, 'gi');

export function translateName(eng: string): string {
  const result = eng.replace(PATTERN, (match) => DICT[match.toLowerCase()] ?? match);
  return result.charAt(0).toUpperCase() + result.slice(1);
}
