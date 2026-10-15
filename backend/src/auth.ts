import type { NextFunction, Request, Response } from 'express';
import type { User } from '@prisma/client';
import { prisma } from './prisma';
import { verifyToken } from './token';

// Jamais exposés : le hash du mot de passe et la photo (servie par sa propre route).
// avatarUpdatedAt reste public : il indique la présence d'une photo et sert de clé de cache.
export type PublicUser = Omit<User, 'passwordHash' | 'avatar' | 'avatarMime'>;

declare global {
  namespace Express {
    interface Request {
      user?: PublicUser;
    }
  }
}

export function toPublicUser(user: Omit<User, 'avatar'> & { avatar?: unknown }): PublicUser {
  const { passwordHash: _hash, avatar: _avatar, avatarMime: _mime, ...rest } = user;
  return rest;
}

export function extractBearer(header: string | undefined): string | null {
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token : null;
}

// Charge l'utilisateur à partir du token. Par défaut, un patient dont le compte est
// encore en attente (PENDING) est refusé ; allowPending sert pour /api/auth/me.
export function requireAuth(options: { allowPending?: boolean } = {}) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const token = extractBearer(req.headers.authorization);
    const payload = token ? verifyToken(token) : null;
    if (!payload) {
      return res.status(401).json({ error: 'Authentification requise.' });
    }

    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) {
      return res.status(401).json({ error: 'Session invalide.' });
    }
    if (user.status === 'PENDING' && !options.allowPending) {
      return res.status(403).json({ error: 'Compte en attente de validation par la diététicienne.', code: 'PENDING' });
    }

    req.user = toPublicUser(user);
    next();
  };
}

export function requireRole(...roles: User['role'][]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Accès refusé.' });
    }
    next();
  };
}

// Helper pour les handlers placés derrière requireAuth.
export function currentUser(req: Request): PublicUser {
  if (!req.user) throw new Error('requireAuth manquant sur cette route');
  return req.user;
}
