import { PrismaClient } from '@prisma/client';

// Les photos (users.avatar, recipes.photo) et les documents patient ne sont jamais chargés par défaut : seules les routes
// GET /api/users/:id/avatar, GET /api/recipes/:id/photo et GET /api/documents/:id/file les demandent (omit: { … : false }).
export const prisma = new PrismaClient({ omit: { user: { avatar: true }, recipe: { photo: true }, patientDocument: { data: true }, documentPage: { data: true } } });
