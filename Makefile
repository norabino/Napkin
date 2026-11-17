.PHONY: all up down clean fclean re install db-import db-seed db-translate db-clean-off typecheck theme mobile

all: up

# Installe les dépendances Node.js pour le backend et le frontend
install:
	cd backend && npm install
	cd frontend && npm install

# Démarre toute la stack via Docker Compose
up:
	docker compose up --build -d
	@echo "--------------------------------------------------------"
	@echo "✅ Stack Docker démarrée : PostgreSQL, backend et frontend."
	@echo "👉 Frontend : http://localhost:3000"
	@echo "👉 Backend : http://localhost:4000"
	@echo "--------------------------------------------------------"

# Arrête les conteneurs Docker
down:
	docker compose down

# Nettoie l'environnement (arrête les conteneurs)
clean: down

# Nettoyage profond : arrête Docker, supprime les volumes (Base de données) et les node_modules
fclean:
	docker compose down -v
	rm -rf backend/node_modules frontend/node_modules
	rm -rf backend/dist frontend/.next
	@echo "🧹 Nettoyage complet terminé (volumes et node_modules supprimés)."

# Relance proprement à partir de zéro
re: fclean install up

db-import:
	docker compose exec backend npm run db:import-ciqual
# Comptes de démo + recettes modèles de la diététicienne (backend/seedRecipes.ts) — après db-import
db-seed:
	docker compose exec backend npm run db:seed
db-translate:
	docker compose exec backend npm run db:translate-ciqual
# Nettoie les fiches Open Food Facts (non comestibles, valeurs incohérentes) ; `make db-clean-off ARGS=--dry-run` pour simuler
db-clean-off:
	docker compose exec backend npm run db:clean-off -- $(ARGS)
# Vérifie les types (backend en strict, frontend) dans les conteneurs
typecheck:
	docker compose exec backend npm run typecheck
	docker compose exec frontend npx tsc --noEmit

# Éditeur de couleurs du thème (http://127.0.0.1:5050), recharge le front à chaud
theme:
	python3 theme-editor/theme_editor.py

# Aperçu sur téléphone (Expo Go) : QR code dans le terminal, téléphone sur le même Wi-Fi que le PC.
# Le site reste servi par Docker ; l'appli Expo (mobile/) l'affiche dans une WebView.
# IP détectée automatiquement, surcharge possible : make mobile IP=192.168.1.42
IP ?= $(shell ip route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($$i=="src") {print $$(i+1); exit}}')
mobile:
	@test -n "$(IP)" || (echo "IP locale introuvable : make mobile IP=<ip-du-pc>" && exit 1)
	docker compose up -d
	@# Autorise temporairement le site vu depuis le téléphone (make up revient au CORS du .env)
	CORS_ORIGIN="http://localhost:3000,http://$(IP):3000" docker compose up -d backend
	@echo "📱 Site : http://$(IP):3000 — scannez le QR code avec Expo Go (Android) ou l'appareil photo (iOS)"
	@# --offline : manifeste anonyme, Expo Go n'exige pas d'être connecté au même compte Expo que le PC
	@# Expo demande Node >= 22 (version dans mobile/.nvmrc, installée par nvm si besoin)
	cd mobile && if [ -s "$${NVM_DIR:-$$HOME/.nvm}/nvm.sh" ]; then . "$${NVM_DIR:-$$HOME/.nvm}/nvm.sh" && nvm install >/dev/null && nvm use >/dev/null; fi; \
		node -e 'process.exit(Number(process.versions.node.split(".")[0] < 22))' || { echo "Node >= 22 requis pour Expo (nvm install 22)"; exit 1; }; \
		test -d node_modules || npm install; \
		EXPO_PUBLIC_SITE_URL=http://$(IP):3000 npx expo start --lan --offline --clear
