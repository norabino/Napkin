import { Prisma } from '@prisma/client';
import { prisma } from './src/prisma';
import { QUESTIONS, lastSendWeek } from './src/questionnaire';

// Envoi manuel du questionnaire de la dernière semaine écoulée (test, ou rattrapage hors de la fenêtre du
// lundi) : `make qcm-now`. Les patients le trouvent en ouvrant l'appli (pas de notification en direct :
// ce script ne passe pas par le serveur Socket.IO).
async function main() {
  const { weekStart } = lastSendWeek();
  const patients = await prisma.user.findMany({
    where: { role: 'PATIENT', status: 'ACTIVE', questionnaires: { none: { weekStart: new Date(weekStart) } } },
    select: { id: true },
  });
  await prisma.weeklyQuestionnaire.createMany({
    data: patients.map((p) => ({ patientId: p.id, weekStart: new Date(weekStart), questions: QUESTIONS as unknown as Prisma.InputJsonValue })),
    skipDuplicates: true,
  });
  console.log(`Questionnaire de la semaine du ${weekStart} : ${patients.length} envoyé(s).`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
