import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import bcrypt from 'bcrypt';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { Prisma, type Food } from '@prisma/client';
import { prisma } from './prisma';
import { signToken, verifyToken } from './token';
import { currentUser, requireAuth, requireRole, toPublicUser, type PublicUser } from './auth';
import { FIBER_STANDARD, MACRO_STANDARD, baseMetabolismKcal, computeTargets, heightToMeters, macroSettings, recomputeProfile } from './nutrition';
import { normalizeSearch, rankFoods, searchTokens } from './search';
import { offAisle } from './aisles';
import { checkYesterday } from './dayCheck';
import { isMealType, mealCommentSelect, mondayOf, parseMealComment, publicMealComment, weekOf } from './week';
import { parseRenphoCsv } from './renpho';
import { nutrientTargets, patientNutrientTargets, TAG_KEYS, tagCatalog, nutrientSettings, OVERRIDABLE_NUTRIENTS } from './tags';
import {
  ISSUER_FIELDS,
  InvoiceError,
  PAYMENT_LABELS,
  PAYMENT_METHODS,
  formatDay,
  formatEuros,
  getIssuer,
  issueInvoice,
  ledgerCsv,
  parisDayKey,
  parseCents,
  parseLines,
  revenueOf,
  sequenceState,
  setNextNumber,
  type InvoiceIssuer,
  type InvoiceRecipient,
} from './billing';
import { invoiceFileName, renderInvoicePdf } from './invoicePdf';
import { recipeFileName, renderRecipePdf } from './recipePdf';
import { renderPdfPages } from './pdfPreview';
import { FEEDBACK_MAX, QUESTIONS, lastSendWeek, parseAnswers, questionnaireFileName, renderQuestionnairePdf, type Answers, type Question } from './questionnaire';
import { parseDietitianFood } from './dietitianFoods';
import { mailConfigured, mailMode, sendMail } from './mailer';
import { DRINKS, MAX_COUNT, MAX_SUGAR_LUMPS, MILKS, SUGAR_CIQUAL, SUGAR_LUMP_GRAMS, defaultVariant, drinkBarcode, drinkFoodName, drinkValues, findDrink, findMilk } from './drinks';
import type { Drink, DrinkSize, DrinkVariant } from './drinks';
import { incoherentReason, isInedibleName, isInedibleProduct, isWaterName, isWaterProduct, sanitizeMicros } from './offQuality';
import {
  DEFAULT_COLUMNS,
  DEFAULT_MEALS,
  DEFAULT_ROWS,
  FIXED_COLUMNS,
  RATION_COLUMNS,
  RATION_COLUMN_KEYS,
  ciqualBarcode,
  computeRation,
  isRationColumn,
  sheetColumns,
  parseRationInput,
  rationPlanFileName,
  renderRationPdf,
  rowValues,
  type RationColumn,
  type RationPlanData,
} from './ration';

const app = express();
const httpServer = createServer(app);
// Origines autorisées, séparées par des virgules (ex. http://localhost:3000,http://192.168.1.10:3000)
const corsOrigin = (process.env.CORS_ORIGIN || 'http://localhost:3000').split(',').map((o) => o.trim()).filter(Boolean);
const io = new Server(httpServer, { cors: { origin: corsOrigin } });

app.disable('x-powered-by');
app.use(cors({ origin: corsOrigin }));
// Derrière le reverse proxy (Caddy, beta via tunnel) : req.ip = X-Forwarded-For posé par Caddy (IP du visiteur),
// sinon toutes les requêtes partageraient l'IP de Caddy dans la limitation par IP (rateLimit). Sans proxy
// (localhost:4000), pas d'en-tête : req.ip reste l'adresse de la connexion.
app.set('trust proxy', 1);
// En-têtes de sécurité de base (API JSON : rien à afficher en iframe ni à interpréter comme script)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  next();
});

// Limitation des tentatives (connexion, inscription, vérification du mot de passe) : fenêtre glissante
// en mémoire par IP + clé, suffisante pour un seul processus backend.
function rateLimit(name: string, max: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  setInterval(() => {
    const now = Date.now();
    for (const [k, list] of hits) {
      const kept = list.filter((t) => now - t < windowMs);
      if (kept.length) hits.set(k, kept);
      else hits.delete(k);
    }
  }, windowMs).unref();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${name}:${req.ip}`;
    const now = Date.now();
    const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (list.length >= max) {
      res.setHeader('Retry-After', String(Math.ceil((list[0]! + windowMs - now) / 1000)));
      return res.status(429).json({ error: 'Trop de tentatives, réessayez dans quelques minutes.' });
    }
    list.push(now);
    hits.set(key, list);
    next();
  };
}
const loginLimiter = rateLimit('login', 10, 15 * 60 * 1000);
const registerLimiter = rateLimit('register', 5, 60 * 60 * 1000);
const testEmailLimiter = rateLimit('test-email', 5, 15 * 60 * 1000);
const passwordCheckLimiter = rateLimit('password', 10, 15 * 60 * 1000);
// Documents du patient (ordonnance en PDF ou photo, ≤ 5 Mo) : data URL plus lourde que le reste de l'API
app.use('/api/me/documents', express.json({ limit: '8mb' }));
app.use('/api/users/:id/documents', express.json({ limit: '8mb' })); // rapports Renpho déposés par Clara
app.use(express.json({ limit: '1mb' })); // photo de profil en base64 à l'inscription

// ---------------------------------------------------------------------------
// Socket.IO : chaque client s'authentifie avec son token et rejoint des "rooms"
//   user:<id>     → événements qui ne concernent que lui
//   dietitians    → événements destinés aux diététiciennes
// ---------------------------------------------------------------------------
const userRoom = (id: string) => `user:${id}`;
const DIETITIANS_ROOM = 'dietitians';

io.use(async (socket, next) => {
  const token = typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token : null;
  const payload = token ? verifyToken(token) : null;
  if (!payload) return next(new Error('unauthorized'));

  try {
    const user = await prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, role: true } });
    if (!user) return next(new Error('unauthorized'));

    socket.data.userId = user.id;
    socket.data.role = user.role;
    next();
  } catch (err) {
    console.error('Erreur auth Socket.IO :', err);
    next(new Error('server_error'));
  }
});

io.on('connection', (socket) => {
  socket.join(userRoom(socket.data.userId));
  if (socket.data.role === 'DIETITIAN') socket.join(DIETITIANS_ROOM);
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const SEX_VALUES = ['MALE', 'FEMALE'] as const;
const MEAL_TYPES = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'] as const;
const MEAL_TYPE_LABELS: Record<(typeof MEAL_TYPES)[number], string> = { BREAKFAST: 'Petit-déjeuner', LUNCH: 'Déjeuner', SNACK: 'Collation', DINNER: 'Dîner' };
// Ordre chronologique des repas dans une journée
const MEAL_ORDER: Record<(typeof MEAL_TYPES)[number], number> = { BREAKFAST: 0, LUNCH: 1, SNACK: 2, DINNER: 3 };
const RECIPE_CATEGORIES = ['BREAKFAST', 'SNACK', 'MEAL'] as const;
const RECIPE_TAGS = [
  'SPRING', 'SUMMER', 'AUTUMN', 'WINTER', 'QUICK', 'PROTEIN', 'LIGHT', 'LOW_GI', 'HIGH_FIBER', 'VEGETARIAN', 'GLUTEN_FREE',
] as const;
const GLUCOSE_MOMENTS = ['FASTING', 'BEFORE_MEAL', 'AFTER_MEAL', 'BEDTIME', 'OTHER'] as const;

const isOneOf = <T extends string>(values: readonly T[], v: unknown): v is T =>
  typeof v === 'string' && (values as readonly string[]).includes(v);

// Étiquettes d'une recette : tableau de valeurs du catalogue (doublons retirés), null si invalide
function parseRecipeTags(v: unknown): (typeof RECIPE_TAGS)[number][] | null {
  if (!Array.isArray(v) || !v.every((t) => isOneOf(RECIPE_TAGS, t))) return null;
  return [...new Set(v as (typeof RECIPE_TAGS)[number][])];
}

// Accepte aussi la virgule décimale (« 1,1 »)
const toNumber = (v: unknown) => (typeof v === 'number' ? v : Number.parseFloat(String(v).replace(',', '.')));

// "2026-10-15" → Date à minuit UTC (colonne @db.Date)
function parseDay(value: unknown): Date | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

const param = (req: Request, name: string) => String(req.params[name] ?? '');

// Nom de remplacement posé par les modérateurs d'Open Food Facts sur les fiches obsolètes ou douteuses
// (ex. « Code-barres inexistant et/ou fiche incomplète, obsolète ou en doublon »)
const OFF_PLACEHOLDER = /code-barres inexistant|fiche incompl|obsol[eè]te|en doublon/i;
const OFF_NAME_FIELDS = ['product_name_fr', 'product_name', 'abbreviated_product_name_fr', 'product_name_en', 'abbreviated_product_name'];
const OFF_SEARCH_FIELDS = ['code', 'brands', 'nutriments', 'obsolete', 'categories_tags', 'product_type', ...OFF_NAME_FIELDS].join(',');

// Aliments visibles par un utilisateur : toute la base publique, plus ses propres produits saisis à la main
const visibleFoodWhere = (me: PublicUser): Prisma.FoodWhereInput => ({ OR: [{ source: { not: 'CUSTOM' } }, { createdById: me.id }] });

// Aliment utilisable par `me` (ajout au journal, à une recette, au planning, à la liste de courses), sinon null
const findVisibleFood = (me: PublicUser, id: unknown) =>
  typeof id === 'string' ? prisma.food.findFirst({ where: { id, ...visibleFoodWhere(me) } }) : Promise.resolve(null);

// Mapping d'un produit Open Food Facts vers un Food (null si pas de valeur énergétique ni de nom utilisable).
// Fiche obsolète : on garde un autre nom de la fiche que le texte des modérateurs, et `obsolete` le signale.
function offProductToFood(p: any, barcode: string): Prisma.FoodCreateInput | null {
  const n = p?.nutriments ?? {};
  const kcal = Number(n['energy-kcal_100g']);
  if (!Number.isFinite(kcal)) return null;
  const names = OFF_NAME_FIELDS.map((f) => (typeof p?.[f] === 'string' ? p[f].trim() : '')).filter(Boolean);
  const name = names.find((x) => !OFF_PLACEHOLDER.test(x));
  if (!name) return null;
  const obsolete = p.obsolete === 'on' || p.obsolete === true || names.some((x) => OFF_PLACEHOLDER.test(x));
  // brands : chaîne "a, b" (API produit) ou tableau (API de recherche)
  const brand = Array.isArray(p.brands) ? p.brands.join(', ') || null : p.brands ? String(p.brands) : null;
  // Produit non comestible, eau ou valeurs incohérentes : pas de fiche (src/offQuality.ts)
  if (isInedibleProduct(p) || isInedibleName(name) || isWaterProduct(p) || isWaterName(name)) return null;
  const main = {
    calories: kcal,
    proteins: Number(n.proteins_100g) || 0,
    carbs: Number(n.carbohydrates_100g) || 0,
    fats: Number(n.fat_100g) || 0,
    fiber: Number(n.fiber_100g) || 0,
  };
  if (incoherentReason(main)) return null;
  return {
    barcode,
    name,
    brand,
    searchName: normalizeSearch(`${name} ${brand ?? ''}`),
    source: 'OPEN_FOOD_FACTS',
    obsolete,
    aisle: offAisle(p.categories_tags),
    ...main,
    ...sanitizeMicros(offMicros(n), main.fats, main.carbs).micros,
  };
}

// Micronutriments Open Food Facts : valeurs pour 100 g exprimées en g → converties en mg / µg.
// Absent → null (inconnu), pas 0.
function offMicros(n: Record<string, unknown>) {
  const v = (key: string, factor = 1) => {
    const x = Number(n[`${key}_100g`]);
    return n[`${key}_100g`] !== undefined && n[`${key}_100g`] !== '' && Number.isFinite(x) ? x * factor : null;
  };
  return {
    saturatedFat: v('saturated-fat'),
    sugars: v('sugars'),
    // Sel en g ; certaines fiches n'ont que le sodium (g) : sel = sodium × 2,5
    salt: v('salt') ?? v('sodium', 2.5),
    potassium: v('potassium', 1000),
    iron: v('iron', 1000),
    vitaminC: v('vitamin-c', 1000),
    folate: v('vitamin-b9', 1e6) ?? v('folates', 1e6),
    vitaminD: v('vitamin-d', 1e6),
    calcium: v('calcium', 1000),
  };
}

async function fetchJson(url: string) {
  const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} sur ${url}`);
  return res.json();
}

// Le journal d'un patient suivi a changé : la fiche ouverte chez Clara se recharge
// (un patient archivé n'est plus suivi)
const emitLogUpdated = (user: PublicUser) => {
  if (user.role === 'PATIENT' && user.status === 'ACTIVE') io.to(DIETITIANS_ROOM).emit('log_updated', { patientId: user.id });
};

const mealItemInclude = {
  food: true,
  loggedRecipe: { select: { id: true, name: true, portions: true, recipeId: true } },
} satisfies Prisma.MealItemInclude;

// Photo envoyée en data URL ("data:image/jpeg;base64,...") : type autorisé, taille
// raisonnable et signature binaire cohérente avec le type annoncé.
const MAX_AVATAR_BYTES = 500 * 1024;
const AVATAR_SIGNATURES: Record<string, (b: Buffer) => boolean> = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])),
  'image/webp': (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
};

function parseImage(value: unknown): { bytes: Buffer; mime: string } | null {
  if (typeof value !== 'string') return null;
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(value);
  if (!match) return null;
  const mime = match[1]!;
  const bytes = Buffer.from(match[2]!, 'base64');
  if (bytes.length === 0 || bytes.length > MAX_AVATAR_BYTES || !AVATAR_SIGNATURES[mime]?.(bytes)) return null;
  return { bytes, mime };
}

function parseAvatar(value: unknown): { avatar: Buffer; avatarMime: string } | null {
  const image = parseImage(value);
  return image && { avatar: image.bytes, avatarMime: image.mime };
}

// ---------------------------------------------------------------------------
// Santé
// ---------------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// ---------------------------------------------------------------------------
// Authentification
// ---------------------------------------------------------------------------
app.post('/api/auth/register', registerLimiter, async (req, res) => {
  const { email, password, firstName, lastName, age, weight, height, sex, photo } = req.body ?? {};

  if (!email || !password || !firstName || !lastName || !age || !weight || !height || !sex) {
    return res.status(400).json({ error: 'Tous les champs sont requis.' });
  }
  if (typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 8 caractères.' });
  }
  if (!isOneOf(SEX_VALUES, sex)) {
    return res.status(400).json({ error: 'Sexe invalide.' });
  }

  const A = Number.parseInt(String(age), 10);
  const P = toNumber(weight);
  const T = heightToMeters(toNumber(height));
  if (!(A >= 1 && A <= 120) || !(P >= 20 && P <= 400) || !(T >= 0.5 && T <= 2.6)) {
    return res.status(400).json({ error: 'Âge, poids ou taille hors des valeurs possibles.' });
  }

  const avatar = parseAvatar(photo);
  if (!avatar) {
    return res.status(400).json({ error: 'Une photo de votre visage est obligatoire (JPEG, PNG ou WebP, 500 Ko max).' });
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existingUser) {
    return res.status(400).json({ error: 'Cet email est déjà utilisé.' });
  }

  const newUser = await prisma.user.create({
    data: {
      email: normalizedEmail,
      passwordHash: await bcrypt.hash(password, 10),
      firstName: String(firstName).trim(),
      lastName: String(lastName).trim(),
      age: A,
      weight: P,
      height: T,
      sex,
      baseMetabolism: baseMetabolismKcal({ weightKg: P, heightM: T, age: A, sex }),
      status: 'PENDING',
      weightEntries: { create: { weight: P } },
      ...avatar,
      avatarUpdatedAt: new Date(),
    },
  });

  const notification = await prisma.notification.create({
    data: {
      message: `Nouveau patient inscrit : ${newUser.firstName} ${newUser.lastName}. Veuillez lui attribuer un NAP pour valider son compte.`,
      type: 'NEW_PATIENT',
      patientId: newUser.id,
    },
  });

  const user = toPublicUser(newUser);
  io.to(DIETITIANS_ROOM).emit('new_patient', { patient: user, notification });

  // Le token permet au patient en attente d'écouter sa validation en temps réel
  // (les routes métier restent fermées tant que le compte est PENDING).
  return res.status(201).json({ message: 'Compte créé avec succès', user, token: signToken(user.id, user.role) });
});

app.post('/api/auth/login', loginLimiter, async (req, res) => {
  const { email, password } = req.body ?? {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email et mot de passe requis.' });
  }

  const user = await prisma.user.findUnique({ where: { email: String(email).trim().toLowerCase() } });
  if (!user || !(await bcrypt.compare(String(password), user.passwordHash))) {
    return res.status(401).json({ error: 'Identifiants invalides.' });
  }
  if (user.status === 'PENDING') {
    return res.status(403).json({
      error: 'Votre compte est en attente de validation par la diététicienne.',
      code: 'PENDING',
    });
  }

  return res.json({ message: 'Connexion réussie', user: toPublicUser(user), token: signToken(user.id, user.role) });
});

// nutrientTargets : micronutriments suivis selon les étiquettes posées par Clara (src/tags.ts)
app.get('/api/auth/me', requireAuth({ allowPending: true }), (req, res) => {
  const user = currentUser(req);
  res.json({ user, nutrientTargets: patientNutrientTargets(user) });
});

// Le patient peut remplacer sa photo
app.put('/api/auth/me/avatar', requireAuth(), async (req, res) => {
  const avatar = parseAvatar(req.body?.photo);
  if (!avatar) return res.status(400).json({ error: 'Photo invalide (JPEG, PNG ou WebP, 500 Ko max).' });

  const user = await prisma.user.update({
    where: { id: currentUser(req).id },
    data: { ...avatar, avatarUpdatedAt: new Date() },
  });
  return res.json({ user: toPublicUser(user) });
});

// ---------------------------------------------------------------------------
// Paramètres du compte (menu du compte, en haut à droite) : email, couleurs du thème, suppression (patient)
// ---------------------------------------------------------------------------
const ACCOUNT_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Vérifie le mot de passe actuel (changement d'email, suppression du compte)
async function checkPassword(userId: string, password: unknown) {
  if (typeof password !== 'string' || !password) return false;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
  return Boolean(user && (await bcrypt.compare(password, user.passwordHash)));
}

app.put('/api/auth/me/email', passwordCheckLimiter, requireAuth(), async (req, res) => {
  const me = currentUser(req);
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!ACCOUNT_EMAIL_RE.test(email) || email.length > 254) return res.status(400).json({ error: 'Adresse email invalide.', field: 'email' });
  if (!(await checkPassword(me.id, req.body?.password))) return res.status(400).json({ error: 'Mot de passe incorrect.', field: 'password' });
  if (email === me.email) return res.json({ user: me });
  try {
    const user = await prisma.user.update({ where: { id: me.id }, data: { email } });
    return res.json({ user: toPublicUser(user) });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return res.status(400).json({ error: 'Cette adresse email est déjà utilisée.', field: 'email' });
    }
    throw err;
  }
});

// Mot de passe : l'actuel est demandé ; même règle qu'à l'inscription (8 caractères minimum)
app.put('/api/auth/me/password', passwordCheckLimiter, requireAuth(), async (req, res) => {
  const me = currentUser(req);
  const next = req.body?.newPassword;
  if (!(await checkPassword(me.id, req.body?.currentPassword))) return res.status(400).json({ error: 'Mot de passe actuel incorrect.', field: 'currentPassword' });
  if (typeof next !== 'string' || next.length < 8) return res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 8 caractères.', field: 'newPassword' });
  if (next.length > 200) return res.status(400).json({ error: 'Mot de passe trop long (200 caractères max).', field: 'newPassword' });
  await prisma.user.update({ where: { id: me.id }, data: { passwordHash: await bcrypt.hash(next, 10) } });
  return res.status(204).end();
});

// Couleurs du thème : { mode: 'dark' | 'light', accent, background, band, highlight, … } en #rrggbb, une couleur
// par élément de l'interface (frontend/src/lib/theme.ts) ; seules les 4 premières sont obligatoires, les autres
// sont dérivées côté front quand elles manquent. null = thème par défaut
const THEME_KEYS = ['accent', 'background', 'band', 'highlight'] as const;
const THEME_OPTIONAL_KEYS = [
  'surface', 'text', 'card', 'field', 'bandText', 'tabText', 'logo', 'logoShadow',
  'hill1', 'hill2', 'hill3', 'leaf1', 'leaf2', 'leaf3', 'leafDot',
  'sheet1', 'sheet2', 'sheet3', 'sheet4', 'tape', 'postit', 'protein', 'carbs', 'fat', 'tags',
] as const;
const HEX_RE = /^#[0-9a-f]{6}$/;
app.put('/api/auth/me/theme', requireAuth(), async (req, res) => {
  const raw = req.body?.colors;
  let themeColors: Prisma.InputJsonValue | typeof Prisma.DbNull = Prisma.DbNull;
  if (raw !== null && raw !== undefined) {
    if (typeof raw !== 'object') return res.status(400).json({ error: 'Couleurs invalides.' });
    const colors: Record<string, string> = { mode: raw.mode === 'light' ? 'light' : 'dark' };
    for (const key of [...THEME_KEYS, ...THEME_OPTIONAL_KEYS]) {
      const optional = (THEME_OPTIONAL_KEYS as readonly string[]).includes(key);
      if (optional && (raw[key] === undefined || raw[key] === null)) continue;
      const v = typeof raw[key] === 'string' ? raw[key].toLowerCase() : '';
      if (!HEX_RE.test(v)) return res.status(400).json({ error: 'Couleurs invalides (format #rrggbb attendu).' });
      colors[key] = v;
    }
    themeColors = colors;
  }
  const user = await prisma.user.update({ where: { id: currentUser(req).id }, data: { themeColors } });
  return res.json({ user: toPublicUser(user) });
});

