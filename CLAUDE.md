# NutriApp — plateforme de suivi diététique

Application de suivi nutritionnel : un patient s'inscrit, une diététicienne valide son compte en lui attribuant un NAP (niveau d'activité physique), puis le patient tient son journal alimentaire quotidien (base CIQUAL + Open Food Facts).

## Stack et lancement

- **Docker Compose** : 3 conteneurs — `postgres` (5432), `backend` (4000), `frontend` (3000).
- **Backend** : Node 20 / Express 5 / TypeScript exécuté avec `tsx` (pas de build), Prisma 5 + PostgreSQL 16, Socket.IO.
- **Frontend** : Next.js 14 (App Router), Tailwind, `lucide-react`, `react-hot-toast`, `socket.io-client`.

```bash
make up            # build + démarrage (le backend lance `prisma migrate deploy` au démarrage)
make db-import     # importe CIQUAL (docker compose exec backend npm run db:import-ciqual)
make db-seed       # comptes de test : admin@diet.com (Clara) / patient@test.com — mot de passe password123
make typecheck     # tsc --noEmit backend (strict) + frontend, dans les conteneurs
make db-translate  # retraduit les noms CIQUAL après modification du dictionnaire
make down / make fclean (supprime aussi le volume de la base) / make re
```

Le code est copié dans les images (pas de volume monté) : après une modification, `docker compose up --build -d backend` (ou `frontend`).

Scripts backend (`backend/package.json`) : `start`, `db:migrate` (migrate dev), `db:deploy`, `db:import-ciqual`, `db:translate-ciqual`, `db:seed`, `typecheck`.

`backend/tsconfig.json` est en `module: preserve` + `noEmit` : il ne sert qu'à vérifier les types, `tsx` exécute le code.

## Arborescence utile

