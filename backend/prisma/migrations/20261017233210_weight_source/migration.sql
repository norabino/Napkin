-- CreateEnum
CREATE TYPE "WeightSource" AS ENUM ('CABINET', 'HOME');

-- AlterTable
ALTER TABLE "weight_entries" ADD COLUMN     "source" "WeightSource" NOT NULL DEFAULT 'CABINET';
