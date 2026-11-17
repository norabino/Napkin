-- AlterTable
ALTER TABLE "shopping_items" ADD COLUMN     "sources" JSONB NOT NULL DEFAULT '[]';

-- Lignes existantes : leur quantité devient une contribution « Autres ajouts »
UPDATE "shopping_items"
SET "sources" = jsonb_build_array(jsonb_build_object('key', 'other', 'label', 'Autres ajouts', 'order', 'z', 'grams', "grams"));