```
backend/
  src/server.ts          routes Express + Socket.IO (tout le routage est ici)
  src/auth.ts            middlewares requireAuth / requireRole, toPublicUser
  src/token.ts           JWT HS256 fait main avec node:crypto (pas de lib jsonwebtoken)
  src/nutrition.ts       métabolisme de base (formule de Black) + calcul des objectifs macros
  src/prisma.ts          instance PrismaClient partagée (omit global de users.avatar, preview `omitApi`)
  src/ciqual/parse.ts    détection des colonnes CIQUAL, parsing des valeurs ("4,41", "traces", "< 0,5", "-")
  src/ciqual/translate.ts dictionnaire anglais→français (secours si un code n'a pas de nom officiel)
  src/tags.ts            étiquettes cliniques (TAGS) → nutriments suivis (NUTRIENTS, valeurs de référence), nutrientTargets(user)
  src/renpho.ts          import CSV Renpho Health : détection séparateur / colonnes date et poids (kg ou lb) / format de date (JJ/MM ou MM/JJ décidé sur tout le fichier), heure locale Europe/Paris
  src/aisles.ts          rayon de la liste de courses : ciqualAisle(sous-groupe CIQUAL), offAisle(categories_tags Open Food Facts)
  src/dayCheck.ts        pastille du journal de la veille (checkYesterday, seuils DAY_CHECK), jour de Paris
  src/search.ts          normalizeSearch (minuscules, sans accents, œ→oe), searchTokens, rankFoods
  ciqual-noms-fr.csv     noms français officiels CIQUAL 2025 (alim_code → alim_nom_fr, ANSES, licence Etalab 2.0)
  importCiqual.ts        import CSV → table foods (upsert idempotent)
  translate-foods.ts     retraduction des noms CIQUAL depuis le CSV
  seed.ts                comptes de test
  prisma/schema.prisma   modèles User (+ tags PatientTag[]), Activity, GlucoseReading, PlannedMeal, Food, DailyLog, MealItem, LoggedRecipe, Recipe, RecipeShare, ShoppingItem, RecipeIngredient, Message, Appointment, Notification, WeightEntry, PatientNote
frontend/src/
  app/page.tsx                 page d'accueil publique (/) : ScrollExpand plein écran (image de fond provisoire Unsplash), boutons « Créer un compte » / « Se connecter » (connecté : « Accéder à mon espace ») ; pas de header
  app/journal/page.tsx         journal du jour du patient (/journal) : post-it, objectifs (bandeau Calories pleine largeur + 4 cartes protéines / glucides / lipides / fibres), grand camembert des objectifs du jour (P/G/L : chaque part proportionnelle à l'objectif en grammes, remplie selon ce qui est mangé, zones vides = reste à manger), activité physique du jour, glycémie, suivi spécifique, journal ; ajout (aliments, hydratation) par le bouton « + »
  app/login, app/register      authentification (register écoute la validation en temps réel)
  app/diet-dashboard/page.tsx  tableau de bord de Clara : notifications, emploi du temps des RDV (Aujourd'hui / Cette semaine / À venir), patients en attente (NAP)
  app/patients/page.tsx        onglet Patients (Clara) : patients suivis avec la pastille du journal d'hier (motifs si rouge) et le bilan « n complets · n à revoir », recherche (nom, email, étiquette, sans accents ni casse) → fiche ; dossier « Clients archivés » (dépliable)
  app/patients/[id]/page.tsx   fiche patient (Clara) : en-tête (photo, étiquettes), stats (poids, IMC, MB, NAP, AET), puis sous-onglets collés sous le bandeau au défilement et gardés dans l'URL (`?tab=`) : **Journal** (`PatientJournal`), **Ajustements** (NAP/AET, repères et macros, étiquettes), **Pesées** (courbe, import Renpho), **Rendez-vous**, **Notes** (post-it, notes privées, fin de prise en charge) ; client archivé : Journal, Pesées et Notes en lecture seule
  app/history/page.tsx         onglet Historique du patient (HistoryView)
  app/planning/page.tsx        onglet Planning du patient : semaine (lundi → dimanche, navigation), 4 repas par jour, recettes (portions) ou aliments (grammes), total kcal du jour en rouge au-delà de l'AET ; « Mangé » → journal ; recopier la semaine précédente ; ajouter la semaine à la liste de courses
  app/shopping/page.tsx        onglet Liste de courses du patient (à acheter, rangé par rayon / dans le panier, cocher, retirer, vider)
  app/progress/page.tsx        onglet Progression du patient (stats, WeightPanel, pesées maison)
  app/messages/page.tsx        onglet Discussions : fil privé patient ↔ Clara (Clara : liste des patients, ?with=<id>) + panneau des rendez-vous ; recette reçue : `LearnRecipeButton`
  app/recipes/page.tsx         onglet Recettes (recherche par nom, filtres catégorie et étiquettes) — Clara : ses recettes en vignettes ; patient : galerie circulaire plein écran (RecipeCarousel ; vignettes sans WebGL2), filtre par origine (Toutes / Envoyées par Clara / Mes recettes), `?recipe=<id>` : galerie centrée sur cette recette ; app/recipes/[id] : vue détaillée (photo, valeurs par portion, ingrédients, préparation, ajout au journal ; auteur : photo, catégorie, étiquettes, suppression) ; app/recipes/create : création (tous, photo et étiquettes facultatives)
  lib/api.ts       apiUrl + apiFetch (TOUS les appels backend passent par là)
  lib/session.ts   session {user, token} dans localStorage + hook useSession()
  lib/socket.ts    connectSocket(token) ; useSocketEvent(event, handler) sur une connexion partagée (header, discussions, RDV), disconnectSharedSocket() à la déconnexion
  lib/image.ts     toSquareJpeg (avatar 256×256) et toCoverJpeg (photo de recette 4:3, 800×600) avant envoi
  lib/authImage.ts useAuthImage(path, version) : images protégées chargées en blob avec le token (avatars, photos de recette), cache par version ; loadAuthImage (même cache, hors React)
  lib/gauge.ts     useGaugePop(full) + gaugeStyle(couleur) : bulle de jauge remplie (classes `.gauge-full` / `.gauge-pop` de globals.css)
  lib/barcode.ts   startBarcodeScan(video, onCode) → stop : BarcodeDetector natif, sinon @zxing/browser (chargé à la demande) ; à remplacer par @capacitor-mlkit/barcode-scanning dans l'appli mobile. Caméra : HTTPS ou localhost uniquement
  lib/search.ts    normalizeSearch (copie de celle du backend), matchesSearch(nom, saisie normalisée), useDebounced(valeur, délai)
  lib/cn.ts        cn(...) = twMerge(clsx(...))
  lib/types.ts     types partagés, MEAL_LABELS, portionMacros, sumMacros, todayKey, bmi/bmiCategory
  components/Header.tsx        bandeau attaché en haut de l'écran (sticky, aussi dans theme-style.css) ; publie sa hauteur dans la variable CSS `--header-h` pour les barres collantes placées dessous (sous-onglets de la fiche) ; navigation : Clara = 4 onglets ; patient = Journal, menu « Mon suivi » (NavMenu), Discussions
  components/NavMenu.tsx       menu déroulant de la navigation (Historique, Planning, Recettes, Liste de courses, Progression) : le bouton prend le nom de l'onglet ouvert ; clavier ↑/↓/Début/Fin/Échap, clic extérieur ; habillé en feuille crème par theme-style.css (`[role='menu']`, `button[data-active]`)
  components/WeightChart.tsx   courbe de poids SVG (cabinet en vert, maison en lilas pointillé ; réticule + infobulle)
  components/ActivitiesCard.tsx activité physique du jour (éditable sur le journal, raccourcis = activités récentes ; lecture seule : fiche)
  components/WeightPanel.tsx   pesées : ajout, courbe, liste avec la source ; fiche (cabinet) et Progression (maison) ; sans `addPath` : lecture seule
  components/RenphoImport.tsx  fiche : import d'un export CSV Renpho → aperçu (erreurs, doublons, cases à décocher) → pesées du cabinet
  components/NutrientTracking.tsx  jauges des nutriments suivis (plafond « max » / objectif « min »), patient et Clara
  components/NutritionSettingsPanel.tsx  fiche : répartition des macros, fibres, repères (surcharges par patient)
  components/AppointmentsPanel.tsx  RDV à double accord (proposer, accepter, refuser, autre date, annuler ; objectifs édités par Clara) ; dates choisies avec SlotPicker
  components/BarcodeScanner.tsx  scan caméra d'un code-barres → `GET /api/foods/search?barcode=` (produit introuvable : « Créer le produit » / scanner un autre / chercher par nom ; panne réseau : réessayer, sans création ; saisie manuelle du code en secours) ; exporte CustomFoodForm (étiquette nutritionnelle UE, aussi proposé quand un code tapé dans la recherche est introuvable)
  components/SlotPicker.tsx    sélecteur de créneaux (inspiré de 21st.dev) : semaine → jour → créneau de 30 min, lun–ven 9 h–19 h (constantes `CABINET_*`, à valider avec Clara), créneaux pris barrés (`/api/appointments/busy`), « Autre horaire… » = saisie libre
  components/PatientJournal.tsx onglet Journal de la fiche : journal d'un jour en tableau (repas → aliments, recettes et leurs ingrédients, kcal / P / G / L / fibres ; total, objectif, % objectif, part des kcal ; hydratation, activité, glycémie ; suivi spécifique), en direct (`log_updated`) pour aujourd'hui ; bouton « Historique » : tableau des jours renseignés par semaine, un clic ouvre le jour dans le même tableau
  components/HistoryView.tsx   historique du patient (onglet Historique) regroupé par semaine (moyennes kcal / eau, durée d'activité du jour), détail d'un jour au clic (aliments, activités, glycémie)
  components/HydrationCard.tsx  carte hydratation (verre, appréciation) ; éditable dans l'onglet Hydratation du panneau « + » du journal, lecture seule sur la fiche ; `className` pour l'habillage ; `immersive` (panneau « + ») : sans verre, % de l'objectif `HYDRATION_GOAL` (1,5 L) en grand
  components/LiquidFill.tsx     eau animée (canvas) qui remplit son parent jusqu'à `level` 0 → 1 : ressort amorti, vagues agitées pendant la montée, bulles ; figée si prefers-reduced-motion. Remplit tout le panneau « + » dans l'onglet Hydratation (inspiré de ui.wensity.com liquid-loading-animation)
  components/GlucoseCard.tsx    relevés de glycémie du jour (g/L, moment, heure ; repères indicatifs `glucoseLevel`) ; journal si étiquette Diabète, fiche, détail de l'historique
  components/PlanningWeek.tsx  WeekNav, WeekGrid (7 jours × 4 repas ; sans callbacks : lecture seule), helpers mondayOf / addDays
  components/AddToJournal.tsx  journal : bouton flottant « + » → panneau (portail) Aliments / Hydratation, quantité + repas ; Ctrl/⌘+K l'ouvre sur les aliments ; exporte FoodSearch (palette : ↑/↓ + Entrée, groupes CIQUAL / Open Food Facts, « Récents » en localStorage `nutriapp_recent_foods`, bouton de scan de code-barres, code tapé = recherche `?barcode=`), FoodNotice (fiche obsolète / produit saisi à la main, aussi dans le planning), RecipeList, MealSelect, MacroPreview (réutilisés par le planning)
  components/RecipeCard.tsx    carte recette des Discussions (lien « Voir », ou `actions` ; `footer` : bouton « Apprendre la recette » du patient) ; exporte CategoryBadge, RecipeTags (lecture seule, ou éditeur enregistré à chaque clic pour l'auteur), TagPicker et LogRecipeForm (« Ajouter à mon journal alimentaire »)
  components/AddToShopping.tsx AddRecipeToShopping (portions) / AddIngredientsToShopping (éditeur)
  components/RecipePhoto.tsx   photo de recette (ou aplat à la toque)
  components/DayJournal.tsx    journal du jour regroupé par repas ; recette consommée = encart (total, barre P/G/L, ingrédients dépliables) ; `compact` : version allégée de la fiche patient (lignes simples, recette = ligne à la toque dépliable)
  components/Avatar.tsx        photo de profil chargée en blob avec le token (cache par id + avatarUpdatedAt), initiales sinon
  components/CircularGallery.tsx  composant React Bits (WebGL2, sans dépendance) + CircularGallery.css : cartes en arc, glisser / flèches ; adapté : `loop={false}` (liste finie, chaque élément une fois), `startIndex`, `openOnClick={false}` = clic sur une carte → centrée, clic sur la carte centrale → onItemClick ; titres à la largeur de la carte (2 lignes) ; molette verticale laissée à la page ; pas de loseContext au démontage (StrictMode) ; libellés FR
  components/RecipeCarousel.tsx   galerie des recettes du patient (remplit son parent ; démarre sur `focusId` ou sur la recette du milieu) : photos en blob (ou vignette à la toque aux couleurs du thème), clic sur la recette centrale → /recipes/[id], bandeau de la recette centrale (origine, catégorie, kcal / portion, « Voir la recette ») ; exporte useWebGL2
  components/ScrollExpand.tsx  composant React Bits (@react-bits/ScrollExpand-JS-CSS) converti en TSX + ScrollExpand.css : cadre arrondi qui s'agrandit au défilement, encart (children) révélé à la fin
  components/DayCheckPill.tsx  pastille du journal de la veille (verte / rouge + motifs / grise) : liste des patients et en-tête de la fiche
  components/Empty.tsx         état vide (icône sur tuiles en éventail, titre, aide, actions ; `compact` dans une carte) — inspiré de 21st.dev ; journal, historique, recettes, courses, discussions, patients
```

## Conventions à respecter

