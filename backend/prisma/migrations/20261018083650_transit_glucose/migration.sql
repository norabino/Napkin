-- CreateEnum
CREATE TYPE "GlucoseMoment" AS ENUM ('FASTING', 'BEFORE_MEAL', 'AFTER_MEAL', 'BEDTIME', 'OTHER');

-- AlterTable
ALTER TABLE "daily_logs" ADD COLUMN     "transit" INTEGER;

-- CreateTable
CREATE TABLE "glucose_readings" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "time" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "moment" "GlucoseMoment" NOT NULL DEFAULT 'OTHER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "glucose_readings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "glucose_readings_userId_date_idx" ON "glucose_readings"("userId", "date");

-- AddForeignKey
ALTER TABLE "glucose_readings" ADD CONSTRAINT "glucose_readings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
