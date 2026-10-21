-- Retrait des étiquettes « Petit budget » et « Batch cooking » : Postgres ne supprime pas
-- une valeur d'enum, on recrée le type en retirant d'abord ces valeurs des recettes.
UPDATE "recipes" SET "tags" = array_remove(array_remove("tags", 'BUDGET'), 'BATCH_COOKING');

ALTER TYPE "RecipeTag" RENAME TO "RecipeTag_old";
CREATE TYPE "RecipeTag" AS ENUM ('SPRING', 'SUMMER', 'AUTUMN', 'WINTER', 'QUICK', 'PROTEIN', 'LIGHT', 'VEGETARIAN', 'VEGAN', 'GLUTEN_FREE');
ALTER TABLE "recipes" ALTER COLUMN "tags" DROP DEFAULT;
ALTER TABLE "recipes" ALTER COLUMN "tags" TYPE "RecipeTag"[] USING ("tags"::text[]::"RecipeTag"[]);
ALTER TABLE "recipes" ALTER COLUMN "tags" SET DEFAULT ARRAY[]::"RecipeTag"[];
DROP TYPE "RecipeTag_old";