// Suppression du compte par le patient (RGPD, droit à l'effacement) : le compte et toutes ses données
// partent (cascade : journal, pesées, activités, glycémie, planning, courses, recettes, messages, RDV,
// documents, notes de Clara, ration…), ainsi que ses produits saisis à la main et les notifications
// qui le concernent. Seules les factures émises restent (obligation légale de conservation comptable,
// art. 17.3.b RGPD) : détachées du compte (patientId → NULL), avec le nom et l'email figés dessus.
app.delete('/api/auth/me', passwordCheckLimiter, requireAuth(), requireRole('PATIENT'), async (req, res) => {
  const me = currentUser(req);
  if (!(await checkPassword(me.id, req.body?.password))) return res.status(400).json({ error: 'Mot de passe incorrect.', field: 'password' });

  const customFoods = await prisma.food.findMany({ where: { createdById: me.id }, select: { id: true } });
  await prisma.$transaction([
    prisma.notification.deleteMany({ where: { patientId: me.id } }),
    prisma.user.delete({ where: { id: me.id } }),
    // Après le compte : ses repas, recettes, planning et courses (qui les utilisaient) sont déjà supprimés
    prisma.food.deleteMany({ where: { id: { in: customFoods.map((f) => f.id) } } }),
  ]);

  io.in(userRoom(me.id)).disconnectSockets(true);
  io.to(DIETITIANS_ROOM).emit('patient_deleted', { patientId: me.id });
  io.to(DIETITIANS_ROOM).emit('notifications_changed');
  return res.status(204).end();
});

// Photo d'un utilisateur : visible par lui-même et par la diététicienne
app.get('/api/users/:id/avatar', requireAuth(), async (req, res) => {
  const me = currentUser(req);
  const id = param(req, 'id');
  if (me.id !== id && me.role !== 'DIETITIAN') return res.status(403).json({ error: 'Accès refusé.' });

  const user = await prisma.user.findUnique({ where: { id }, select: { avatar: true, avatarMime: true } });
  if (!user?.avatar || !user.avatarMime) return res.status(404).json({ error: 'Pas de photo.' });

  res.setHeader('Content-Type', user.avatarMime);
  res.setHeader('Cache-Control', 'private, max-age=86400');
  return res.send(Buffer.from(user.avatar));
});

// ---------------------------------------------------------------------------
// Aliments (CIQUAL + Open Food Facts)
// ---------------------------------------------------------------------------
app.get('/api/foods/search', requireAuth(), async (req, res) => {
  const me = currentUser(req);
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const barcode = typeof req.query.barcode === 'string' ? req.query.barcode.trim() : '';
  // ?ciqual=1 : base CIQUAL seule, sans Open Food Facts (« Ration et répartition »)
  const ciqualOnly = req.query.ciqual === '1';

  // 1. Recherche par code-barres : produit saisi à la main par l'utilisateur, puis base publique, puis Open Food Facts
  if (barcode) {
    let food =
      (await prisma.food.findUnique({ where: { createdById_customBarcode: { createdById: me.id, customBarcode: barcode } } })) ??
      (await prisma.food.findUnique({ where: { barcode } }));
    if (!food) {
      try {
        const data = await fetchJson(`https://fr.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json`);
        const foodData = data.status === 1 ? offProductToFood(data.product, barcode) : null;
        if (foodData) food = await prisma.food.create({ data: foodData });
      } catch (apiError) {
        console.error('Erreur API Open Food Facts (code-barres) :', apiError);
      }
    }
    return res.json(food ? [food] : []);
  }

  if (query.length < 2) return res.json([]);

  // 2. Recherche locale (CIQUAL + aliments déjà mis en cache), sur le nom normalisé
  // (sans accents ni casse : "pates" trouve "Pâtes", "oeuf" trouve "Œuf").
  // D'abord les aliments dont chaque mot de la saisie commence un mot du nom ("riz cuit" →
  // "Riz blanc, cuit"), puis seulement les sous-chaînes ("pasteurized") pour compléter.
  const tokens = searchTokens(query);
  if (tokens.length === 0) return res.json([]);
  // Fiches des boissons (source DRINK) : ajoutées depuis l'onglet Hydratation, pas par la recherche
  // Aliments de Clara archivés : gardés pour l'historique, plus proposés
  const visible: Prisma.FoodWhereInput = ciqualOnly ? { source: 'CIQUAL' } : { AND: [visibleFoodWhere(me), { source: { not: 'DRINK' } }, { archivedAt: null }] };
  // Les noms qui commencent par la saisie d'abord : sur un mot courant (« lait », « pain »), les
  // 200 correspondances par début de mot ne contiendraient pas forcément « Lait demi-écrémé (aliment moyen) ».
  const prefix = await prisma.food.findMany({
    where: { AND: [visible, { searchName: { startsWith: ' ' + tokens.join(' ') } }] },
    orderBy: { name: 'asc' },
    take: 150,
  });
  const wordStart = [
    ...prefix,
    ...(await prisma.food.findMany({
      where: { AND: [visible, ...tokens.map((t) => ({ searchName: { contains: ' ' + t } }))], id: { notIn: prefix.map((f) => f.id) } },
      take: 200,
    })),
  ];
  const substring =
    wordStart.length >= 20
      ? []
      : await prisma.food.findMany({
          where: { AND: [visible, ...tokens.map((t) => ({ searchName: { contains: t } }))], id: { notIn: wordStart.map((f) => f.id) } },
          take: 20,
        });
  const foods = rankFoods([...wordStart, ...substring], query).slice(0, 20);

  // 3. Peu de résultats : on complète avec Open Food Facts et on met en cache
  if (foods.length < 5 && !ciqualOnly) {
    try {
      // API de recherche Open Food Facts (search-a-licious) : l'ancien /cgi/search.pl répond 503
      const data = await fetchJson(
        `https://search.openfoodfacts.org/search?q=${encodeURIComponent(query)}&langs=fr&page_size=10&fields=${OFF_SEARCH_FIELDS}`
      );
      const knownIds = new Set(foods.map((f) => f.id));
      for (const p of data.hits ?? []) {
        if (!p.code) continue;
        let food = await prisma.food.findUnique({ where: { barcode: String(p.code) } });
        if (!food) {
          const foodData = offProductToFood(p, String(p.code));
          if (!foodData) continue;
          food = await prisma.food.create({ data: foodData });
        }
        if (!knownIds.has(food.id)) {
          knownIds.add(food.id);
          foods.push(food);
        }
      }
    } catch (apiError) {
      console.error('Erreur API Open Food Facts :', apiError);
    }
    // TODO: FatSecret, USDA, Edamam (nécessitent des clés API)
  }

  return res.json(foods.slice(0, 20));
});

// Produit saisi à la main depuis l'emballage (code-barres introuvable en base et sur Open Food Facts).
// Valeurs pour 100 g de l'étiquette nutritionnelle ; privé : retrouvé par son auteur seul (recherche, prochains scans).
app.post('/api/foods', requireAuth(), async (req, res) => {
  const me = currentUser(req);
  const body = req.body ?? {};
  const barcode = typeof body.barcode === 'string' ? body.barcode.replace(/\s/g, '') : '';
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
  const brand = typeof body.brand === 'string' && body.brand.trim() ? body.brand.trim().slice(0, 80) : null;
  if (!/^\d{8,14}$/.test(barcode)) return res.status(400).json({ error: 'Code-barres invalide (8 à 14 chiffres).' });
  if (!name) return res.status(400).json({ error: 'Le nom du produit est obligatoire.' });

  // Nombre ≥ 0 et ≤ max ; null si facultatif et vide
  const num = (key: string, max: number, optional = false) => {
    const v = body[key];
    if (optional && (v === null || v === undefined || v === '')) return null;
    const x = Number(v);
    return Number.isFinite(x) && x >= 0 && x <= max ? x : undefined;
  };
  const values = {
    calories: num('calories', 900),
    proteins: num('proteins', 100),
    carbs: num('carbs', 100),
    fats: num('fats', 100),
    fiber: num('fiber', 100, true),
    saturatedFat: num('saturatedFat', 100, true),
    sugars: num('sugars', 100, true),
    salt: num('salt', 100, true),
  };
  const invalid = Object.entries(values).find(([, v]) => v === undefined);
  if (invalid) return res.status(400).json({ error: 'Valeur nutritionnelle invalide.', field: invalid[0] });
  const v = values as { [K in keyof typeof values]: number | null };
  if (v.proteins! + v.carbs! + v.fats! + (v.fiber ?? 0) > 100.5) return res.status(400).json({ error: 'Protéines + glucides + lipides + fibres dépassent 100 g pour 100 g.' });
  if (v.saturatedFat !== null && v.saturatedFat > v.fats!) return res.status(400).json({ error: 'Les acides gras saturés ne peuvent pas dépasser les lipides.', field: 'saturatedFat' });
  if (v.sugars !== null && v.sugars > v.carbs!) return res.status(400).json({ error: 'Les sucres ne peuvent pas dépasser les glucides.', field: 'sugars' });

  const existing =
    (await prisma.food.findUnique({ where: { barcode } })) ??
    (await prisma.food.findUnique({ where: { createdById_customBarcode: { createdById: me.id, customBarcode: barcode } } }));
  if (existing) return res.status(409).json({ error: 'Ce code-barres est déjà connu : relancez le scan.' });
  const food = await prisma.food.create({
    data: {
      customBarcode: barcode,
      name,
      brand,
      searchName: normalizeSearch(`${name} ${brand ?? ''}`),
      source: 'CUSTOM',
      createdBy: { connect: { id: me.id } },
      calories: v.calories!,
      proteins: v.proteins!,
      carbs: v.carbs!,
      fats: v.fats!,
      fiber: v.fiber ?? 0,
      saturatedFat: v.saturatedFat,
      sugars: v.sugars,
      salt: v.salt,
    },
  });
  return res.status(201).json(food);
});

// ---------------------------------------------------------------------------
// Aliments créés par Clara (« Mes recettes et aliments », src/dietitianFoods.ts) : publics, recherchables par
// tous les patients ; utilisé dans un journal ou une recette → archivé (retiré de la recherche) au lieu d'être supprimé
// ---------------------------------------------------------------------------
const dietitianFoodInclude = { _count: { select: { mealItems: true, recipeIngredients: true } } } satisfies Prisma.FoodInclude;

app.get('/api/dietitian-foods', requireAuth(), requireRole('DIETITIAN'), async (_req, res) => {
  const foods = await prisma.food.findMany({ where: { source: 'DIETITIAN' }, orderBy: { name: 'asc' }, include: dietitianFoodInclude });
  return res.json(foods);
});

app.post('/api/dietitian-foods', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const parsed = parseDietitianFood(req.body);
  if ('error' in parsed) return res.status(400).json(parsed);
  const food = await prisma.food.create({
    data: { ...parsed, source: 'DIETITIAN', searchName: normalizeSearch(parsed.name), createdBy: { connect: { id: currentUser(req).id } } },
    include: dietitianFoodInclude,
  });
  return res.status(201).json(food);
});

// Modification (les journaux et recettes qui l'utilisent suivent la fiche) ; { restore: true } : rétablit un aliment archivé
app.put('/api/dietitian-foods/:id', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const existing = await prisma.food.findFirst({ where: { id: param(req, 'id'), source: 'DIETITIAN' } });
  if (!existing) return res.status(404).json({ error: 'Aliment introuvable.' });
  if (req.body?.restore === true) {
    const food = await prisma.food.update({ where: { id: existing.id }, data: { archivedAt: null }, include: dietitianFoodInclude });
    return res.json(food);
  }
  const parsed = parseDietitianFood(req.body);
  if ('error' in parsed) return res.status(400).json(parsed);
  const food = await prisma.food.update({ where: { id: existing.id }, data: { ...parsed, searchName: normalizeSearch(parsed.name) }, include: dietitianFoodInclude });
  return res.json(food);
});

// Suppression : définitive si l'aliment n'est dans aucun journal ni aucune recette (liste de courses et planning
// suivent en cascade), sinon archivé
app.delete('/api/dietitian-foods/:id', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const food = await prisma.food.findFirst({ where: { id: param(req, 'id'), source: 'DIETITIAN' }, include: dietitianFoodInclude });
  if (!food) return res.status(404).json({ error: 'Aliment introuvable.' });
  if (food._count.mealItems > 0 || food._count.recipeIngredients > 0) {
    const archived = await prisma.food.update({ where: { id: food.id }, data: { archivedAt: new Date() }, include: dietitianFoodInclude });
    return res.json({ archived: true, food: archived });
  }
  await prisma.food.delete({ where: { id: food.id } });
  return res.json({ deleted: true });
});

// ---------------------------------------------------------------------------
// Journal alimentaire (DailyLog / MealItem) de l'utilisateur connecté
// ---------------------------------------------------------------------------
const glucoseSelect = { id: true, time: true, value: true, moment: true } satisfies Prisma.GlucoseReadingSelect;
const activitySelect = { id: true, name: true, minutes: true } satisfies Prisma.ActivitySelect;

// Journal d'un jour : lignes (aliments et recettes), hydratation (null = non renseignée), glycémies, activités physiques
async function dayLog(userId: string, day: Date) {
  const [log, glucose, activities] = await Promise.all([
    prisma.dailyLog.findUnique({
      where: { userId_date: { userId, date: day } },
      include: { items: { include: mealItemInclude, orderBy: { createdAt: 'desc' } } },
    }),
    prisma.glucoseReading.findMany({ where: { userId, date: day }, orderBy: { time: 'asc' }, select: glucoseSelect }),
    prisma.activity.findMany({ where: { userId, date: day }, orderBy: { createdAt: 'asc' }, select: activitySelect }),
  ]);
  return { items: log?.items ?? [], water: log?.waterLiters ?? null, glucose, activities };
}

// Historique (patient) : calendrier de la semaine qui commence le lundi de :date (src/week.ts)
app.get('/api/week/:date', requireAuth(), requireRole('PATIENT'), async (req, res) => {
  const day = parseDay(param(req, 'date'));
  if (!day) return res.status(400).json({ error: 'Date invalide (format AAAA-MM-JJ).' });
  return res.json(await weekOf(currentUser(req).id, mondayOf(day), mealItemInclude));
});

// Avis de Clara sur ses repas (notifications de l'Historique), les plus récents d'abord
app.get('/api/me/meal-comments', requireAuth(), requireRole('PATIENT'), async (req, res) => {
  const comments = await prisma.mealComment.findMany({
    where: { patientId: currentUser(req).id },
    orderBy: { updatedAt: 'desc' },
    take: 30,
    select: mealCommentSelect,
  });
  return res.json(comments.map(publicMealComment));
});

// Avis vus par le patient (ouverture de l'Historique)
app.post('/api/me/meal-comments/read', requireAuth(), requireRole('PATIENT'), async (req, res) => {
  await prisma.mealComment.updateMany({ where: { patientId: currentUser(req).id, readAt: null }, data: { readAt: new Date() } });
  return res.json({ ok: true });
});

app.get('/api/logs/:date', requireAuth(), async (req, res) => {
  const day = parseDay(param(req, 'date'));
  if (!day) return res.status(400).json({ error: 'Date invalide (format AAAA-MM-JJ).' });
  return res.json({ date: param(req, 'date'), ...(await dayLog(currentUser(req).id, day)) });
});

// Hydratation du jour : { liters } (0 à 10 L, null pour effacer)
app.put('/api/logs/:date/water', requireAuth(), async (req, res) => {
  const day = parseDay(param(req, 'date'));
  if (!day) return res.status(400).json({ error: 'Date invalide (format AAAA-MM-JJ).' });
  const raw = req.body?.liters;
  const liters = raw === null ? null : toNumber(raw);
  if (liters !== null && !(liters >= 0 && liters <= 10)) return res.status(400).json({ error: 'Quantité d’eau invalide (0 à 10 L).' });

  const userId = currentUser(req).id;
  const waterLiters = liters === null ? null : Math.round(liters * 100) / 100;
  await prisma.dailyLog.upsert({
    where: { userId_date: { userId, date: day } },
    create: { userId, date: day, waterLiters },
    update: { waterLiters },
  });
  emitLogUpdated(currentUser(req));
  return res.json({ water: waterLiters });
});

// Boissons de l'hydratation (src/drinks.ts) : catalogue pour le panneau « + » du patient
app.get('/api/drinks', requireAuth(), (_req, res) => {
  res.json({ drinks: DRINKS, milks: MILKS, sugarLumpGrams: SUGAR_LUMP_GRAMS, maxSugarLumps: MAX_SUGAR_LUMPS, maxCount: MAX_COUNT });
});

// Micronutriments repris de la fiche CIQUAL de référence (pour 100 g)
const DRINK_MICROS = ['saturatedFat', 'sugars', 'salt', 'potassium', 'iron', 'vitaminC', 'folate', 'vitaminD', 'calcium'] as const;

// Fiche `Food` d'une boisson (source DRINK) : valeurs de Clara pour la portion ramenées à 100 g, valeurs
// absentes et micronutriments repris de la fiche CIQUAL de référence. Créée ou remise à jour à chaque
// utilisation : le catalogue reste la référence (une valeur corrigée s'applique aussi aux saisies passées).
async function drinkFood(tx: Prisma.TransactionClient, drink: Drink, variant: DrinkVariant, size: DrinkSize, zero: boolean, ref: Food, addon = false) {
  const given = drinkValues(drink, size, zero, addon ? variant.addon : undefined);
  const per100 = (v: number | undefined, fallback: number) => (v === undefined ? fallback : (v * 100) / size.ml);
  const name = drinkFoodName(drink, variant, size, zero, addon);
  const data = {
    name,
    searchName: normalizeSearch(name),
    source: 'DRINK' as const,
    ciqualGroup: ref.ciqualGroup,
    aisle: ref.aisle,
    calories: per100(given.kcal, ref.calories),
    proteins: per100(given.proteins, ref.proteins),
    fats: per100(given.fats, ref.fats),
    carbs: per100(given.carbs, ref.carbs),
    fiber: ref.fiber,
    ...Object.fromEntries(DRINK_MICROS.map((k) => [k, ref[k]])),
  };
  const barcode = drinkBarcode(drink, variant, size, zero, addon);
  return tx.food.upsert({ where: { barcode }, create: { barcode, ...data }, update: data });
}

// Une boisson : { drink, variant?, size?, count (verres / tasses), milk? (café au lait), zero? (soda),
// sugar? (morceaux), addon? (cocktail « avec jus de fruits »), mealType? } → fiches ajoutées au journal du jour (1 ml ≈ 1 g) ; volume ajouté à
// l'hydratation pour le café, le thé et l'infusion seulement
app.post('/api/logs/:date/drinks', requireAuth(), async (req, res) => {
  const day = parseDay(param(req, 'date'));
  if (!day) return res.status(400).json({ error: 'Date invalide (format AAAA-MM-JJ).' });
  const body = req.body ?? {};
  const drink = findDrink(body.drink);
  if (!drink) return res.status(400).json({ error: 'Boisson inconnue.' });
  const variant = body.variant === undefined ? defaultVariant(drink) : drink.variants.find((v) => v.key === body.variant);
  if (!variant) return res.status(400).json({ error: 'Type de boisson inconnu.' });
  const size = body.size === undefined ? variant.sizes[0] : variant.sizes.find((s) => s.key === body.size);
  if (!size) return res.status(400).json({ error: 'Taille inconnue.' });
  if (body.mealType !== undefined && !isOneOf(MEAL_TYPES, body.mealType)) return res.status(400).json({ error: 'Type de repas invalide.' });
  const count = toNumber(body.count ?? 1);
  if (!(Number.isInteger(count) && count >= 1 && count <= MAX_COUNT)) return res.status(400).json({ error: `Nombre invalide (1 à ${MAX_COUNT}).` });
  const zero = body.zero === true;
  if (zero && !drink.zero) return res.status(400).json({ error: 'Option « 0 % de sucres » indisponible pour cette boisson.' });
  const addon = body.addon === true;
  if (addon && !variant.addon) return res.status(400).json({ error: 'Option indisponible pour cette boisson.' });
  const milk = variant.milk ? (body.milk === undefined ? MILKS[0] : findMilk(body.milk)) : undefined;
  if (variant.milk && !milk) return res.status(400).json({ error: 'Lait inconnu.' });
  const sugar = body.sugar === undefined ? 0 : toNumber(body.sugar);
  if (!(Number.isInteger(sugar) && sugar >= 0 && sugar <= MAX_SUGAR_LUMPS) || (sugar > 0 && !drink.sugar)) {
    return res.status(400).json({ error: 'Nombre de sucres invalide.' });
  }

  // Lignes à ajouter : fiche de la boisson (valeurs de Clara) ou fiche CIQUAL directe (lait, sucre)
  type Line = { ciqual: string; grams: number; drink?: { variant: DrinkVariant; size: DrinkSize } };
  const lines: Line[] = [];
  const hasValues = (s: DrinkSize) => Object.keys(drinkValues(drink, s, zero)).length > 0;
  if (variant.milk && milk) {
    const coffee = drink.variants.find((v) => v.key === variant.milk!.coffeeVariant)!;
    lines.push({ ciqual: coffee.ref, grams: variant.milk.coffeeMl * count, drink: { variant: coffee, size: coffee.sizes[0]! } });
    lines.push({ ciqual: milk.ciqualCode, grams: variant.milk.milkMl * count });
  } else {
    const ref = zero && variant.refZero ? variant.refZero : variant.ref;
    lines.push({ ciqual: ref, grams: size.ml * count, ...(hasValues(size) ? { drink: { variant, size } } : {}) });
  }
  if (sugar) lines.push({ ciqual: SUGAR_CIQUAL, grams: sugar * SUGAR_LUMP_GRAMS });

  const refs = await prisma.food.findMany({ where: { barcode: { in: lines.map((l) => `CIQUAL-${l.ciqual}`) } } });
  const byBarcode = new Map(refs.map((f) => [f.barcode, f]));
  if (lines.some((l) => !byBarcode.has(`CIQUAL-${l.ciqual}`))) {
    return res.status(503).json({ error: 'Boisson absente de la base CIQUAL (import CIQUAL à faire).' });
  }

  const userId = currentUser(req).id;
  const result = await prisma.$transaction(async (tx) => {
    const log = await tx.dailyLog.upsert({ where: { userId_date: { userId, date: day } }, create: { userId, date: day }, update: {} });
    const items = [];
    for (const l of lines) {
      const ref = byBarcode.get(`CIQUAL-${l.ciqual}`)!;
      // Café du café au lait : jamais « 0 % de sucres »
      const food = l.drink ? await drinkFood(tx, drink, l.drink.variant, l.drink.size, zero && !variant.milk, ref, addon && l.drink.variant === variant) : ref;
      items.push(
        await tx.mealItem.create({
          data: { dailyLogId: log.id, foodId: food.id, weightInGrams: l.grams, ...(body.mealType ? { mealType: body.mealType } : {}) },
          include: mealItemInclude,
        })
      );
    }
    let water = log.waterLiters;
    if (drink.hydration) {
      water = Math.min(10, Math.round(((log.waterLiters ?? 0) + (size.ml * count) / 1000) * 100) / 100);
      await tx.dailyLog.update({ where: { id: log.id }, data: { waterLiters: water } });
    }
    return { items, water };
  });
  emitLogUpdated(currentUser(req));
  return res.status(201).json(result);
});

