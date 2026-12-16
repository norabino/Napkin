.PHONY: all up down clean fclean re install db-import db-seed db-translate db-clean-off qcm-now typecheck theme tunnel-url tunnel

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
	@echo "👉 Application (via Caddy) : http://localhost:8080"
	@echo "👉 Adresse publique (beta) : make tunnel-url"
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
# Envoie tout de suite le questionnaire de la dernière semaine (normalement automatique le dimanche à 20 h)
qcm-now:
	docker compose exec backend npm run qcm:now
# Vérifie les types (backend en strict, frontend) dans les conteneurs
typecheck:
	docker compose exec backend npm run typecheck
	docker compose exec frontend npx tsc --noEmit

# Éditeur de couleurs du thème (http://127.0.0.1:5050), recharge le front à chaud
theme:
	python3 theme-editor/theme_editor.py

# Adresse publique de la beta (tunnel Cloudflare rapide : elle change à chaque démarrage du service tunnel)
tunnel-url:
	@docker compose logs tunnel 2>/dev/null | grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' | tail -1 || true

# Nouveau tunnel quand l'adresse ne répond plus (les tunnels rapides expirent) : nouvelle adresse, les sessions
# ouvertes sur l'ancienne sont perdues. Pas dans `make up` : un rebuild ne casse pas le tunnel.
tunnel:
	docker compose restart tunnel
	@for i in $$(seq 1 30); do \
		url=$$(docker compose logs --since 1m tunnel 2>/dev/null | grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' | tail -1); \
		if [ -n "$$url" ]; then echo "$$url"; echo "(accessible d'ici une minute environ)"; exit 0; fi; \
		sleep 1; \
	done; echo "Adresse introuvable : voir docker compose logs tunnel"; exit 1
