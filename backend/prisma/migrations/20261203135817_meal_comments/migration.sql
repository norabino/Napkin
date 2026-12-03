-- CreateTable
CREATE TABLE "meal_comments" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "mealType" "MealType" NOT NULL,
    "emoji" TEXT,
    "comment" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "meal_comments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "meal_comments_patientId_updatedAt_idx" ON "meal_comments"("patientId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "meal_comments_patientId_date_mealType_key" ON "meal_comments"("patientId", "date", "mealType");

-- AddForeignKey
ALTER TABLE "meal_comments" ADD CONSTRAINT "meal_comments_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