// Relevé de glycémie (étiquette Diabète) : { value (g/L), moment, time « HH:MM » }
app.post('/api/logs/:date/glucose', requireAuth(), async (req, res) => {
  const me = currentUser(req);
  if (!me.tags.includes('DIABETES')) return res.status(403).json({ error: 'Le relevé de glycémie est réservé au suivi du diabète.' });
  const day = parseDay(param(req, 'date'));
  if (!day) return res.status(400).json({ error: 'Date invalide (format AAAA-MM-JJ).' });
  const value = toNumber(req.body?.value);
  if (!(value >= 0.2 && value <= 6)) return res.status(400).json({ error: 'Glycémie invalide (0,20 à 6,00 g/L).' });
  const moment = req.body?.moment ?? 'OTHER';
  if (!isOneOf(GLUCOSE_MOMENTS, moment)) return res.status(400).json({ error: 'Moment du relevé invalide.' });
  const time = typeof req.body?.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(req.body.time) ? req.body.time : null;
  if (!time) return res.status(400).json({ error: 'Heure invalide (HH:MM).' });

  // Le jour apparaît dans l'historique même sans aliment
  await prisma.dailyLog.upsert({ where: { userId_date: { userId: me.id, date: day } }, create: { userId: me.id, date: day }, update: {} });
  const reading = await prisma.glucoseReading.create({
    data: { userId: me.id, date: day, time, value: Math.round(value * 100) / 100, moment },
    select: glucoseSelect,
  });
  emitLogUpdated(me);
  return res.status(201).json(reading);
});

app.delete('/api/glucose/:readingId', requireAuth(), async (req, res) => {
  const result = await prisma.glucoseReading.deleteMany({ where: { id: param(req, 'readingId'), userId: currentUser(req).id } });
  if (result.count === 0) return res.status(404).json({ error: 'Relevé introuvable.' });
  emitLogUpdated(currentUser(req));
  return res.status(204).end();
});

// Activité physique du jour : { name, minutes } (20 par jour au plus)
function parseActivity(body: any): { name: string; minutes: number } | { error: string } {
  const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 80) : '';
  const minutes = toNumber(body?.minutes);
  if (!name) return { error: 'Nom de l’activité requis.' };
  if (!(Number.isInteger(minutes) && minutes >= 5 && minutes <= 1440)) return { error: 'Durée invalide (5 min à 24 h).' };
  return { name, minutes };
}

app.post('/api/logs/:date/activities', requireAuth(), async (req, res) => {
  const me = currentUser(req);
  const day = parseDay(param(req, 'date'));
  if (!day) return res.status(400).json({ error: 'Date invalide (format AAAA-MM-JJ).' });
  const a = parseActivity(req.body);
  if ('error' in a) return res.status(400).json({ error: a.error });
  if ((await prisma.activity.count({ where: { userId: me.id, date: day } })) >= 20) return res.status(400).json({ error: '20 activités par jour au maximum.' });

  // Le jour apparaît dans l'historique même sans aliment
  await prisma.dailyLog.upsert({ where: { userId_date: { userId: me.id, date: day } }, create: { userId: me.id, date: day }, update: {} });
  const activity = await prisma.activity.create({ data: { userId: me.id, date: day, ...a }, select: activitySelect });
  emitLogUpdated(me);
  return res.status(201).json(activity);
});

app.delete('/api/activities/:activityId', requireAuth(), async (req, res) => {
  const result = await prisma.activity.deleteMany({ where: { id: param(req, 'activityId'), userId: currentUser(req).id } });
  if (result.count === 0) return res.status(404).json({ error: 'Activité introuvable.' });
  emitLogUpdated(currentUser(req));
  return res.status(204).end();
});

// Raccourcis de saisie : activités déjà déclarées, de la plus récente à la plus ancienne (une par nom, 8 au plus)
app.get('/api/me/activities/recent', requireAuth(), async (req, res) => {
  const recent = await prisma.activity.findMany({
    where: { userId: currentUser(req).id },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: { name: true, minutes: true },
  });
  const seen = new Set<string>();
  const shortcuts = recent.filter((a) => {
    const key = normalizeSearch(a.name);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return res.json(shortcuts.slice(0, 8));
});

app.post('/api/logs/:date/items', requireAuth(), async (req, res) => {
  const day = parseDay(param(req, 'date'));
  if (!day) return res.status(400).json({ error: 'Date invalide (format AAAA-MM-JJ).' });

  const { foodId, weightInGrams, mealType } = req.body ?? {};
  const grams = toNumber(weightInGrams);
  if (typeof foodId !== 'string' || !(grams > 0 && grams <= 5000)) {
    return res.status(400).json({ error: 'Aliment ou quantité invalide.' });
  }
  if (mealType !== undefined && !isOneOf(MEAL_TYPES, mealType)) {
    return res.status(400).json({ error: 'Type de repas invalide.' });
  }

  const food = await findVisibleFood(currentUser(req), foodId);
  if (!food) return res.status(404).json({ error: 'Aliment introuvable.' });

  const userId = currentUser(req).id;
  const log = await prisma.dailyLog.upsert({
    where: { userId_date: { userId, date: day } },
    create: { userId, date: day },
    update: {},
  });

  const item = await prisma.mealItem.create({
    data: { dailyLogId: log.id, foodId, weightInGrams: grams, ...(mealType ? { mealType } : {}) },
    include: mealItemInclude,
  });
  emitLogUpdated(currentUser(req));
  return res.status(201).json(item);
});

app.delete('/api/logs/items/:itemId', requireAuth(), async (req, res) => {
  const result = await prisma.mealItem.deleteMany({
    where: { id: param(req, 'itemId'), dailyLog: { userId: currentUser(req).id } },
  });
  if (result.count === 0) return res.status(404).json({ error: 'Élément introuvable.' });
  // Une recette dont on a retiré tous les ingrédients disparaît du journal
  await prisma.loggedRecipe.deleteMany({ where: { dailyLog: { userId: currentUser(req).id }, items: { none: {} } } });
  emitLogUpdated(currentUser(req));
  return res.status(204).end();
});

// Retire du journal une recette consommée (tous ses ingrédients)
app.delete('/api/logs/recipes/:loggedRecipeId', requireAuth(), async (req, res) => {
  const result = await prisma.loggedRecipe.deleteMany({
    where: { id: param(req, 'loggedRecipeId'), dailyLog: { userId: currentUser(req).id } },
  });
  if (result.count === 0) return res.status(404).json({ error: 'Recette introuvable dans le journal.' });
  emitLogUpdated(currentUser(req));
  return res.status(204).end();
});

app.delete('/api/logs/:date', requireAuth(), async (req, res) => {
  const day = parseDay(param(req, 'date'));
  if (!day) return res.status(400).json({ error: 'Date invalide (format AAAA-MM-JJ).' });

  await prisma.loggedRecipe.deleteMany({ where: { dailyLog: { userId: currentUser(req).id, date: day } } });
  const result = await prisma.mealItem.deleteMany({
    where: { dailyLog: { userId: currentUser(req).id, date: day } },
  });
  emitLogUpdated(currentUser(req));
  return res.json({ deleted: result.count });
});

// ---------------------------------------------------------------------------
// Patients (espace diététicienne)
// ---------------------------------------------------------------------------
const patientSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  age: true,
  weight: true,
  height: true,
  sex: true,
  baseMetabolism: true,
  status: true,
  archivedAt: true,
  pinnedReminder: true,
  nap: true,
  avatarUpdatedAt: true,
  targetCalories: true,
  targetProteins: true,
  targetCarbs: true,
  targetFats: true,
  targetFiber: true,
  macroProteinPct: true,
  macroCarbPct: true,
  macroFatPct: true,
  fiberGoal: true,
  nutrientOverrides: true,
  tags: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

app.get('/api/users/pending', requireAuth(), requireRole('DIETITIAN'), async (_req, res) => {
  const pendingUsers = await prisma.user.findMany({
    where: { role: 'PATIENT', status: 'PENDING' },
    select: patientSelect,
    orderBy: { createdAt: 'desc' },
  });
  return res.json(pendingUsers);
});

app.get('/api/users/patients', requireAuth(), requireRole('DIETITIAN'), async (_req, res) => {
  const patients = await prisma.user.findMany({
    where: { role: 'PATIENT', status: 'ACTIVE' },
    select: patientSelect,
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
  });
  // Pastille : journal de la veille complet (verte) ou à revoir (rouge, avec les motifs)
  const checks = await checkYesterday(patients);
  return res.json(patients.map((p) => ({ ...p, yesterday: checks.get(p.id) ?? null })));
});

// Patients archivés (fin de prise en charge), du plus récemment archivé
app.get('/api/users/archived', requireAuth(), requireRole('DIETITIAN'), async (_req, res) => {
  const archived = await prisma.user.findMany({
    where: { role: 'PATIENT', status: 'ARCHIVED' },
    select: patientSelect,
    orderBy: { archivedAt: 'desc' },
  });
  return res.json(archived);
});

app.put('/api/users/:id/reminder', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const raw = req.body?.reminder;
  const reminder = typeof raw === 'string' && raw.trim() ? raw.trim().slice(0, 500) : null;

  const patient = await findPatient(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });

  const updated = await prisma.user.update({
    where: { id: patient.id },
    data: { pinnedReminder: reminder },
    select: { id: true, pinnedReminder: true },
  });
  io.to(userRoom(patient.id)).emit('reminder_updated', updated);
  return res.json(updated);
});

// Validation du compte : attribution du NAP → AET + objectifs macros
app.post('/api/users/:id/validate-nap', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const nap = toNumber(req.body?.nap);
  if (!(nap >= 1 && nap <= 3)) {
    return res.status(400).json({ error: 'Le NAP (Niveau d\'Activité Physique) doit être compris entre 1,0 et 3,0.' });
  }

  const user = await prisma.user.findFirst({ where: { id: param(req, 'id'), role: 'PATIENT', status: 'PENDING' } });
  if (!user || !user.baseMetabolism) {
    return res.status(404).json({ error: 'Utilisateur introuvable ou métabolisme de base non calculé.' });
  }

  const { split, fiber } = macroSettings(user);
  const targets = computeTargets(user.baseMetabolism * nap, split, fiber);
  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: { status: 'ACTIVE', nap, ...targets },
  });

  await prisma.notification.updateMany({
    where: { patientId: user.id, type: 'NEW_PATIENT', read: false },
    data: { read: true },
  });

  const payload = { patientId: user.id, AET: targets.targetCalories, targets, status: updatedUser.status };
  io.to(userRoom(user.id)).emit('patient_validated', payload);
  io.to(DIETITIANS_ROOM).emit('notifications_changed');

  return res.json({ message: 'Compte validé avec succès.', ...payload });
});

// ---------------------------------------------------------------------------
// Fiche patient (diététicienne) : profil, pesées, ajustement NAP/AET, notes privées
// ---------------------------------------------------------------------------
// Patient suivi (ACTIVE) : seul modifiable par Clara
const findPatient = (id: string) => prisma.user.findFirst({ where: { id, role: 'PATIENT', status: 'ACTIVE' } });
// Patient suivi ou archivé (lecture : fiche, historique, journaux ; l'archive est figée à archivedAt)
const findPatientOrArchive = (id: string) => prisma.user.findFirst({ where: { id, role: 'PATIENT', status: { in: ['ACTIVE', 'ARCHIVED'] } } });

// Prévient le patient que ses objectifs ont changé (son journal se met à jour en direct)
async function emitTargetsUpdated(patientId: string) {
  const fresh = await prisma.user.findUnique({ where: { id: patientId } });
  if (fresh) io.to(userRoom(patientId)).emit('targets_updated', { user: toPublicUser(fresh), nutrientTargets: patientNutrientTargets(fresh) });
}

// Fiche d'un patient suivi, ou archive en lecture seule (pesées jusqu'à la date d'archivage)
app.get('/api/users/:id', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const found = await findPatientOrArchive(param(req, 'id'));
  if (!found) return res.status(404).json({ error: 'Patient introuvable.' });
  const until = found.archivedAt;
  const patient = await prisma.user.findUnique({
    where: { id: found.id },
    select: {
      ...patientSelect,
      weightEntries: { where: until ? { date: { lte: until } } : {}, orderBy: { date: 'asc' }, select: weightSelect },
      notesAbout: { orderBy: { createdAt: 'desc' }, select: { id: true, content: true, createdAt: true, updatedAt: true } },
    },
  });
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });

  const { weightEntries, notesAbout, ...profile } = patient;
  const yesterday = until ? null : ((await checkYesterday([profile])).get(profile.id) ?? null);
  return res.json({ patient: { ...profile, yesterday }, weights: weightEntries, notes: notesAbout, nutrientTargets: nutrientTargets(profile), settings: settingsOf(profile) });
});

// Repères et répartition des macros d'un patient (surcharges de Clara + valeurs standard)
const settingsOf = (p: Parameters<typeof nutrientSettings>[0] & Parameters<typeof macroSettings>[0]) => ({
  macros: { ...macroSettings(p), standard: MACRO_STANDARD, fiberStandard: FIBER_STANDARD, custom: p.macroProteinPct !== null, customFiber: p.fiberGoal !== null },
  nutrients: nutrientSettings(p),
});

// Réglages par patient (Clara) — chaque champ est facultatif, null = retour au standard :
// { macros?: { protein, carb, fat } | null, fiber?: number | null, nutrients?: { [clé]: number | null } }
app.put('/api/users/:id/nutrition-settings', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const patient = await findPatient(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });
  const body = req.body ?? {};
  const data: Prisma.UserUpdateInput = {};

  if (body.macros !== undefined) {
    if (body.macros === null) {
      Object.assign(data, { macroProteinPct: null, macroCarbPct: null, macroFatPct: null });
    } else {
      const protein = toNumber(body.macros.protein);
      const carb = toNumber(body.macros.carb);
      const fat = toNumber(body.macros.fat);
      if (![protein, carb, fat].every((v) => v >= 5 && v <= 80)) {
        return res.status(400).json({ error: 'Chaque macro doit représenter entre 5 et 80 % de l’AET.', field: 'macros' });
      }
      if (Math.abs(protein + carb + fat - 100) > 0.5) {
        return res.status(400).json({ error: `La répartition doit totaliser 100 % (actuellement ${Math.round((protein + carb + fat) * 10) / 10} %).`, field: 'macros' });
      }
      Object.assign(data, { macroProteinPct: protein, macroCarbPct: carb, macroFatPct: fat });
    }
  }
  if (body.fiber !== undefined) {
    const fiber = body.fiber === null ? null : toNumber(body.fiber);
    if (fiber !== null && !(fiber >= 5 && fiber <= 80)) return res.status(400).json({ error: 'Objectif fibres invalide (5 à 80 g).', field: 'fiber' });
    data.fiberGoal = fiber;
  }
  if (body.nutrients !== undefined) {
    if (!body.nutrients || typeof body.nutrients !== 'object') return res.status(400).json({ error: 'Repères invalides.' });
    const current = (patient.nutrientOverrides && typeof patient.nutrientOverrides === 'object' && !Array.isArray(patient.nutrientOverrides)
      ? { ...(patient.nutrientOverrides as Record<string, number>) }
      : {}) as Record<string, number>;
    for (const [key, raw] of Object.entries(body.nutrients)) {
      if (!isOneOf(OVERRIDABLE_NUTRIENTS, key)) return res.status(400).json({ error: `Nutriment inconnu : ${key}.` });
      if (raw === null) {
        delete current[key];
        continue;
      }
      const v = toNumber(raw);
      if (!(v > 0 && v < 100000)) return res.status(400).json({ error: 'Valeur de repère invalide.', field: key });
      current[key] = v;
    }
    data.nutrientOverrides = Object.keys(current).length ? current : Prisma.DbNull;
  }

  const stored = await prisma.user.update({ where: { id: patient.id }, data });
  // Les macros dépendent des réglages : recalcul des objectifs (AET inchangée)
  const updated = await prisma.user.update({
    where: { id: patient.id },
    data: recomputeProfile({ weightKg: stored.weight, heightM: stored.height, age: stored.age, sex: stored.sex, nap: stored.nap, settings: stored }),
    select: patientSelect,
  });
  await emitTargetsUpdated(patient.id);
  return res.json({ patient: updated, nutrientTargets: nutrientTargets(updated), settings: settingsOf(updated) });
});

// Catalogue des étiquettes (libellés + nutriments suivis)
app.get('/api/tags', requireAuth(), requireRole('DIETITIAN'), (_req, res) => {
  res.json(tagCatalog());
});

// Étiquettes d'un patient : remplacées en bloc, modifiables à tout moment
app.put('/api/users/:id/tags', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const tags: unknown = req.body?.tags;
  if (!Array.isArray(tags) || !tags.every((t) => isOneOf(TAG_KEYS, t))) {
    return res.status(400).json({ error: 'Étiquettes invalides.' });
  }
  const patient = await findPatient(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });

  const updated = await prisma.user.update({
    where: { id: patient.id },
    data: { tags: [...new Set(tags)] },
    select: patientSelect,
  });
  await emitTargetsUpdated(patient.id);
  return res.json({ patient: updated, nutrientTargets: nutrientTargets(updated) });
});

// Historique du patient consulté par Clara : calendrier d'une semaine (archive : rien après la date d'archivage)
app.get('/api/users/:id/week/:date', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const day = parseDay(param(req, 'date'));
  if (!day) return res.status(400).json({ error: 'Date invalide (format AAAA-MM-JJ).' });
  const patient = await findPatientOrArchive(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });
  return res.json(await weekOf(patient.id, mondayOf(day), mealItemInclude, patient.archivedAt));
});

// Avis de Clara sur un repas d'un jour : { date, mealType, emoji?, comment? } ; emoji et commentaire vides = suppression.
// Patient suivi seulement ; il est prévenu en direct et retrouve l'avis dans son Historique (non lu).
app.put('/api/users/:id/meal-comments', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const patient = await findPatient(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });
  const date = parseDay(req.body?.date);
  if (!date) return res.status(400).json({ error: 'Date invalide (format AAAA-MM-JJ).' });
  const mealType = req.body?.mealType;
  if (!isMealType(mealType)) return res.status(400).json({ error: 'Repas invalide.' });
  const parsed = parseMealComment(req.body);
  if ('error' in parsed) return res.status(400).json({ error: parsed.error });

  const key = { patientId_date_mealType: { patientId: patient.id, date, mealType } };
  if (!parsed.emoji && !parsed.comment) {
    await prisma.mealComment.deleteMany({ where: { patientId: patient.id, date, mealType } });
    io.to(userRoom(patient.id)).emit('meal_comment_updated', { date: String(req.body.date), mealType, comment: null });
    return res.json({ comment: null });
  }
  const saved = await prisma.mealComment.upsert({
    where: key,
    create: { patientId: patient.id, date, mealType, ...parsed },
    update: { ...parsed, readAt: null },
    select: mealCommentSelect,
  });
  const comment = publicMealComment(saved);
  io.to(userRoom(patient.id)).emit('meal_comment_updated', { date: comment.date, mealType, comment });
  return res.json({ comment });
});

// Journal d'un jour du patient, consulté par Clara (lecture seule)
app.get('/api/users/:id/logs/:date', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const day = parseDay(param(req, 'date'));
  if (!day) return res.status(400).json({ error: 'Date invalide (format AAAA-MM-JJ).' });
  const patient = await findPatientOrArchive(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });
  if (patient.archivedAt && day > patient.archivedAt) return res.json({ date: param(req, 'date'), items: [], water: null, glucose: [], activities: [] });
  return res.json({ date: param(req, 'date'), ...(await dayLog(patient.id, day)) });
});

