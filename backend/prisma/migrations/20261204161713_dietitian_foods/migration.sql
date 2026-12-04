-- AlterEnum
ALTER TYPE "FoodSource" ADD VALUE 'DIETITIAN';

-- AlterTable
ALTER TABLE "foods" ADD COLUMN     "archivedAt" TIMESTAMP(3);
