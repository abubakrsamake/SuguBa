import { Injectable } from '@nestjs/common';
import { Namespace } from 'socket.io';

@Injectable()
export class ConversationsRealtimeService {
  private server?: Namespace;

  attach(server: Namespace) {
    this.server = server;
  }

  publishToUsers(userIds: string[], event: string, payload: unknown) {
    if (!this.server || !userIds.length) return;
    for (const userId of new Set(userIds)) {
      this.server.to(`user:${userId}`).emit(event, payload);
    }
  }

}