// Ajustement à tout moment : soit le NAP (→ AET = MB × NAP), soit directement l'AET (→ NAP = AET / MB)
app.put('/api/users/:id/nutrition', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const patient = await findPatient(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });

  const mb = baseMetabolismKcal({ weightKg: patient.weight, heightM: patient.height, age: patient.age, sex: patient.sex });
  let nap: number;
  if (req.body?.aet !== undefined) {
    // L'AET est bornée par celle du NAP 1,0 – 3,0 : message exprimé en kcal, avec la plage de ce patient
    const aet = toNumber(req.body.aet);
    const [minAet, maxAet] = [Math.ceil(mb), Math.floor(mb * 3)];
    if (!(aet >= minAet && aet <= maxAet)) {
      const kcal = (n: number) => n.toLocaleString('fr-FR').replace(/\s/g, '\u00a0');
      return res.status(400).json({
        error: `Pour ce patient, l'AET doit être entre ${kcal(minAet)} et ${kcal(maxAet)} kcal (NAP 1,0 – 3,0).`,
        field: 'aet',
        range: { min: minAet, max: maxAet },
      });
    }
    nap = aet / mb; // non arrondi : l'AET saisie est conservée exactement
  } else {
    nap = toNumber(req.body?.nap);
    if (!(nap >= 1 && nap <= 3)) {
      return res.status(400).json({ error: 'Le NAP doit être compris entre 1,0 et 3,0.', field: 'nap' });
    }
  }

  const updated = await prisma.user.update({
    where: { id: patient.id },
    data: recomputeProfile({ weightKg: patient.weight, heightM: patient.height, age: patient.age, sex: patient.sex, nap, settings: patient }),
    select: patientSelect,
  });
  await emitTargetsUpdated(patient.id);
  return res.json(updated);
});

// Le poids courant (et donc MB/AET/macros) suit la pesée du cabinet la plus récente
// (les pesées maison du patient ne recalculent rien pour l'instant)
async function syncWeightFromHistory(patientId: string) {
  const patient = await findPatient(patientId);
  const latest = await prisma.weightEntry.findFirst({ where: { userId: patientId, source: 'CABINET' }, orderBy: { date: 'desc' } });
  if (!patient || !latest) return;

  await prisma.user.update({
    where: { id: patient.id },
    data: recomputeProfile({
      weightKg: latest.weight,
      heightM: patient.height,
      age: patient.age,
      sex: patient.sex,
      nap: patient.nap,
      settings: patient,
    }),
  });
  await emitTargetsUpdated(patient.id);
}

const weightSelect = { id: true, weight: true, waist: true, hips: true, date: true, source: true } satisfies Prisma.WeightEntrySelect;

// Mensuration facultative en cm (vide = non mesurée)
function parseMeasure(v: unknown, label: string): number | null | { error: string } {
  if (v === undefined || v === null || v === '') return null;
  const n = toNumber(v);
  if (!(n >= 30 && n <= 300)) return { error: `${label} invalide (30 à 300 cm).` };
  return Math.round(n * 10) / 10;
}

// { weight, waist?, hips?, date? } → pesée validée (une pesée datée d'un jour passé est enregistrée à midi UTC)
function parseWeighing(body: any): { weight: number; waist: number | null; hips: number | null; date: Date } | { error: string } {
  const weight = toNumber(body?.weight);
  if (!(weight >= 20 && weight <= 400)) return { error: 'Poids invalide (20 à 400 kg).' };
  const waist = parseMeasure(body?.waist, 'Tour de taille');
  if (waist && typeof waist === 'object') return waist;
  const hips = parseMeasure(body?.hips, 'Tour de hanches');
  if (hips && typeof hips === 'object') return hips;
  let date = new Date();
  if (body?.date !== undefined) {
    const day = parseDay(body.date);
    if (!day || day.getTime() > Date.now()) return { error: 'Date de pesée invalide.' };
    // Pesée du jour : on garde l'heure actuelle pour qu'elle passe après les précédentes
    if (day.toISOString().slice(0, 10) !== date.toISOString().slice(0, 10)) date = new Date(day.getTime() + 12 * 3600 * 1000);
  }
  return { weight, waist, hips, date };
}

// Pesée du cabinet (Clara)
app.post('/api/users/:id/weights', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const patient = await findPatient(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });
  const w = parseWeighing(req.body);
  if ('error' in w) return res.status(400).json({ error: w.error });

  const entry = await prisma.weightEntry.create({ data: { userId: patient.id, ...w, source: 'CABINET' }, select: weightSelect });
  await syncWeightFromHistory(patient.id);
  return res.status(201).json(entry);
});

// Import des pesées de la balance du cabinet (export CSV de l'appli Renpho Health, src/renpho.ts).
// { csv, dryRun?: true } → aperçu ligne par ligne (erreurs, doublons) ; { csv, lines?: number[] } → importe
// les lignes valides (toutes, ou seulement celles listées : l'export peut contenir plusieurs patients).
app.post('/api/users/:id/weights/import', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const patient = await findPatient(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });
  if (typeof req.body?.csv !== 'string') return res.status(400).json({ error: 'Fichier CSV attendu.' });

  const parsed = parseRenphoCsv(req.body.csv);
  if ('error' in parsed) return res.status(400).json({ error: parsed.error });
  if (parsed.rows.length > 5000) return res.status(400).json({ error: 'Fichier trop volumineux (5 000 mesures max).' });

  // Doublon : une pesée existe déjà à la même minute avec le même poids (import relancé)
  const existing = await prisma.weightEntry.findMany({ where: { userId: patient.id }, select: { date: true, weight: true } });
  const rows = parsed.rows.map((r) => ({
    ...r,
    duplicate:
      !r.error && existing.some((e) => Math.abs(e.date.getTime() - new Date(r.date!).getTime()) < 60_000 && Math.abs(e.weight - r.weight!) < 0.05),
  }));

  if (req.body.dryRun) return res.json({ rows, dateColumn: parsed.dateColumn, weightColumn: parsed.weightColumn });

  const wanted = Array.isArray(req.body.lines) ? new Set(req.body.lines.map(Number)) : null;
  const toImport = rows.filter((r) => !r.error && !r.duplicate && (!wanted || wanted.has(r.line)));
  if (toImport.length === 0) return res.status(400).json({ error: 'Aucune nouvelle pesée à importer.' });

  await prisma.weightEntry.createMany({
    data: toImport.map((r) => ({ userId: patient.id, weight: r.weight!, date: new Date(r.date!), source: 'CABINET' as const })),
  });
  await syncWeightFromHistory(patient.id);
  return res.status(201).json({ imported: toImport.length });
});

// Clara supprime une pesée (cabinet ou maison) ; la dernière pesée du cabinet est conservée
app.delete('/api/users/:id/weights/:entryId', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const patientId = param(req, 'id');
  if (!(await findPatient(patientId))) return res.status(404).json({ error: 'Patient introuvable.' });
  const entry = await prisma.weightEntry.findFirst({ where: { id: param(req, 'entryId'), userId: patientId } });
  if (!entry) return res.status(404).json({ error: 'Pesée introuvable.' });
  if (entry.source === 'CABINET' && (await prisma.weightEntry.count({ where: { userId: patientId, source: 'CABINET' } })) <= 1) {
    return res.status(400).json({ error: 'Impossible de supprimer la seule pesée du cabinet.' });
  }
  await prisma.weightEntry.delete({ where: { id: entry.id } });
  await syncWeightFromHistory(patientId);
  return res.status(204).end();
});

// Progression du patient : toutes ses pesées ; il ajoute / supprime ses pesées maison
app.get('/api/me/weights', requireAuth(), async (req, res) => {
  return res.json(await prisma.weightEntry.findMany({ where: { userId: currentUser(req).id }, orderBy: { date: 'asc' }, select: weightSelect }));
});

app.post('/api/me/weights', requireAuth(), async (req, res) => {
  const w = parseWeighing(req.body);
  if ('error' in w) return res.status(400).json({ error: w.error });
  const entry = await prisma.weightEntry.create({ data: { userId: currentUser(req).id, ...w, source: 'HOME' }, select: weightSelect });
  return res.status(201).json(entry);
});

app.delete('/api/me/weights/:entryId', requireAuth(), async (req, res) => {
  const result = await prisma.weightEntry.deleteMany({ where: { id: param(req, 'entryId'), userId: currentUser(req).id, source: 'HOME' } });
  if (result.count === 0) return res.status(404).json({ error: 'Pesée introuvable (seules vos pesées maison peuvent être supprimées).' });
  return res.status(204).end();
});

// Fin de prise en charge : le compte reste utilisable (journal, historique, recettes, suivi spécifique figé)
// mais perd les Discussions et les rendez-vous (ceux à venir sont annulés) ; le post-it est retiré.
app.post('/api/users/:id/archive', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const me = currentUser(req);
  const patient = await findPatient(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });

  const archivedAt = new Date();
  const [updated] = await prisma.$transaction([
    prisma.user.update({ where: { id: patient.id }, data: { status: 'ARCHIVED', archivedAt, pinnedReminder: null }, select: patientSelect }),
    prisma.appointment.updateMany({
      where: { patientId: patient.id, status: { in: ['PROPOSED', 'CONFIRMED'] }, date: { gt: archivedAt } },
      data: { status: 'CANCELLED' },
    }),
    // Plus de badge non lu ni de notification en attente pour ce patient
    prisma.message.updateMany({ where: { senderId: patient.id, receiverId: me.id, readAt: null }, data: { readAt: archivedAt } }),
    prisma.notification.updateMany({ where: { patientId: patient.id, read: false }, data: { read: true } }),
  ]);

  const fresh = await prisma.user.findUnique({ where: { id: patient.id } });
  if (fresh) io.to(userRoom(patient.id)).emit('patient_archived', { user: toPublicUser(fresh) });
  io.to(DIETITIANS_ROOM).emit('notifications_changed');
  io.to(userRoom(me.id)).emit('messages_read', { readerId: me.id, senderId: patient.id, readAt: archivedAt });
  return res.json(updated);
});

const noteSelect = { id: true, content: true, createdAt: true, updatedAt: true } satisfies Prisma.PatientNoteSelect;
const parseNote = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 5000) : null);

app.post('/api/users/:id/notes', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const content = parseNote(req.body?.content);
  if (!content) return res.status(400).json({ error: 'La note est vide.' });
  const patient = await findPatient(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });

  const note = await prisma.patientNote.create({ data: { patientId: patient.id, content }, select: noteSelect });
  return res.status(201).json(note);
});

app.put('/api/notes/:noteId', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const content = parseNote(req.body?.content);
  if (!content) return res.status(400).json({ error: 'La note est vide.' });
  // Les notes d'une archive sont en lecture seule
  const exists = await prisma.patientNote.findFirst({ where: { id: param(req, 'noteId'), patient: { status: 'ACTIVE' } }, select: { id: true } });
  if (!exists) return res.status(404).json({ error: 'Note introuvable.' });

  const note = await prisma.patientNote.update({ where: { id: exists.id }, data: { content }, select: noteSelect });
  return res.json(note);
});

app.delete('/api/notes/:noteId', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const result = await prisma.patientNote.deleteMany({ where: { id: param(req, 'noteId'), patient: { status: 'ACTIVE' } } });
  if (result.count === 0) return res.status(404).json({ error: 'Note introuvable.' });
  return res.status(204).end();
});

// ---------------------------------------------------------------------------
// Notifications (diététicienne)
// ---------------------------------------------------------------------------
const notificationsFor = (userId: string): Prisma.NotificationWhereInput => ({
  OR: [{ userId }, { userId: null }],
});

app.get('/api/notifications', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const unreadOnly = req.query.unread === 'true';
  const notifications = await prisma.notification.findMany({
    where: { ...notificationsFor(currentUser(req).id), ...(unreadOnly ? { read: false } : {}) },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return res.json(notifications);
});

app.patch('/api/notifications/:id/read', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const result = await prisma.notification.updateMany({
    where: { id: param(req, 'id'), ...notificationsFor(currentUser(req).id) },
    data: { read: true },
  });
  if (result.count === 0) return res.status(404).json({ error: 'Notification introuvable.' });
  return res.status(204).end();
});

app.post('/api/notifications/read-all', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const result = await prisma.notification.updateMany({
    where: { ...notificationsFor(currentUser(req).id), read: false },
    data: { read: true },
  });
  return res.json({ updated: result.count });
});

// ---------------------------------------------------------------------------
// Recettes : créées par Clara (partagées dans les discussions) ou par le patient (pour lui seul)
// ---------------------------------------------------------------------------
const recipeInclude = {
  ingredients: { include: { food: true }, orderBy: { weightInGrams: 'desc' } },
} satisfies Prisma.RecipeInclude;

// Clara : ses recettes ; patient : les siennes + celles que Clara lui a envoyées
app.get('/api/recipes', requireAuth(), async (req, res) => {
  const me = currentUser(req);
  const recipes = await prisma.recipe.findMany({
    where:
      me.role === 'DIETITIAN'
        ? { creatorId: me.id }
        : { OR: [{ creatorId: me.id }, { shares: { some: { patientId: me.id } } }] },
    include: recipeInclude,
    orderBy: { name: 'asc' },
  });
  return res.json(recipes);
});

app.post('/api/recipes', requireAuth(), async (req, res) => {
  const { name, instructions, ingredients } = req.body ?? {};

  if (typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Le nom de la recette est requis.' });
  }
  const servings = req.body?.servings === undefined ? 1 : toNumber(req.body.servings);
  if (!(Number.isInteger(servings) && servings >= 1 && servings <= 50)) {
    return res.status(400).json({ error: 'Le nombre de portions doit être un entier entre 1 et 50.' });
  }
  const category = req.body?.category ?? 'MEAL';
  if (!isOneOf(RECIPE_CATEGORIES, category)) {
    return res.status(400).json({ error: 'Catégorie invalide (petit-déjeuner, collation ou repas).' });
  }
  const tags = req.body?.tags === undefined ? [] : parseRecipeTags(req.body.tags);
  if (!tags) return res.status(400).json({ error: 'Étiquettes invalides.' });
  if (!Array.isArray(ingredients) || ingredients.length === 0) {
    return res.status(400).json({ error: 'Ajoutez au moins un ingrédient.' });
  }

  const parsed = ingredients.map((i: any) => ({
    foodId: String(i?.foodId ?? ''),
    weightInGrams: toNumber(i?.weightInGrams ?? i?.grams),
  }));
  if (parsed.some((i) => !i.foodId || !(i.weightInGrams > 0))) {
    return res.status(400).json({ error: 'Chaque ingrédient doit avoir un aliment et une quantité > 0 g.' });
  }

  // Photo facultative (data URL, mêmes contrôles que la photo de profil)
  const photo = req.body?.photo ? parseImage(req.body.photo) : null;
  if (req.body?.photo && !photo) return res.status(400).json({ error: 'Photo invalide (JPEG, PNG ou WebP, 500 Ko max).' });

  const foundCount = await prisma.food.count({ where: { id: { in: parsed.map((i) => i.foodId) }, ...visibleFoodWhere(currentUser(req)) } });
  if (foundCount !== new Set(parsed.map((i) => i.foodId)).size) {
    return res.status(400).json({ error: 'Un des ingrédients est introuvable.' });
  }

  const newRecipe = await prisma.recipe.create({
    data: {
      name: name.trim(),
      instructions: typeof instructions === 'string' && instructions.trim() ? instructions.trim() : null,
      servings,
      category,
      tags,
      ...(photo ? { photo: photo.bytes, photoMime: photo.mime, photoUpdatedAt: new Date() } : {}),
      creatorId: currentUser(req).id,
      ingredients: { create: parsed },
    },
    include: recipeInclude,
  });

  return res.status(201).json(newRecipe);
});

// Recette visible par l'utilisateur : la sienne, ou une recette reçue de Clara (patient)
const visibleRecipe = (me: PublicUser, id: string): Prisma.RecipeWhereInput =>
  me.role === 'DIETITIAN' ? { id, creatorId: me.id } : { id, OR: [{ creatorId: me.id }, { shares: { some: { patientId: me.id } } }] };

app.get('/api/recipes/:id', requireAuth(), async (req, res) => {
  const recipe = await prisma.recipe.findFirst({ where: visibleRecipe(currentUser(req), param(req, 'id')), include: recipeInclude });
  if (!recipe) return res.status(404).json({ error: 'Recette introuvable.' });
  return res.json(recipe);
});

// PDF de la recette (titre, ingrédients et grammages, étapes) : mêmes droits que la lecture de la recette
app.get('/api/recipes/:id/pdf', requireAuth(), async (req, res) => {
  const recipe = await prisma.recipe.findFirst({ where: visibleRecipe(currentUser(req), param(req, 'id')), include: recipeInclude });
  if (!recipe) return res.status(404).json({ error: 'Recette introuvable.' });
  const pdf = await renderRecipePdf({
    name: recipe.name,
    servings: recipe.servings,
    instructions: recipe.instructions,
    ingredients: recipe.ingredients.map((i) => ({ name: i.food.name, grams: i.weightInGrams })),
  });
  return sendPdf(res, pdf, recipeFileName(recipe.name));
});

app.get('/api/recipes/:id/photo', requireAuth(), async (req, res) => {
  const recipe = await prisma.recipe.findFirst({
    where: visibleRecipe(currentUser(req), param(req, 'id')),
    select: { photo: true, photoMime: true },
  });
  if (!recipe?.photo || !recipe.photoMime) return res.status(404).json({ error: 'Pas de photo.' });
  res.setHeader('Content-Type', recipe.photoMime);
  res.setHeader('Cache-Control', 'private, max-age=86400');
  return res.send(Buffer.from(recipe.photo));
});

// Photo d'une recette (par son auteur) : { photo: data URL | null }
app.put('/api/recipes/:id/photo', requireAuth(), async (req, res) => {
  const photo = req.body?.photo === null ? null : parseImage(req.body?.photo);
  if (req.body?.photo !== null && !photo) return res.status(400).json({ error: 'Photo invalide (JPEG, PNG ou WebP, 500 Ko max).' });
  const result = await prisma.recipe.updateMany({
    where: { id: param(req, 'id'), creatorId: currentUser(req).id },
    data: photo
      ? { photo: photo.bytes, photoMime: photo.mime, photoUpdatedAt: new Date(), photoCredit: Prisma.DbNull }
      : { photo: null, photoMime: null, photoUpdatedAt: null, photoCredit: Prisma.DbNull },
  });
  if (result.count === 0) return res.status(404).json({ error: 'Recette introuvable.' });
  return res.json(await prisma.recipe.findUnique({ where: { id: param(req, 'id') }, include: recipeInclude }));
});

// « Apprendre la recette » (patient) : une recette que Clara lui a envoyée dans les Discussions
// rejoint ses recettes (RecipeShare), indépendamment des messages ensuite. Idempotent.
app.post('/api/recipes/:id/learn', requireAuth(), requireRole('PATIENT'), async (req, res) => {
  const me = currentUser(req);
  const recipeId = param(req, 'id');
  const sent = await prisma.message.findFirst({
    where: { recipeId, receiverId: me.id, sender: { role: 'DIETITIAN' } },
    select: { id: true },
  });
  if (!sent) return res.status(404).json({ error: 'Recette introuvable.' });
  await prisma.recipeShare.upsert({
    where: { recipeId_patientId: { recipeId, patientId: me.id } },
    create: { recipeId, patientId: me.id },
    update: {},
  });
  return res.json(await prisma.recipe.findUnique({ where: { id: recipeId }, include: recipeInclude }));
});

// Catégorie et/ou étiquettes (par son auteur seulement) : { category?, tags? }
app.patch('/api/recipes/:id', requireAuth(), async (req, res) => {
  const data: Prisma.RecipeUpdateManyMutationInput = {};
  if (req.body?.category !== undefined) {
    if (!isOneOf(RECIPE_CATEGORIES, req.body.category)) {
      return res.status(400).json({ error: 'Catégorie invalide (petit-déjeuner, collation ou repas).' });
    }
    data.category = req.body.category;
  }
  if (req.body?.tags !== undefined) {
    const tags = parseRecipeTags(req.body.tags);
    if (!tags) return res.status(400).json({ error: 'Étiquettes invalides.' });
    data.tags = tags;
  }
  if (Object.keys(data).length === 0) return res.status(400).json({ error: 'Rien à modifier.' });
  const result = await prisma.recipe.updateMany({ where: { id: param(req, 'id'), creatorId: currentUser(req).id }, data });
  if (result.count === 0) return res.status(404).json({ error: 'Recette introuvable.' });
  const recipe = await prisma.recipe.findUnique({ where: { id: param(req, 'id') }, include: recipeInclude });
  return res.json(recipe);
});

// Suppression (par son auteur) : les messages qui la partageaient restent, sans carte recette,
// et les recettes déjà consommées gardent leur nom dans le journal (recipeId → NULL)
app.delete('/api/recipes/:id', requireAuth(), async (req, res) => {
  const result = await prisma.recipe.deleteMany({ where: { id: param(req, 'id'), creatorId: currentUser(req).id } });
  if (result.count === 0) return res.status(404).json({ error: 'Recette introuvable.' });
  return res.status(204).end();
});

// Le patient ajoute une recette partagée à son journal : chaque ingrédient devient une ligne,
// au prorata des portions mangées. { date, mealType?, portions? }
app.post('/api/recipes/:id/log', requireAuth(), async (req, res) => {
  const me = currentUser(req);
  const day = parseDay(req.body?.date);
  if (!day) return res.status(400).json({ error: 'Date invalide (format AAAA-MM-JJ).' });
  const mealType = req.body?.mealType;
  if (mealType !== undefined && !isOneOf(MEAL_TYPES, mealType)) {
    return res.status(400).json({ error: 'Type de repas invalide.' });
  }
  const portions = req.body?.portions === undefined ? 1 : toNumber(req.body.portions);
  if (!(portions > 0 && portions <= 20)) return res.status(400).json({ error: 'Nombre de portions invalide.' });

  // Accessible si la recette a été partagée à ce patient (ou s'il en est l'auteur)
  const recipe = await prisma.recipe.findFirst({
    where: visibleRecipe(me, param(req, 'id')),
    include: { ingredients: true },
  });
  if (!recipe) return res.status(404).json({ error: 'Recette introuvable.' });

  const items = await logRecipe(me.id, recipe, day, portions, mealType ?? 'LUNCH');
  emitLogUpdated(me);
  return res.status(201).json(items);
});

