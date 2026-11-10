# NutriApp — plateforme de suivi diététique

Un patient s'inscrit, la diététicienne (Clara) valide son compte en lui attribuant un NAP, puis le patient tient son journal alimentaire (CIQUAL + Open Food Facts).

## Stack et lancement

- Docker Compose : `postgres` (5432), `backend` (4000), `frontend` (3000), `mailpit` (boîte mail de dev : SMTP 1025, interface http://localhost:8025).
- Backend : Node 20 / Express 5 / TypeScript via `tsx` (pas de build), Prisma 5 + PostgreSQL 16, Socket.IO. `tsconfig` en `noEmit` : il ne sert qu'au typecheck.
- Frontend : Next.js 14 (App Router), Tailwind, `lucide-react`, `react-hot-toast`, `socket.io-client`.

```bash
make up            # build + démarrage (migrate deploy au démarrage du backend)
make db-import     # import CIQUAL
make db-seed       # admin@diet.com (Clara) / patient@test.com — password123
make typecheck     # tsc backend (strict) + frontend
make db-translate  # réapplique les noms français CIQUAL
make down / make fclean (supprime le volume) / make re
```

Le code est copié dans les images (pas de volume) : après modification, `docker compose up --build -d backend` (ou `frontend`).

## Repères dans le code

- `backend/src/server.ts` : **toutes** les routes Express + Socket.IO. `auth.ts` (requireAuth / requireRole, toPublicUser), `token.ts` (JWT HS256 fait main), `nutrition.ts` (MB, macros, `recomputeProfile`), `tags.ts` (étiquettes → nutriments, `NUTRIENTS`), `dayCheck.ts`, `renpho.ts`, `aisles.ts`, `search.ts`, `ciqual/`, `billing.ts` (numérotation, CA, CSV), `invoicePdf.ts` (pdfkit), `mailer.ts` (nodemailer), `ration.ts` (Ration et répartition : colonnes, table de Clara, calcul, PDF).
- `frontend/src/lib/` : `api.ts`, `session.ts`, `socket.ts`, `authImage.ts`, `image.ts`, `search.ts`, `billing.ts` (types facturation, `downloadAuthFile` / `openAuthFile` pour les fichiers protégés), `types.ts` (types partagés, `sumMacros`, `todayKey`, `RECIPE_TAG_LABELS`…), `ration.ts` (calcul en direct du tableau de ration, même formule que le back).
- Les fichiers du front sont en français et commentés ; lire le composant plutôt que supposer.

## Conventions

- **API front** : toujours `apiFetch(path, { method, body })` (`@/lib/api`) : header Bearer, JSON, `ApiError`, 401 → session vidée + `/login`. Jamais de `fetch('/api/...')` relatif.
- **Session** : `useSession()` / `getSession()` / `setSession()` / `clearSession()` (`@/lib/session`, clé `nutriapp_session`). Les pages protégées redirigent elles-mêmes vers `/login` quand `ready && !session`.
- **Auth backend** : chaque route derrière `requireAuth()` (+ `requireRole('DIETITIAN')`). Utilisateur courant = `currentUser(req)` ; ne jamais faire confiance à un id envoyé dans le body.
- **PENDING** : connexion refusée (403 `code: 'PENDING'`) ; le token d'inscription ne sert qu'à `/api/auth/me` (`allowPending`) et au socket.
- **ARCHIVED** (fin de prise en charge, définitive) : routes patient normales, mais `resolveCorrespondent` → null (pas de Discussions ni RDV). Côté Clara : `findPatient` (écritures, `ACTIVE` seulement) vs `findPatientOrArchive` (lectures figées à `archivedAt`).
- **Socket.IO** : auth `io(url, { auth: { token } })`, rooms `user:<id>` et `dietitians`. Toujours `io.to(...)`, jamais `io.emit`. Côté front, `useSocketEvent` sur la connexion partagée plutôt qu'une nouvelle connexion. Événements principaux : `log_updated`, `targets_updated`, `new_message` (destinataire **et** expéditeur), `appointment_updated`, `appointment_notice`, `patient_validated`, `patient_archived`, `recipe_feedback_updated` (room `dietitians`), `invoice_updated` / `documents_updated` (room `dietitians`), `invoice_paid` (patient), `ration_plans_updated` (patient), `patient_deleted` (room `dietitians`).
- **Express 5** : les erreurs async remontent seules au middleware d'erreur.
- **Dates du journal** : `AAAA-MM-JJ` en date locale côté front (`todayKey()`), `@db.Date` côté back via `parseDay()`.
- **`searchName`** : tout nouveau chemin qui crée un `Food` doit le remplir avec `normalizeSearch`.
- **Thème** : écrire le JSX avec les palettes Tailwind habituelles (`slate`, `emerald`, `rose`, `amber`, `sky`, `blue`) ; couleurs, arrondis, ombres et polices passent par des variables CSS (`theme.css`, `theme-style.css`, `theme-fonts.ts`). Autres thèmes sur les branches `design/*`.
- Mettre à jour ce fichier quand une règle métier change.

## Règles métier

- **Une seule diététicienne : Clara** (`admin@diet.com`, `lastName` vide ; le seed supprime tout autre `DIETITIAN`). Aucune donnée patient réelle : la base peut être réinitialisée.
- **MB** (formule de Black) : `MB_MJ = k × P^0.48 × T^0.5 × A^-0.13`, k = 1,083 (H) / 0,963 (F), T en m (> 3 = cm) ; kcal = MJ / 0,004184. **AET = MB × NAP** (`targetCalories`). Clara ajuste le NAP ou l'AET (NAP = AET / MB non arrondi), AET dans [MB × 1 ; MB × 3].
- **Macros** : 15 / 50 / 35 % de l'AET, fibres 25 g ; surcharges par patient (`macro*Pct` tous ou aucun, total 100 ; `fiberGoal`), recalculées par `recomputeProfile`.
- **Pesées** : `CABINET` (Clara, import Renpho CSV) ou `HOME` (patient, lilas, ne recalculent rien). `users.weight` = dernière pesée cabinet ; ajout/suppression cabinet → MB → AET → macros. La dernière pesée cabinet n'est pas supprimable.
- **Étiquettes patient** (`PatientTag`) → suivi de nutriments (`src/tags.ts`), repères surchargeables (`nutrientOverrides`, AGS et sucres en % AET). Valeur `null` d'un aliment = 0 mais signalée. Pas d'alerte.
- **Photos** (avatar obligatoire à l'inscription, photo de recette facultative) : recadrées dans le navigateur, data URL (≤ 1 Mo JSON), contrôlées (`parseAvatar` / `parseImage`), stockées en `bytea`, jamais renvoyées dans les objets JSON (`omit` global dans `src/prisma.ts`) ; `*UpdatedAt` public sert de clé de cache.
- **Recettes** : créées par Clara ou le patient (pour lui seul). Étiquettes et catégorie modifiables par l'auteur seulement. Seule Clara partage (message avec `recipeId`) ; le patient l'« apprend » (`RecipeShare`) — les recettes reçues se retrouvent par `recipe_shares`, **jamais par les messages**. Recette envoyée non apprise = 404. Supprimer une recette laisse messages, consommations (`logged_recipes`, `recipeId` → NULL) et planning.
- **Avis sur les recettes** (`RecipeFeedback`, un par recette et par patient) : pouce vert / rouge, seulement sur une recette de Clara apprise. Pouce rouge = au moins un ingrédient non aimé (`dislikedFoods`) + commentaire facultatif. Encart « Recettes non aimées » (tableau de bord de Clara + fiche patient) tant que `handledAt` est NULL : Clara envoie une autre recette (`/api/recipe-feedback/:id/replace` → message dans la Discussion, `replacementRecipeId`) ou écarte l'avis. Modifier l'avis le remet dans l'encart. Suggestions classées par `/api/recipe-feedback/:id/suggestions` (sans aliment non aimé, même catégorie, pas encore envoyée) : point d'entrée prévu pour un futur RAG.
- **Produits saisis à la main** (`source: CUSTOM`) : privés à leur auteur (`visibleFoodWhere` / `findVisibleFood`), code dans `customBarcode` ; `barcode` reste réservé aux fiches publiques (`CIQUAL-<code>` pour CIQUAL).
- **Open Food Facts** : API `search.openfoodfacts.org` ; fiches au nom `OFF_PLACEHOLDER` → autre nom de la fiche + `obsolete`.
- **RDV** : fixés/déplacés/annulés par Clara, `CONFIRMED` d'office, chaque action laisse un message automatique (`announceAppointment`) + toast patient.
- **Notes privées** : jamais renvoyées au patient.
- **Archivage** : post-it vidé, RDV à venir annulés, étiquettes et suivi conservés ; Clara garde une archive en lecture seule.
- « Vider la journée » n'efface ni l'hydratation ni les activités.
- **Paramètres** (`/settings`, menu du compte en haut à droite : Paramètres, Changer ma photo (patient), Déconnexion) :
  - Email modifiable par chacun, confirmé par le mot de passe actuel (`PUT /api/auth/me/email`).
  - Mot de passe modifiable (`PUT /api/auth/me/password`, actuel requis, 8 caractères min.). Les sessions déjà ouvertes restent valides (JWT sans révocation).
  - Couleurs du thème par compte (`users.themeColors` : `accent`, `background`, `band`, `highlight` en `#rrggbb`, null = thème par défaut). Les nuances sont dérivées dans `frontend/src/lib/theme.ts` et posées en variables CSS sur `<html>` (cache `nutriapp_theme_vars` relu par un script inline de `layout.tsx` pour éviter le flash). Fond trop clair (contraste < 4,5 avec le texte) refusé. Les décors SVG de `theme-style.css` gardent leurs couleurs.
  - **Suppression du compte (patient, RGPD)** : mot de passe + « SUPPRIMER » → `DELETE /api/auth/me`. Compte et toutes ses données supprimés (cascade, + produits `CUSTOM` et notifications du patient). Seules les **factures émises restent** (obligation de conservation comptable, art. 17.3.b RGPD) : `patientId` → NULL, nom et email figés dessus. Pas de suppression côté Clara.
- **Ration et répartition** (Clara, bouton sur la fiche → `/patients/[id]/ration`) :
  - Tableau **propre à chaque patient** (`RationSheet` / `RationRow`), créé à la première ouverture avec la table de composition simplifiée de Clara (14 aliments, valeurs pour 100 g dans `src/ration.ts`) et les repas Petit-déjeuner / Déjeuner / Goûter / Dîner. Lignes, colonnes et repas ajoutés ou supprimés sont enregistrés ; **les grammages ne le sont pas** (calcul ponctuel).
  - Le tableau démarre vide : une ligne ne se calcule (valeur pour 100 g × grammage / 100) que quand son grammage est saisi. Grammage et cases repas : **entiers en grammes** ; Clara répartit le grammage sur les repas (indicateur « réparti / grammage », pas de blocage si la somme diffère).
  - Ajout de ligne : un aliment de la **base CIQUAL** (`/api/foods/search?ciqual=1`), valeurs reprises de la base. Ajout de colonne : un nutriment de la liste de l'appli (`RATION_COLUMNS`), valeurs reprises de CIQUAL. Les 14 aliments de départ sont rattachés à une fiche CIQUAL pour les colonnes ajoutées ; leurs 6 valeurs validées par Clara restent prioritaires. Valeur absente de la base = 0 mais signalée (« ? », « * »).
  - Protides, lipides, glucides et fibres ne sont pas supprimables (calcul des calories). Calories = P × 4 + G × 4 + L × 9 + **fibres × 2** (comme le journal du patient).
  - Lignes « Total » et « Calories » sous le tableau (journée et chaque repas) ; encart « Total » : calories vs AET, macros en g vs objectifs (g, % réel vs % de la répartition du patient ; fibres vs objectif en g), autres colonnes, totaux par repas (kcal, P, L, G, fibres).
  - **Export PDF** des colonnes repas sans enregistrer (`POST /api/users/:id/ration/pdf`), tableau simple sans couleur : titre (patient, date, kcal et macros des repas), récapitulatif kcal / protéines / lipides / glucides / fibres par repas + total, un tableau aliment / quantité par repas, aliments et repas vides omis. Les répartitions enregistrées avant l'ajout des fibres n'ont pas `fiber` dans leurs repas (lu 0).
  - **Répartition enregistrée** (`RationPlan`, à la demande de Clara) : calcul figé recalculé côté serveur, PDF à la volée. Envoi au patient par **message** (`Message.rationPlanId`) ; le patient retrouve ses plans reçus dans son journal (« Mes plans alimentaires », par `sentAt`, jamais par les messages) et ouvre le PDF. Pas de suppression d'une répartition.
  - Patient archivé : page en lecture seule (répartitions enregistrées et leur PDF, pas de tableau ni d'envoi) ; le patient garde ses plans reçus.

## Migrations

Prisma n'est pas installé sur l'hôte :
1. modifier `backend/prisma/schema.prisma` ;
2. `docker compose cp backend/prisma/schema.prisma backend:/app/prisma/schema.prisma` ;
3. `docker compose exec backend npx prisma migrate dev --create-only --name <nom>` ;
4. relire le SQL, puis `docker compose cp backend:/app/prisma/migrations/<dossier> backend/prisma/migrations/` ;
5. `docker compose up --build -d backend`.

`migrate dev` n'a pas de mode interactif : une perte de données (retrait d'une valeur d'enum, colonne supprimée) s'écrit à la main ou via `prisma migrate diff --script`.

Divers : le Dockerfile installe `openssl` (sinon Prisma ne charge pas sur Alpine). `backend/.env` = dev hors Docker uniquement ; `docker-compose.yml` fournit `DATABASE_URL` / `JWT_SECRET`. `NODE_ENV=production` sans `JWT_SECRET` plante volontairement.

## Facturation (validé le 04/11/2026)

Clara est en **micro-entreprise**. Modèle de facture validé :
- **Émetteur** (réglages de Clara) : nom prénom, statut, adresse, email, n° RPPS, n° SIRET.
- **Facturé à** : nom et email du patient.
- **Facture n° `AAAA-NNNN`**, « du : » date de la facture.
- **Statut** : « En attente de paiement » → « Réglée » quand Clara enregistre le paiement (date + **mode** : CB, chèque, espèces, virement) → la facture réglée est **envoyée au patient**.
- **Lignes** : description (ex. « 1ère consultation »), quantité, prix unitaire, montant ; total.
- **Pas de mention de TVA** pour l'instant (choix de Clara, à revoir plus tard).

Règles techniques :
- Numérotation **unique, chronologique, sans trou** : séquence par année, attribuée en transaction côté serveur. Numéro de départ réglable (Clara a déjà émis `2026-0001` avec Alivio).
- Une facture émise n'est ni supprimée ni modifiée (correction = avoir, plus tard). Émetteur et patient sont **figés** sur la facture (copie JSON) : un changement d'adresse ou de nom ne réécrit pas les anciennes.
- Montants en centimes (`Int`).
- Accès : Clara (toutes) ; le patient, ses seules factures réglées, y compris archivé. L'archivage ne touche pas aux factures.
- Micro-entreprise : recettes comptées **à l'encaissement** (date de paiement), pas à la date de facture.

Implémentation :
- Pas de n° patient sur la facture (choix du 04/11/2026). Numéro attribué par `issueInvoice` (`InvoiceSequence` verrouillée `FOR UPDATE`, même transaction que la création) ; date de facture ≤ aujourd'hui et ≥ date de la dernière facture de l'année. Réglages (`BillingSettings`, ligne `default`) obligatoires avant la première facture ; « prochain numéro » réglable, jamais en arrière.
- Trigger SQL `invoices_immutable` : DELETE interdit, champs figés non modifiables, paiement enregistré une seule fois. Seuls `status`/`paidAt`/`paymentMethod` (PENDING → PAID), `emailedAt`/`emailError` et les FK mises à NULL bougent.
- Clara : page `/billing` (Factures · Tarifs · Réglages), sous-onglet « Factures » de la fiche (aussi pour un archivé, avec les RDV passés non facturés → « Facturer », un RDV = une facture), page `/revenue` (trimestres, courbe mensuelle / cumulée, livre des recettes CSV `;` + BOM exportable par mois — mois précédent par défaut —, par année ou sur une période libre). Patient : « Mes factures » (`/invoices`, réglées seulement).
- PDF généré à la volée (`GET /api/invoices/:id/pdf`), joint à l'email envoyé au patient au paiement (renvoi possible). SMTP par variables d'env (`SMTP_HOST`… dans `docker-compose.yml`, Mailpit par défaut) ; sans `SMTP_HOST`, pas d'email, la facture reste dans l'appli.
- **Documents patient** (`PatientDocument`, ordonnance…) : déposés par le patient (`/documents`, PDF/JPEG/PNG ≤ 5 Mo, photos réduites côté navigateur, limite JSON 8 Mo sur `/api/me/documents`), consultés par Clara (sous-onglet « Documents »), `data` jamais renvoyé (`omit`).

## À valider / pas encore fait

- Seuils provisoires à valider avec Clara : pastille de la veille (`DAY_CHECK`), repères de glycémie, sucres ≤ 10 % AET, horaires du cabinet (`CABINET_*` de `SlotPicker`).
- Import Renpho à valider sur un vrai export.
- Facturation : avoirs (correction d'une facture émise) pas encore faits ; mention de TVA à revoir avec Clara ; SMTP de production à configurer (`.env` racine).
- Alertes nutriments : pas encore.
- Suggestion automatique de recette de remplacement (RAG sur les recettes de Clara) : à brancher derrière `/api/recipe-feedback/:id/suggestions`.
- Autres bases d'aliments (FatSecret / USDA / Edamam) : TODO dans `server.ts`, clés API requises.
- Ration et répartition : rattachement CIQUAL des 14 aliments de départ à valider avec Clara (codes dans `DEFAULT_ROWS` de `src/ration.ts` ; « Viande/Poisson/Oeuf » → viande cuite moyenne 6999, « Féculents cuits » → pâtes cuites 9811, margarine → matière grasse tartinable > 62 % 16590, beurre → beurre 80 % 16400) ; arrondi à 0,1 (lait 250 g → 8,8 g de protides, Clara écrit 8,7) ; mise en page définitive du PDF (couleurs, police) pas encore faite.
- Aucun test automatisé (`make typecheck` doit passer).
