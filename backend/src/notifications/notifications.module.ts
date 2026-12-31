import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { FirebasePushService } from './firebase-push.service';
import { WhatsAppWebhookController } from './whatsapp-webhook.controller';
import { QueuesModule } from '../queues/queues.module';
import { NotificationPushProcessor } from './notification-push.processor';

@Module({
  imports: [QueuesModule],
  controllers: [NotificationsController, WhatsAppWebhookController],
  providers: [NotificationsService, FirebasePushService, NotificationPushProcessor],
  exports: [FirebasePushService],
})
export class NotificationsModule {}