// Recette consommée : un LoggedRecipe + une ligne par ingrédient, au prorata des portions mangées
async function logRecipe(
  userId: string,
  recipe: { id: string; name: string; servings: number; ingredients: { foodId: string; weightInGrams: number }[] },
  day: Date,
  portions: number,
  mealType: (typeof MEAL_TYPES)[number]
) {
  const log = await prisma.dailyLog.upsert({
    where: { userId_date: { userId, date: day } },
    create: { userId, date: day },
    update: {},
  });
  const factor = portions / recipe.servings;
  const logged = await prisma.loggedRecipe.create({
    data: {
      dailyLogId: log.id,
      recipeId: recipe.id,
      name: recipe.name,
      portions,
      mealType,
      items: {
        create: recipe.ingredients.map((ing) => ({
          dailyLogId: log.id,
          foodId: ing.foodId,
          weightInGrams: Math.round(ing.weightInGrams * factor * 10) / 10,
          mealType,
        })),
      },
    },
    include: { items: { include: mealItemInclude } },
  });
  return logged.items;
}

// ---------------------------------------------------------------------------
// Liste de courses : une ligne par aliment, quantités agrégées
// ---------------------------------------------------------------------------
const shoppingInclude = { food: { select: { id: true, name: true, brand: true, aisle: true } } } satisfies Prisma.ShoppingItemInclude;

// Contribution d'un repas (ou d'une recette) à une ligne de la liste : vue « Trier par repas »
interface ShoppingSource {
  key: string;
  label: string;
  order: string; // tri des repas : date du planning, sinon après
  grams: number;
}
type SourceRef = Omit<ShoppingSource, 'grams'>;
const OTHER_SOURCE: SourceRef = { key: 'other', label: 'Autres ajouts', order: 'z' };
const round1g = (n: number) => Math.round(n * 10) / 10;

function readSources(raw: Prisma.JsonValue, grams: number): ShoppingSource[] {
  const list = Array.isArray(raw)
    ? raw.flatMap((x) => {
        const o = x as Record<string, unknown> | null;
        return o && typeof o.key === 'string' && typeof o.grams === 'number'
          ? [{ key: o.key, label: String(o.label ?? o.key), order: String(o.order ?? 'z'), grams: o.grams }]
          : [];
      })
    : [];
  // Quantité sans origine connue (ancienne ligne) : « Autres ajouts »
  const rest = round1g(grams - list.reduce((sum, x) => sum + x.grams, 0));
  if (rest > 0.05) {
    const other = list.find((x) => x.key === OTHER_SOURCE.key);
    if (other) other.grams = round1g(other.grams + rest);
    else list.push({ ...OTHER_SOURCE, grams: rest });
  }
  return list;
}

// Ajoute des quantités à la liste (une ligne par aliment ; une ligne déjà cochée repasse « à acheter »).
// `source` : repas du planning ou recette d'où vient la quantité (vue « Trier par repas »).
async function addToShopping(userId: string, entries: { foodId: string; grams: number; source?: SourceRef }[]) {
  const byFood = new Map<string, Map<string, ShoppingSource>>();
  for (const e of entries) {
    const src = e.source ?? OTHER_SOURCE;
    const sources = byFood.get(e.foodId) ?? new Map<string, ShoppingSource>();
    const current = sources.get(src.key);
    sources.set(src.key, { ...src, grams: round1g((current?.grams ?? 0) + e.grams) });
    byFood.set(e.foodId, sources);
  }
  await prisma.$transaction(async (tx) => {
    const existing = await tx.shoppingItem.findMany({ where: { userId, foodId: { in: [...byFood.keys()] } } });
    const byId = new Map(existing.map((i) => [i.foodId, i]));
    for (const [foodId, added] of byFood) {
      const item = byId.get(foodId);
      const sources = item ? readSources(item.sources, item.grams) : [];
      for (const a of added.values()) {
        const same = sources.find((x) => x.key === a.key);
        if (same) same.grams = round1g(same.grams + a.grams);
        else sources.push(a);
      }
      const grams = round1g(sources.reduce((sum, x) => sum + x.grams, 0));
      const data = { grams, sources: sources as unknown as Prisma.InputJsonValue };
      if (item) await tx.shoppingItem.update({ where: { id: item.id }, data: { ...data, checked: false } });
      else await tx.shoppingItem.create({ data: { userId, foodId, ...data } });
    }
  });
}

const shoppingList = (userId: string) =>
  prisma.shoppingItem.findMany({ where: { userId }, include: shoppingInclude, orderBy: [{ checked: 'asc' }, { createdAt: 'asc' }] });

app.get('/api/shopping', requireAuth(), async (req, res) => {
  return res.json(await shoppingList(currentUser(req).id));
});

// Ingrédients d'une recette visible, au prorata des portions : { portions? } (défaut : la recette entière)
app.post('/api/shopping/recipes/:id', requireAuth(), async (req, res) => {
  const me = currentUser(req);
  const recipe = await prisma.recipe.findFirst({ where: visibleRecipe(me, param(req, 'id')), include: { ingredients: true } });
  if (!recipe) return res.status(404).json({ error: 'Recette introuvable.' });
  const portions = req.body?.portions === undefined ? recipe.servings : toNumber(req.body.portions);
  if (!(portions > 0 && portions <= 50)) return res.status(400).json({ error: 'Nombre de portions invalide.' });

  const factor = portions / recipe.servings;
  const source = { key: `recipe:${recipe.id}`, label: recipe.name, order: 'y' };
  await addToShopping(me.id, recipe.ingredients.map((i) => ({ foodId: i.foodId, grams: Math.round(i.weightInGrams * factor * 10) / 10, source })));
  return res.status(201).json(await shoppingList(me.id));
});

// Ajout libre (éditeur de recette avant enregistrement) : { items: [{ foodId, grams }] }
app.post('/api/shopping', requireAuth(), async (req, res) => {
  const items: unknown = req.body?.items;
  if (!Array.isArray(items) || items.length === 0 || items.length > 100) return res.status(400).json({ error: 'Articles invalides.' });
  const parsed = items.map((i: any) => ({ foodId: String(i?.foodId ?? ''), grams: toNumber(i?.grams) }));
  if (parsed.some((i) => !i.foodId || !(i.grams > 0 && i.grams <= 50000))) return res.status(400).json({ error: 'Chaque article doit avoir un aliment et une quantité > 0 g.' });
  const found = await prisma.food.count({ where: { id: { in: parsed.map((i) => i.foodId) }, ...visibleFoodWhere(currentUser(req)) } });
  if (found !== new Set(parsed.map((i) => i.foodId)).size) return res.status(400).json({ error: 'Un des aliments est introuvable.' });

  await addToShopping(currentUser(req).id, parsed);
  return res.status(201).json(await shoppingList(currentUser(req).id));
});

app.patch('/api/shopping/:itemId', requireAuth(), async (req, res) => {
  if (typeof req.body?.checked !== 'boolean') return res.status(400).json({ error: 'Champ « checked » attendu.' });
  const result = await prisma.shoppingItem.updateMany({ where: { id: param(req, 'itemId'), userId: currentUser(req).id }, data: { checked: req.body.checked } });
  if (result.count === 0) return res.status(404).json({ error: 'Article introuvable.' });
  return res.json(await shoppingList(currentUser(req).id));
});

// Vue « Trier par repas » : quantité d'un aliment pour un repas { key, grams } (0 = retirée de ce repas).
// Ne touche qu'à la liste de courses, jamais au planning.
app.patch('/api/shopping/:itemId/sources', requireAuth(), async (req, res) => {
  const key = typeof req.body?.key === 'string' ? req.body.key : '';
  const grams = toNumber(req.body?.grams);
  if (!key || !(grams >= 0 && grams <= 50000)) return res.status(400).json({ error: 'Quantité invalide.' });
  const me = currentUser(req);
  const item = await prisma.shoppingItem.findFirst({ where: { id: param(req, 'itemId'), userId: me.id } });
  if (!item) return res.status(404).json({ error: 'Article introuvable.' });
  const sources = readSources(item.sources, item.grams);
  const source = sources.find((x) => x.key === key);
  if (!source) return res.status(404).json({ error: 'Repas introuvable pour cet article.' });
  source.grams = round1g(grams);
  const kept = sources.filter((x) => x.grams > 0);
  const total = round1g(kept.reduce((sum, x) => sum + x.grams, 0));
  if (total <= 0) await prisma.shoppingItem.delete({ where: { id: item.id } });
  else await prisma.shoppingItem.update({ where: { id: item.id }, data: { grams: total, sources: kept as unknown as Prisma.InputJsonValue } });
  return res.json(await shoppingList(me.id));
});

app.delete('/api/shopping/:itemId', requireAuth(), async (req, res) => {
  const result = await prisma.shoppingItem.deleteMany({ where: { id: param(req, 'itemId'), userId: currentUser(req).id } });
  if (result.count === 0) return res.status(404).json({ error: 'Article introuvable.' });
  return res.status(204).end();
});

// Vider la liste (?checked=true : seulement les articles cochés)
app.delete('/api/shopping', requireAuth(), async (req, res) => {
  const onlyChecked = req.query.checked === 'true';
  await prisma.shoppingItem.deleteMany({ where: { userId: currentUser(req).id, ...(onlyChecked ? { checked: true } : {}) } });
  return res.json(await shoppingList(currentUser(req).id));
});

// ---------------------------------------------------------------------------
// Planning alimentaire : menus de la semaine (recettes visibles ou aliments), liste de courses globale
// ---------------------------------------------------------------------------
const plannedInclude = { recipe: { include: recipeInclude }, food: true } satisfies Prisma.PlannedMealInclude;
const DAY_MS = 24 * 3600 * 1000;

// Semaine de 7 jours à partir de `from` (AAAA-MM-JJ, en général un lundi)
function weekRange(from: unknown) {
  const start = parseDay(from);
  return start && { gte: start, lte: new Date(start.getTime() + 6 * DAY_MS) };
}

app.get('/api/planning', requireAuth(), async (req, res) => {
  const range = weekRange(req.query.from);
  if (!range) return res.status(400).json({ error: 'Semaine invalide (from=AAAA-MM-JJ).' });
  return res.json(
    await prisma.plannedMeal.findMany({
      where: { userId: currentUser(req).id, date: range },
      include: plannedInclude,
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
    })
  );
});

// { date, mealType, recipeId, portions? } ou { date, mealType, foodId, grams }
app.post('/api/planning', requireAuth(), async (req, res) => {
  const me = currentUser(req);
  const day = parseDay(req.body?.date);
  if (!day) return res.status(400).json({ error: 'Date invalide (format AAAA-MM-JJ).' });
  const mealType = req.body?.mealType;
  if (!isOneOf(MEAL_TYPES, mealType)) return res.status(400).json({ error: 'Type de repas invalide.' });

  let data: Prisma.PlannedMealUncheckedCreateInput;
  if (req.body?.recipeId) {
    const recipe = await prisma.recipe.findFirst({ where: visibleRecipe(me, String(req.body.recipeId)), select: { id: true, name: true } });
    if (!recipe) return res.status(404).json({ error: 'Recette introuvable.' });
    const portions = req.body?.portions === undefined ? 1 : toNumber(req.body.portions);
    if (!(portions > 0 && portions <= 20)) return res.status(400).json({ error: 'Nombre de portions invalide.' });
    data = { userId: me.id, date: day, mealType, name: recipe.name, recipeId: recipe.id, portions };
  } else {
    const food = await findVisibleFood(me, req.body?.foodId);
    if (!food) return res.status(404).json({ error: 'Aliment introuvable.' });
    const grams = toNumber(req.body?.grams);
    if (!(grams > 0 && grams <= 5000)) return res.status(400).json({ error: 'Quantité invalide.' });
    data = { userId: me.id, date: day, mealType, name: food.name, foodId: food.id, grams };
  }
  if ((await prisma.plannedMeal.count({ where: { userId: me.id, date: day } })) >= 30) {
    return res.status(400).json({ error: '30 éléments maximum par jour.' });
  }
  return res.status(201).json(await prisma.plannedMeal.create({ data, include: plannedInclude }));
});

app.delete('/api/planning/:id', requireAuth(), async (req, res) => {
  const result = await prisma.plannedMeal.deleteMany({ where: { id: param(req, 'id'), userId: currentUser(req).id } });
  if (result.count === 0) return res.status(404).json({ error: 'Élément introuvable.' });
  return res.status(204).end();
});

// Ajoute un élément prévu au journal de son jour (recette → encart, aliment → ligne) et le marque fait
// { date? } : jour du journal (défaut : le jour prévu). Repas glissé sur « Journal d'aujourd'hui » : date = aujourd'hui,
// et le planning n'est marqué « mangé » que si c'est son propre jour (un repas prévu un autre jour reste à faire).
app.post('/api/planning/:id/log', requireAuth(), async (req, res) => {
  const me = currentUser(req);
  const planned = await prisma.plannedMeal.findFirst({
    where: { id: param(req, 'id'), userId: me.id },
    include: { recipe: { include: { ingredients: true } } },
  });
  if (!planned) return res.status(404).json({ error: 'Élément introuvable.' });
  const target = req.body?.date === undefined ? planned.date : parseDay(req.body.date);
  if (!target) return res.status(400).json({ error: 'Date invalide (format AAAA-MM-JJ).' });
  const sameDay = target.getTime() === planned.date.getTime();
  if (planned.loggedAt && sameDay) return res.status(409).json({ error: 'Déjà ajouté au journal.' });

  if (planned.recipe) {
    await logRecipe(me.id, planned.recipe, target, planned.portions ?? 1, planned.mealType);
  } else if (planned.foodId && planned.grams) {
    const log = await prisma.dailyLog.upsert({
      where: { userId_date: { userId: me.id, date: target } },
      create: { userId: me.id, date: target },
      update: {},
    });
    await prisma.mealItem.create({ data: { dailyLogId: log.id, foodId: planned.foodId, weightInGrams: planned.grams, mealType: planned.mealType } });
  } else {
    return res.status(409).json({ error: 'La recette prévue a été supprimée.' });
  }
  const updated = sameDay
    ? await prisma.plannedMeal.update({ where: { id: planned.id }, data: { loggedAt: new Date() }, include: plannedInclude })
    : await prisma.plannedMeal.findUniqueOrThrow({ where: { id: planned.id }, include: plannedInclude });
  emitLogUpdated(me);
  return res.json(updated);
});

// Recopie la semaine précédente (from - 7 jours) dans la semaine `from`, sans l'état « ajouté au journal »
app.post('/api/planning/copy-previous', requireAuth(), async (req, res) => {
  const me = currentUser(req);
  const range = weekRange(req.body?.from);
  if (!range) return res.status(400).json({ error: 'Semaine invalide.' });
  const previous = await prisma.plannedMeal.findMany({
    where: { userId: me.id, date: { gte: new Date(range.gte.getTime() - 7 * DAY_MS), lte: new Date(range.lte.getTime() - 7 * DAY_MS) } },
  });
  if (previous.length === 0) return res.status(400).json({ error: 'La semaine précédente est vide.' });
  await prisma.plannedMeal.createMany({
    data: previous.map(({ id: _id, createdAt: _c, loggedAt: _l, date, ...rest }) => ({ ...rest, date: new Date(date.getTime() + 7 * DAY_MS) })),
  });
  return res.status(201).json(await prisma.plannedMeal.findMany({ where: { userId: me.id, date: range }, include: plannedInclude, orderBy: [{ date: 'asc' }, { createdAt: 'asc' }] }));
});

// Liste de courses globale : tous les ingrédients de la semaine (recettes au prorata des portions + aliments)
app.post('/api/planning/shopping', requireAuth(), async (req, res) => {
  const me = currentUser(req);
  const range = weekRange(req.body?.from);
  if (!range) return res.status(400).json({ error: 'Semaine invalide.' });
  const planned = await prisma.plannedMeal.findMany({
    where: { userId: me.id, date: range },
    include: { recipe: { include: { ingredients: true } } },
  });
  // Chaque quantité garde son repas (jour + repas) pour la vue « Trier par repas »
  const entries = planned.flatMap((p) => {
    const dayKey = p.date.toISOString().slice(0, 10);
    const source = {
      key: `plan:${dayKey}:${p.mealType}`,
      label: `${p.date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })} · ${MEAL_TYPE_LABELS[p.mealType]}`,
      order: `${dayKey}:${MEAL_ORDER[p.mealType]}`,
    };
    return p.recipe
      ? p.recipe.ingredients.map((i) => ({ foodId: i.foodId, grams: Math.round(i.weightInGrams * ((p.portions ?? 1) / p.recipe!.servings) * 10) / 10, source }))
      : p.foodId && p.grams
        ? [{ foodId: p.foodId, grams: p.grams, source }]
        : [];
  });
  if (entries.length === 0) return res.status(400).json({ error: 'Rien à ajouter : le planning de la semaine est vide.' });
  await addToShopping(me.id, entries);
  return res.status(201).json({ added: new Set(entries.map((e) => e.foodId)).size });
});

// ---------------------------------------------------------------------------
// Discussions privées patient ↔ Clara
// ---------------------------------------------------------------------------
const personSelect = { id: true, firstName: true, lastName: true, role: true, avatarUpdatedAt: true } satisfies Prisma.UserSelect;
const messageInclude = {
  sender: { select: personSelect },
  recipe: { include: recipeInclude },
  rationPlan: { select: { id: true, createdAt: true } },
} satisfies Prisma.MessageInclude;

// Clara est l'unique diététicienne : c'est l'interlocutrice implicite de tous les patients
const getDietitian = () => prisma.user.findFirst({ where: { role: 'DIETITIAN' }, select: personSelect });

// Interlocuteur d'une discussion : pour un patient, toujours Clara ; pour Clara, un patient validé.
// Un patient archivé n'a plus accès aux Discussions ni aux rendez-vous.
async function resolveCorrespondent(me: PublicUser, otherId: unknown) {
  if (me.role === 'PATIENT') return me.status === 'ACTIVE' ? getDietitian() : null;
  if (typeof otherId !== 'string') return null;
  return prisma.user.findFirst({ where: { id: otherId, role: 'PATIENT', status: 'ACTIVE' }, select: personSelect });
}

const between = (a: string, b: string): Prisma.MessageWhereInput => ({
  OR: [
    { senderId: a, receiverId: b },
    { senderId: b, receiverId: a },
  ],
});

// Liste des discussions : dernier message + nombre de messages non lus.
// Clara voit tous ses patients validés (même sans message) ; un patient ne voit que Clara.
app.get('/api/messages/conversations', requireAuth(), async (req, res) => {
  const me = currentUser(req);
  const others =
    me.role === 'DIETITIAN'
      ? await prisma.user.findMany({ where: { role: 'PATIENT', status: 'ACTIVE' }, select: personSelect })
      : [await resolveCorrespondent(me, null)].filter((u) => u !== null);

  const unread = await prisma.message.groupBy({
    by: ['senderId'],
    where: { receiverId: me.id, readAt: null },
    _count: { _all: true },
  });
  const unreadBy = new Map(unread.map((u) => [u.senderId, u._count._all]));

  const conversations = await Promise.all(
    others.map(async (user) => ({
      user,
      lastMessage: await prisma.message.findFirst({
        where: between(me.id, user.id),
        orderBy: { createdAt: 'desc' },
        include: { recipe: { select: { name: true } } },
      }),
      unread: unreadBy.get(user.id) ?? 0,
    }))
  );
  // Discussions récentes d'abord, puis ordre alphabétique
  conversations.sort(
    (a, b) =>
      (b.lastMessage?.createdAt.getTime() ?? 0) - (a.lastMessage?.createdAt.getTime() ?? 0) ||
      a.user.lastName.localeCompare(b.user.lastName, 'fr') ||
      a.user.firstName.localeCompare(b.user.firstName, 'fr')
  );
  return res.json(conversations);
});

// Nombre total de messages non lus (badge du header)
app.get('/api/messages/unread', requireAuth(), async (req, res) => {
  const me = currentUser(req);
  if (me.status !== 'ACTIVE') return res.json({ count: 0 });
  // Les messages d'un patient archivé ne comptent plus
  const count = await prisma.message.count({ where: { receiverId: me.id, readAt: null, sender: { status: { not: 'ARCHIVED' } } } });
  return res.json({ count });
});

// Fil d'une discussion (?with=<patientId> pour Clara ; ignoré pour un patient)
app.get('/api/messages', requireAuth(), async (req, res) => {
  const me = currentUser(req);
  const other = await resolveCorrespondent(me, req.query.with);
  if (!other) return res.status(404).json({ error: 'Interlocuteur introuvable.' });

  // Les 200 derniers messages, renvoyés dans l'ordre chronologique
  const messages = await prisma.message.findMany({
    where: between(me.id, other.id),
    include: messageInclude,
    orderBy: { createdAt: 'desc' },
    take: 200,
  });
  return res.json({ with: other, messages: messages.reverse() });
});

