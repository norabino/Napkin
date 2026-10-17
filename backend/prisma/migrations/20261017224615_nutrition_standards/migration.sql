-- AlterTable
ALTER TABLE "users" ADD COLUMN     "fiberGoal" DOUBLE PRECISION,
ADD COLUMN     "macroCarbPct" DOUBLE PRECISION,
ADD COLUMN     "macroFatPct" DOUBLE PRECISION,
ADD COLUMN     "macroProteinPct" DOUBLE PRECISION,
ADD COLUMN     "nutrientOverrides" JSONB,
ADD COLUMN     "targetFiber" DOUBLE PRECISION NOT NULL DEFAULT 25.0;

-- Répartition standard validée par Clara (15 / 50 / 35 % de l'AET, fibres 25 g) :
-- recalcul des objectifs des patients déjà validés (AET = targetCalories, inchangée).
UPDATE "users"
SET "targetProteins" = ROUND(("targetCalories" * 0.15 / 4)::numeric, 1),
    "targetCarbs"    = ROUND(("targetCalories" * 0.50 / 4)::numeric, 1),
    "targetFats"     = ROUND(("targetCalories" * 0.35 / 9)::numeric, 1),
    "targetFiber"    = 25
WHERE "nap" IS NOT NULL;
