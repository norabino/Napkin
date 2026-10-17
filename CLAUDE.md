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
  src/search.ts          normalizeSearch (minuscules, sans accents, œ→oe), searchTokens, rankFoods
  ciqual-noms-fr.csv     noms français officiels CIQUAL 2025 (alim_code → alim_nom_fr, ANSES, licence Etalab 2.0)
  importCiqual.ts        import CSV → table foods (upsert idempotent)
  translate-foods.ts     retraduction des noms CIQUAL depuis le CSV
  seed.ts                comptes de test
  prisma/schema.prisma   modèles User (+ tags PatientTag[]), Food, DailyLog, MealItem, LoggedRecipe, Recipe, RecipeIngredient, Message, Appointment, Notification, WeightEntry, PatientNote
frontend/src/
  app/page.tsx                 journal du jour du patient (/)
  app/login, app/register      authentification (register écoute la validation en temps réel)
  app/diet-dashboard/page.tsx  espace diététicienne : notifications, patients en attente (NAP), liste des patients suivis → fiche
  app/patients/[id]/page.tsx   fiche patient (Clara) : stats (poids, IMC, MB, NAP, AET), journal du jour en direct (`log_updated`), ajustement NAP/AET, pesées + courbe, post-it, notes privées
  app/messages/page.tsx        onglet Discussions : fil privé patient ↔ Clara (Clara : liste des patients, ?with=<id>) + panneau des rendez-vous
  app/recipes/page.tsx         onglet Recettes — Clara : ses recettes ; patient : « Envoyées par Clara » + « Mes recettes », consommables ; app/recipes/create : création (tous)
  lib/api.ts       apiUrl + apiFetch (TOUS les appels backend passent par là)
  lib/session.ts   session {user, token} dans localStorage + hook useSession()
  lib/socket.ts    connectSocket(token) ; useSocketEvent(event, handler) sur une connexion partagée (header, discussions, RDV), disconnectSharedSocket() à la déconnexion
  lib/image.ts     toSquareJpeg(file) : recadrage carré 256×256 JPEG avant envoi
  lib/types.ts     types partagés, MEAL_LABELS, portionMacros, todayKey, bmi/bmiCategory
  components/Header.tsx
  components/WeightChart.tsx   courbe de poids SVG (réticule + infobulle au survol)
  components/NutrientTracking.tsx  jauges des nutriments suivis (plafond « max » / objectif « min »), patient et Clara
  components/AppointmentsPanel.tsx  RDV à double accord (proposer, accepter, refuser, autre date, annuler ; objectifs édités par Clara)
  components/NextAppointmentCard.tsx  accueil patient : prochain RDV confirmé + objectifs, propositions à traiter
  components/RecipeCard.tsx    carte recette (ingrédients, kcal/macros par portion) ; « Ajouter à mon journal » côté patient
  components/DayJournal.tsx    journal du jour regroupé par repas ; recette consommée = encart (total, barre P/G/L, ingrédients dépliables) ; `compact` : version allégée de la fiche patient (lignes simples, recette = ligne à la toque dépliable)
  components/Avatar.tsx        photo de profil chargée en blob avec le token (cache par id + avatarUpdatedAt), initiales sinon
