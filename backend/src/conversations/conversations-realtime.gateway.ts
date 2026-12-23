import {
  ConnectedSocket, OnGatewayConnection, OnGatewayDisconnect, OnGatewayInit,
  WebSocketGateway, WebSocketServer,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { Logger } from '@nestjs/common';
import { Request } from 'express';
import { Server, Socket } from 'socket.io';
import { JwtStrategy } from '../auth/jwt.strategy';
import { ConversationsRealtimeService } from './conversations-realtime.service';

@WebSocketGateway({
  namespace: '/messages',
  cors: { origin: true, credentials: true },
  transports: ['websocket', 'polling'],
})
export class ConversationsRealtimeGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server!: Server;
  private readonly logger = new Logger(ConversationsRealtimeGateway.name);
  private readonly onlineCounts = new Map<string, number>();

  constructor(
    private readonly jwt: JwtService,
    private readonly jwtStrategy: JwtStrategy,
    private readonly realtime: ConversationsRealtimeService,
  ) {}

  afterInit(server: Server) {
    this.realtime.attach(server);
  }

  async handleConnection(client: Socket) {
    try {
      const token = typeof client.handshake.auth?.token === 'string'
        ? client.handshake.auth.token
        : '';
      if (!token) throw new Error('Missing access token');
      const payload = await this.jwt.verifyAsync<{ sub: string; sid?: string; onboarding?: boolean; shopId?: string }>(token);
      if (payload.onboarding) throw new Error('Onboarding tokens cannot access messaging sockets');
      const user = await this.jwtStrategy.validate(
        { originalUrl: '/socket.io', method: 'GET' } as Request,
        payload,
      );
      client.data.user = user;
      await client.join(`user:${user.id}`);
      const count = (this.onlineCounts.get(user.id) ?? 0) + 1;
      this.onlineCounts.set(user.id, count);
      if (count === 1) this.realtime.setPresence(user.id, true);
      client.emit('connection:ready', { userId: user.id });
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(@ConnectedSocket() client: Socket) {
    const userId = client.data.user?.id as string | undefined;
    if (!userId) return;
    const count = Math.max(0, (this.onlineCounts.get(userId) ?? 1) - 1);
    if (count === 0) {
      this.onlineCounts.delete(userId);
      this.realtime.setPresence(userId, false);
    } else {
      this.onlineCounts.set(userId, count);
    }
  }
}
