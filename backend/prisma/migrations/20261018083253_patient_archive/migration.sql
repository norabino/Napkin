-- AlterEnum
ALTER TYPE "AccountStatus" ADD VALUE 'ARCHIVED';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "archivedAt" TIMESTAMP(3);