// { content, to?, recipeId? } — recipeId : partage d'une recette de Clara (le texte devient facultatif)
app.post('/api/messages', requireAuth(), async (req, res) => {
  const me = currentUser(req);
  const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';

  let recipeId: string | null = null;
  if (req.body?.recipeId !== undefined && req.body.recipeId !== null) {
    if (me.role !== 'DIETITIAN') return res.status(403).json({ error: 'Seule la diététicienne partage des recettes.' });
    const recipe = await prisma.recipe.findFirst({ where: { id: String(req.body.recipeId), creatorId: me.id }, select: { id: true } });
    if (!recipe) return res.status(404).json({ error: 'Recette introuvable.' });
    recipeId = recipe.id;
  }
  if ((!content && !recipeId) || content.length > 2000) {
    return res.status(400).json({ error: 'Message vide ou trop long (2 000 caractères max).' });
  }
  const other = await resolveCorrespondent(me, req.body?.to);
  if (!other) return res.status(404).json({ error: 'Destinataire introuvable.' });

  const message = await prisma.message.create({
    data: { senderId: me.id, receiverId: other.id, content, recipeId },
    include: messageInclude,
  });
  // La recette n'entre dans les recettes du patient que s'il l'« apprend » (POST /api/recipes/:id/learn)
  // Aussi vers l'expéditeur : ses autres onglets restent à jour
  io.to(userRoom(other.id)).to(userRoom(me.id)).emit('new_message', message);
  return res.status(201).json(message);
});

// Marque comme lus les messages reçus de l'interlocuteur
app.post('/api/messages/read', requireAuth(), async (req, res) => {
  const me = currentUser(req);
  const other = await resolveCorrespondent(me, req.body?.with);
  if (!other) return res.status(404).json({ error: 'Interlocuteur introuvable.' });

  const readAt = new Date();
  const result = await prisma.message.updateMany({
    where: { senderId: other.id, receiverId: me.id, readAt: null },
    data: { readAt },
  });
  if (result.count > 0) {
    // L'expéditeur voit « Lu », et les autres onglets du lecteur mettent leur badge à jour
    io.to(userRoom(other.id)).to(userRoom(me.id)).emit('messages_read', { readerId: me.id, senderId: other.id, readAt });
  }
  return res.json({ read: result.count });
});

// ---------------------------------------------------------------------------
// Avis des patients sur les recettes de Clara : pouce vert / rouge
// ---------------------------------------------------------------------------
const feedbackInclude = {
  dislikedFoods: { select: { id: true, name: true }, orderBy: { name: 'asc' } },
} satisfies Prisma.RecipeFeedbackInclude;

const feedbackForDietitianInclude = {
  ...feedbackInclude,
  patient: { select: personSelect },
  recipe: { select: { id: true, name: true, category: true, photoUpdatedAt: true } },
  replacementRecipe: { select: { id: true, name: true } },
} satisfies Prisma.RecipeFeedbackInclude;

// Seules les recettes de Clara apprises par le patient se notent (pas les siennes)
const ratableRecipe = (me: PublicUser, id: string): Prisma.RecipeWhereInput => ({
  id,
  creatorId: { not: me.id },
  shares: { some: { patientId: me.id } },
});

const notifyFeedbackChanged = (patientId: string) => io.to(DIETITIANS_ROOM).emit('recipe_feedback_updated', { patientId });

// Avis du patient sur une recette (null s'il n'a rien mis)
app.get('/api/recipes/:id/feedback', requireAuth(), requireRole('PATIENT'), async (req, res) => {
  const feedback = await prisma.recipeFeedback.findUnique({
    where: { recipeId_patientId: { recipeId: param(req, 'id'), patientId: currentUser(req).id } },
    include: feedbackInclude,
  });
  return res.json(feedback);
});

// { liked: boolean, foodIds?: string[], comment?: string } — pouce rouge : au moins un ingrédient de la recette.
// Tout nouvel avis rouge (ou modifié) réapparaît dans l'encart de Clara.
app.put('/api/recipes/:id/feedback', requireAuth(), requireRole('PATIENT'), async (req, res) => {
  const me = currentUser(req);
  const recipe = await prisma.recipe.findFirst({
    where: ratableRecipe(me, param(req, 'id')),
    select: { id: true, ingredients: { select: { foodId: true } } },
  });
  if (!recipe) return res.status(404).json({ error: 'Recette introuvable.' });

  const liked = req.body?.liked;
  if (typeof liked !== 'boolean') return res.status(400).json({ error: 'Avis invalide.' });

  let foodIds: string[] = [];
  let comment: string | null = null;
  if (!liked) {
    const ingredientIds = new Set(recipe.ingredients.map((i) => i.foodId));
    const raw: unknown = req.body?.foodIds;
    foodIds = Array.isArray(raw) ? [...new Set(raw.map(String))] : [];
    if (foodIds.length === 0) return res.status(400).json({ error: 'Indiquez au moins un aliment que vous n’aimez pas.' });
    if (foodIds.some((id) => !ingredientIds.has(id))) return res.status(400).json({ error: 'Cet aliment ne fait pas partie de la recette.' });
    if (typeof req.body?.comment === 'string' && req.body.comment.trim()) comment = req.body.comment.trim().slice(0, 500);
  }

  const data = { liked, comment, handledAt: null, replacementRecipeId: null };
  const feedback = await prisma.recipeFeedback.upsert({
    where: { recipeId_patientId: { recipeId: recipe.id, patientId: me.id } },
    create: { ...data, recipeId: recipe.id, patientId: me.id, dislikedFoods: { connect: foodIds.map((id) => ({ id })) } },
    update: { ...data, dislikedFoods: { set: foodIds.map((id) => ({ id })) } },
    include: feedbackInclude,
  });
  notifyFeedbackChanged(me.id);
  return res.json(feedback);
});

app.delete('/api/recipes/:id/feedback', requireAuth(), requireRole('PATIENT'), async (req, res) => {
  const me = currentUser(req);
  const result = await prisma.recipeFeedback.deleteMany({ where: { recipeId: param(req, 'id'), patientId: me.id } });
  if (result.count > 0) notifyFeedbackChanged(me.id);
  return res.status(204).end();
});

// Clara : avis des patients (actifs ou archivés) sur une de ses recettes
app.get('/api/recipes/:id/feedbacks', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const feedbacks = await prisma.recipeFeedback.findMany({
    where: { recipe: { id: param(req, 'id'), creatorId: currentUser(req).id }, patient: { status: { in: ['ACTIVE', 'ARCHIVED'] } } },
    include: { ...feedbackInclude, patient: { select: personSelect } },
    orderBy: { updatedAt: 'desc' },
  });
  return res.json(feedbacks);
});

// Encart de Clara : pouces rouges non traités des patients actifs (?patientId= pour un seul patient)
app.get('/api/recipe-feedback', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const patientId = typeof req.query.patientId === 'string' ? req.query.patientId : undefined;
  const feedbacks = await prisma.recipeFeedback.findMany({
    where: { liked: false, handledAt: null, patient: { status: 'ACTIVE', ...(patientId ? { id: patientId } : {}) } },
    include: feedbackForDietitianInclude,
    orderBy: { updatedAt: 'desc' },
  });
  return res.json(feedbacks);
});

const findOpenFeedback = (id: string) =>
  prisma.recipeFeedback.findFirst({
    where: { id, liked: false, patient: { status: 'ACTIVE' } },
    include: { ...feedbackInclude, recipe: { select: { id: true, name: true, category: true } } },
  });

// Premier mot significatif d'un aliment (« Tomate, crue » → « tomate ») : repère les ingrédients proches
const foodKey = (name: string) => searchTokens(name).find((t) => t.length >= 3) ?? null;

// Recettes de Clara proposables en remplacement, les plus adaptées d'abord :
// sans aliment non aimé, même catégorie, pas encore envoyées au patient.
// Point d'entrée prévu pour une future suggestion automatique (RAG).
app.get('/api/recipe-feedback/:id/suggestions', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const me = currentUser(req);
  const feedback = await findOpenFeedback(param(req, 'id'));
  if (!feedback) return res.status(404).json({ error: 'Avis introuvable.' });

  const [recipes, shared, otherDislikes] = await Promise.all([
    prisma.recipe.findMany({ where: { creatorId: me.id, id: { not: feedback.recipeId } }, include: recipeInclude }),
    prisma.message.findMany({ where: { receiverId: feedback.patientId, senderId: me.id, recipeId: { not: null } }, select: { recipeId: true } }),
    prisma.recipeFeedback.findMany({ where: { patientId: feedback.patientId, liked: false }, select: { recipeId: true } }),
  ]);
  const sentIds = new Set(shared.map((m) => m.recipeId));
  const dislikedRecipeIds = new Set(otherDislikes.map((f) => f.recipeId));
  const dislikedIds = new Set(feedback.dislikedFoods.map((f) => f.id));
  const dislikedKeys = new Set(feedback.dislikedFoods.map((f) => foodKey(f.name)).filter((k) => k !== null));

  const suggestions = recipes
    .filter((r) => !dislikedRecipeIds.has(r.id))
    .map((recipe) => {
      const conflicts = recipe.ingredients.flatMap((i) => {
        if (dislikedIds.has(i.foodId)) return [{ name: i.food.name, exact: true }];
        const key = foodKey(i.food.name);
        return key && dislikedKeys.has(key) ? [{ name: i.food.name, exact: false }] : [];
      });
      return { recipe, conflicts, sameCategory: recipe.category === feedback.recipe.category, alreadySent: sentIds.has(recipe.id) };
    })
    .sort(
      (a, b) =>
        Number(a.conflicts.some((c) => c.exact)) - Number(b.conflicts.some((c) => c.exact)) ||
        a.conflicts.length - b.conflicts.length ||
        Number(b.sameCategory) - Number(a.sameCategory) ||
        Number(a.alreadySent) - Number(b.alreadySent) ||
        a.recipe.name.localeCompare(b.recipe.name, 'fr')
    );
  return res.json(suggestions);
});

// Clara envoie une autre recette au patient (message dans la Discussion) : { recipeId, content? }
app.post('/api/recipe-feedback/:id/replace', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const me = currentUser(req);
  const feedback = await findOpenFeedback(param(req, 'id'));
  if (!feedback) return res.status(404).json({ error: 'Avis introuvable.' });
  const replacement = await prisma.recipe.findFirst({
    where: { id: String(req.body?.recipeId ?? ''), creatorId: me.id, NOT: { id: feedback.recipeId } },
    select: { id: true, name: true },
  });
  if (!replacement) return res.status(404).json({ error: 'Recette introuvable.' });
  const patient = await resolveCorrespondent(me, feedback.patientId);
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });

  const typed = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
  if (typed.length > 2000) return res.status(400).json({ error: 'Message trop long (2 000 caractères max).' });
  const content = typed || `Vous n’avez pas aimé « ${feedback.recipe.name} » : je vous propose « ${replacement.name} » à la place.`;

  const [message] = await prisma.$transaction([
    prisma.message.create({ data: { senderId: me.id, receiverId: patient.id, content, recipeId: replacement.id }, include: messageInclude }),
    prisma.recipeFeedback.update({ where: { id: feedback.id }, data: { handledAt: new Date(), replacementRecipeId: replacement.id } }),
  ]);
  io.to(userRoom(patient.id)).to(userRoom(me.id)).emit('new_message', message);
  notifyFeedbackChanged(patient.id);
  return res.status(201).json(message);
});

// Clara écarte l'avis sans envoyer de recette
app.post('/api/recipe-feedback/:id/dismiss', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const feedback = await findOpenFeedback(param(req, 'id'));
  if (!feedback) return res.status(404).json({ error: 'Avis introuvable.' });
  await prisma.recipeFeedback.update({ where: { id: feedback.id }, data: { handledAt: new Date() } });
  notifyFeedbackChanged(feedback.patientId);
  return res.status(204).end();
});

// ---------------------------------------------------------------------------
// Rendez-vous fixés par Clara
// ---------------------------------------------------------------------------
// Clara fixe, déplace ou annule un rendez-vous, sans accord du patient. Chaque action laisse un message
// automatique dans la discussion : le patient répond par écrit s'il n'est pas disponible, et Clara déplace.
const appointmentInclude = { patient: { select: personSelect }, dietitian: { select: personSelect } } satisfies Prisma.AppointmentInclude;
type AppointmentWithPeople = Prisma.AppointmentGetPayload<{ include: typeof appointmentInclude }>;

const MAX_AHEAD_MS = 366 * 24 * 3600 * 1000;
function parseFutureDate(value: unknown): Date | null {
  if (typeof value !== 'string') return null;
  const when = new Date(value);
  const now = Date.now();
  if (Number.isNaN(when.getTime()) || when.getTime() <= now || when.getTime() > now + MAX_AHEAD_MS) return null;
  return when;
}
const optionalText = (v: unknown, max = 1000) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const formatWhen = (d: Date) => d.toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'full', timeStyle: 'short' });

// Rendez-vous de Clara avec un patient suivi (seuls ceux-là restent modifiables)
async function findAppointmentFor(me: PublicUser, id: string) {
  return prisma.appointment.findFirst({ where: { id, dietitianId: me.id, patient: { status: 'ACTIVE' } }, include: appointmentInclude });
}

// Met à jour les panneaux de Clara, laisse un message dans la discussion et prévient le patient (toast)
async function announceAppointment(appt: AppointmentWithPeople, text: string | null) {
  io.to(userRoom(appt.patientId)).to(userRoom(appt.dietitianId)).emit('appointment_updated', appt);
  if (!text) return;
  const message = await prisma.message.create({
    data: { senderId: appt.dietitianId, receiverId: appt.patientId, content: text.slice(0, 2000) },
    include: messageInclude,
  });
  io.to(userRoom(appt.patientId)).to(userRoom(appt.dietitianId)).emit('new_message', message);
  io.to(userRoom(appt.patientId)).emit('appointment_notice', { appointmentId: appt.id, status: appt.status, message: text.split('\n')[0] });
}
const withNotes = (text: string, notes: string | null) => (notes ? `${text}\n${notes}` : text);

// Rendez-vous de Clara depuis 30 jours (?patientId= pour un patient ; ?from=&to= (ISO) pour une période,
// ex. l'agenda du jour du tableau de bord)
app.get('/api/appointments', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const me = currentUser(req);
  const patientFilter = typeof req.query.patientId === 'string' ? { patientId: req.query.patientId } : {};
  const from = new Date(String(req.query.from ?? ''));
  const to = new Date(String(req.query.to ?? ''));
  const range =
    Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from || to.getTime() - from.getTime() > 62 * 24 * 3600 * 1000
      ? { gte: new Date(Date.now() - 30 * 24 * 3600 * 1000) }
      : { gte: from, lt: to };
  const appointments = await prisma.appointment.findMany({
    where: { dietitianId: me.id, patient: { status: 'ACTIVE' }, ...patientFilter, date: range },
    include: appointmentInclude,
    orderBy: { date: 'asc' },
  });
  return res.json(appointments);
});

// Créneaux déjà pris dans l'agenda de Clara sur 7 jours à partir de `from` (ISO), pour le sélecteur de créneaux.
// `own` : rendez-vous du patient `patientId`.
app.get('/api/appointments/busy', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const me = currentUser(req);
  const from = new Date(String(req.query.from ?? ''));
  if (Number.isNaN(from.getTime())) return res.status(400).json({ error: 'Paramètre from invalide.' });

  const ownId = typeof req.query.patientId === 'string' ? req.query.patientId : null;
  const appointments = await prisma.appointment.findMany({
    where: {
      dietitianId: me.id,
      status: 'CONFIRMED',
      patient: { status: 'ACTIVE' },
      date: { gte: from, lt: new Date(from.getTime() + 7 * 24 * 3600 * 1000) },
    },
    select: { date: true, patientId: true },
    orderBy: { date: 'asc' },
  });
  return res.json(appointments.map((a) => ({ date: a.date, own: a.patientId === ownId })));
});

const REASON_MAX = 120;
const withReason = (reason: string | null) => (reason ? ` (${reason})` : '');

// Clara fixe un rendez-vous : { date, patientId, notes?, reason? } → confirmé d'office
app.post('/api/appointments', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const me = currentUser(req);
  const when = parseFutureDate(req.body?.date);
  if (!when) return res.status(400).json({ error: 'Date invalide : elle doit être dans le futur (un an maximum).' });
  const patient = await resolveCorrespondent(me, req.body?.patientId);
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });

  const notes = optionalText(req.body?.notes);
  const reason = optionalText(req.body?.reason, REASON_MAX);
  const appt = await prisma.appointment.create({
    data: { patientId: patient.id, dietitianId: me.id, date: when, status: 'CONFIRMED', proposedById: me.id, notes, reason },
    include: appointmentInclude,
  });
  await announceAppointment(appt, withNotes(`📅 Rendez-vous fixé le ${formatWhen(when)}${withReason(reason)}. Si vous n'êtes pas disponible, répondez-moi ici.`, notes));
  return res.status(201).json(appt);
});

// Clara déplace un rendez-vous à venir : { date, notes? }
app.post('/api/appointments/:id/reschedule', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const me = currentUser(req);
  const appt = await findAppointmentFor(me, param(req, 'id'));
  if (!appt) return res.status(404).json({ error: 'Rendez-vous introuvable.' });
  if (appt.status !== 'CONFIRMED') return res.status(409).json({ error: 'Ce rendez-vous ne peut plus être déplacé.' });
  const when = parseFutureDate(req.body?.date);
  if (!when) return res.status(400).json({ error: 'Date invalide : elle doit être dans le futur (un an maximum).' });

  const notes = optionalText(req.body?.notes);
  const updated = await prisma.appointment.update({ where: { id: appt.id }, data: { date: when, notes }, include: appointmentInclude });
  await announceAppointment(updated, withNotes(`📅 Rendez-vous déplacé : ${formatWhen(appt.date)} → ${formatWhen(when)}.`, notes));
  return res.json(updated);
});

// Clara annule un rendez-vous
app.post('/api/appointments/:id/cancel', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const me = currentUser(req);
  const appt = await findAppointmentFor(me, param(req, 'id'));
  if (!appt) return res.status(404).json({ error: 'Rendez-vous introuvable.' });
  if (appt.status !== 'CONFIRMED') return res.status(409).json({ error: 'Ce rendez-vous ne peut pas être annulé.' });

  const updated = await prisma.appointment.update({ where: { id: appt.id }, data: { status: 'CANCELLED' }, include: appointmentInclude });
  await announceAppointment(updated, appt.date.getTime() > Date.now() ? `📅 Rendez-vous du ${formatWhen(appt.date)} annulé.` : null);
  return res.json(updated);
});

// Motif du rendez-vous (agenda de Clara) : { reason } ; vide = retiré. Pas de message au patient.
app.put('/api/appointments/:id/reason', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const me = currentUser(req);
  const appt = await findAppointmentFor(me, param(req, 'id'));
  if (!appt) return res.status(404).json({ error: 'Rendez-vous introuvable.' });
  const updated = await prisma.appointment.update({
    where: { id: appt.id },
    data: { reason: optionalText(req.body?.reason, REASON_MAX) },
    include: appointmentInclude,
  });
  await announceAppointment(updated, null);
  return res.json(updated);
});

// Objectifs du rendez-vous fixés par Clara, envoyés au patient dans la discussion
app.put('/api/appointments/:id/objectives', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const me = currentUser(req);
  const appt = await findAppointmentFor(me, param(req, 'id'));
  if (!appt) return res.status(404).json({ error: 'Rendez-vous introuvable.' });

  const objectives = optionalText(req.body?.objectives, 1800);
  const updated = await prisma.appointment.update({ where: { id: appt.id }, data: { objectives }, include: appointmentInclude });
  await announceAppointment(updated, objectives ? `🎯 Objectifs pour le rendez-vous du ${formatWhen(appt.date)} :\n${objectives}` : null);
  return res.json(updated);
});

// ---------------------------------------------------------------------------
// Facturation (logique : src/billing.ts)
// ---------------------------------------------------------------------------
// Clara voit toutes les factures ; le patient, ses seules factures réglées (y compris archivé).
// Une facture émise est figée : seuls le paiement (une fois) et l'envoi par email s'y ajoutent.
const invoicePatientSelect = { id: true, firstName: true, lastName: true, email: true, status: true, avatarUpdatedAt: true } satisfies Prisma.UserSelect;
const invoiceInclude = {
  patient: { select: invoicePatientSelect },
  appointment: { select: { id: true, date: true } },
} satisfies Prisma.InvoiceInclude;
type InvoiceWithPatient = Prisma.InvoiceGetPayload<{ include: typeof invoiceInclude }>;

// Le patient ne voit ni l'état d'envoi interne ni le RDV lié
const toPatientInvoice = ({ emailError: _e, appointment: _a, appointmentId: _id, patient: _p, ...invoice }: InvoiceWithPatient) => invoice;

const emitInvoiceUpdated = (invoice: InvoiceWithPatient) => io.to(DIETITIANS_ROOM).emit('invoice_updated', invoice);

// Envoie la facture réglée au patient (PDF joint) et garde la trace de l'envoi ou de l'échec
async function emailInvoice(invoice: InvoiceWithPatient): Promise<InvoiceWithPatient> {
  const issuer = invoice.issuer as unknown as InvoiceIssuer;
  const recipient = invoice.recipient as unknown as InvoiceRecipient;
  try {
    const pdf = await renderInvoicePdf(invoice);
    const paidLine = invoice.paidAt && invoice.paymentMethod ? `, réglée le ${formatDay(invoice.paidAt)} (${PAYMENT_LABELS[invoice.paymentMethod].toLowerCase()})` : '';
    await sendMail({
      to: recipient.email,
      fromName: issuer.fullName,
      replyTo: issuer.email,
      subject: `Votre facture ${invoice.number}`,
      text: [
        `Bonjour ${recipient.name},`,
        '',
        `Veuillez trouver ci-joint votre facture n° ${invoice.number} du ${formatDay(invoice.date)}, d'un montant de ${formatEuros(invoice.totalCents)}${paidLine}.`,
        'Vous la retrouvez aussi dans l\'application Napkin, menu « Mon suivi » → « Mes factures ».',
        '',
        'Cordialement,',
        issuer.fullName,
      ].join('\n'),
      attachments: [{ filename: invoiceFileName(invoice), content: pdf, contentType: 'application/pdf' }],
    });
    return prisma.invoice.update({ where: { id: invoice.id }, data: { emailedAt: new Date(), emailError: null }, include: invoiceInclude });
  } catch (err: any) {
    console.error(`Envoi de la facture ${invoice.number} :`, err);
    const emailError = String(err?.message ?? err).slice(0, 300);
    return prisma.invoice.update({ where: { id: invoice.id }, data: { emailError }, include: invoiceInclude });
  }
}

