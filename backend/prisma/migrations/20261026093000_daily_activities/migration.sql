-- Activité physique rattachée à un jour du journal (retours du 21/10/2026). Les activités « régulières »
-- existantes n'ont pas de date : elles sont supprimées (données de test, aucun patient réel en base).
DELETE FROM "activities";

-- DropIndex
DROP INDEX "activities_userId_idx";

-- AlterTable
ALTER TABLE "activities" ADD COLUMN     "date" DATE NOT NULL;

-- CreateIndex
CREATE INDEX "activities_userId_date_idx" ON "activities"("userId", "date");
