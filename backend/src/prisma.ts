import { PrismaClient } from '@prisma/client';

// Les photos (users.avatar, recipes.photo) ne sont jamais chargées par défaut : seules les routes
// GET /api/users/:id/avatar et GET /api/recipes/:id/photo les demandent (omit: { … : false }).
export const prisma = new PrismaClient({ omit: { user: { avatar: true }, recipe: { photo: true } } });
