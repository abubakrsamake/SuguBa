import { Injectable } from '@nestjs/common';
import { Namespace } from 'socket.io';

@Injectable()
export class ConversationsRealtimeService {
  private server?: Namespace;
  private readonly socketsByUser = new Map<string, Set<string>>();

  attach(server: Namespace) {
    this.server = server;
  }

  registerSocket(userId: string, socketId: string): boolean {
    const sockets = this.socketsByUser.get(userId) ?? new Set<string>();
    const wasOffline = sockets.size === 0;
    sockets.add(socketId);
    this.socketsByUser.set(userId, sockets);
    return wasOffline;
  }

  unregisterSocket(userId: string, socketId: string): boolean {
    const sockets = this.socketsByUser.get(userId);
    if (!sockets) return false;
    sockets.delete(socketId);
    if (sockets.size > 0) return false;
    this.socketsByUser.delete(userId);
    return true;
  }

  isOnline(userId: string): boolean {
    return (this.socketsByUser.get(userId)?.size ?? 0) > 0;
  }

  publishToUsers(userIds: string[], event: string, payload: unknown) {
    if (!this.server || !userIds.length) return;
    for (const userId of new Set(userIds)) {
      this.server.to(`user:${userId}`).emit(event, payload);
    }
  }

}
