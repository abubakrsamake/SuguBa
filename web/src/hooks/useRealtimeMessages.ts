import { useEffect } from 'react';
import { io } from 'socket.io-client';

const API_BASE =
  (import.meta as ImportMeta & { env?: Record<string, string> }).env
    ?.VITE_API_BASE_URL ?? 'http://localhost:3000/api/v1';

export function useRealtimeMessages(
  token: string,
  onMessage: () => void,
) {
  useEffect(() => {
    if (!token) return;
    const socket = io(`${new URL(API_BASE).origin}/messages`, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
      reconnectionDelayMax: 5000,
    });
    socket.on('message:new', onMessage);
    return () => {
      socket.off('message:new', onMessage);
      socket.disconnect();
    };
  }, [token, onMessage]);
}
