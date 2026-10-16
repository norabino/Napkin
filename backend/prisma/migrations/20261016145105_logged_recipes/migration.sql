-- AlterTable
ALTER TABLE "meal_items" ADD COLUMN     "loggedRecipeId" TEXT;

-- CreateTable
CREATE TABLE "logged_recipes" (
    "id" TEXT NOT NULL,
    "dailyLogId" TEXT NOT NULL,
    "recipeId" TEXT,
    "name" TEXT NOT NULL,
    "portions" DOUBLE PRECISION NOT NULL,
    "mealType" "MealType" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "logged_recipes_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "meal_items" ADD CONSTRAINT "meal_items_loggedRecipeId_fkey" FOREIGN KEY ("loggedRecipeId") REFERENCES "logged_recipes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "logged_recipes" ADD CONSTRAINT "logged_recipes_dailyLogId_fkey" FOREIGN KEY ("dailyLogId") REFERENCES "daily_logs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "logged_recipes" ADD CONSTRAINT "logged_recipes_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "recipes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
