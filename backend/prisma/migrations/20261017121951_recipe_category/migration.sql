-- CreateEnum
CREATE TYPE "RecipeCategory" AS ENUM ('BREAKFAST', 'SNACK', 'MEAL');

-- AlterTable
ALTER TABLE "recipes" ADD COLUMN     "category" "RecipeCategory" NOT NULL DEFAULT 'MEAL';
