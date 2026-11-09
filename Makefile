.PHONY: all up down clean fclean re install db-import db-seed db-translate typecheck theme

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
db-seed:
	docker compose exec backend npm run db:seed
db-translate:
	docker compose exec backend npm run db:translate-ciqual
# Vérifie les types (backend en strict, frontend) dans les conteneurs
typecheck:
	docker compose exec backend npm run typecheck
	docker compose exec frontend npx tsc --noEmit

# Éditeur de couleurs du thème (http://127.0.0.1:5050), recharge le front à chaud
theme:
	python3 theme-editor/theme_editor.py
