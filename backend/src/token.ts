// JWT HS256 minimal basé sur node:crypto (pas de dépendance supplémentaire).
import { createHmac, timingSafeEqual } from 'node:crypto';

export interface TokenPayload {
  sub: string; // id utilisateur
  role: string;
  iat: number;
  exp: number;
}

const DEV_FALLBACK_SECRET = 'dev-only-secret-change-me';
const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 jours

function getSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET doit être défini en production.');
  }
  return DEV_FALLBACK_SECRET;
}

if (!process.env.JWT_SECRET && process.env.NODE_ENV !== 'production') {
  console.warn('⚠️  JWT_SECRET non défini : utilisation d\'un secret de développement.');
}

const b64url = (input: Buffer | string) => Buffer.from(input).toString('base64url');

function sign(data: string): string {
  return createHmac('sha256', getSecret()).update(data).digest('base64url');
}

export function signToken(userId: string, role: string, ttlSeconds = TOKEN_TTL_SECONDS): string {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({ sub: userId, role, iat: now, exp: now + ttlSeconds }));
  return `${header}.${payload}.${sign(`${header}.${payload}`)}`;
}

// Renvoie le payload si le token est valide et non expiré, sinon null.
export function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payload, signature] = parts as [string, string, string];

  const expected = Buffer.from(sign(`${header}.${payload}`));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;

  try {
    const decodedHeader = JSON.parse(Buffer.from(header, 'base64url').toString('utf-8'));
    if (decodedHeader.alg !== 'HS256') return null;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as TokenPayload;
    if (typeof data.sub !== 'string' || typeof data.exp !== 'number') return null;
    if (data.exp < Math.floor(Date.now() / 1000)) return null;
    return data;
  } catch {
    return null;
  }
}
