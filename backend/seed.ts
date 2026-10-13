import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('--- Nettoyage du cache Open Food Facts ---');
  const deleted = await prisma.food.deleteMany({
    where: { source: 'OPEN_FOOD_FACTS' }
  });
  console.log(`${deleted.count} aliments supprimés du cache local.`);

  console.log('--- Création d\'un compte Diététicienne de test ---');
  const email = 'admin@diet.com';
  
  let diet = await prisma.user.findUnique({ where: { email } });
  
  if (!diet) {
    const passwordHash = await bcrypt.hash('password123', 10);
    diet = await prisma.user.create({
      data: {
        email,
        passwordHash,
        firstName: 'Alice',
        lastName: 'Diet',
        age: 35,
        weight: 65,
        height: 1.70,
        sex: 'FEMALE',
        role: 'DIETITIAN',
        status: 'ACTIVE',
        goal: 'WEIGHT_LOSS',
      }
    });
    console.log('Diététicienne créée avec succès !');
  } else {
    console.log('La diététicienne existe déjà.');
  }
  
  console.log('ID de la diététicienne :', diet.id);
  
  console.log('--- Création d\'un compte Patient de test ---');
  const patientEmail = 'patient@test.com';
  let patient = await prisma.user.findUnique({ where: { email: patientEmail } });
  
  if (!patient) {
    const passwordHash = await bcrypt.hash('password123', 10);
    patient = await prisma.user.create({
      data: {
        email: patientEmail,
        passwordHash,
        firstName: 'Jean',
        lastName: 'Dupont',
        age: 40,
        weight: 85,
        height: 1.80,
        sex: 'MALE',
        role: 'PATIENT',
        status: 'ACTIVE',
        goal: 'WEIGHT_LOSS',
      }
    });
    console.log('Patient créé avec succès !');
  } else {
    console.log('Le patient existe déjà.');
  }
  
  console.log('ID du patient :', patient.id);
}

main()
  .catch(e => console.error(e))
  .finally(async () => await prisma.$disconnect());
