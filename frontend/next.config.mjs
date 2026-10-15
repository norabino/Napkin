/** @type {import('next').NextConfig} */
// Tous les appels backend passent par src/lib/api.ts (NEXT_PUBLIC_API_URL).
// L'ancien rewrite /api → localhost:4000 a été retiré : dans le conteneur frontend,
// "localhost" désigne le frontend lui-même et la requête n'atteignait jamais le backend.
const nextConfig = {};

export default nextConfig;
