-- AlterTable
ALTER TABLE "recipes" ADD COLUMN     "photo" BYTEA,
ADD COLUMN     "photoMime" TEXT,
ADD COLUMN     "photoUpdatedAt" TIMESTAMP(3);
