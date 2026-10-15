import { io, type Socket } from 'socket.io-client';
import { socketUrl } from './api';

// Connexion Socket.IO authentifiée : le backend place le client dans sa room
// (et dans la room des diététiciennes le cas échéant).
export function connectSocket(token: string): Socket {
  return io(socketUrl, { auth: { token } });
}