- **Appels API côté front** : toujours `apiFetch(path, { method, body })` depuis `@/lib/api`. Il ajoute le header `Authorization: Bearer <token>`, sérialise le JSON, lève une `ApiError`, et en cas de 401 vide la session et redirige vers `/login`. Ne pas faire de `fetch('/api/...')` relatif : il n'y a plus de rewrite Next (dans le conteneur, `localhost:4000` pointait vers le frontend lui-même).
- **Session** : `useSession()` / `getSession()` / `setSession()` / `clearSession()` dans `@/lib/session` (clé localStorage `nutriapp_session`). Les pages protégées redirigent elles-mêmes vers `/login` quand `ready && !session`.
- **Auth backend** : chaque route métier est derrière `requireAuth()` (+ `requireRole('DIETITIAN')` si besoin). L'utilisateur courant s'obtient avec `currentUser(req)` — ne jamais faire confiance à un id d'utilisateur envoyé dans le body (auteur de recette, expéditeur de message, etc.).
- **Comptes ARCHIVED** (fin de prise en charge) : connexion et routes « patient » normales, mais `resolveCorrespondent` renvoie null (Discussions, RDV fermés). Côté Clara, `findPatient` ne trouve que les patients `ACTIVE` (toute écriture sur la fiche) ; `findPatientOrArchive` sert aux lectures (fiche, historique, journaux) figées à `archivedAt`.
- **Comptes PENDING** : un patient non validé ne peut pas se connecter (403 `code: 'PENDING'`). À l'inscription il reçoit quand même un token, utilisable seulement pour `/api/auth/me` (`requireAuth({ allowPending: true })`) et le socket.
- **Socket.IO** : le client s'authentifie via `io(url, { auth: { token } })`. Le serveur place chaque socket dans la room `user:<id>`, et les diététiciennes dans `dietitians`. Toujours émettre vers une room (`io.to(...)`), jamais `io.emit` à tout le monde. Événements : `new_patient`, `notifications_changed`, `log_updated` (`{ patientId }`, à chaque modification du journal d'un patient : la fiche ouverte recharge le journal du jour) (diététiciennes) ; `patient_validated`, `patient_archived` (`{ user }` : le `Header` met la session à jour et retire l'onglet Discussions), `reminder_updated`, `targets_updated` (`{ user, nutrientTargets }`, après ajustement NAP/AET, pesée ou changement d'étiquettes), `new_message` (vers le destinataire **et** l'expéditeur), `messages_read` (`{ readerId, senderId, readAt }`), `appointment_updated` (vers les deux parties du RDV), `appointment_notice` (`{ appointmentId, status, message }`, vers l'autre partie seulement : toast global affiché par le `Header`). Côté front, préférer `useSocketEvent` à une nouvelle connexion.
- **Express 5** : les erreurs des handlers async remontent toutes seules au middleware d'erreur en fin de `server.ts` (pas besoin de try/catch partout).
- **Dates du journal** : clé `AAAA-MM-JJ` en date **locale** côté front (`todayKey()`), stockée en `@db.Date` (minuit UTC) côté back via `parseDay()`.

## Routes API

