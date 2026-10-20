-- AlterTable
ALTER TABLE "foods" ADD COLUMN     "customBarcode" TEXT;

-- Produits saisis à la main : leur code-barres passe dans customBarcode (unique par auteur),
-- barcode reste réservé aux fiches publiques (CIQUAL, Open Food Facts)
UPDATE "foods" SET "customBarcode" = "barcode", "barcode" = NULL WHERE "source" = 'CUSTOM' AND "createdById" IS NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "foods_createdById_customBarcode_key" ON "foods"("createdById", "customBarcode");
