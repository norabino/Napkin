import express from 'express';
import cors from 'cors';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import { createServer } from 'http';
import { Server } from 'socket.io';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: '*',
  }
});

const prisma = new PrismaClient();

app.use(cors());
app.use(express.json());

// API Route : Recherche d'aliments (Ciqual + Open Food Facts)
app.get('/api/foods/search', async (req, res) => {
  const query = req.query.q as string;
  const barcode = req.query.barcode as string;

  try {
    // 1. Recherche par Code-barres
    if (barcode) {
      let food = await prisma.food.findUnique({ where: { barcode } });

      if (!food) {
        const offRes = await fetch(`https://fr.openfoodfacts.org/api/v2/product/${barcode}.json`);
        const data = await offRes.json();

        if (data.status === 1 && data.product) {
          const p = data.product;
          const nutriments = p.nutriments || {};

          food = await prisma.food.create({
            data: {
              barcode,
              name: p.product_name_fr || p.product_name || 'Produit inconnu',
              brand: p.brands || null,
              source: 'OPEN_FOOD_FACTS',
              calories: nutriments['energy-kcal_100g'] || 0,
              proteins: nutriments.proteins_100g || 0,
              carbs: nutriments.carbohydrates_100g || 0,
              fats: nutriments.fat_100g || 0,
              fiber: nutriments.fiber_100g || 0,
            },
          });
        }
      }
      return res.json(food ? [food] : []);
    }

    // 2. Recherche par Nom dans Ciqual / BDD locale
    if (query && query.trim().length >= 2) {
      // Recherche locale d'abord
      let foods = await prisma.food.findMany({
        where: {
          name: {
            contains: query,
            mode: 'insensitive',
          },
        },
        take: 20,
      });

      // Si peu de résultats locaux, on interroge Open Food Facts "à la volée"
      if (foods.length < 5) {
        try {
          const offRes = await fetch(`https://fr.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=10&lc=fr&cc=fr`);
          const data = await offRes.json();
          
          if (data.products && data.products.length > 0) {
            const newFoods = [];
            for (const p of data.products) {
              // Vérifier si le code barre existe déjà pour éviter les doublons
              if (p.code && p.product_name) {
                const existing = await prisma.food.findUnique({ where: { barcode: p.code } });
                if (!existing) {
                  const nutriments = p.nutriments || {};
                  const created = await prisma.food.create({
                    data: {
                      barcode: p.code,
                      name: p.product_name_fr || p.product_name || 'Produit inconnu',
                      brand: p.brands || null,
                      source: 'OPEN_FOOD_FACTS',
                      calories: nutriments['energy-kcal_100g'] || 0,
                      proteins: nutriments.proteins_100g || 0,
                      carbs: nutriments.carbohydrates_100g || 0,
                      fats: nutriments.fat_100g || 0,
                      fiber: nutriments.fiber_100g || 0,
                    }
                  });
                  newFoods.push(created);
                }
              }
            }
            // Ajouter les nouveaux résultats à la liste locale
            foods = [...foods, ...newFoods];
          }
        } catch (apiError) {
          console.error("Erreur API externe OpenFoodFacts:", apiError);
        }
        
        // TODO: Implémenter FatSecret, USDA, Edamam de la même façon ici
        // (Nécessite des clés API pour ces services)
      }

      return res.json(foods.slice(0, 20)); // Retourner 20 max
    }

    return res.json([]);
  } catch (error) {
    console.error('Erreur API Foods Search:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// API Route : Création de compte (Inscription)
app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, firstName, lastName, age, weight, height, goal, sex } = req.body;

    // Vérifier que tous les champs requis sont présents
    if (!email || !password || !firstName || !lastName || !age || !weight || !height || !goal || !sex) {
      return res.status(400).json({ error: 'Tous les champs sont requis.' });
    }

    // Vérifier si l'utilisateur existe déjà
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return res.status(400).json({ error: 'Cet email est déjà utilisé.' });
    }

    // Hasher le mot de passe
    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // Auto-calcul MB
    const P = parseFloat(weight);
    // Si la taille est fournie en cm (ex: 175), la convertir en mètres pour la formule
    const T = parseFloat(height) > 3 ? parseFloat(height) / 100 : parseFloat(height);
    const A = parseInt(age, 10);
    
    // Formule de Black et al. (MB_mj)
    const coeff = sex === 'FEMALE' ? 0.963 : 1.083;
    const MB_mj = coeff * Math.pow(P, 0.48) * Math.pow(T, 0.5) * Math.pow(A, -0.13);
    const MB_kcal = MB_mj / 0.004184;

    // Créer l'utilisateur dans la base de données (Statut: PENDING par défaut)
    const newUser = await prisma.user.create({
      data: {
        email,
        passwordHash,
        firstName,
        lastName,
        age: A,
        weight: P,
        height: T,
        sex,
        goal,
        baseMetabolism: MB_kcal,
        status: 'PENDING'
      },
    });

    // Créer une notification pour la diététicienne
    await prisma.notification.create({
      data: {
        message: `Nouveau patient inscrit : ${firstName} ${lastName}. Veuillez lui attribuer un NAP pour valider son compte.`,
        type: 'NEW_PATIENT',
        patientId: newUser.id
      }
    });

    // Ne pas renvoyer le mot de passe hashé
    const { passwordHash: _, ...userWithoutPassword } = newUser;

    // Emettre l'événement websocket
    io.emit('new_patient', userWithoutPassword);

    return res.status(201).json({ message: 'Compte créé avec succès', user: userWithoutPassword });
  } catch (error) {
    console.error('Erreur lors de la création du compte :', error);
    return res.status(500).json({ error: 'Erreur serveur lors de la création du compte.' });
  }
});

