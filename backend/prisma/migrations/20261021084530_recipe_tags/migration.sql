-- CreateEnum
CREATE TYPE "RecipeTag" AS ENUM ('SPRING', 'SUMMER', 'AUTUMN', 'WINTER', 'QUICK', 'PROTEIN', 'LIGHT', 'VEGETARIAN', 'VEGAN', 'GLUTEN_FREE', 'BUDGET', 'BATCH_COOKING');

-- AlterTable
ALTER TABLE "recipes" ADD COLUMN     "tags" "RecipeTag"[] DEFAULT ARRAY[]::"RecipeTag"[];
