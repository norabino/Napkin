# Napkin

Plateforme de suivi diététique entre une diététicienne et ses patients : journal alimentaire, objectifs nutritionnels calculés, recettes, messagerie, rendez-vous et facturation.

Un patient s'inscrit, la diététicienne valide son compte en lui attribuant un niveau d'activité physique (NAP), puis le patient tient son journal alimentaire à partir des bases [CIQUAL](https://ciqual.anses.fr/) (ANSES) et [Open Food Facts](https://fr.openfoodfacts.org/).

## Fonctionnalités

**Côté patient**
- Journal alimentaire par repas (recherche CIQUAL / Open Food Facts / aliments créés par la diététicienne, scan de code-barres, « Mes produits » saisis à la main), hydratation avec boissons (thé, café, sodas, sirop, alcool… ajoutés au journal), glycémie, activité physique
- Objectifs du jour : métabolisme de base (formule de Black) × NAP, répartition protéines / glucides / lipides, fibres, nutriments suivis selon le profil
- Historique en calendrier hebdomadaire (repas × jours, hydratation, activité ; avis de la diététicienne par repas), pesées à domicile, recettes (personnelles ou reçues de la diététicienne, avec avis, téléchargeables en PDF ou imprimables), planning de la semaine (jours dépliables, repas glissé vers le journal du jour), liste de courses (par rayon ou par repas)
- Messagerie en temps réel, rendez-vous, plans alimentaires reçus, factures réglées, dépôt de documents (ordonnances…)
- Mes PDF : rapports de pesée Renpho à faire défiler dans le temps, questionnaire de la semaine (envoyé le dimanche à 20 h, jauges de satisfaction) avec le retour écrit de la diététicienne, en PDF
- Pesées à domicile avec tours de taille et de hanches, courbe au choix
- Paramètres : email, mot de passe, thème clair ou sombre (palettes, couleurs du texte, du fond, des encarts…), suppression du compte (RGPD)

**Côté diététicienne**
- Validation des inscriptions, fiche patient en sous-onglets (journal alimentaire, suivi, historique, discussion, ration et répartition, objectifs, pesées cabinet avec import Renpho CSV, étiquettes de suivi, notes privées, archivage)
- Tableau « Ration et répartition » par patient avec export PDF et envoi au patient
- Recettes partagées et suivi des recettes non aimées ; aliments créés par la diététicienne, proposés à tous les patients
- Agenda du jour (heure par heure, patient et motif de chaque rendez-vous)
- Rapports Renpho (PDF) déposés sur la fiche, réponses aux questionnaires de la semaine (sous-onglet Questions) avec retour écrit, mensurations dans les pesées
- Facturation (micro-entreprise) : numérotation chronologique sans trou, factures PDF envoyées par email au paiement, chiffre d'affaires par trimestre, livre des recettes exportable en CSV

## Stack

| Partie | Technologies |
| --- | --- |
| Backend | Node.js 20, Express 5, TypeScript (`tsx`), Prisma 5, PostgreSQL 16, Socket.IO, pdfkit, nodemailer |
| Frontend | Next.js 14 (App Router), React 18, Tailwind CSS, lucide-react, socket.io-client |
| Infra | Docker Compose, Caddy (reverse proxy), cloudflared (tunnel de la beta), Mailpit (boîte mail de test) |

## Démarrage

Prérequis : Docker et Docker Compose, `make`.

```bash
git clone <url-du-depot> napkin && cd napkin

# 1. Secrets : copier le modèle puis remplacer chaque "change-me"
cp .env.example .env
#    openssl rand -hex 24      → POSTGRES_PASSWORD, SEED_PASSWORD
#    openssl rand -base64 48   → JWT_SECRET (32 caractères minimum)

# 2. Lancer la stack (les migrations sont appliquées au démarrage du backend)
make up

# 3. Importer la base CIQUAL puis créer les comptes de démonstration et les recettes modèles
make db-import
make db-seed
```

| Service | Adresse |
| --- | --- |
| Application | http://localhost:3000 (ou http://localhost:8080 via le reverse proxy, obligatoire si `NEXT_PUBLIC_API_URL=/api`) |
| API | http://localhost:4000 (machine locale seulement) |
| Boîte mail de test (Mailpit) | http://localhost:8025 |

### Beta publique (tunnel Cloudflare)

Un reverse proxy Caddy (`Caddyfile`, http://localhost:8080) sert l'application sur une seule origine : `/api/*` et `/socket.io/*` vers le backend (routes déjà sous `/api`, pas de réécriture), le reste vers le frontend. Le service `tunnel` (cloudflared, tunnel rapide trycloudflare sans compte) l'expose en HTTPS. Dans `.env` : `NEXT_PUBLIC_API_URL=/api`. L'adresse publique, qui change à chaque démarrage du tunnel, s'affiche avec `docker compose logs tunnel | grep trycloudflare.com`. La vraie IP des visiteurs (limitation des tentatives de connexion) vient de l'en-tête `Cf-Connecting-Ip`.

Comptes de démonstration créés par `make db-seed` (mot de passe : la valeur de `SEED_PASSWORD` du `.env`) :
- diététicienne : `admin@diet.com`
- patient : `patient@test.com`

La diététicienne reçoit aussi 22 recettes modèles (petits-déjeuners, collations, repas) avec leurs étiquettes. Chaque recette a une photo sous licence libre (Flickr via Openverse) ; auteurs et licences dans `backend/seed-images/credits.json`, et sous chaque photo dans l'appli. Relancer `make db-seed` ne crée pas de doublon.

## Commandes

| Commande | Effet |
| --- | --- |
| `make up` | Construit et démarre PostgreSQL, le backend, le frontend et Mailpit |
| `make down` | Arrête les conteneurs |
| `make db-import` | Importe la table de composition CIQUAL |
| `make db-seed` | Crée les comptes de démonstration et importe les recettes modèles (`backend/seedRecipes.ts`), à lancer après `db-import` |
| `make db-translate` | Réapplique les noms français CIQUAL |
| `make db-clean-off` | Nettoie les fiches Open Food Facts en base : produits non comestibles et valeurs incohérentes (`ARGS=--dry-run` pour simuler) |
| `make typecheck` | Vérifie les types (backend en mode strict, frontend) |
| `make tunnel-url` | Adresse publique de la beta (tunnel Cloudflare) |
| `make tunnel` | Relance le tunnel quand l'adresse ne répond plus (nouvelle adresse) |
| `make theme` | Éditeur de couleurs du thème (http://127.0.0.1:5050) |
| `make fclean` | Arrête tout et **supprime la base de données** et les `node_modules` |
| `make re` | `fclean` puis réinstallation complète |

Le code est copié dans les images Docker : après une modification, `docker compose up --build -d backend` (ou `frontend`).

## Sur téléphone

Ouvrir l'adresse publique du tunnel (`make tunnel-url`) dans le navigateur du téléphone. Elle est en HTTPS : le scan de code-barres par la caméra y fonctionne.

## Configuration

Toute la configuration passe par le fichier `.env` à la racine. Il n'est **jamais versionné** ; le modèle est `.env.example`.

| Variable | Rôle |
| --- | --- |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Base PostgreSQL |
| `JWT_SECRET` | Signature des sessions. Obligatoire, 32 caractères minimum : le backend refuse de démarrer sans |
| `CORS_ORIGIN` | Origines autorisées à appeler l'API, séparées par des virgules |
| `SEED_PASSWORD` | Mot de passe des comptes de démonstration |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Envoi des factures par email. Par défaut Mailpit : les emails sont capturés sur http://localhost:8025 et n'arrivent chez personne. Pour un envoi réel, renseigner un serveur SMTP (ex. Brevo `smtp-relay.brevo.com:587`, Gmail `smtp.gmail.com:465` + mot de passe d'application) ; « Facturation → Réglages → Envoyer un email de test » vérifie la configuration. Sans `SMTP_HOST`, aucun email ne part |
| `NEXT_PUBLIC_API_URL` | URL de l'API vue par le navigateur. Vide = même machine que la page, port 4000 ; `/api` = même origine que la page, derrière le reverse proxy Caddy |

Pour lancer le backend hors Docker, `backend/.env` doit fournir `DATABASE_URL`, `JWT_SECRET` et `SEED_PASSWORD`.

## Structure

```
backend/
  src/server.ts       routes Express et Socket.IO
  src/auth.ts         authentification, rôles
  src/token.ts        jetons JWT (HS256)
  src/nutrition.ts    métabolisme de base, objectifs, macros
  src/billing.ts      numérotation des factures, chiffre d'affaires, CSV
  src/ration.ts       ration et répartition (calcul, PDF)
  prisma/             schéma et migrations
  importCiqual.ts     import de la base CIQUAL
  seed.ts             comptes de démonstration
  seedRecipes.ts      recettes modèles (ingrédients CIQUAL)
frontend/
  src/app/            pages (App Router)
  src/components/     composants
  src/lib/            client API, session, socket, thème, types
theme-editor/         éditeur de couleurs du thème
```

## Migrations de base de données

Prisma tourne dans le conteneur backend :

```bash
# après avoir modifié backend/prisma/schema.prisma
docker compose cp backend/prisma/schema.prisma backend:/app/prisma/schema.prisma
docker compose exec backend npx prisma migrate dev --create-only --name <nom>
docker compose cp backend:/app/prisma/migrations/<dossier> backend/prisma/migrations/
docker compose up --build -d backend
```

## Sécurité

- Mots de passe hachés avec bcrypt. Sessions en JWT HS256 signées avec un secret obligatoire.
- Toutes les routes métier exigent une session. Chaque accès à une donnée vérifie qu'elle appartient bien à l'utilisateur.
- Connexion, inscription et vérifications de mot de passe limitées par IP.
- Fichiers envoyés (photos, documents) contrôlés sur leur type et leur contenu réel. Ils ne sont jamais renvoyés dans les réponses JSON.
- Les factures émises sont rendues non modifiables par un trigger SQL.
- PostgreSQL et Mailpit n'écoutent que sur la machine locale.

La configuration Docker fournie est une configuration de **développement** (frontend en `next dev`, pas de HTTPS). Une mise en production demande un build Next.js (`next build && next start`), un reverse proxy HTTPS, un vrai serveur SMTP et des secrets propres à l'environnement.

## Données

Les valeurs nutritionnelles proviennent de la table CIQUAL de l'ANSES et d'Open Food Facts (licence ODbL).
