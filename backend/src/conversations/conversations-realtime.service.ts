import { Injectable } from '@nestjs/common';
import { Server } from 'socket.io';

@Injectable()
export class ConversationsRealtimeService {
  private server?: Server;

  attach(server: Server) {
    this.server = server;
  }

  publishToUsers(userIds: string[], event: string, payload: unknown) {
    if (!this.server || !userIds.length) return;
    for (const userId of new Set(userIds)) {
      this.server.to(`user:${userId}`).emit(event, payload);
    }
  }

  setPresence(userId: string, online: boolean) {
    this.server?.emit('presence:changed', { userId, online, at: new Date().toISOString() });
  }
}
