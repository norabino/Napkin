-- Rendez-vous à double accord (PROPOSED → CONFIRMED / DECLINED, CANCELLED), objectifs du RDV, accusés de lecture des messages.
-- Générée avec `prisma migrate diff` (migrate dev refuse la suppression de valeurs d'enum en non interactif) ; aucune ligne existante.
-- AlterEnum
BEGIN;
CREATE TYPE "AppointmentStatus_new" AS ENUM ('PROPOSED', 'CONFIRMED', 'DECLINED', 'CANCELLED');
ALTER TABLE "appointments" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "appointments" ALTER COLUMN "status" TYPE "AppointmentStatus_new" USING ("status"::text::"AppointmentStatus_new");
ALTER TYPE "AppointmentStatus" RENAME TO "AppointmentStatus_old";
ALTER TYPE "AppointmentStatus_new" RENAME TO "AppointmentStatus";
DROP TYPE "AppointmentStatus_old";
ALTER TABLE "appointments" ALTER COLUMN "status" SET DEFAULT 'PROPOSED';
COMMIT;

-- AlterTable
ALTER TABLE "appointments" ADD COLUMN     "objectives" TEXT,
ADD COLUMN     "proposedById" TEXT NOT NULL,
ALTER COLUMN "status" SET DEFAULT 'PROPOSED';

-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "readAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "messages_senderId_receiverId_createdAt_idx" ON "messages"("senderId", "receiverId", "createdAt");

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_proposedById_fkey" FOREIGN KEY ("proposedById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