const currentYear = () => Number(parisDayKey().slice(0, 4));
const SIRET_RE = /^\d{14}$/;
const RPPS_RE = /^\d{11}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Réglages : émetteur, prochain numéro de l'année en cours, envoi d'emails configuré ou non
app.get('/api/billing/settings', requireAuth(), requireRole('DIETITIAN'), async (_req, res) => {
  const [issuer, sequence] = await Promise.all([getIssuer(), sequenceState(currentYear())]);
  return res.json({ issuer, sequence, mailConfigured: mailConfigured(), mailMode: mailMode() });
});

// Email de test (Clara) : vérifie la configuration SMTP de bout en bout, vers l'email de l'émetteur
// (ou celui du compte). L'erreur du serveur SMTP est renvoyée telle quelle pour le diagnostic.
app.post('/api/billing/test-email', requireAuth(), requireRole('DIETITIAN'), testEmailLimiter, async (req, res) => {
  if (!mailConfigured()) return res.status(503).json({ error: 'L\'envoi d\'emails n\'est pas configuré sur le serveur (SMTP_HOST).' });
  const issuer = await getIssuer();
  const to = issuer.email || currentUser(req).email;
  try {
    await sendMail({
      to,
      subject: 'Napkin : email de test',
      text: 'Cet email confirme que l\'envoi depuis Napkin fonctionne (factures envoyées aux patients).',
    });
  } catch (err: any) {
    console.error('Email de test :', err);
    return res.status(502).json({ error: `Échec de l'envoi : ${String(err?.message ?? err).slice(0, 300)}` });
  }
  return res.json({ to, mode: mailMode() });
});

// { fullName, status, address, email, rpps, siret, nextNumber? } (les factures déjà émises gardent l'ancien émetteur)
app.put('/api/billing/settings', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const body = req.body ?? {};
  const data = {} as InvoiceIssuer;
  for (const field of ISSUER_FIELDS) {
    const v = typeof body[field] === 'string' ? body[field].trim() : '';
    data[field] = v.slice(0, field === 'address' ? 300 : 120);
  }
  data.siret = data.siret.replace(/\s/g, '');
  data.rpps = data.rpps.replace(/\s/g, '');
  if (data.siret && !SIRET_RE.test(data.siret)) return res.status(400).json({ error: 'Le n° SIRET compte 14 chiffres.', field: 'siret' });
  if (data.rpps && !RPPS_RE.test(data.rpps)) return res.status(400).json({ error: 'Le n° RPPS compte 11 chiffres.', field: 'rpps' });
  if (data.email && !EMAIL_RE.test(data.email)) return res.status(400).json({ error: 'Email invalide.', field: 'email' });

  if (body.nextNumber !== undefined && body.nextNumber !== null && body.nextNumber !== '') {
    const result = await setNextNumber(currentYear(), Number(body.nextNumber));
    if ('error' in result) return res.status(400).json({ error: result.error, field: 'nextNumber' });
  }
  await prisma.billingSettings.upsert({ where: { id: 'default' }, create: { id: 'default', ...data }, update: data });
  const [issuer, sequence] = await Promise.all([getIssuer(), sequenceState(currentYear())]);
  return res.json({ issuer, sequence, mailConfigured: mailConfigured(), mailMode: mailMode() });
});

// Tarifs pré-remplis
const serviceSelect = { id: true, label: true, priceCents: true, position: true } satisfies Prisma.BillingServiceSelect;
const listServices = () => prisma.billingService.findMany({ where: { archived: false }, select: serviceSelect, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] });

function parseService(body: any, partial: boolean): { label?: string; priceCents?: number } | { error: string } {
  const out: { label?: string; priceCents?: number } = {};
  if (!partial || body?.label !== undefined) {
    const label = typeof body?.label === 'string' ? body.label.trim().slice(0, 200) : '';
    if (!label) return { error: 'Le libellé est obligatoire.' };
    out.label = label;
  }
  if (!partial || body?.price !== undefined) {
    const priceCents = parseCents(body?.price);
    if (priceCents === null) return { error: 'Prix invalide.' };
    out.priceCents = priceCents;
  }
  return out;
}

app.get('/api/billing/services', requireAuth(), requireRole('DIETITIAN'), async (_req, res) => res.json(await listServices()));

app.post('/api/billing/services', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const parsed = parseService(req.body, false);
  if ('error' in parsed) return res.status(400).json(parsed);
  const count = await prisma.billingService.count({ where: { archived: false } });
  await prisma.billingService.create({ data: { label: parsed.label!, priceCents: parsed.priceCents!, position: count } });
  return res.status(201).json(await listServices());
});

app.patch('/api/billing/services/:id', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const parsed = parseService(req.body, true);
  if ('error' in parsed) return res.status(400).json(parsed);
  const { count } = await prisma.billingService.updateMany({ where: { id: param(req, 'id'), archived: false }, data: parsed });
  if (!count) return res.status(404).json({ error: 'Tarif introuvable.' });
  return res.json(await listServices());
});

// Retirer un tarif ne touche pas aux factures (les lignes y sont copiées)
app.delete('/api/billing/services/:id', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  await prisma.billingService.updateMany({ where: { id: param(req, 'id') }, data: { archived: true } });
  return res.json(await listServices());
});

// Factures de Clara (?patientId= &status=PENDING|PAID &year=), les plus récentes d'abord
app.get('/api/invoices', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const where: Prisma.InvoiceWhereInput = {};
  if (typeof req.query.patientId === 'string') where.patientId = req.query.patientId;
  if (req.query.status === 'PENDING' || req.query.status === 'PAID') where.status = req.query.status;
  const year = Number(req.query.year);
  if (Number.isInteger(year) && year > 2000) where.year = year;
  const invoices = await prisma.invoice.findMany({ where, include: invoiceInclude, orderBy: [{ year: 'desc' }, { seq: 'desc' }], take: 500 });
  return res.json(invoices);
});

// Émission : { patientId, date (AAAA-MM-JJ), lines: [{ description, quantity, unitPriceCents }], appointmentId? }.
// Patient suivi ou archivé (l'archivage ne touche pas à la facturation).
app.post('/api/invoices', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const patient = await findPatientOrArchive(String(req.body?.patientId ?? ''));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });

  const date = parseDay(req.body?.date);
  const today = parisDayKey();
  if (!date || req.body.date > today) return res.status(400).json({ error: 'Date de facture invalide (au plus tard aujourd\'hui).', field: 'date' });
  const lines = parseLines(req.body?.lines);
  if ('error' in lines) return res.status(400).json({ error: lines.error, field: 'lines' });

  let appointmentId: string | null = null;
  if (req.body?.appointmentId) {
    const appt = await prisma.appointment.findFirst({
      where: { id: String(req.body.appointmentId), patientId: patient.id, status: 'CONFIRMED', date: { lte: new Date() } },
      include: { invoices: { select: { number: true } } },
    });
    if (!appt) return res.status(404).json({ error: 'Rendez-vous introuvable (il doit être passé).' });
    if (appt.invoices.length) return res.status(409).json({ error: `Ce rendez-vous est déjà facturé (${appt.invoices[0]!.number}).` });
    appointmentId = appt.id;
  }

  try {
    const created = await issueInvoice({
      date,
      patientId: patient.id,
      recipient: { name: `${patient.firstName} ${patient.lastName}`.trim(), email: patient.email },
      lines,
      appointmentId,
    });
    const invoice = await prisma.invoice.findUniqueOrThrow({ where: { id: created.id }, include: invoiceInclude });
    emitInvoiceUpdated(invoice);
    return res.status(201).json(invoice);
  } catch (err) {
    if (err instanceof InvoiceError) return res.status(err.status).json({ error: err.message });
    throw err;
  }
});

// Paiement : { paidAt (AAAA-MM-JJ), method } → « Réglée », visible par le patient et envoyée par email (PDF joint)
app.post('/api/invoices/:id/pay', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const invoice = await prisma.invoice.findUnique({ where: { id: param(req, 'id') } });
  if (!invoice) return res.status(404).json({ error: 'Facture introuvable.' });
  if (invoice.status === 'PAID') return res.status(409).json({ error: 'Le paiement de cette facture est déjà enregistré.' });

  const paidAt = parseDay(req.body?.paidAt);
  if (!paidAt || req.body.paidAt > parisDayKey() || paidAt < invoice.date) {
    return res.status(400).json({ error: 'Date de paiement invalide (entre la date de la facture et aujourd\'hui).', field: 'paidAt' });
  }
  const method = req.body?.method;
  if (!isOneOf(PAYMENT_METHODS, method)) return res.status(400).json({ error: 'Mode de paiement invalide.', field: 'method' });

  // updateMany sur PENDING : deux clics simultanés n'enregistrent qu'un paiement
  const { count } = await prisma.invoice.updateMany({ where: { id: invoice.id, status: 'PENDING' }, data: { status: 'PAID', paidAt, paymentMethod: method } });
  if (!count) return res.status(409).json({ error: 'Le paiement de cette facture est déjà enregistré.' });

  let paid = await prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id }, include: invoiceInclude });
  if (paid.patientId) {
    io.to(userRoom(paid.patientId)).emit('invoice_paid', toPatientInvoice(paid));
  }
  if (mailConfigured()) paid = await emailInvoice(paid);
  emitInvoiceUpdated(paid);
  return res.json(paid);
});

// Renvoyer par email une facture réglée (échec précédent, ou demande du patient)
app.post('/api/invoices/:id/send', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const invoice = await prisma.invoice.findUnique({ where: { id: param(req, 'id') }, include: invoiceInclude });
  if (!invoice) return res.status(404).json({ error: 'Facture introuvable.' });
  if (invoice.status !== 'PAID') return res.status(409).json({ error: 'Seule une facture réglée est envoyée au patient.' });
  if (!mailConfigured()) return res.status(503).json({ error: 'L\'envoi d\'emails n\'est pas configuré sur le serveur (SMTP).' });
  const sent = await emailInvoice(invoice);
  emitInvoiceUpdated(sent);
  if (sent.emailError) return res.status(502).json({ error: `Envoi impossible : ${sent.emailError}`, invoice: sent });
  return res.json(sent);
});

// PDF : Clara, toutes ; le patient, ses factures réglées
app.get('/api/invoices/:id/pdf', requireAuth(), async (req, res) => {
  const me = currentUser(req);
  const where: Prisma.InvoiceWhereInput = me.role === 'DIETITIAN' ? { id: param(req, 'id') } : { id: param(req, 'id'), patientId: me.id, status: 'PAID' };
  const invoice = await prisma.invoice.findFirst({ where });
  if (!invoice) return res.status(404).json({ error: 'Facture introuvable.' });
  const pdf = await renderInvoicePdf(invoice);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${invoiceFileName(invoice)}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  return res.send(pdf);
});

// Patient : ses factures réglées (y compris après la fin du suivi)
app.get('/api/me/invoices', requireAuth(), requireRole('PATIENT'), async (req, res) => {
  const me = currentUser(req);
  const invoices = await prisma.invoice.findMany({
    where: { patientId: me.id, status: 'PAID' },
    include: invoiceInclude,
    orderBy: [{ year: 'desc' }, { seq: 'desc' }],
  });
  return res.json(invoices.map(toPatientInvoice));
});

// Rendez-vous passés (12 derniers mois) d'un patient pas encore facturés : « Facturer » pré-remplit la facture
app.get('/api/users/:id/billable-appointments', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const patient = await findPatientOrArchive(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });
  const appointments = await prisma.appointment.findMany({
    where: {
      patientId: patient.id,
      status: 'CONFIRMED',
      date: { lte: new Date(), gte: new Date(Date.now() - 366 * DAY_MS) },
      invoices: { none: {} },
    },
    select: { id: true, date: true, objectives: true },
    orderBy: { date: 'desc' },
  });
  // Premier rendez-vous du patient (tous confondus) : la prestation proposée est alors « 1ère consultation »
  const first = await prisma.appointment.findFirst({ where: { patientId: patient.id, status: 'CONFIRMED' }, orderBy: { date: 'asc' }, select: { id: true } });
  return res.json(appointments.map((a) => ({ ...a, first: a.id === first?.id })));
});

// Chiffre d'affaires de l'année (à la date d'encaissement) : mois, trimestres, en attente
app.get('/api/billing/revenue', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const year = Number(req.query.year);
  return res.json(await revenueOf(Number.isInteger(year) && year > 2000 && year < 3000 ? year : currentYear()));
});

// Livre des recettes en CSV : ?from=AAAA-MM-JJ&to=AAAA-MM-JJ (dates d'encaissement, bornes incluses)
app.get('/api/billing/ledger.csv', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const from = parseDay(req.query.from);
  const to = parseDay(req.query.to);
  if (!from || !to || from > to) return res.status(400).json({ error: 'Période invalide.' });
  const csv = await ledgerCsv(from, to);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="livre-des-recettes_${req.query.from}_${req.query.to}.csv"`);
  return res.send(csv);
});

// ---------------------------------------------------------------------------
// Documents du patient (ordonnance…) : déposés par le patient, consultés par Clara sur la fiche
// ---------------------------------------------------------------------------
const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
const MAX_DOCUMENTS = 50;
const DOCUMENT_SIGNATURES: Record<string, (b: Buffer) => boolean> = {
  'application/pdf': (b) => b.subarray(0, 5).toString('latin1') === '%PDF-',
  'image/jpeg': AVATAR_SIGNATURES['image/jpeg']!,
  'image/png': AVATAR_SIGNATURES['image/png']!,
};
const documentSelect = {
  id: true,
  name: true,
  mime: true,
  size: true,
  category: true,
  reportDate: true,
  pageCount: true,
  createdAt: true,
} satisfies Prisma.PatientDocumentSelect;
// Rapports Renpho du plus ancien au plus récent (défilement chronologique), puis les documents du patient
const documentOrder: Prisma.PatientDocumentOrderByWithRelationInput[] = [{ reportDate: 'asc' }, { createdAt: 'desc' }];
const MAX_RENPHO_REPORTS = 300;

function parseDocument(body: any): { name: string; mime: string; data: Buffer } | { error: string } {
  const name = typeof body?.name === 'string' ? body.name.trim().replace(/[\\/\r\n"]/g, '_').slice(0, 120) : '';
  if (!name) return { error: 'Nom de fichier manquant.' };
  const match = typeof body?.data === 'string' ? /^data:(application\/pdf|image\/jpeg|image\/png);base64,([A-Za-z0-9+/=]+)$/.exec(body.data) : null;
  if (!match) return { error: 'Format accepté : PDF, JPEG ou PNG.' };
  const mime = match[1]!;
  const data = Buffer.from(match[2]!, 'base64');
  if (data.length === 0 || !DOCUMENT_SIGNATURES[mime]?.(data)) return { error: 'Fichier illisible ou d\'un autre format.' };
  if (data.length > MAX_DOCUMENT_BYTES) return { error: 'Fichier trop lourd (5 Mo maximum).' };
  return { name, mime, data };
}

// Documents du patient : les siens et les rapports Renpho déposés par Clara
app.get('/api/me/documents', requireAuth(), requireRole('PATIENT'), async (req, res) => {
  const me = currentUser(req);
  return res.json(await prisma.patientDocument.findMany({ where: { patientId: me.id }, select: documentSelect, orderBy: documentOrder }));
});

// { name, data: data URL } (PDF, JPEG ou PNG ≤ 5 Mo)
app.post('/api/me/documents', requireAuth(), requireRole('PATIENT'), async (req, res) => {
  const me = currentUser(req);
  const parsed = parseDocument(req.body);
  if ('error' in parsed) return res.status(400).json(parsed);
  if ((await prisma.patientDocument.count({ where: { patientId: me.id, category: 'PATIENT' } })) >= MAX_DOCUMENTS) {
    return res.status(409).json({ error: `${MAX_DOCUMENTS} documents au maximum : supprimez-en un d'abord.` });
  }
  const doc = await prisma.patientDocument.create({ data: { patientId: me.id, ...parsed, size: parsed.data.length }, select: documentSelect });
  io.to(DIETITIANS_ROOM).emit('documents_updated', { patientId: me.id });
  return res.status(201).json(doc);
});

app.delete('/api/me/documents/:id', requireAuth(), requireRole('PATIENT'), async (req, res) => {
  const me = currentUser(req);
  const { count } = await prisma.patientDocument.deleteMany({ where: { id: param(req, 'id'), patientId: me.id, category: 'PATIENT' } });
  if (!count) return res.status(404).json({ error: 'Document introuvable.' });
  io.to(DIETITIANS_ROOM).emit('documents_updated', { patientId: me.id });
  return res.status(204).end();
});

app.get('/api/users/:id/documents', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const patient = await findPatientOrArchive(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });
  return res.json(await prisma.patientDocument.findMany({ where: { patientId: patient.id }, select: documentSelect, orderBy: documentOrder }));
});

// Rapport Renpho déposé par Clara : { name, data: data URL d'un PDF, reportDate: AAAA-MM-JJ (jour de la pesée) }.
// Les pages sont converties en images pour l'aperçu ; le patient est prévenu.
app.post('/api/users/:id/documents', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const patient = await findPatient(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });
  const parsed = parseDocument(req.body);
  if ('error' in parsed) return res.status(400).json(parsed);
  if (parsed.mime !== 'application/pdf') return res.status(400).json({ error: 'Le rapport Renpho doit être un PDF.' });
  const reportDate = parseDay(req.body?.reportDate);
  if (!reportDate || reportDate.getTime() > Date.now()) return res.status(400).json({ error: 'Date de la pesée invalide.' });
  if ((await prisma.patientDocument.count({ where: { patientId: patient.id, category: 'RENPHO' } })) >= MAX_RENPHO_REPORTS) {
    return res.status(409).json({ error: `${MAX_RENPHO_REPORTS} rapports au maximum pour un patient.` });
  }

  let pages: Buffer[];
  try {
    pages = await renderPdfPages(parsed.data);
  } catch (err) {
    console.error('Aperçu du rapport Renpho impossible :', err);
    return res.status(400).json({ error: 'PDF illisible : impossible d’en faire l’aperçu.' });
  }
  if (pages.length === 0) return res.status(400).json({ error: 'PDF sans page lisible.' });

  const doc = await prisma.patientDocument.create({
    data: {
      patientId: patient.id,
      category: 'RENPHO',
      reportDate,
      ...parsed,
      size: parsed.data.length,
      pageCount: pages.length,
      pages: { create: pages.map((data, index) => ({ index, data })) },
    },
    select: documentSelect,
  });
  io.to(DIETITIANS_ROOM).emit('documents_updated', { patientId: patient.id });
  io.to(userRoom(patient.id)).emit('renpho_report_added', doc);
  return res.status(201).json(doc);
});

// Clara retire un rapport Renpho (erreur de patient ou de fichier)
app.delete('/api/users/:id/documents/:docId', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const patient = await findPatient(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });
  const { count } = await prisma.patientDocument.deleteMany({ where: { id: param(req, 'docId'), patientId: patient.id, category: 'RENPHO' } });
  if (!count) return res.status(404).json({ error: 'Rapport introuvable.' });
  io.to(DIETITIANS_ROOM).emit('documents_updated', { patientId: patient.id });
  io.to(userRoom(patient.id)).emit('documents_updated', { patientId: patient.id });
  return res.status(204).end();
});

// Aperçu d'une page d'un rapport Renpho (PNG) : le patient concerné ou Clara
app.get('/api/documents/:id/pages/:index', requireAuth(), async (req, res) => {
  const me = currentUser(req);
  const index = Number(param(req, 'index'));
  if (!Number.isInteger(index) || index < 0) return res.status(404).json({ error: 'Page introuvable.' });
  const page = await prisma.documentPage.findFirst({
    where: { index, document: me.role === 'DIETITIAN' ? { id: param(req, 'id') } : { id: param(req, 'id'), patientId: me.id } },
    select: { data: true },
  });
  if (!page) return res.status(404).json({ error: 'Page introuvable.' });
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.send(Buffer.from(page.data));
});

