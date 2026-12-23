import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';

const API_BASE =
  (import.meta as ImportMeta & { env?: Record<string, string> }).env
    ?.VITE_API_BASE_URL ?? 'http://localhost:3000/api/v1';

type TypingPayload = { kind: 'SHOP' | 'ORDER'; referenceId: string; userId: string; typing: boolean };
type PresencePayload = { userId: string; status: 'ONLINE' | 'OFFLINE' };
const presenceListeners = new Set<(payload: PresencePayload) => void>();
const typingListeners = new Set<(payload: TypingPayload) => void>();
let activeSocket: ReturnType<typeof io> | null = null;

export function sendRealtimeTyping(kind: 'SHOP' | 'ORDER', referenceId: string, typing: boolean) {
  if (!referenceId || !activeSocket?.connected) return;
  activeSocket.emit(typing ? 'typing:start' : 'typing:stop', { kind, referenceId });
}

export function subscribeRealtimeTyping(listener: (payload: TypingPayload) => void) {
  typingListeners.add(listener);
  return () => { typingListeners.delete(listener); };
}

export function subscribeRealtimePresence(listener: (payload: PresencePayload) => void) {
  presenceListeners.add(listener);
  return () => { presenceListeners.delete(listener); };
}

export function useRealtimeMessages(token: string, onMessage: () => void) {
  const onMessageRef = useRef(onMessage);
  useEffect(() => { onMessageRef.current = onMessage; }, [onMessage]);

  useEffect(() => {
    if (!token) return;
    const socket = io(new URL(API_BASE).origin + '/messages', {
      auth: { token }, transports: ['websocket', 'polling'], reconnection: true,
      reconnectionAttempts: Infinity, reconnectionDelay: 500, reconnectionDelayMax: 5000,
    });
    activeSocket = socket;
    const handleMessage = () => onMessageRef.current();
    const handleTyping = (payload: TypingPayload) => {
      if (!payload || (payload.kind !== 'SHOP' && payload.kind !== 'ORDER')) return;
      typingListeners.forEach((listener) => listener(payload));
    };
    socket.on('message:new', handleMessage);
    socket.on('conversation:read', handleMessage);
    socket.on('typing:update', handleTyping);
    const handlePresence = (payload: PresencePayload) => {
      if (!payload || typeof payload.userId !== 'string' || (payload.status !== 'ONLINE' && payload.status !== 'OFFLINE')) return;
      presenceListeners.forEach((listener) => listener(payload));
    };
    socket.on('presence:update', handlePresence);
    return () => {
      socket.off('message:new', handleMessage);
      socket.off('conversation:read', handleMessage);
      socket.off('typing:update', handleTyping);
      socket.off('presence:update', handlePresence);
      if (activeSocket === socket) activeSocket = null;
      socket.disconnect();
    };
  }, [token]);
}
