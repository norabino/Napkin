-- Étiquettes de recette : ajout « Index glycémique bas » et « Riche en fibres », retrait de « Végane ».
-- Postgres ne supprime pas une valeur d'enum : on recrée le type après avoir retiré VEGAN des recettes.
UPDATE "recipes" SET "tags" = array_remove("tags", 'VEGAN');

ALTER TYPE "RecipeTag" RENAME TO "RecipeTag_old";
CREATE TYPE "RecipeTag" AS ENUM ('SPRING', 'SUMMER', 'AUTUMN', 'WINTER', 'QUICK', 'PROTEIN', 'LIGHT', 'LOW_GI', 'HIGH_FIBER', 'VEGETARIAN', 'GLUTEN_FREE');
ALTER TABLE "recipes" ALTER COLUMN "tags" DROP DEFAULT;
ALTER TABLE "recipes" ALTER COLUMN "tags" TYPE "RecipeTag"[] USING ("tags"::text[]::"RecipeTag"[]);
ALTER TABLE "recipes" ALTER COLUMN "tags" SET DEFAULT ARRAY[]::"RecipeTag"[];
DROP TYPE "RecipeTag_old";
