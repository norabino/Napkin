-- CreateEnum
CREATE TYPE "ShoppingAisle" AS ENUM ('PROTEIN', 'VEGETABLES', 'FRUITS', 'GROCERY', 'DAIRY', 'OTHER');

-- AlterTable
ALTER TABLE "foods" ADD COLUMN     "aisle" "ShoppingAisle" NOT NULL DEFAULT 'OTHER',
ADD COLUMN     "ciqualGroup" TEXT;

