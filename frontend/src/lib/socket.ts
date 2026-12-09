import { useEffect, useRef } from 'react';
import { io, type Socket } from 'socket.io-client';
import { socketUrl } from './api';
import { useSession } from './session';

// Connexion Socket.IO authentifiée : le backend place le client dans sa room
// (et dans la room des diététiciennes le cas échéant).
export function connectSocket(token: string): Socket {
  // Base vide (reverse proxy) : io() sans URL = origine de la page ; io('') visait un hôte vide
  return socketUrl ? io(socketUrl, { auth: { token } }) : io({ auth: { token } });
}

// Connexion partagée par les composants (header, discussions, rendez-vous) : une seule par session.
let shared: { token: string; socket: Socket } | null = null;

function sharedSocket(token: string): Socket {
  if (shared?.token !== token) {
    shared?.socket.disconnect();
    shared = { token, socket: connectSocket(token) };
  }
  return shared.socket;
}

// Abonne le composant à un événement temps réel tant qu'il est monté.
// Le handler peut changer à chaque rendu : on garde toujours la dernière version.
export function useSocketEvent<T>(event: string, handler: (data: T) => void) {
  const { session } = useSession();
  const token = session?.token;
  const ref = useRef(handler);
  ref.current = handler;

  useEffect(() => {
    if (!token) return;
    const socket = sharedSocket(token);
    const listener = (data: T) => ref.current(data);
    socket.on(event, listener);
    return () => {
      socket.off(event, listener);
    };
  }, [token, event]);
}

// À la déconnexion : ferme la connexion partagée
export function disconnectSharedSocket() {
  shared?.socket.disconnect();
  shared = null;
}
