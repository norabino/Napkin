-- Fin du double accord : Clara fixe les rendez-vous, le patient répond par écrit dans les Discussions.
-- Propositions en attente : celles de Clara (à venir) deviennent confirmées, les autres (patient, ou date passée) sont annulées.
UPDATE "appointments" SET "status" = 'CONFIRMED' WHERE "status" = 'PROPOSED' AND "proposedById" = "dietitianId" AND "date" > NOW();
UPDATE "appointments" SET "status" = 'CANCELLED' WHERE "status" = 'PROPOSED';
