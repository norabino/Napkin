-- Avis des patients sur les recettes reçues (pouce vert / rouge + ingrédients non aimés)
CREATE TABLE "recipe_feedback" (
    "id" TEXT NOT NULL,
    "recipeId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "liked" BOOLEAN NOT NULL,
    "comment" TEXT,
    "handledAt" TIMESTAMP(3),
    "replacementRecipeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "recipe_feedback_pkey" PRIMARY KEY ("id")
);

-- Ingrédients non aimés (relation implicite Food ↔ RecipeFeedback : A = foods, B = recipe_feedback)
CREATE TABLE "_RecipeFeedbackFoods" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL
);

CREATE INDEX "recipe_feedback_liked_handledAt_idx" ON "recipe_feedback"("liked", "handledAt");
CREATE UNIQUE INDEX "recipe_feedback_recipeId_patientId_key" ON "recipe_feedback"("recipeId", "patientId");
CREATE UNIQUE INDEX "_RecipeFeedbackFoods_AB_unique" ON "_RecipeFeedbackFoods"("A", "B");
CREATE INDEX "_RecipeFeedbackFoods_B_index" ON "_RecipeFeedbackFoods"("B");

ALTER TABLE "recipe_feedback" ADD CONSTRAINT "recipe_feedback_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "recipes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "recipe_feedback" ADD CONSTRAINT "recipe_feedback_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "recipe_feedback" ADD CONSTRAINT "recipe_feedback_replacementRecipeId_fkey" FOREIGN KEY ("replacementRecipeId") REFERENCES "recipes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "_RecipeFeedbackFoods" ADD CONSTRAINT "_RecipeFeedbackFoods_A_fkey" FOREIGN KEY ("A") REFERENCES "foods"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "_RecipeFeedbackFoods" ADD CONSTRAINT "_RecipeFeedbackFoods_B_fkey" FOREIGN KEY ("B") REFERENCES "recipe_feedback"("id") ON DELETE CASCADE ON UPDATE CASCADE;
