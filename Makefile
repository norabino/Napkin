.PHONY: all up down clean fclean re install

all: up

# Installe les dépendances Node.js pour le backend et le frontend
install:
	cd backend && npm install
	cd frontend && npm install

# Démarre la base de données via Docker Compose
up:
	docker compose up -d
	@echo "--------------------------------------------------------"
	@echo "✅ Base de données PostgreSQL démarrée (port 5432)."
	@echo "👉 Pour le backend : cd backend && npm run start"
	@echo "👉 Pour le frontend : cd frontend && npm run dev"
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
