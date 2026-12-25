import {
  ConnectedSocket, MessageBody, OnGatewayConnection, OnGatewayDisconnect, OnGatewayInit, SubscribeMessage,
  WebSocketGateway, WebSocketServer,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { Logger } from '@nestjs/common';
import { Request } from 'express';
import { Namespace, Socket } from 'socket.io';
import { JwtStrategy } from '../auth/jwt.strategy';
import { ConversationsRealtimeService } from './conversations-realtime.service';
import { ConversationsService } from './conversations.service';

@WebSocketGateway({
  namespace: '/messages',
  cors: { origin: true, credentials: true },
  transports: ['websocket', 'polling'],
})
export class ConversationsRealtimeGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server!: Namespace;
  private readonly logger = new Logger(ConversationsRealtimeGateway.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly jwtStrategy: JwtStrategy,
    private readonly realtime: ConversationsRealtimeService,
    private readonly conversations: ConversationsService,
  ) {}

  afterInit(server: Namespace) {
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
      client.data.userId = user.id;
      const presencePeers = await this.conversations.getRealtimePresenceRecipients(user);
      client.data.presencePeers = presencePeers;
      const becameOnline = this.realtime.registerSocket(user.id, client.id);
      if (becameOnline) this.realtime.publishToUsers(presencePeers, 'presence:update', { userId: user.id, status: 'ONLINE' });
      client.emit('connection:ready', { userId: user.id });
    } catch {
      client.disconnect(true);
    }
  }


  @SubscribeMessage('typing:start')
  async typingStart(@ConnectedSocket() client: Socket, @MessageBody() payload: { kind?: string; referenceId?: string }) {
    await this.publishTyping(client, payload, true);
  }

  @SubscribeMessage('typing:stop')
  async typingStop(@ConnectedSocket() client: Socket, @MessageBody() payload: { kind?: string; referenceId?: string }) {
    await this.publishTyping(client, payload, false);
  }

  private async publishTyping(client: Socket, payload: { kind?: string; referenceId?: string }, typing: boolean) {
    const user = client.data.user;
    if (!user || (payload.kind !== 'SHOP' && payload.kind !== 'ORDER') || typeof payload.referenceId !== 'string' || !payload.referenceId) return;
    try {
      const recipients = await this.conversations.getRealtimeRecipients(user, payload.kind, payload.referenceId);
      this.realtime.publishToUsers(recipients, 'typing:update', {
        kind: payload.kind,
        referenceId: payload.referenceId,
        userId: user.id,
        typing,
      });
    } catch {
      // Invalid or unauthorized conversation references are intentionally ignored.
    }
  }

  handleDisconnect(client: Socket) {
    const userId = client.data.userId as string | undefined;
    if (!userId) return;
    const becameOffline = this.realtime.unregisterSocket(userId, client.id);
    if (becameOffline) {
      const peers = Array.isArray(client.data.presencePeers) ? client.data.presencePeers as string[] : [];
      this.realtime.publishToUsers(peers, 'presence:update', { userId, status: 'OFFLINE' });
    }
  }
}
