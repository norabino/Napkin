-- Suppression définitive de l'objectif (perte de poids / prise de masse) : Clara n'en a pas besoin.
ALTER TABLE "users" DROP COLUMN "goal";

-- DropEnum
DROP TYPE "Goal";
