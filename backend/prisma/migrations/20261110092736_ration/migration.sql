-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "rationPlanId" TEXT;

-- CreateTable
CREATE TABLE "ration_sheets" (
    "patientId" TEXT NOT NULL,
    "nutrients" TEXT[],
    "meals" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ration_sheets_pkey" PRIMARY KEY ("patientId")
);

-- CreateTable
CREATE TABLE "ration_rows" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "ciqualCode" TEXT NOT NULL,
    "reference" JSONB,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ration_rows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ration_plans" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "ration_plans_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ration_rows_patientId_position_idx" ON "ration_rows"("patientId", "position");

-- CreateIndex
CREATE INDEX "ration_plans_patientId_createdAt_idx" ON "ration_plans"("patientId", "createdAt");

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_rationPlanId_fkey" FOREIGN KEY ("rationPlanId") REFERENCES "ration_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ration_sheets" ADD CONSTRAINT "ration_sheets_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ration_rows" ADD CONSTRAINT "ration_rows_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "ration_sheets"("patientId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ration_plans" ADD CONSTRAINT "ration_plans_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
