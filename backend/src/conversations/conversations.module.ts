import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { QueuesModule } from '../queues/queues.module';
import { ConversationsController } from './conversations.controller';
import { ConversationsRealtimeGateway } from './conversations-realtime.gateway';
import { ConversationsRealtimeService } from './conversations-realtime.service';
import { ConversationsService } from './conversations.service';

@Module({
  imports: [AuthModule, NotificationsModule, QueuesModule],
  controllers: [ConversationsController],
  providers: [ConversationsService, ConversationsRealtimeService, ConversationsRealtimeGateway],
  exports: [ConversationsRealtimeService],
})
export class ConversationsModule {}