// Contenu du document : son auteur ou Clara
app.get('/api/documents/:id/file', requireAuth(), async (req, res) => {
  const me = currentUser(req);
  const where: Prisma.PatientDocumentWhereInput = me.role === 'DIETITIAN' ? { id: param(req, 'id') } : { id: param(req, 'id'), patientId: me.id };
  const doc = await prisma.patientDocument.findFirst({ where, select: { name: true, mime: true, data: true } });
  if (!doc) return res.status(404).json({ error: 'Document introuvable.' });
  res.setHeader('Content-Type', doc.mime);
  res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(doc.name)}`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.send(Buffer.from(doc.data));
});

// ---------------------------------------------------------------------------
// « Ration et répartition » (Clara, fiche patient) — règles dans src/ration.ts.
// Tableau propre à chaque patient (colonnes et lignes enregistrées, grammages non) ;
// répartitions enregistrées à la demande, PDF à la volée, envoi au patient par message.
// ---------------------------------------------------------------------------
const rationPlanSelect = { id: true, createdAt: true, sentAt: true, data: true } satisfies Prisma.RationPlanSelect;
const listRationPlans = (patientId: string) =>
  prisma.rationPlan.findMany({ where: { patientId }, select: rationPlanSelect, orderBy: { createdAt: 'desc' } });

// Tableau du patient, créé avec la table de Clara à la première ouverture
async function ensureRationSheet(patientId: string) {
  const include = { rows: { orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] } } satisfies Prisma.RationSheetInclude;
  const existing = await prisma.rationSheet.findUnique({ where: { patientId }, include });
  if (existing) return existing;
  try {
    return await prisma.rationSheet.create({
      data: {
        patientId,
        nutrients: DEFAULT_COLUMNS,
        meals: DEFAULT_MEALS,
        rows: { create: DEFAULT_ROWS.map((r, position) => ({ ...r, position })) },
      },
      include,
    });
  } catch (err) {
    // Deux ouvertures simultanées : l'autre requête l'a créé
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return prisma.rationSheet.findUniqueOrThrow({ where: { patientId }, include });
    }
    throw err;
  }
}

// Lignes avec leurs valeurs pour 100 g (table de Clara, sinon fiche CIQUAL rattachée)
async function rationRows(sheet: Awaited<ReturnType<typeof ensureRationSheet>>) {
  const foods = await prisma.food.findMany({ where: { barcode: { in: sheet.rows.map((r) => ciqualBarcode(r.ciqualCode)) } } });
  const byBarcode = new Map(foods.map((f) => [f.barcode, f]));
  return sheet.rows.map((r) => ({
    id: r.id,
    name: r.name,
    ciqualCode: r.ciqualCode,
    per100: rowValues(r.reference, byBarcode.get(ciqualBarcode(r.ciqualCode)) ?? null),
  }));
}

const rationObjectives = (p: { targetCalories: number; targetProteins: number; targetCarbs: number; targetFats: number } & Parameters<typeof macroSettings>[0]) => ({
  aet: p.targetCalories,
  split: macroSettings(p).split,
  proteins: p.targetProteins,
  carbs: p.targetCarbs,
  fats: p.targetFats,
  fiber: macroSettings(p).fiber,
});

async function rationState(patientId: string) {
  const sheet = await ensureRationSheet(patientId);
  return { nutrients: sheetColumns(sheet.nutrients), meals: sheet.meals, rows: await rationRows(sheet) };
}

// Page de Clara : tableau, catalogue des colonnes, objectifs et répartitions enregistrées.
// Patient archivé : lecture seule, seulement les répartitions enregistrées.
app.get('/api/users/:id/ration', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const patient = await findPatientOrArchive(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });
  const readOnly = patient.status !== 'ACTIVE';
  return res.json({
    patient: { id: patient.id, firstName: patient.firstName, lastName: patient.lastName, archivedAt: patient.archivedAt },
    readOnly,
    sheet: readOnly ? null : await rationState(patient.id),
    columns: RATION_COLUMN_KEYS.map((key) => ({ key, ...RATION_COLUMNS[key], fixed: FIXED_COLUMNS.includes(key) })),
    objectives: rationObjectives(patient),
    plans: await listRationPlans(patient.id),
  });
});

// Ajout d'une ligne : un aliment de la base CIQUAL { foodId }
app.post('/api/users/:id/ration/rows', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const patient = await findPatient(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });
  const food = typeof req.body?.foodId === 'string' ? await prisma.food.findFirst({ where: { id: req.body.foodId, source: 'CIQUAL' } }) : null;
  const code = food?.barcode?.startsWith('CIQUAL-') ? food.barcode.slice('CIQUAL-'.length) : null;
  if (!food || !code) return res.status(400).json({ error: 'Aliment CIQUAL introuvable.' });
  const sheet = await ensureRationSheet(patient.id);
  const position = Math.max(-1, ...sheet.rows.map((r) => r.position)) + 1;
  await prisma.rationRow.create({ data: { patientId: patient.id, name: food.name, ciqualCode: code, position } });
  return res.status(201).json(await rationState(patient.id));
});

app.delete('/api/users/:id/ration/rows/:rowId', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const patient = await findPatient(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });
  const { count } = await prisma.rationRow.deleteMany({ where: { id: param(req, 'rowId'), patientId: patient.id } });
  if (!count) return res.status(404).json({ error: 'Ligne introuvable.' });
  return res.json(await rationState(patient.id));
});

// Ajout d'une colonne : un nutriment du catalogue { key }
app.post('/api/users/:id/ration/columns', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const patient = await findPatient(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });
  if (!isRationColumn(req.body?.key)) return res.status(400).json({ error: 'Nutriment inconnu.' });
  const sheet = await ensureRationSheet(patient.id);
  const nutrients = sheetColumns(sheet.nutrients);
  if (nutrients.includes(req.body.key)) return res.status(409).json({ error: 'Cette colonne est déjà dans le tableau.' });
  await prisma.rationSheet.update({ where: { patientId: patient.id }, data: { nutrients: [...nutrients, req.body.key] } });
  return res.status(201).json(await rationState(patient.id));
});

app.delete('/api/users/:id/ration/columns/:key', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const patient = await findPatient(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });
  const key = param(req, 'key');
  if (!isRationColumn(key)) return res.status(404).json({ error: 'Colonne introuvable.' });
  if (FIXED_COLUMNS.includes(key)) return res.status(400).json({ error: 'Protides, lipides, glucides et fibres servent au calcul des calories : colonne non supprimable.' });
  const sheet = await ensureRationSheet(patient.id);
  await prisma.rationSheet.update({ where: { patientId: patient.id }, data: { nutrients: sheetColumns(sheet.nutrients).filter((k) => k !== key) } });
  return res.json(await rationState(patient.id));
});

// Ajout d'une colonne repas { name } (ex. « Collation »)
app.post('/api/users/:id/ration/meals', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const patient = await findPatient(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });
  const name = typeof req.body?.name === 'string' ? req.body.name.trim().replace(/\s+/g, ' ') : '';
  if (!name || name.length > 40) return res.status(400).json({ error: 'Nom du repas requis (40 caractères max).' });
  const sheet = await ensureRationSheet(patient.id);
  if (sheet.meals.some((m) => m.toLowerCase() === name.toLowerCase())) return res.status(409).json({ error: 'Ce repas existe déjà.' });
  await prisma.rationSheet.update({ where: { patientId: patient.id }, data: { meals: [...sheet.meals, name] } });
  return res.status(201).json(await rationState(patient.id));
});

app.delete('/api/users/:id/ration/meals/:name', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const patient = await findPatient(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });
  const name = param(req, 'name');
  const sheet = await ensureRationSheet(patient.id);
  if (!sheet.meals.includes(name)) return res.status(404).json({ error: 'Repas introuvable.' });
  await prisma.rationSheet.update({ where: { patientId: patient.id }, data: { meals: sheet.meals.filter((m) => m !== name) } });
  return res.json(await rationState(patient.id));
});

// Calcul figé à partir des grammages envoyés { grams, meals } (recalculé ici, rien n'est repris du front)
async function rationSnapshot(patient: NonNullable<Awaited<ReturnType<typeof findPatient>>>, body: unknown) {
  const sheet = await ensureRationSheet(patient.id);
  const rows = await rationRows(sheet);
  const columns = sheetColumns(sheet.nutrients);
  const input = parseRationInput(body, rows.map((r) => r.id), sheet.meals);
  if ('error' in input) return input;
  const data: RationPlanData = {
    patient: { firstName: patient.firstName, lastName: patient.lastName },
    columns: columns.map((key: RationColumn) => ({ key, ...RATION_COLUMNS[key] })),
    ...computeRation(rows, columns, sheet.meals, input),
    objectives: rationObjectives(patient),
  };
  return { data };
}

const sendPdf = (res: Response, pdf: Buffer, filename: string) => {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  return res.send(pdf);
};

// Export PDF des colonnes repas, sans enregistrer
app.post('/api/users/:id/ration/pdf', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const patient = await findPatient(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });
  const snap = await rationSnapshot(patient, req.body);
  if ('error' in snap) return res.status(400).json({ error: snap.error });
  if (!snap.data.meals.some((m) => m.items.length)) return res.status(400).json({ error: 'Aucune quantité dans les colonnes repas.' });
  const now = new Date();
  return sendPdf(res, await renderRationPdf(snap.data, now), rationPlanFileName(now));
});

// Enregistre la répartition (calcul figé)
app.post('/api/users/:id/ration/plans', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const patient = await findPatient(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });
  const snap = await rationSnapshot(patient, req.body);
  if ('error' in snap) return res.status(400).json({ error: snap.error });
  if (snap.data.rows.length === 0) return res.status(400).json({ error: 'Aucun grammage renseigné.' });
  const plan = await prisma.rationPlan.create({
    data: { patientId: patient.id, data: snap.data as unknown as Prisma.InputJsonValue },
    select: rationPlanSelect,
  });
  return res.status(201).json(plan);
});

// PDF d'une répartition enregistrée : Clara, toutes ; le patient, celles qu'il a reçues
app.get('/api/ration-plans/:id/pdf', requireAuth(), async (req, res) => {
  const me = currentUser(req);
  const where: Prisma.RationPlanWhereInput =
    me.role === 'DIETITIAN' ? { id: param(req, 'id') } : { id: param(req, 'id'), patientId: me.id, sentAt: { not: null } };
  const plan = await prisma.rationPlan.findFirst({ where });
  if (!plan) return res.status(404).json({ error: 'Plan alimentaire introuvable.' });
  return sendPdf(res, await renderRationPdf(plan.data as unknown as RationPlanData, plan.createdAt), rationPlanFileName(plan.createdAt));
});

// Envoi au patient par message (il le retrouve aussi dans son journal)
app.post('/api/ration-plans/:id/send', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const me = currentUser(req);
  const plan = await prisma.rationPlan.findUnique({ where: { id: param(req, 'id') }, select: { id: true, patientId: true, createdAt: true, sentAt: true } });
  if (!plan) return res.status(404).json({ error: 'Plan alimentaire introuvable.' });
  const other = await resolveCorrespondent(me, plan.patientId);
  if (!other) return res.status(404).json({ error: 'Destinataire introuvable.' });

  const content = `Votre plan alimentaire du ${plan.createdAt.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' })}`;
  const [message, updated] = await prisma.$transaction([
    prisma.message.create({ data: { senderId: me.id, receiverId: other.id, content, rationPlanId: plan.id }, include: messageInclude }),
    prisma.rationPlan.update({ where: { id: plan.id }, data: { sentAt: plan.sentAt ?? new Date() }, select: rationPlanSelect }),
  ]);
  io.to(userRoom(other.id)).to(userRoom(me.id)).emit('new_message', message);
  io.to(userRoom(other.id)).emit('ration_plans_updated');
  return res.json(updated);
});

// Patient : plans alimentaires reçus (y compris après la fin du suivi)
app.get('/api/me/ration-plans', requireAuth(), requireRole('PATIENT'), async (req, res) => {
  const me = currentUser(req);
  const plans = await prisma.rationPlan.findMany({ where: { patientId: me.id, sentAt: { not: null } }, select: rationPlanSelect, orderBy: { sentAt: 'desc' } });
  // Le patient ne reçoit que les repas (pas le tableau de calcul ni les objectifs)
  return res.json(plans.map(({ data, ...p }) => ({ ...p, meals: (data as unknown as RationPlanData).meals.filter((m) => m.items.length) })));
});

// ---------------------------------------------------------------------------
// Questionnaire de la semaine (src/questionnaire.ts) : envoyé le dimanche à 20 h à chaque patient suivi,
// rempli par le patient (jauges), lu par Clara (sous-onglet « Questions ») qui peut répondre par écrit.
// Seul le dernier questionnaire reçu peut être rempli ; le rapport se télécharge en PDF.
// ---------------------------------------------------------------------------
const questionnaireSelect = {
  id: true,
  patientId: true,
  weekStart: true,
  questions: true,
  answers: true,
  sentAt: true,
  completedAt: true,
  feedback: true,
  feedbackAt: true,
  feedbackReadAt: true,
} satisfies Prisma.WeeklyQuestionnaireSelect;

// Liste d'un patient, la plus récente d'abord ; `answerable` : la dernière, pas encore remplie, patient suivi
async function listQuestionnaires(patientId: string, active: boolean) {
  const rows = await prisma.weeklyQuestionnaire.findMany({ where: { patientId }, select: questionnaireSelect, orderBy: { weekStart: 'desc' } });
  return rows.map((q, i) => ({ ...q, weekStart: q.weekStart.toISOString().slice(0, 10), answerable: active && i === 0 && !q.completedAt }));
}

// Envoi du dimanche : crée le questionnaire de la semaine pour chaque patient suivi (inscrit avant l'envoi)
// et le prévient. Idempotent (un par patient et par semaine) : relancé chaque minute, il rattrape un envoi
// manqué pendant un arrêt du serveur, jusqu'au lundi soir (au-delà, la semaine est passée : rien n'est envoyé).
const QUESTIONNAIRE_CATCH_UP_MS = 24 * 3600 * 1000;
let lastQuestionnaireWeek: string | null = null;
async function sendWeeklyQuestionnaires(now = new Date()) {
  const { sunday, weekStart } = lastSendWeek(now);
  if (lastQuestionnaireWeek === weekStart) return;
  // Dimanche 20 h à Paris ≈ 19 h UTC (une heure d'écart l'été, sans importance pour la fenêtre de rattrapage)
  if (now.getTime() - new Date(`${sunday}T19:00:00Z`).getTime() > QUESTIONNAIRE_CATCH_UP_MS) {
    lastQuestionnaireWeek = weekStart;
    return;
  }
  const sentBefore = new Date(`${sunday}T23:59:59Z`);
  const patients = await prisma.user.findMany({
    where: { role: 'PATIENT', status: 'ACTIVE', createdAt: { lte: sentBefore }, questionnaires: { none: { weekStart: new Date(weekStart) } } },
    select: { id: true },
  });
  for (const p of patients) {
    try {
      const q = await prisma.weeklyQuestionnaire.create({
        data: { patientId: p.id, weekStart: new Date(weekStart), questions: QUESTIONS as unknown as Prisma.InputJsonValue },
        select: { id: true },
      });
      io.to(userRoom(p.id)).emit('questionnaire_ready', { id: q.id });
    } catch (err) {
      // Doublon (envoi concurrent) : déjà créé
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) throw err;
    }
  }
  if (patients.length) console.log(`Questionnaire de la semaine du ${weekStart} envoyé à ${patients.length} patient(s).`);
  lastQuestionnaireWeek = weekStart;
}

// Patient : ses questionnaires (y compris après la fin du suivi, en lecture)
app.get('/api/me/questionnaires', requireAuth(), requireRole('PATIENT'), async (req, res) => {
  const me = currentUser(req);
  return res.json(await listQuestionnaires(me.id, me.status === 'ACTIVE'));
});

// Patient : réponses au dernier questionnaire { answers: { [questionId]: number | string } }
app.post('/api/me/questionnaires/:id', requireAuth(), requireRole('PATIENT'), async (req, res) => {
  const me = currentUser(req);
  if (me.status !== 'ACTIVE') return res.status(403).json({ error: 'Votre suivi est terminé.' });
  const latest = await prisma.weeklyQuestionnaire.findFirst({ where: { patientId: me.id }, orderBy: { weekStart: 'desc' }, select: questionnaireSelect });
  if (!latest || latest.id !== param(req, 'id')) return res.status(409).json({ error: 'Ce questionnaire n’est plus ouvert.' });
  if (latest.completedAt) return res.status(409).json({ error: 'Questionnaire déjà rempli.' });
  const answers = parseAnswers(latest.questions as unknown as Question[], req.body?.answers);
  if ('error' in answers) return res.status(400).json(answers);

  const updated = await prisma.weeklyQuestionnaire.update({
    where: { id: latest.id },
    data: { answers: answers as Prisma.InputJsonValue, completedAt: new Date() },
    select: questionnaireSelect,
  });
  const notification = await prisma.notification.create({
    data: { message: `${me.firstName} ${me.lastName} a rempli son questionnaire de la semaine.`, type: 'QUESTIONNAIRE', patientId: me.id },
  });
  io.to(DIETITIANS_ROOM).emit('notifications_changed', { notification });
  io.to(DIETITIANS_ROOM).emit('questionnaire_updated', { patientId: me.id });
  return res.json({ ...updated, weekStart: updated.weekStart.toISOString().slice(0, 10), answerable: false });
});

// Patient : retour de Clara lu (fin du badge « Nouveau »)
app.post('/api/me/questionnaires/:id/read', requireAuth(), requireRole('PATIENT'), async (req, res) => {
  const me = currentUser(req);
  await prisma.weeklyQuestionnaire.updateMany({
    where: { id: param(req, 'id'), patientId: me.id, feedback: { not: null }, feedbackReadAt: null },
    data: { feedbackReadAt: new Date() },
  });
  return res.status(204).end();
});

// Clara : questionnaires d'un patient (archive comprise)
app.get('/api/users/:id/questionnaires', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const patient = await findPatientOrArchive(param(req, 'id'));
  if (!patient) return res.status(404).json({ error: 'Patient introuvable.' });
  return res.json(await listQuestionnaires(patient.id, patient.status === 'ACTIVE'));
});

// Clara : retour écrit sur la semaine { feedback } (vide = retiré), questionnaire rempli d'un patient suivi
app.put('/api/questionnaires/:id/feedback', requireAuth(), requireRole('DIETITIAN'), async (req, res) => {
  const q = await prisma.weeklyQuestionnaire.findUnique({ where: { id: param(req, 'id') }, select: { id: true, patientId: true, completedAt: true } });
  if (!q || !(await findPatient(q.patientId))) return res.status(404).json({ error: 'Questionnaire introuvable.' });
  if (!q.completedAt) return res.status(409).json({ error: 'Le patient n’a pas encore rempli ce questionnaire.' });
  const feedback = optionalText(req.body?.feedback, FEEDBACK_MAX);
  const updated = await prisma.weeklyQuestionnaire.update({
    where: { id: q.id },
    data: { feedback, feedbackAt: feedback ? new Date() : null, feedbackReadAt: null },
    select: questionnaireSelect,
  });
  const payload = { ...updated, weekStart: updated.weekStart.toISOString().slice(0, 10), answerable: false };
  io.to(userRoom(q.patientId)).emit('questionnaire_feedback', payload);
  io.to(DIETITIANS_ROOM).emit('questionnaire_updated', { patientId: q.patientId });
  return res.json(payload);
});

// PDF « Rapport hebdomadaire — Questions » : le patient (rempli) ou Clara
app.get('/api/questionnaires/:id/pdf', requireAuth(), async (req, res) => {
  const me = currentUser(req);
  const where: Prisma.WeeklyQuestionnaireWhereInput =
    me.role === 'DIETITIAN' ? { id: param(req, 'id') } : { id: param(req, 'id'), patientId: me.id, completedAt: { not: null } };
  const q = await prisma.weeklyQuestionnaire.findFirst({ where, include: { patient: { select: { firstName: true, lastName: true } } } });
  if (!q) return res.status(404).json({ error: 'Rapport introuvable.' });
  const pdf = await renderQuestionnairePdf({
    patientName: `${q.patient.firstName} ${q.patient.lastName}`.trim(),
    weekStart: q.weekStart,
    completedAt: q.completedAt,
    questions: q.questions as unknown as Question[],
    answers: q.answers as Answers | null,
    feedback: q.feedback,
    feedbackAt: q.feedbackAt,
  });
  return sendPdf(res, pdf, questionnaireFileName(q.weekStart));
});

// ---------------------------------------------------------------------------
// Erreurs (Express 5 transmet automatiquement les rejets des handlers async)
// ---------------------------------------------------------------------------
app.use((_req, res) => {
  res.status(404).json({ error: 'Route introuvable.' });
});

app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'JSON invalide.' });
  }
  console.error('Erreur serveur :', err);
  return res.status(500).json({ error: 'Erreur serveur.' });
});

// Remplit searchName pour les aliments qui n'en ont pas encore (lignes antérieures à la colonne)
async function backfillSearchNames() {
  const foods = await prisma.food.findMany({ where: { searchName: '' }, select: { id: true, name: true, brand: true } });
  for (const f of foods) {
    await prisma.food.update({ where: { id: f.id }, data: { searchName: normalizeSearch(`${f.name} ${f.brand ?? ''}`) } });
  }
  if (foods.length) console.log(`searchName calculé pour ${foods.length} aliments.`);
}
backfillSearchNames().catch((e) => console.error('Backfill searchName :', e));

// Produits Open Food Facts mis en cache avec le nom de remplacement des modérateurs (avant `obsolete`) :
// on relit la fiche pour retrouver un vrai nom et marquer le produit obsolète.
async function repairPlaceholderFoods() {
  const foods = await prisma.food.findMany({ where: { source: 'OPEN_FOOD_FACTS', obsolete: false }, select: { id: true, name: true, barcode: true } });
  let repaired = 0;
  for (const f of foods.filter((x) => OFF_PLACEHOLDER.test(x.name) && x.barcode)) {
    const data = await fetchJson(`https://fr.openfoodfacts.org/api/v2/product/${encodeURIComponent(f.barcode!)}.json`).catch(() => null);
    const foodData = data?.status === 1 ? offProductToFood(data.product, f.barcode!) : null;
    if (!foodData) continue;
    const { barcode: _barcode, ...update } = foodData;
    await prisma.food.update({ where: { id: f.id }, data: update });
    repaired++;
  }
  if (repaired) console.log(`${repaired} produit(s) Open Food Facts obsolète(s) renommé(s).`);
}
repairPlaceholderFoods().catch((e) => console.error('Réparation des fiches Open Food Facts :', e));

const PORT = Number(process.env.PORT) || 4000;
httpServer.listen(PORT, () => {
  console.log(`Serveur Backend démarré sur http://localhost:${PORT}`);
  // Questionnaire du dimanche 20 h : vérifié au démarrage puis chaque minute
  const tick = () => sendWeeklyQuestionnaires().catch((err) => console.error('Envoi du questionnaire de la semaine :', err));
  tick();
  setInterval(tick, 60_000);
});
