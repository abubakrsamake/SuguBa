import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';

const API_BASE =
  (import.meta as ImportMeta & { env?: Record<string, string> }).env
    ?.VITE_API_BASE_URL ?? 'http://localhost:3000/api/v1';

export function useRealtimeMessages(
  token: string,
  onMessage: () => void,
) {
  const onMessageRef = useRef(onMessage);
  useEffect(() => { onMessageRef.current = onMessage; }, [onMessage]);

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
    const handleMessage = () => onMessageRef.current();
    socket.on('message:new', handleMessage);
    socket.on('conversation:read', handleMessage);
    return () => {
      socket.off('message:new', handleMessage);
      socket.off('conversation:read', handleMessage);
      socket.disconnect();
    };
  }, [token]);
}