// API Route : Connexion
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ error: 'Email et mot de passe requis.' });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(401).json({ error: 'Identifiants invalides.' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Identifiants invalides.' });
    }

    const { passwordHash: _, ...userWithoutPassword } = user;
    return res.json({ message: 'Connexion réussie', user: userWithoutPassword });
  } catch (error) {
    console.error('Erreur de connexion :', error);
    return res.status(500).json({ error: 'Erreur serveur.' });
  }
});

// API Route : Récupérer les patients en attente (Pour la diététicienne)
app.get('/api/users/pending', async (req, res) => {
  try {
    const pendingUsers = await prisma.user.findMany({
      where: { role: 'PATIENT', status: 'PENDING' },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        age: true,
        weight: true,
        height: true,
        sex: true,
        baseMetabolism: true,
        goal: true,
        createdAt: true
      },
      orderBy: { createdAt: 'desc' }
    });
    return res.json(pendingUsers);
  } catch (error) {
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// API Route : Créer une recette (par la diététicienne)
app.post('/api/recipes', async (req, res) => {
  try {
    const { name, instructions, ingredients } = req.body;
    let { creatorId } = req.body;

    // TODO: Utiliser l'ID de la session authentifiée. Pour l'instant, on prend le 1er utilisateur (la diététicienne de seed)
    if (creatorId === 'ID_DIETETICIENNE_MOCK' || !creatorId) {
      const firstUser = await prisma.user.findFirst();
      if (!firstUser) return res.status(400).json({ error: 'Aucun utilisateur en base.' });
      creatorId = firstUser.id;
    }

    const newRecipe = await prisma.recipe.create({
      data: {
        name,
        instructions,
        creatorId,
        ingredients: {
          create: ingredients.map((i: any) => ({
            foodId: i.foodId,
            weightInGrams: i.grams || i.weightInGrams
          }))
        }
      },
      include: { ingredients: true }
    });
    
    return res.status(201).json(newRecipe);
  } catch (error) {
    console.error('Erreur lors de la création de la recette :', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// API Route : Envoyer un message (avec ou sans recette)
app.post('/api/messages', async (req, res) => {
  try {
    const { senderId, receiverId, content, recipeId } = req.body;

    const newMessage = await prisma.message.create({
      data: {
        senderId,
        receiverId,
        content,
        recipeId: recipeId || null
      }
    });

    return res.status(201).json(newMessage);
  } catch (error) {
    console.error('Erreur lors de l\'envoi du message :', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// API Route : Récupérer les messages d'un utilisateur (patient)
app.get('/api/messages/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const messages = await prisma.message.findMany({
      where: {
        OR: [
          { senderId: userId },
          { receiverId: userId }
        ]
      },
      include: {
        recipe: true,
        sender: { select: { firstName: true, lastName: true, role: true } }
      },
      orderBy: { createdAt: 'asc' }
    });

    return res.json(messages);
  } catch (error) {
    console.error('Erreur lors de la récupération des messages :', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// API Route : Créer un rendez-vous (par la diététicienne ou le patient)
app.post('/api/appointments', async (req, res) => {
  try {
    const { patientId, dietitianId, date, notes } = req.body;

    const newAppointment = await prisma.appointment.create({
      data: {
        patientId,
        dietitianId,
        date: new Date(date),
        notes,
      },
    });

    return res.status(201).json(newAppointment);
  } catch (error) {
    console.error('Erreur lors de la création du RDV :', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// API Route : Récupérer les prochains RDV d'un utilisateur
app.get('/api/appointments/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const now = new Date();

    const appointments = await prisma.appointment.findMany({
      where: {
        OR: [
          { patientId: userId },
          { dietitianId: userId }
        ],
        date: {
          gte: now // Seulement les RDV futurs
        }
      },
      include: {
        patient: { select: { firstName: true, lastName: true } },
        dietitian: { select: { firstName: true, lastName: true } }
      },
      orderBy: { date: 'asc' }
    });

    return res.json(appointments);
  } catch (error) {
    console.error('Erreur lors de la récupération des RDV :', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// API Route : Mettre à jour le rappel/conseil épinglé d'un patient
app.put('/api/users/:id/reminder', async (req, res) => {
  try {
    const { reminder } = req.body;
    const updatedUser = await prisma.user.update({
      where: { id: req.params.id },
      data: { pinnedReminder: reminder },
      select: { id: true, pinnedReminder: true }
    });
    return res.json(updatedUser);
  } catch (error) {
    console.error('Erreur lors de la mise à jour du rappel :', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// API Route : Validation du compte par la diététicienne (Attribution du NAP)
app.post('/api/users/:id/validate-nap', async (req, res) => {
  try {
    const { nap } = req.body;
    
    if (!nap) {
      return res.status(400).json({ error: 'Le NAP (Niveau d\'Activité Physique) est requis.' });
    }

    const user = await prisma.user.findUnique({ where: { id: req.params.id } });
    
    if (!user || !user.baseMetabolism) {
      return res.status(404).json({ error: 'Utilisateur introuvable ou Métabolisme de Base non calculé.' });
    }

    // Calcul de l'AET (Apport Énergétique Total)
    const AET = Math.round(user.baseMetabolism * parseFloat(nap));

    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        status: 'ACTIVE',
        targetCalories: AET,
      },
    });

    // Emettre l'événement websocket pour le patient
    io.emit('patient_validated', { patientId: user.id, AET, status: updatedUser.status });

    return res.json({ 
      message: 'Compte validé avec succès.', 
      AET, 
      status: updatedUser.status 
    });
  } catch (error) {
    console.error('Erreur lors de la validation du NAP :', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

const PORT = 4000;
httpServer.listen(PORT, () => {
  console.log(`Serveur Backend démarré sur http://localhost:${PORT}`);
});