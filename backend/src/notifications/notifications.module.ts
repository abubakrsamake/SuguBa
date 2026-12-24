import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { FirebasePushService } from './firebase-push.service';
import { WhatsAppWebhookController } from './whatsapp-webhook.controller';

@Module({ controllers: [NotificationsController, WhatsAppWebhookController], providers: [NotificationsService, FirebasePushService], exports: [FirebasePushService] })
export class NotificationsModule {}
