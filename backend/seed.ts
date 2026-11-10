import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import { recomputeProfile } from './src/nutrition';
import { seedTemplateRecipes } from './seedRecipes';

const prisma = new PrismaClient();

// Mot de passe des comptes de démo : fourni par le .env (SEED_PASSWORD), jamais écrit dans le code
const SEED_PASSWORD = process.env.SEED_PASSWORD ?? '';
if (SEED_PASSWORD.length < 8) {
  console.error('SEED_PASSWORD manquant ou trop court (8 caractères min.) : définissez-le dans le .env.');
  process.exit(1);
}

async function main() {
  console.log('--- Nettoyage du cache Open Food Facts ---');
  // On ne supprime que les aliments qui ne sont utilisés ni dans un journal ni dans une recette
  // (sinon la contrainte de clé étrangère ferait échouer le seed).
  const deleted = await prisma.food.deleteMany({
    where: {
      source: 'OPEN_FOOD_FACTS',
      mealItems: { none: {} },
      recipeIngredients: { none: {} },
    }
  });
  console.log(`${deleted.count} aliments supprimés du cache local.`);

  console.log('--- Compte de Clara, unique diététicienne ---');
  const email = 'admin@diet.com';
  const dietData = { firstName: 'Clara', lastName: '' };

  // Clara est la seule diététicienne : les autres comptes DIETITIAN sont supprimés.
  const removed = await prisma.user.deleteMany({ where: { role: 'DIETITIAN', email: { not: email } } });
  if (removed.count) console.log(`${removed.count} autre(s) compte(s) diététicienne supprimé(s).`);

  const diet = await prisma.user.upsert({
    where: { email },
    update: dietData,
    create: {
      email,
      passwordHash: await bcrypt.hash(SEED_PASSWORD, 10),
      ...dietData,
      age: 35,
      weight: 65,
      height: 1.70,
      sex: 'FEMALE',
      role: 'DIETITIAN',
      status: 'ACTIVE',
    },
  });
  
  console.log('ID de la diététicienne :', diet.id);

  console.log('--- Recettes modèles de la diététicienne ---');
  await seedTemplateRecipes(prisma, diet.id);
  
  console.log('--- Création d\'un compte Patient de test ---');
  const patientEmail = 'patient@test.com';
  let patient = await prisma.user.findUnique({ where: { email: patientEmail } });
  // MB, NAP 1,5 → AET et macros, comme si Clara l'avait validé
  const profile = recomputeProfile({
    weightKg: 85,
    heightM: 1.8,
    age: 40,
    sex: 'MALE',
    nap: 1.5,
    settings: { macroProteinPct: null, macroCarbPct: null, macroFatPct: null, fiberGoal: null },
  });
  
  if (!patient) {
    const passwordHash = await bcrypt.hash(SEED_PASSWORD, 10);
    patient = await prisma.user.create({
      data: {
        email: patientEmail,
        passwordHash,
        firstName: 'Jean',
        lastName: 'Dupont',
        age: 40,
        height: 1.80,
        sex: 'MALE',
        role: 'PATIENT',
        status: 'ACTIVE',
        ...profile,
        weightEntries: { create: { weight: 85 } },
      }
    });
    console.log('Patient créé avec succès !');
  } else if (!patient.baseMetabolism || !patient.nap) {
    patient = await prisma.user.update({ where: { id: patient.id }, data: profile });
    console.log('Patient existant : MB, NAP et objectifs recalculés.');
  } else {
    console.log('Le patient existe déjà.');
  }
  
  console.log('ID du patient :', patient.id);
}

main()
  .catch(e => console.error(e))
  .finally(async () => await prisma.$disconnect());
