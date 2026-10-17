-- CreateTable
CREATE TABLE "recipe_shares" (
    "recipeId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recipe_shares_pkey" PRIMARY KEY ("recipeId","patientId")
);

-- AddForeignKey
ALTER TABLE "recipe_shares" ADD CONSTRAINT "recipe_shares_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "recipes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recipe_shares" ADD CONSTRAINT "recipe_shares_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Recettes déjà envoyées dans les Discussions
INSERT INTO "recipe_shares" ("recipeId", "patientId", "createdAt")
SELECT "recipeId", "receiverId", MIN("createdAt")
FROM "messages"
WHERE "recipeId" IS NOT NULL
GROUP BY "recipeId", "receiverId"
ON CONFLICT DO NOTHING;
