-- CreateEnum
CREATE TYPE "DocumentCategory" AS ENUM ('PATIENT', 'RENPHO');

-- AlterTable
ALTER TABLE "appointments" ADD COLUMN     "reason" TEXT;

-- AlterTable
ALTER TABLE "patient_documents" ADD COLUMN     "category" "DocumentCategory" NOT NULL DEFAULT 'PATIENT',
ADD COLUMN     "pageCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "reportDate" DATE;

-- AlterTable
ALTER TABLE "weight_entries" ADD COLUMN     "hips" DOUBLE PRECISION,
ADD COLUMN     "waist" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "document_pages" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "index" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "document_pages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "weekly_questionnaires" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "weekStart" DATE NOT NULL,
    "questions" JSONB NOT NULL,
    "answers" JSONB,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "feedback" TEXT,
    "feedbackAt" TIMESTAMP(3),
    "feedbackReadAt" TIMESTAMP(3),

    CONSTRAINT "weekly_questionnaires_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "document_pages_documentId_index_key" ON "document_pages"("documentId", "index");

-- CreateIndex
CREATE INDEX "weekly_questionnaires_completedAt_idx" ON "weekly_questionnaires"("completedAt");

-- CreateIndex
CREATE UNIQUE INDEX "weekly_questionnaires_patientId_weekStart_key" ON "weekly_questionnaires"("patientId", "weekStart");

-- AddForeignKey
ALTER TABLE "document_pages" ADD CONSTRAINT "document_pages_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "patient_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weekly_questionnaires" ADD CONSTRAINT "weekly_questionnaires_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
