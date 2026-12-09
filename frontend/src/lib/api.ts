import { clearSession, getSession } from './session';

// URL de l'API : NEXT_PUBLIC_API_URL si défini, sinon la même machine que la page, port 4000
// (http://localhost:4000 sur l'ordinateur, http://<ip-du-pc>:4000 depuis un téléphone du réseau local).
// Valeur relative (`/api` ou `/`) : même origine que la page, derrière le reverse proxy (Caddyfile). Les chemins
// passés à apiFetch commencent déjà par /api : la base est alors vide (pas de /api/api/…).
function resolveApiBaseUrl() {
  const configured = process.env.NEXT_PUBLIC_API_URL;
  if (configured?.startsWith('/')) return configured.replace(/\/+$/, '').replace(/\/api$/, '');
  if (configured) return configured.replace(/\/$/, '');
  if (typeof window !== 'undefined') return `${window.location.protocol}//${window.location.hostname}:4000`;
  return 'http://localhost:4000';
}
const API_BASE_URL = resolveApiBaseUrl();

export const apiUrl = (path: string) => {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
};

// Vide = même origine que la page (Socket.IO sur /socket.io, routé vers le backend par le reverse proxy)
export const socketUrl = API_BASE_URL;

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: any; // corps JSON de la réponse (ex. `field` du champ en erreur)

  constructor(message: string, status: number, code?: string, data?: any) {
    super(message);
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

interface ApiFetchOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  token?: string | null; // pour forcer un token (ex. patient en attente juste après l'inscription)
}

// Appel backend centralisé : ajoute le token, sérialise le JSON, remonte les erreurs.
// Sur un 401, la session est effacée et l'utilisateur renvoyé vers /login.
export async function apiFetch<T = any>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { body, token, headers, ...rest } = options;
  const authToken = token !== undefined ? token : getSession()?.token;

  const res = await fetch(apiUrl(path), {
    ...rest,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 204) return undefined as T;

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    if (res.status === 401 && authToken && typeof window !== 'undefined') {
      clearSession();
      if (window.location.pathname !== '/login') window.location.href = '/login';
    }
    throw new ApiError(data?.error || `Erreur HTTP ${res.status}`, res.status, data?.code, data);
  }

  return data as T;
}