```

## Conventions à respecter

- **Appels API côté front** : toujours `apiFetch(path, { method, body })` depuis `@/lib/api`. Il ajoute le header `Authorization: Bearer <token>`, sérialise le JSON, lève une `ApiError`, et en cas de 401 vide la session et redirige vers `/login`. Ne pas faire de `fetch('/api/...')` relatif : il n'y a plus de rewrite Next (dans le conteneur, `localhost:4000` pointait vers le frontend lui-même).
- **Session** : `useSession()` / `getSession()` / `setSession()` / `clearSession()` dans `@/lib/session` (clé localStorage `nutriapp_session`). Les pages protégées redirigent elles-mêmes vers `/login` quand `ready && !session`.
- **Auth backend** : chaque route métier est derrière `requireAuth()` (+ `requireRole('DIETITIAN')` si besoin). L'utilisateur courant s'obtient avec `currentUser(req)` — ne jamais faire confiance à un id d'utilisateur envoyé dans le body (auteur de recette, expéditeur de message, etc.).
- **Comptes PENDING** : un patient non validé ne peut pas se connecter (403 `code: 'PENDING'`). À l'inscription il reçoit quand même un token, utilisable seulement pour `/api/auth/me` (`requireAuth({ allowPending: true })`) et le socket.
- **Socket.IO** : le client s'authentifie via `io(url, { auth: { token } })`. Le serveur place chaque socket dans la room `user:<id>`, et les diététiciennes dans `dietitians`. Toujours émettre vers une room (`io.to(...)`), jamais `io.emit` à tout le monde. Événements : `new_patient`, `notifications_changed`, `log_updated` (`{ patientId }`, à chaque modification du journal d'un patient : la fiche ouverte recharge le journal du jour) (diététiciennes) ; `patient_validated`, `reminder_updated`, `targets_updated` (`{ user, nutrientTargets }`, après ajustement NAP/AET, pesée ou changement d'étiquettes), `new_message` (vers le destinataire **et** l'expéditeur), `messages_read` (`{ readerId, senderId, readAt }`), `appointment_updated` (vers les deux parties du RDV), `appointment_notice` (`{ appointmentId, status, message }`, vers l'autre partie seulement : toast global affiché par le `Header`). Côté front, préférer `useSocketEvent` à une nouvelle connexion.
- **Express 5** : les erreurs des handlers async remontent toutes seules au middleware d'erreur en fin de `server.ts` (pas besoin de try/catch partout).
- **Dates du journal** : clé `AAAA-MM-JJ` en date **locale** côté front (`todayKey()`), stockée en `@db.Date` (minuit UTC) côté back via `parseDay()`.

## Routes API

- Auth : `POST /api/auth/register` (champ `photo` obligatoire, data URL), `POST /api/auth/login` → `{ user, token }` ; `GET /api/auth/me` → `{ user, nutrientTargets }` ; `PUT /api/auth/me/avatar` `{ photo }`.
- Photos : `GET /api/users/:id/avatar` (binaire ; soi-même ou la diététicienne).
- Aliments : `GET /api/foods/search?q=` (base locale, puis Open Food Facts si < 5 résultats, mis en cache) ou `?barcode=`. Recherche sur `foods.searchName` (nom + marque normalisés : sans accents ni casse, « pates » trouve « Pâtes », « oeufs » trouve « Oeuf ») : chaque mot tapé doit commencer un mot du nom (« riz cuit » → « Riz blanc, cuit »), pluriel final s/x ignoré ; sous-chaînes en complément. Tri (`rankFoods`, `src/search.ts`) : nom qui commence par la saisie, puis tous les mots retrouvés, puis le plus de mots tapés retrouvés tels quels, CIQUAL d'abord, noms courts d'abord. Open Food Facts : API `search.openfoodfacts.org` (l'ancien `/cgi/search.pl` répond 503).
- Journal : `GET /api/logs/:date` (chaque item porte `loggedRecipe` ou null), `POST /api/logs/:date/items` `{ foodId, weightInGrams, mealType? }`, `DELETE /api/logs/items/:itemId` (une recette vidée de tous ses ingrédients disparaît), `DELETE /api/logs/recipes/:loggedRecipeId` (retire une recette consommée), `DELETE /api/logs/:date` (vide la journée).
- Diététicienne : `GET /api/users/pending`, `GET /api/users/patients`, `POST /api/users/:id/validate-nap` `{ nap }` (1–3), `PUT /api/users/:id/reminder` `{ reminder }`, `GET /api/notifications?unread=true`, `PATCH /api/notifications/:id/read`, `POST /api/notifications/read-all`.
- Fiche patient (diététicienne) : `GET /api/users/:id` → `{ patient, weights, notes, nutrientTargets }` ; `GET /api/tags` (catalogue) ; `PUT /api/users/:id/tags` `{ tags: string[] }` → `{ patient, nutrientTargets }` ; `GET /api/users/:id/logs/:date` (journal du patient, lecture seule) ; `PUT /api/users/:id/nutrition` `{ nap }` ou `{ aet }` ; `POST /api/users/:id/weights` `{ weight, date? }`, `DELETE /api/users/:id/weights/:entryId` ; `POST /api/users/:id/notes` `{ content }`, `PUT|DELETE /api/notes/:noteId`.
- Discussions : `GET /api/messages/conversations` (dernier message + non lus ; Clara : tous ses patients validés), `GET /api/messages/unread` → `{ count }`, `GET /api/messages?with=<patientId>` → `{ with, messages }` (200 derniers), `POST /api/messages` `{ content, to?, recipeId? }` (recipeId : Clara, une de ses recettes ; le texte devient facultatif), `POST /api/messages/read` `{ with? }`. Pour un patient, l'interlocuteur est toujours Clara (`with`/`to` ignorés).
- Rendez-vous : `GET /api/appointments` (`?patientId=` pour Clara ; 30 derniers jours + à venir), `POST /api/appointments` `{ date, notes?, patientId? }`, `POST /api/appointments/:id/respond` `{ action: 'accept'|'decline'|'counter', date?, notes? }`, `POST /api/appointments/:id/cancel`, `PUT /api/appointments/:id/objectives` `{ objectives }` (Clara).
- Recettes : `GET /api/recipes` (Clara : les siennes ; patient : les siennes + celles reçues de Clara, `creatorId` pour distinguer), `POST /api/recipes` `{ name, servings, instructions?, ingredients: [{ foodId, weightInGrams }] }` (tous), `DELETE /api/recipes/:id` (son auteur), `POST /api/recipes/:id/log` `{ date, mealType?, portions? }` (sa recette ou une recette reçue : crée un `LoggedRecipe` + un `MealItem` par ingrédient, grammes × portions / servings).
- Autres : `GET /api/health`.

## Règles métier

- **Une seule diététicienne : Clara** (`admin@diet.com`, `firstName: 'Clara'`, `lastName` vide). Le seed supprime tout autre compte `DIETITIAN`. Aucun patient en base n'est réel : les données peuvent être réinitialisées librement.

- **Métabolisme de base** (inscription, formule de Black et al.) : `MB_MJ = k × P^0.48 × T^0.5 × A^-0.13` avec k = 1,083 (homme) / 0,963 (femme), T en mètres (une taille > 3 est considérée en cm) ; MB_kcal = MB_MJ / 0,004184.
- **Validation NAP** : AET = MB × NAP → `targetCalories` ; le NAP est stocké dans `users.nap`.
- **Ajustement à tout moment** (fiche patient) : Clara modifie le NAP (→ AET = MB × NAP) ou saisit directement l'AET (→ NAP = AET / MB, stocké non arrondi pour conserver l'AET exacte). Macros recalculées, `targets_updated` émis au patient. Helper : `recomputeProfile` (`src/nutrition.ts`).
- **Pesées** (`weight_entries`) : une pesée est créée à l'inscription. `users.weight` = la pesée la plus récente (`syncWeightFromHistory`) ; ajouter ou supprimer une pesée recalcule MB → AET (NAP inchangé) → macros. Une pesée datée d'un jour passé est enregistrée à midi UTC. On ne peut pas supprimer la dernière pesée restante.
- **IMC** = poids / taille², classes OMS (`bmiCategory`), calculé côté front.
- **Post-it** : `users.pinnedReminder`, unique par patient, édité dans la fiche, affiché en post-it (classe CSS `.postit`) sur l'accueil du patient.
- **Photo du visage** : obligatoire à l'inscription (400 sinon). Recadrée en 256×256 JPEG dans le navigateur, envoyée en data URL (`express.json` limité à 1 Mo), vérifiée côté serveur (`parseAvatar` : JPEG/PNG/WebP, ≤ 500 Ko, signature binaire), stockée en `bytea` (`users.avatar` + `avatarMime`). `avatar`/`avatarMime` ne sortent jamais dans `toPublicUser` ; `avatarUpdatedAt` est public (présence + clé de cache). Le patient change sa photo en cliquant sur son avatar dans le header. Les comptes du seed n'ont pas de photo (initiales).
- **Étiquettes** (`users.tags`, enum `PatientTag`) : posées/retirées par Clara sur la fiche (enregistrées à chaque clic), affichées en mémo sous le nom du patient et dans la liste du tableau de bord. Chaque étiquette active le suivi de nutriments (catalogue et correspondances dans `src/tags.ts` : MCV → sel, AGS ; insuffisance rénale → sel, potassium ; diabète → glucides, sucres ; cholestérol → AGS ; troubles du cycle / végétarien / végane → fer ; fumeur → vit. C ; pré-conception → B9 ; femme enceinte → B9, fer (ajout) ; enfant / ostéoporose / ménopause / sportif → vit. D, calcium). Le patient voit les jauges « Suivi spécifique » sur son journal, Clara les voit sur la fiche (journal du jour du patient). Valeurs par défaut **à faire confirmer par Clara** : sel ≤ 5 g, AGS ≤ 10 % AET, sucres ≤ 10 % AET, glucides ≤ objectif glucides, potassium ≤ 2 500 mg, fer ≥ 16 mg (F) / 11 mg (H), vit. C ≥ 130 mg, B9 ≥ 400 µg, vit. D ≥ 15 µg, calcium ≥ 1 150 / 1 000 / 950 mg selon l'âge. Plusieurs étiquettes sur le même nutriment → un seul suivi qui liste ses étiquettes. Les seuils dépendant de l'AET suivent les ajustements NAP/AET. Pas d'alerte pour l'instant.
- **Micronutriments des aliments** (`foods` : `saturatedFat`, `sugars`, `salt` en g ; `potassium`, `iron`, `vitaminC`, `calcium` en mg ; `folate`, `vitaminD` en µg, pour 100 g) : importés de CIQUAL (colonnes détectées dans `src/ciqual/parse.ts`, `make db-import` pour remplir une base existante) et d'Open Food Facts (`offMicros`, g → mg/µg ; les produits mis en cache avant cette version n'en ont pas). `null` = valeur inconnue (fréquent dans CIQUAL, ex. B9 : 1 507 aliments renseignés sur 3 341) : comptée 0 mais signalée « n aliments sans donnée » sous la jauge.
- **Discussions privées** : uniquement entre un patient validé et Clara (`resolveCorrespondent`) ; 2 000 caractères max ; `messages.readAt` sert aux badges non lus (header, liste de Clara) et à l'indication « Lu ». Le fil est marqué lu à l'ouverture, à la réception si l'onglet est visible, et au retour sur l'onglet.
- **Rendez-vous à double accord** : statuts `PROPOSED` → `CONFIRMED` | `DECLINED`, et `CANCELLED`. `proposedById` = auteur de la dernière proposition : seule l'autre partie peut accepter / refuser / proposer une autre date (la contre-proposition change `date` et `proposedById`, le statut reste `PROPOSED`). Annulation : sa propre proposition en attente, ou un RDV confirmé (par l'une ou l'autre partie). Dates futures, un an maximum. `objectives` : objectifs du RDV fixés par Clara, visibles par le patient (accueil + Discussions). L'autre partie reçoit un toast en direct (`appointment_notice`) pour une proposition, une réponse ou une annulation ; quand le patient agit, Clara reçoit en plus une notification `APPOINTMENT` persistante (tableau de bord). Le patient n'a pas de notification persistante (seulement le toast et la mise à jour des panneaux). Les propositions dont la date est passée apparaissent « expiré sans réponse » dans l'historique.
- **Ajustement AET** : l'AET saisie doit être dans [MB × 1 ; MB × 3] (NAP 1,0 – 3,0) ; l'erreur 400 est formulée en kcal avec la plage du patient (`field: 'aet'`, `range`), affichée sous le champ de la fiche (qui montre aussi la plage autorisée).
- **Recettes** : créées par Clara ou par le patient (pour lui seul), avec un nombre de portions (`recipes.servings`). Seule Clara partage, dans les Discussions (bouton toque sous le fil → message avec `recipeId`) ; la carte affiche ingrédients et valeurs par portion. Le patient consomme une recette (la sienne ou une reçue) depuis le fil ou l'onglet Recettes → journal du jour. Supprimer une recette laisse le message (« Recette supprimée ») et les consommations passées.
- **Recette consommée** (`logged_recipes`) : nom et portions figés, `recipeId` passe à NULL si la recette est supprimée ; ses `MealItem` (`loggedRecipeId`, cascade) restent comptés comme des aliments normaux (macros, nutriments suivis) mais sont regroupés dans un encart sur le journal. Un ingrédient peut être retiré seul (« je n'en ai pas mangé »).
- **Notes privées** (`patient_notes`) : visibles et modifiables par Clara seulement, jamais renvoyées au patient. Macros (`computeTargets` dans `src/nutrition.ts`, valeurs par défaut à faire confirmer) : protéines 1,6 g/kg, plafonnées à 30 % de l'AET (il n'y a pas d'objectif « perte de poids / prise de masse » : la donnée a été supprimée, Clara n'en a pas besoin) ; lipides 30 % de l'AET ; glucides = le reste.
- **CIQUAL** : `backend/ciqual.csv` est l'export **anglais** (3 484 lignes, 84 colonnes, en-têtes multi-lignes). L'import ignore les aliments sans kcal (143) et stocke le code CIQUAL dans `foods.barcode` sous la forme `CIQUAL-<alim_code>`, ce qui rend l'import ré-exécutable sans doublons. **Noms français officiels** : `backend/ciqual-noms-fr.csv` (extrait de `alim_2025_11_03.xml` de la table Ciqual 2025, recherche.data.gouv.fr, doi:10.57745/RDMHWY), couvre les 3 484 codes ; le dictionnaire mot à mot de `src/ciqual/translate.ts` ne sert qu'en secours. `make db-translate` réapplique les noms (et `searchName`) sur une base déjà importée.
- **`searchName`** : rempli à l'import CIQUAL, à la mise en cache Open Food Facts et, au démarrage du serveur, pour toute ligne où il est vide (`backfillSearchNames`). Tout nouveau chemin qui crée un `Food` doit le renseigner avec `normalizeSearch`.

## Base de données / migrations

- Migrations : `20261008103148_init`, `20261015170000_sync_schema` (écrite à la main, vérifiée : `migrate dev` ne détecte aucune différence parasite), `20261015175019_patient_profile` (`nap`, `weight_entries`, `patient_notes` + backfill), `20261015175633_avatar`, `20261015181347_food_search_name`, `20261015183000_remove_goal` (écrite à la main : `migrate dev` refuse une perte de données sans confirmation interactive), `20261015184810_patient_tags_micronutrients`, `20261015190000_appointments_agreement_messages_read` (générée avec `prisma migrate diff --script`, faute de mode interactif), `20261016144129_recipe_servings`, `20261016145105_logged_recipes`.
- **Créer une migration** (Prisma n'est pas installé sur l'hôte) : modifier `schema.prisma`, puis `docker compose cp backend/prisma/schema.prisma backend:/app/prisma/schema.prisma`, `docker compose exec backend npx prisma migrate dev --create-only --name <nom>`, relire le SQL, le rapatrier avec `docker compose cp backend:/app/prisma/migrations/<dossier> backend/prisma/migrations/`, puis `docker compose up --build -d backend` (le démarrage applique `migrate deploy`).
- Le Dockerfile backend installe `openssl` : sans lui, le moteur Prisma ne se charge pas sur Alpine (« Could not parse schema engine response ») et le conteneur redémarre en boucle.
- `backend/.env` sert au développement hors Docker ; il est exclu de l'image (`.dockerignore`), c'est `docker-compose.yml` qui fournit `DATABASE_URL` et `JWT_SECRET` au conteneur.
- `JWT_SECRET` a une valeur de développement par défaut (`docker-compose.yml`) ; à définir dans un `.env` à la racine avant toute mise en ligne. `NODE_ENV=production` sans `JWT_SECRET` fait planter le démarrage, volontairement.

## Thèmes visuels (branches `design/*`)

- Cinq refontes explorées, une par branche : `design/bauhaus-shapes`, `design/clay-3d`, `design/pixel-art` (écartée), `design/risograph-print`, `design/paper-cutout`. Toutes partent du commit `c124efa` (pas encore sur `main`) : couleurs Tailwind utilisées (`slate`, `emerald`, `rose`, `amber`, `sky`, `blue`), arrondis, ombre `lg` et polices passent par des variables CSS. Un thème = `frontend/src/app/theme.css` (variables) + `theme-style.css` (couche décorative chargée après les utilitaires) + `theme-fonts.ts` (Google Fonts). Aucun JSX métier modifié.
- Aperçus : `designs/<thème>.png` ; galerie dans `README.md` (main), capture en tête du README de chaque branche. Tester : `git checkout design/<thème> && docker compose up --build -d frontend`.

## Pas encore fait / pistes

- Recherche limitée à Open Food Facts en complément de CIQUAL (FatSecret / USDA / Edamam : TODO dans `server.ts`, nécessitent des clés API).
- Le journal ne gère que la journée en cours (pas de navigation entre les jours).
- Aucun test automatisé (mais `make typecheck` passe sans erreur).

# Roadmap & Feature Checklist

## 📅 Renseignements & Suivi Patient
- [x] **Onglet RDV** : panneau dans l'onglet Discussions et sur la fiche patient, « Rendez-vous à venir » sur le tableau de bord, prochain RDV sur l'accueil patient.
- [x] **Discussions privées** patient ↔ Clara (onglet Discussions, non lus en temps réel).
- [x] **Accueil & Rappels** : Intégration des conseils / rappels de Clara (post-it unique par patient).
- [x] **Espace Notes** : Prise de notes individuelle par fiche patient.
- [x] **Profil Patient Complet** :
  - [x] Avatar / Photo de visage (obligatoire à l'inscription)
  - Métriques : IMC, objectifs du prochain RDV, ajustement dynamique du NAP et de l'AET — *fait (objectifs : par RDV, édités par Clara)*
- [ ] **Journaux de Suivi Quotidien** :
  - Hydratation, activité sportive, transit
  - Relevé de glycémie (spécifique diabète)

## 🥗 Nutrition & Planning
- [ ] **Gestion des Recettes** : création par Clara et partage dans les Discussions *faits* ; reste la génération automatique de la liste de courses associée.
- [ ] **Planning Alimentaire** : Élaboration des menus de la semaine et centralisation de la liste de courses globale.²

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