- Auth : `POST /api/auth/register` (champ `photo` obligatoire, data URL), `POST /api/auth/login` → `{ user, token }` ; `GET /api/auth/me` → `{ user, nutrientTargets }` ; `PUT /api/auth/me/avatar` `{ photo }`.
- Photos : `GET /api/users/:id/avatar` (binaire ; soi-même ou la diététicienne).
- Aliments : `GET /api/foods/search?q=` (base locale, puis Open Food Facts si < 5 résultats, mis en cache) ou `?barcode=` ; `POST /api/foods` `{ barcode, name, brand?, calories, proteins, carbs, fats, fiber?, saturatedFat?, sugars?, salt? }` (produit saisi à la main depuis l'emballage, `source: CUSTOM`, privé ; 409 si le code existe en public ou chez l'auteur, 400 avec `field`). Recherche sur `foods.searchName` (nom + marque normalisés : sans accents ni casse, « pates » trouve « Pâtes », « oeufs » trouve « Oeuf ») : chaque mot tapé doit commencer un mot du nom (« riz cuit » → « Riz blanc, cuit »), pluriel final s/x ignoré ; sous-chaînes en complément. Tri (`rankFoods`, `src/search.ts`) : nom qui commence par la saisie, puis tous les mots retrouvés, puis le plus de mots tapés retrouvés tels quels, CIQUAL d'abord, noms courts d'abord. Open Food Facts : API `search.openfoodfacts.org` (l'ancien `/cgi/search.pl` répond 503).
- Journal : `GET /api/logs/:date` → `{ date, items, water, glucose, activities }` (chaque item porte `loggedRecipe` ou null ; `water` en litres ou null ; `glucose` : relevés du jour ; `activities` : `[{ id, name, minutes }]`), `POST /api/logs/:date/activities` `{ name, minutes }` (5 min – 24 h, 20 par jour ; émet `log_updated`), `DELETE /api/activities/:activityId`, `GET /api/me/activities/recent` → `[{ name, minutes }]` (raccourcis : activités déjà saisies, une par nom, 8 max), `POST /api/logs/:date/glucose` `{ value, moment, time }` (étiquette Diabète requise, 403 sinon), `DELETE /api/glucose/:readingId`, `PUT /api/logs/:date/water` `{ liters }` (0–10, null efface ; émet `log_updated`), `GET /api/history` → `[{ date, water, glucose (nombre de relevés), activityMinutes, items, calories, proteins, carbs, fats, fiber }]` (jours renseignés, du plus récent ; agrégé en SQL par `historyOf`), `POST /api/logs/:date/items` `{ foodId, weightInGrams, mealType? }`, `DELETE /api/logs/items/:itemId` (une recette vidée de tous ses ingrédients disparaît), `DELETE /api/logs/recipes/:loggedRecipeId` (retire une recette consommée), `DELETE /api/logs/:date` (vide la journée).
- Diététicienne : `GET /api/users/pending`, `GET /api/users/patients` (suivis, chacun avec `yesterday` : `{ status: 'ok' | 'alert' | 'none', date, calories, reasons }`), `GET /api/users/archived`, `POST /api/users/:id/archive` (fin de prise en charge), `POST /api/users/:id/validate-nap` `{ nap }` (1–3), `PUT /api/users/:id/reminder` `{ reminder }`, `GET /api/notifications?unread=true`, `PATCH /api/notifications/:id/read`, `POST /api/notifications/read-all`.
- Fiche patient (diététicienne) : `GET /api/users/:id` → `{ patient (+ `yesterday`, null pour une archive), weights, notes, nutrientTargets, settings }` ; `PUT /api/users/:id/nutrition-settings` `{ macros?: { protein, carb, fat } | null, fiber?: number | null, nutrients?: { clé: number | null } }` (null = retour au standard) → `{ patient, nutrientTargets, settings }`, émet `targets_updated` ; `GET /api/tags` (catalogue) ; `PUT /api/users/:id/tags` `{ tags: string[] }` → `{ patient, nutrientTargets }` ; `GET /api/users/:id/logs/:date` (journal du patient + hydratation, lecture seule), `GET /api/users/:id/history` ; `PUT /api/users/:id/nutrition` `{ nap }` ou `{ aet }` ; `POST /api/users/:id/weights` `{ weight, date? }` (cabinet), `POST /api/users/:id/weights/import` `{ csv, dryRun? , lines? }` (export Renpho : aperçu `{ rows: [{ line, date, weight, error?, duplicate }], dateColumn, weightColumn }`, puis import des lignes listées → `{ imported }`), `DELETE /api/users/:id/weights/:entryId` ; patient : `GET /api/me/weights`, `POST /api/me/weights` `{ weight, date? }` (maison), `DELETE /api/me/weights/:entryId` (maison seulement) ; `POST /api/users/:id/notes` `{ content }`, `PUT|DELETE /api/notes/:noteId`.
- Discussions : `GET /api/messages/conversations` (dernier message + non lus ; Clara : tous ses patients validés), `GET /api/messages/unread` → `{ count }`, `GET /api/messages?with=<patientId>` → `{ with, messages }` (200 derniers), `POST /api/messages` `{ content, to?, recipeId? }` (recipeId : Clara, une de ses recettes ; le texte devient facultatif), `POST /api/messages/read` `{ with? }`. Pour un patient, l'interlocuteur est toujours Clara (`with`/`to` ignorés).
- Rendez-vous : `GET /api/appointments` (`?patientId=` pour Clara ; 30 derniers jours + à venir), `GET /api/appointments/busy?from=<ISO>[&patientId=]` → `[{ date, own }]` (RDV proposés/confirmés de l'agenda de Clara sur 7 jours, anonymes ; `own` = RDV du patient concerné), `POST /api/appointments` `{ date, notes?, patientId? }`, `POST /api/appointments/:id/respond` `{ action: 'accept'|'decline'|'counter', date?, notes? }`, `POST /api/appointments/:id/cancel`, `PUT /api/appointments/:id/objectives` `{ objectives }` (Clara).
- Recettes : `GET /api/recipes` (Clara : les siennes ; patient : les siennes + celles de Clara qu'il a apprises, `creatorId` pour distinguer), `POST /api/recipes` `{ name, servings, category?, tags?, photo?, instructions?, ingredients: [{ foodId, weightInGrams }] }` (tous ; `category` : `BREAKFAST` | `SNACK` | `MEAL`, défaut `MEAL` ; `tags` : valeurs de `RecipeTag`), `GET /api/recipes/:id` (recette visible : `visibleRecipe`), `POST /api/recipes/:id/learn` (patient : recette que Clara lui a envoyée dans un message → `RecipeShare`, idempotent ; 404 sinon), `GET /api/recipes/:id/photo` (binaire), `PUT /api/recipes/:id/photo` `{ photo: data URL | null }` (son auteur), `PATCH /api/recipes/:id` `{ category?, tags? }` (son auteur seulement ; 404 sinon), `DELETE /api/recipes/:id` (son auteur), `POST /api/recipes/:id/log` `{ date, mealType?, portions? }` (sa recette ou une recette reçue : crée un `LoggedRecipe` + un `MealItem` par ingrédient, grammes × portions / servings).
- Planning : `GET /api/planning?from=AAAA-MM-JJ` (7 jours), `POST /api/planning` `{ date, mealType, recipeId, portions? }` ou `{ date, mealType, foodId, grams }` (30 par jour max), `DELETE /api/planning/:id`, `POST /api/planning/:id/log` (ajoute au journal de son jour, marque `loggedAt`, 409 si déjà fait), `POST /api/planning/copy-previous` `{ from }`, `POST /api/planning/shopping` `{ from }` → `{ added }` (ingrédients de la semaine → `addToShopping`).
- Liste de courses : `GET /api/shopping`, `POST /api/shopping/recipes/:id` `{ portions? }` (recette visible, défaut = recette entière), `POST /api/shopping` `{ items: [{ foodId, grams }] }` (éditeur de recette), `PATCH /api/shopping/:itemId` `{ checked }`, `DELETE /api/shopping/:itemId`, `DELETE /api/shopping` (`?checked=true` : seulement les cochés). Chaque réponse d'écriture renvoie la liste à jour.
- Autres : `GET /api/health`.

## Règles métier

- **Une seule diététicienne : Clara** (`admin@diet.com`, `firstName: 'Clara'`, `lastName` vide). Le seed supprime tout autre compte `DIETITIAN`. Aucun patient en base n'est réel : les données peuvent être réinitialisées librement.

- **Métabolisme de base** (inscription, formule de Black et al.) : `MB_MJ = k × P^0.48 × T^0.5 × A^-0.13` avec k = 1,083 (homme) / 0,963 (femme), T en mètres (une taille > 3 est considérée en cm) ; MB_kcal = MB_MJ / 0,004184.
- **Validation NAP** : AET = MB × NAP → `targetCalories` ; le NAP est stocké dans `users.nap`.
- **Ajustement à tout moment** (fiche patient) : Clara modifie le NAP (→ AET = MB × NAP) ou saisit directement l'AET (→ NAP = AET / MB, stocké non arrondi pour conserver l'AET exacte). Macros recalculées, `targets_updated` émis au patient. Helper : `recomputeProfile` (`src/nutrition.ts`).
- **Pesées** (`weight_entries`, `source` : `CABINET` | `HOME`) : une pesée du cabinet est créée à l'inscription. `users.weight` = la pesée **du cabinet** la plus récente (`syncWeightFromHistory`) ; ajouter ou supprimer une pesée du cabinet recalcule MB → AET (NAP inchangé) → macros. Les pesées **maison** (patient, onglet Progression) sont affichées en lilas et ne recalculent rien pour l'instant. Une pesée datée d'un jour passé est enregistrée à midi UTC (`parseWeighing`). On ne peut pas supprimer la dernière pesée du cabinet ; le patient ne supprime que ses pesées maison.
- **Activité physique du jour** (`activities` : jour, nom libre + durée en minutes, 20 par jour) : saisie par le patient sur son journal (raccourcis : ses activités récentes, pas de liste « habituelle » séparée), visible par Clara sur la fiche (journal du jour, en direct) et dans l'historique (patient et fiche). « Vider la journée » ne l'efface pas.
- **IMC** = poids / taille², classes OMS (`bmiCategory`), calculé côté front.
- **Post-it** : `users.pinnedReminder`, unique par patient, édité dans la fiche, affiché en post-it (classe CSS `.postit`) sur l'accueil du patient.
- **Photo du visage** : obligatoire à l'inscription (400 sinon). Recadrée en 256×256 JPEG dans le navigateur, envoyée en data URL (`express.json` limité à 1 Mo), vérifiée côté serveur (`parseAvatar` : JPEG/PNG/WebP, ≤ 500 Ko, signature binaire), stockée en `bytea` (`users.avatar` + `avatarMime`). `avatar`/`avatarMime` ne sortent jamais dans `toPublicUser` ; `avatarUpdatedAt` est public (présence + clé de cache). Le patient change sa photo en cliquant sur son avatar dans le header. Les comptes du seed n'ont pas de photo (initiales).
- **Étiquettes** (`users.tags`, enum `PatientTag`) : posées/retirées par Clara sur la fiche (enregistrées à chaque clic), affichées en mémo sous le nom du patient et dans la liste du tableau de bord. Chaque étiquette active le suivi de nutriments (catalogue et correspondances dans `src/tags.ts` : MCV → sel, AGS ; insuffisance rénale → sel, potassium ; diabète → glucides, sucres ; cholestérol → AGS ; troubles du cycle / végétarien / végane → fer ; fumeur → vit. C ; pré-conception → B9 ; femme enceinte → B9, fer (ajout) ; enfant / ostéoporose / ménopause / sportif → vit. D, calcium). Le patient voit les jauges « Suivi spécifique » sur son journal, Clara les voit sur la fiche (journal du jour du patient). Repères standard validés par Clara (`NUTRIENTS`, `src/tags.ts`) : sel ≤ 5 g, AGS ≤ 12 % AET, sucres ≤ 10 % AET (provisoire, fiche de Clara attendue), glucides ≤ objectif glucides, potassium ≤ 3 500 mg, fer ≥ 16 mg (F) / 11 mg (H), vit. C ≥ 110 mg, B9 ≥ 330 µg, vit. D ≥ 15 µg, calcium ≥ 950 mg. **Surcharge par patient** (`users.nutrientOverrides`, JSON `{ clé: valeur }`, AGS et sucres en % de l'AET, les autres dans leur unité ; absente = standard) réglée par Clara sur la fiche ; la jauge signale « Repère personnalisé ». Plusieurs étiquettes sur le même nutriment → un seul suivi qui liste ses étiquettes. Les seuils dépendant de l'AET suivent les ajustements NAP/AET. Pas d'alerte pour l'instant.
- **Micronutriments des aliments** (`foods` : `saturatedFat`, `sugars`, `salt` en g ; `potassium`, `iron`, `vitaminC`, `calcium` en mg ; `folate`, `vitaminD` en µg, pour 100 g) : importés de CIQUAL (colonnes détectées dans `src/ciqual/parse.ts`, `make db-import` pour remplir une base existante) et d'Open Food Facts (`offMicros`, g → mg/µg ; les produits mis en cache avant cette version n'en ont pas). `null` = valeur inconnue (fréquent dans CIQUAL, ex. B9 : 1 507 aliments renseignés sur 3 341) : comptée 0 mais signalée « n aliments sans donnée » sous la jauge.
- **Discussions privées** : uniquement entre un patient validé et Clara (`resolveCorrespondent`) ; 2 000 caractères max ; `messages.readAt` sert aux badges non lus (header, liste de Clara) et à l'indication « Lu ». Le fil est marqué lu à l'ouverture, à la réception si l'onglet est visible, et au retour sur l'onglet.
- **Rendez-vous à double accord** : statuts `PROPOSED` → `CONFIRMED` | `DECLINED`, et `CANCELLED`. `proposedById` = auteur de la dernière proposition : seule l'autre partie peut accepter / refuser / proposer une autre date (la contre-proposition change `date` et `proposedById`, le statut reste `PROPOSED`). Annulation : sa propre proposition en attente, ou un RDV confirmé (par l'une ou l'autre partie). Dates futures, un an maximum. `objectives` : objectifs du RDV fixés par Clara, visibles par le patient (Discussions). L'autre partie reçoit un toast en direct (`appointment_notice`) pour une proposition, une réponse ou une annulation ; quand le patient agit, Clara reçoit en plus une notification `APPOINTMENT` persistante (tableau de bord). Le patient n'a pas de notification persistante (seulement le toast et la mise à jour des panneaux). Les propositions dont la date est passée apparaissent « expiré sans réponse » dans l'historique.
- **Ajustement AET** : l'AET saisie doit être dans [MB × 1 ; MB × 3] (NAP 1,0 – 3,0) ; l'erreur 400 est formulée en kcal avec la plage du patient (`field: 'aet'`, `range`), affichée sous le champ de la fiche (qui montre aussi la plage autorisée).
- **Recettes** : créées par Clara ou par le patient (pour lui seul), avec un nombre de portions (`recipes.servings`) et une catégorie (`recipes.category` : petit-déjeuner / collation / repas, choisie à la création, modifiable par l'auteur depuis la carte). **Étiquettes de tri** (`recipes.tags`, enum `RecipeTag` : printemps, été, automne, hiver, rapide, protéinée, légère, index glycémique bas, riche en fibres, végétarienne, sans gluten ; libellés `RECIPE_TAG_LABELS` dans `lib/types.ts`) : posées à la création ou sur la vue détaillée **par l'auteur seulement** (Clara pour ses recettes, chaque patient pour les siennes) ; le patient voit celles des recettes reçues en lecture seule. L'onglet Recettes (Clara et patient) a une **recherche par nom** (sans accents ni casse : chaque mot tapé doit se retrouver dans le nom ; appliquée 300 ms après la frappe, la galerie du patient étant remontée à chaque changement de filtre ; si elle exclut la recette de `?recipe=`, la galerie démarre au milieu) et filtre par catégorie (pastilles avec compteurs) et par étiquettes (seules les étiquettes utilisées sont proposées ; plusieurs = la recette doit toutes les avoir), filtres appliqués à toutes les sections ; consommer une recette propose le repas correspondant (repas → déjeuner avant 16 h, dîner après). Seule Clara partage, dans les Discussions (bouton toque sous le fil → message avec `recipeId`) ; la carte du fil affiche ingrédients et valeurs par portion, et côté patient un seul bouton **« Apprendre la recette »** (`POST /api/recipes/:id/learn`) : il crée le `RecipeShare` (recette, patient) puis ouvre l'onglet Recettes, galerie centrée sur elle (`/recipes?recipe=<id>`) ; « Voir la recette » (vue détaillée) si déjà apprise. Une recette envoyée mais pas apprise n'est ni dans l'onglet Recettes ni consultable (404). Les recettes apprises se retrouvent par `recipe_shares`, **pas par les messages** (le patient les garde même sans accès aux Discussions). Le patient consomme une recette (la sienne ou une apprise) depuis l'onglet Recettes (vue détaillée) → journal du jour ; plus depuis le fil. Supprimer une recette laisse le message (« Recette supprimée ») et les consommations passées.
- **Photo de recette** : facultative (création ou vue détaillée), recadrée en 4:3 dans le navigateur, mêmes contrôles que l'avatar (`parseImage`), stockée en `bytea` (`recipes.photo` + `photoMime`, exclue des requêtes par défaut via l'`omit` de `src/prisma.ts`) ; `photoUpdatedAt` public (présence + clé de cache).
- **Liste de courses** (`shopping_items`, une ligne par (patient, aliment)) : « À acheter » rangé par rayon (`foods.aisle`, enum `ShoppingAisle`) dans l'ordre **Protéines, Légumes, Fruits, Épicerie, Crémerie, Autres**. Rayon dérivé à l'import CIQUAL du sous-groupe (`foods.ciqualGroup` = `alim_ssgrp_code` ; `make db-import` pour remplir une base existante) et, pour Open Food Facts, des `categories_tags` (`src/aisles.ts` ; produits mis en cache avant cette version et produits saisis à la main : « Autres »). Œufs → Protéines ; lait, beurre, crème, margarine → Crémerie ; légumineuses, fruits à coque, céréales, huiles, sucreries → Épicerie ; boissons, plats préparés, glaces → Autres. Les quantités s'ajoutent (`addToShopping`) ; ajouter un aliment déjà coché le remet « à acheter ». Boutons « Ajouter à ma liste de courses » : vue détaillée (portions au choix) et éditeur de recette (ingrédients en cours), patient seulement.
- **Planning alimentaire** (`planned_meals` : jour, repas, nom figé, recette + portions **ou** aliment + grammes, `loggedAt`) : construit par le patient (onglet Planning, y compris archivé), avec ses recettes et celles reçues de Clara. « Mangé » (jours passés et aujourd'hui) passe par `logRecipe` (même logique que `POST /api/recipes/:id/log`) ou crée une ligne d'aliment. Une recette supprimée reste dans le planning (« recette supprimée ») sans pouvoir être ajoutée au journal ni à la liste. Liste de courses globale = somme des ingrédients de la semaine (quantités ajoutées à la liste existante). Le planning n'apparaît pas sur la fiche de Clara.
- **Recette consommée** (`logged_recipes`) : nom et portions figés, `recipeId` passe à NULL si la recette est supprimée ; ses `MealItem` (`loggedRecipeId`, cascade) restent comptés comme des aliments normaux (macros, nutriments suivis) mais sont regroupés dans un encart sur le journal. Un ingrédient peut être retiré seul (« je n'en ai pas mangé »).
- **Pastille du journal de la veille** (Clara : liste des patients, en-tête de la fiche ; `src/dayCheck.ts`) : calculée à la demande sur la veille du jour de Paris. **Verte** : kcal entre 60 % et 120 % de l'AET et aucune macro (P/G/L) au-delà de 150 % de son objectif. **Rouge**, avec les motifs en une phrase chacun : aucun aliment saisi, journal incomplet (< 60 %), dépassement (> 120 %), macro trop élevée. **Grise** : inscrit aujourd'hui. Seuils provisoires (`DAY_CHECK`), à valider avec Clara.
- **Notes privées** (`patient_notes`) : visibles et modifiables par Clara seulement, jamais renvoyées au patient.
- **Macros** (`computeTargets` / `macroSettings`, `src/nutrition.ts`) : protéines 15 %, glucides 50 %, lipides 35 % de l'AET, fibres 25 g/j (`MACRO_STANDARD`, `FIBER_STANDARD`) ; grammes = kcal × % ÷ 4 (÷ 9 pour les lipides). Surcharges par patient : `users.macroProteinPct/CarbPct/FatPct` (les trois ou aucune, total 100 %) et `fiberGoal` ; null = standard. Objectifs stockés dans `targetProteins/Carbs/Fats/Fiber`, recalculés par `recomputeProfile(…, settings)` (NAP/AET, pesée, réglages). Pas d'objectif « perte de poids / prise de masse ».
- **Hydratation** (`daily_logs.waterLiters`) : saisie par le patient dans le panneau « + » du journal (onglet Hydratation : +0,25 L / +0,5 L ou total, modifiable), appréciation `hydrationLevel` : < 1 L insuffisant, ≥ 1 L correct, ≥ 1,5 L satisfaisant ; visible en lecture seule sur la fiche (mise à jour en direct via `log_updated`). « Vider la journée » ne l'efface pas.
- **Glycémie** (`glucose_readings` : jour, heure « HH:MM », valeur en g/L, moment `FASTING` | `BEFORE_MEAL` | `AFTER_MEAL` | `BEDTIME` | `OTHER`) : carte affichée sur le journal si le patient a l'étiquette Diabète (ajout réservé à ces patients côté serveur) ; fiche (journal du jour) et détail de l'historique. Repères indicatifs **provisoires** (laissés tels quels pour l'instant, à revoir avec Clara) : < 0,70 basse ; à jeun / avant repas 0,80–1,30 ; sinon ≤ 1,80. Pas d'alerte.
- **Jauges remplies** : quand une jauge atteint 100 % (bandeau Calories et 4 bulles d'objectifs du journal, jauges du suivi spécifique côté patient et fiche), la bulle se colore entièrement de la couleur de sa jauge (suivi spécifique : couleur de l'état, rose si un plafond est dépassé) avec une animation « pop » au moment où elle se remplit (pas au premier affichage d'une jauge déjà pleine ; désactivée si `prefers-reduced-motion`). Le thème force le fond des petites cartes en `!important` : `.gauge-full` passe par la variable `--gauge` avec une spécificité gonflée (6 classes, au-dessus des 4 classes du thème).
- **Fibres** (`foods.fiber`, g/100 g, 0 si inconnue) : importées de CIQUAL (colonne « Fibres ») et d'Open Food Facts (`fiber_100g`). Affichées comme 5ᵉ macro : carte d'objectif (pas dans le camembert du journal), lignes du journal, résumé de la fiche. Totaux : `sumMacros(items)` (`lib/types.ts`, kcal + macros + fibres).
- **CIQUAL** : `backend/ciqual.csv` est l'export **anglais** (3 484 lignes, 84 colonnes, en-têtes multi-lignes). L'import ignore les aliments sans kcal (143) et stocke le code CIQUAL dans `foods.barcode` sous la forme `CIQUAL-<alim_code>`, ce qui rend l'import ré-exécutable sans doublons. **Noms français officiels** : `backend/ciqual-noms-fr.csv` (extrait de `alim_2025_11_03.xml` de la table Ciqual 2025, recherche.data.gouv.fr, doi:10.57745/RDMHWY), couvre les 3 484 codes ; le dictionnaire mot à mot de `src/ciqual/translate.ts` ne sert qu'en secours. `make db-translate` réapplique les noms (et `searchName`) sur une base déjà importée.
- **Fiches Open Food Facts obsolètes** : OFF répond « trouvé » mais ses modérateurs remplacent le nom par « Code-barres inexistant et/ou fiche incomplète, obsolète ou en doublon » (`OFF_PLACEHOLDER`). `offProductToFood` prend alors un autre nom de la fiche (`product_name_fr`, `product_name`, `abbreviated_product_name_fr`, `product_name_en`…) et pose `foods.obsolete` (aussi si `obsolete: "on"`) ; sans nom utilisable → produit introuvable. Au démarrage, `repairPlaceholderFoods` relit les fiches déjà en cache sous ce nom. Le front affiche « obsolète » dans la recherche et un avertissement « vérifiez les valeurs sur l'emballage ».
- **Produits saisis à la main** (`source: CUSTOM`, `createdById`) : proposés seulement quand un code-barres est vraiment introuvable (base + OFF), valeurs pour 100 g de l'étiquette (kcal, lipides dont AGS, glucides dont sucres, fibres, protéines, sel), contrôles de cohérence côté serveur ; groupe « Produits saisis à la main », avertissement « valeurs non vérifiées ». **Privés** : visibles par leur seul auteur (`visibleFoodWhere` / `findVisibleFood` : recherche, scan, ajout au journal, recette, planning, liste de courses). Leur code est dans `foods.customBarcode` (unique par auteur), `barcode` restant réservé aux fiches publiques : deux patients peuvent créer chacun le même code. Au scan, le produit de l'utilisateur passe avant la base publique. Ils restent lisibles là où ils sont déjà utilisés (journal vu par Clara, recette partagée par Clara).
- **`searchName`** : rempli à l'import CIQUAL, à la mise en cache Open Food Facts et, au démarrage du serveur, pour toute ligne où il est vide (`backfillSearchNames`). Tout nouveau chemin qui crée un `Food` doit le renseigner avec `normalizeSearch`.

## Base de données / migrations

- Migrations : `20261008103148_init`, `20261015170000_sync_schema` (écrite à la main, vérifiée : `migrate dev` ne détecte aucune différence parasite), `20261015175019_patient_profile` (`nap`, `weight_entries`, `patient_notes` + backfill), `20261015175633_avatar`, `20261015181347_food_search_name`, `20261015183000_remove_goal` (écrite à la main : `migrate dev` refuse une perte de données sans confirmation interactive), `20261015184810_patient_tags_micronutrients`, `20261015190000_appointments_agreement_messages_read` (générée avec `prisma migrate diff --script`, faute de mode interactif), `20261016144129_recipe_servings`, `20261016145105_logged_recipes`, `20261017121951_recipe_category`, `20261017224615_nutrition_standards` (surcharges + recalcul SQL des objectifs en 15/50/35), `20261017230522_daily_water`, `20261017231646_recipe_shares` (+ reprise des partages existants depuis les messages), `20261017231925_recipe_photo`, `20261017232622_shopping_list`, `20261017233210_weight_source` (pesées existantes → `CABINET`), `20261017233716_activities`, `20261018083253_patient_archive` (`AccountStatus.ARCHIVED`, `users.archivedAt`), `20261018083650_transit_glucose`, `20261018084256_meal_planning`, `20261020135217_food_obsolete`, `20261020150000_custom_foods_private` (écrite à la main : `customBarcode` + index unique (auteur, code), reprise des produits CUSTOM existants), `20261021084530_recipe_tags`, `20261021090000_recipe_tags_remove_budget_batch` (écrite à la main : type enum recréé sans `BUDGET` / `BATCH_COOKING`, valeurs retirées des recettes), `20261021100000_recipe_tags_gi_fiber` (écrite à la main : ajout `LOW_GI` / `HIGH_FIBER`, retrait de `VEGAN`), `20261021110000_recipe_tag_pregnant` (`PREGNANT`, générée avec `prisma migrate diff --script`), `20261026090000_recipe_tags_remove_pregnant` (écrite à la main : type enum recréé sans `PREGNANT`, valeur retirée des recettes), `20261026091000_remove_transit` (colonne `daily_logs.transit` supprimée), `20261026093000_daily_activities` (`activities.date` ; les activités « régulières » sans date sont supprimées), `20261026095000_food_aisle` (`ShoppingAisle`, `foods.aisle` / `ciqualGroup` ; rayons CIQUAL remplis par `make db-import`).
- **Créer une migration** (Prisma n'est pas installé sur l'hôte) : modifier `schema.prisma`, puis `docker compose cp backend/prisma/schema.prisma backend:/app/prisma/schema.prisma`, `docker compose exec backend npx prisma migrate dev --create-only --name <nom>`, relire le SQL, le rapatrier avec `docker compose cp backend:/app/prisma/migrations/<dossier> backend/prisma/migrations/`, puis `docker compose up --build -d backend` (le démarrage applique `migrate deploy`).
- Le Dockerfile backend installe `openssl` : sans lui, le moteur Prisma ne se charge pas sur Alpine (« Could not parse schema engine response ») et le conteneur redémarre en boucle.
- `backend/.env` sert au développement hors Docker ; il est exclu de l'image (`.dockerignore`), c'est `docker-compose.yml` qui fournit `DATABASE_URL` et `JWT_SECRET` au conteneur.
- `JWT_SECRET` a une valeur de développement par défaut (`docker-compose.yml`) ; à définir dans un `.env` à la racine avant toute mise en ligne. `NODE_ENV=production` sans `JWT_SECRET` fait planter le démarrage, volontairement.

## Thème visuel

- `main` utilise le thème **Paper cutout** (sombre). Les couleurs Tailwind utilisées dans le JSX (`slate` = neutres, `emerald` = accent, `rose`, `amber`, `sky`, `blue`), les arrondis, l'ombre `lg` et les polices passent par des variables CSS : `frontend/src/app/theme.css` (variables), `theme-style.css` (couche décorative chargée après les utilitaires : feuilles de papier, bandeau déchiré, ruban adhésif…), `theme-fonts.ts` (Google Fonts). Écrire le JSX avec ces palettes Tailwind habituelles : le thème s'applique tout seul.
- Autres thèmes en suspens sur `design/bauhaus-shapes`, `design/clay-3d` (vert pâle), `design/pixel-art` (écarté), `design/risograph-print` — aperçu dans le README de chaque branche.

## Pas encore fait / pistes

- Recherche limitée à Open Food Facts en complément de CIQUAL (FatSecret / USDA / Edamam : TODO dans `server.ts`, nécessitent des clés API).
- Le journal ne gère que la journée en cours (pas de navigation entre les jours) → onglet Historique prévu (section suivante).
- Aucun test automatisé (mais `make typecheck` passe sans erreur).

## Spécifications validées par Clara (18/10/2026) — à implémenter

Ces points **priment sur l'état actuel** décrit plus haut. Cocher la Roadmap au fur et à mesure et mettre à jour les sections Arborescence / Routes / Règles métier une fois implémentés.

### Navigation patient

Onglets : **Journal**, **Historique**, **Planning**, **Recettes**, **Liste de courses**, **Progression**, **Discussions** (masqué pour un patient archivé). Dans le header : Journal, menu déroulant « Mon suivi » (Historique → Progression), Discussions.

- **Accueil** (`/`) : page publique d'arrivée. **Journal** (`/journal`, accueil du patient connecté) : fait (journal du jour, bouton « + », hydratation, RDV retirés de l'accueil).
- **Historique** : fait (onglet patient + section de la fiche).
- **Recettes** et **Liste de courses** : faits.
- **Progression** : faite.
- **Activité sportive régulière** : faite.

### Balance Renpho Health (pesées cabinet)

Renpho n'a **pas d'API officielle** : les mesures ne sortent que par l'appli. Pistes, par ordre de préférence :
1. **Import CSV** — *fait* (`src/renpho.ts`, `RenphoImport`) : export des mesures depuis l'appli Renpho Health, puis import sur la fiche patient par Clara → pesées `CABINET`. Parseur tolérant (testé sur des exemples reconstitués : `Time of Measurement,Weight(kg),…` au format AAAA.MM.JJ, export français `;` / virgule décimale, export US en lb avec AM/PM) ; **à valider sur un vrai export de Clara** (format laissé tel quel pour l'instant, à revoir plus tard). Seul le poids est importé (pas la composition corporelle). Doublon = même minute et même poids.
2. **Agrégateur payant** (ex. Vital / Junction) qui expose les données Renpho via API + webhooks.
3. API non officielle rétro-ingénierée (identifiants Renpho de Clara côté serveur) : fragile, déconseillée pour des données de santé.

### Côté Clara

Onglets : **Tableau de bord**, **Patients**, **Recettes**, **Discussions**.

- **Tableau de bord** allégé : notifications, patients en attente de NAP, et un encart **« Emploi du temps »** des rendez-vous en trois sous-sections : **Aujourd'hui**, **Cette semaine**, **À venir** (le reste). La liste des patients suivis quitte le tableau de bord.
- **Patients** (nouvel onglet) : tous les patients suivis, avec **barre de recherche**, accès à leur fiche ; dossier **« Clients archivés »**.
- **Fiche patient** : ajouter l'historique des journaux, l'hydratation, l'activité sportive régulière, les pesées colorées selon la source, le réglage des repères nutritionnels et de la répartition des macros (surcharges par patient).

### Fin de prise en charge (archivage d'un patient)

Clara peut « supprimer » un patient depuis sa fiche (avec confirmation). **Ce n'est pas une suppression du compte** : l'app reste utilisable pour un suivi alimentaire sans but médical.
- Le compte perd son statut de patient suivi (ex. statut `ARCHIVED`) ; il peut toujours se connecter.
- Il **conserve** son journal et son historique, ses recettes créées **et les recettes reçues de Clara** (elles doivent rester accessibles sans passer par les Discussions : ne pas dépendre des messages pour retrouver les recettes reçues).
- Il **perd l'accès aux Discussions** (et aux rendez-vous ; les RDV à venir sont annulés).
- Clara ne voit plus son suivi (plus dans Patients, plus de `log_updated`, plus de messages) ; elle dispose d'une **archive en lecture seule** dans « Clients archivés » (fiche figée à la date d'archivage : infos, pesées, notes privées, historique jusqu'à cette date).
- **Étiquettes** : l'archivage n'y touche pas. Clara les retire elle-même pendant le dernier RDV si elle le souhaite. Le patient **conserve son suivi spécifique** (jauges des nutriments liés aux étiquettes restantes, avec ses repères et macros, surcharges comprises), figé tel qu'au moment de l'archivage.
- **Post-it** : supprimé à l'archivage (`pinnedReminder` vidé).
- *Implémenté* : `POST /api/users/:id/archive` (statut `ARCHIVED`, `archivedAt`, post-it vidé, RDV à venir annulés, messages du patient marqués lus, notifications lues). **Archivage définitif** (validé par Clara) : pas de réactivation. Archive : pesées ≤ `archivedAt`, historique (activités comprises) jusqu'à cette date, notes en lecture seule.

## Retours du 21/10/2026 — à implémenter

Ces points **priment** sur les sections précédentes (Arborescence, Règles métier, Spécifications du 18/10) là où ils les contredisent. Cocher la Roadmap au fur et à mesure et mettre à jour les autres sections une fois implémentés.

### Côté patient

- **Journal — camembert** (*fait*) : supprimer l'encart « Répartition calorique ». À la place, un camembert **beaucoup plus grand**, dont les tranches reprennent les valeurs **en grammes** de la synthèse du jour (protéines, glucides, lipides, fibres), et non plus les kcal (le camembert du journal n'utilise plus les coefficients 4 / 4 / 9 / 2 kcal/g). *Revu ensuite* : le camembert représente ce que le patient **doit** manger — une part par macro (protéines, glucides, lipides ; plus de fibres) proportionnelle à son objectif en grammes, remplie au prorata de ce qui est mangé.
- **Journal — bouton « + »** (*fait*) : retirer l'onglet **Recettes** du panneau (restent Aliments et Hydratation). `RecipeList` reste exporté pour le planning.
- **Activité physique** (*fait* : `activities.date`, raccourcis = activités récentes) : l'encart quitte l'onglet Progression et passe sur le **Journal**. Elle est saisie **pour le jour** (nom + durée), enregistrée avec la journée et affichée dans l'**Historique** (détail du jour, côté patient et sur la fiche de Clara). Modèle à revoir : l'activité doit être rattachée à une date (aujourd'hui `activities` = liste « régulière » sans date). À préciser : garde-t-on la liste des activités habituelles (ex. comme raccourcis de saisie) ?
- **Transit** (*fait*) : supprimé **complètement** — `TransitCard`, carte du journal, fiche, historique, route `PUT /api/logs/:date/transit`, champ `transit` des réponses (`/api/logs/:date`, `/api/history`) et colonne `daily_logs.transit` (migration).
- **Planning** (*fait*) : le compteur de kcal d'une journée s'affiche en **rouge** quand il dépasse l'AET du patient (`targetCalories`, surcharges comprises).
- **Liste de courses** (*fait* : « Autres » en fin de liste ; lait et beurre en Crémerie, œufs en Protéines) : aliments triés par rayon, dans cet ordre : **Protéines**, **Légumes**, **Fruits**, **Épicerie** (féculents secs, huiles, épices), **Crémerie** (yaourts, fromages). Chaque aliment a besoin d'un rayon : aucun groupe n'est stocké aujourd'hui dans `foods` → importer le groupe CIQUAL (`alim_grp_code` / `alim_ssgrp_code`) et dériver le rayon des catégories Open Food Facts (`categories_tags`). Proposition à valider : un rayon « Autres » en fin de liste pour le reste (boissons, produits saisis à la main…). À préciser : rayon du lait, des œufs, du beurre.
- **Recettes — recherche** (*fait*) : barre de recherche par nom (sans accents ni casse, `normalizeSearch`) dans l'onglet Recettes, **côté patient et côté Clara**, combinée aux filtres existants (origine, catégorie, étiquettes). Côté patient, **attention à la galerie circulaire** (`RecipeCarousel` / `CircularGallery`) : elle est remontée via une `key` à chaque changement de filtre → appliquer la recherche avec un délai (debounce) pour ne pas recréer le contexte WebGL à chaque frappe, gérer 0 résultat (état vide `Empty`) et 1 seul résultat, et ne pas casser `?recipe=<id>` (galerie centrée sur une recette apprise : si la recherche l'exclut, démarrer sur la recette du milieu).
- **Recettes — étiquette « Femme enceinte »** (*fait*) : retirer `PREGNANT` de l'enum `RecipeTag` (et de `RECIPE_TAG_LABELS`, `lib/types.ts`) ; migration écrite à la main comme `20261021090000_recipe_tags_remove_budget_batch` (type enum recréé sans la valeur, valeur retirée des recettes existantes). L'étiquette **patient** `PREGNANT` (`PatientTag`, `src/tags.ts`, B9 + fer) ne change pas.

### Côté Clara (fiche patient)

- *Fait* — **Retirer le planning** de la fiche (`PatientPlanning`, et `GET /api/users/:id/planning` s'il n'est plus utilisé) ; garder l'**historique** des journaux.
- *Fait* — Ajouter la **répartition calorique** du patient **sans diagramme** : les valeurs inscrites dans son journal (par macro et fibres, face aux objectifs) affichées en chiffres.

# Roadmap & Feature Checklist

## 📅 Renseignements & Suivi Patient
- [x] **Onglet RDV** : panneau dans l'onglet Discussions et sur la fiche patient, « Rendez-vous à venir » sur le tableau de bord.
  - [x] RDV patient uniquement dans Discussions (retirés de l'accueil)
  - [x] Encart « Emploi du temps » sur le tableau de bord de Clara : Aujourd'hui / Cette semaine / À venir
- [x] **Discussions privées** patient ↔ Clara (onglet Discussions, non lus en temps réel).
- [x] **Accueil & Rappels** : Intégration des conseils / rappels de Clara (post-it unique par patient).
- [x] **Espace Notes** : Prise de notes individuelle par fiche patient.
- [x] **Profil Patient Complet** :
  - [x] Avatar / Photo de visage (obligatoire à l'inscription)
  - Métriques : IMC, objectifs du prochain RDV, ajustement dynamique du NAP et de l'AET — *fait (objectifs : par RDV, édités par Clara)*
- [x] **Journaux de Suivi Quotidien** :
  - [x] Journal allégé + bouton « + » (aliments ; recettes depuis l'onglet Recettes)
  - [x] Hydratation en fin de journée (< 1 L / 1 L / 1,5 L), affichée dans la synthèse
  - [x] Activité physique du jour (texte libre + durée) sur le Journal, dans l'Historique
  - [x] Onglet Historique des journaux (patient + Clara)
  - [x] Relevé de glycémie (spécifique diabète)
- [x] **Onglet Progression** : courbe de poids, pesées maison (autre couleur) vs cabinet
- [x] **Balance Renpho Health** : import des pesées cabinet (CSV) — à valider sur un vrai export
- [x] **Onglet Patients** (Clara) : liste complète, barre de recherche, fiches (« Clients archivés » : avec l'archivage)
- [x] **Fin de prise en charge** : archivage du patient, dossier « Clients archivés »

## 🥗 Nutrition & Planning
- [x] **Repères nutritionnels standard** et **macros 15/50/35 + fibres 25 g** (surcharges par patient par Clara)
- [x] **Fibres** dans les aliments (CIQUAL + OFF) et dans le camembert
- [x] **Gestion des Recettes** : création, partage, catégories, vue détaillée, photo, liste de courses :
  - [x] vue détaillée au clic (photo, ingrédients, préparation)
  - [x] photo de recette
  - [x] bouton renommé « Ajouter à mon journal alimentaire »
  - [x] bouton « Ajouter à ma liste de courses »
- [x] **Onglet Liste de courses** (patient) : alimenté par les recettes
- [x] **Planning Alimentaire** : Élaboration des menus de la semaine et centralisation de la liste de courses globale.²

## 🔁 Retours du 21/10/2026
- [x] Journal : encart « Répartition calorique » supprimé, camembert agrandi en grammes (synthèse du jour)
- [x] Bouton « + » : onglet Recettes retiré
- [x] Activité physique du jour sur le Journal (plus dans Progression), inscrite dans l'Historique
- [x] Transit supprimé partout (UI, routes, colonne)
- [x] Planning : compteur kcal en rouge au-delà de l'AET
- [x] Liste de courses triée par rayon : Protéines, Légumes, Fruits, Épicerie, Crémerie
- [x] Recherche de recettes (patient + Clara), compatible avec la galerie circulaire
- [x] Étiquette de recette « Femme enceinte » (`RecipeTag.PREGNANT`) supprimée
- [x] Fiche de Clara : planning retiré, répartition calorique en valeurs (sans diagramme)

## 🏷️ Tagging & Alertes Nutritives (Gestion Diététicien)
- [x] **Tags de Profiling Initial** : Diabète, Femme enceinte, etc. (sur la fiche patient, après validation).
- [x] **Tags Cliniques & Règles d'Association Nutriments** : suivi visible patient + Clara (détail : section Règles métier) ; alertes : pas encore.
  - **Maladies cardio-vasculaires** -> Sel, Acides Gras Saturés (AGS)
  - **Insuffisance Rénale / DFG** -> Sel, Potassium (k+)
  - **Diabète** -> Glucides, Sucres
  - **Cholestérol / Triglycérides** -> AGS
  - **Troubles du cycle / Végétarien / Végane** -> Fer
  - **Fumeurs** -> Vitamine C (Acide ascorbique)
  - **Pré-conception** -> Vitamine B9
  - **Enfants / Ostéoporose / Ménopause / Sportifs** -> Vitamine D, Calcium
