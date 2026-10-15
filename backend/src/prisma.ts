import { PrismaClient } from '@prisma/client';

// La photo (users.avatar) n'est jamais chargée par défaut : seule la route
// GET /api/users/:id/avatar la demande explicitement (omit: { avatar: false }).
export const prisma = new PrismaClient({ omit: { user: { avatar: true } } });
