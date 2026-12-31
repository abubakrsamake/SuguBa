import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { cert, getApps, initializeApp, ServiceAccount } from 'firebase-admin/app';
import { getMessaging, Messaging } from 'firebase-admin/messaging';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class FirebasePushService implements OnModuleInit {
  private readonly logger = new Logger(FirebasePushService.name);
  private messaging: Messaging | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  onModuleInit() {
    const projectId = this.config.get<string>('FIREBASE_PROJECT_ID');
    const clientEmail = this.config.get<string>('FIREBASE_CLIENT_EMAIL');
    const privateKey = this.config.get<string>('FIREBASE_PRIVATE_KEY')?.replace(/\\n/g, '\n');
    if (!projectId || !clientEmail || !privateKey) {
      this.logger.warn('Firebase Admin non configuré : les notifications push restent désactivées.');
      return;
    }
    const app = getApps().length
      ? getApps()[0]
      : initializeApp({ credential: cert({ projectId, clientEmail, privateKey } as ServiceAccount), projectId });
    this.messaging = getMessaging(app);
    this.logger.log('Firebase Admin initialisé.');
  }

  async sendToUsers(userIds: string[], notification: { title: string; body: string; link?: string }) {
    if (!this.messaging || !userIds.length) return { sent: 0, failed: 0, skipped: true };
    const devices = await this.prisma.pushDevice.findMany({
      where: { userId: { in: [...new Set(userIds)] }, revokedAt: null },
      select: { id: true, token: true },
    });
    if (!devices.length) return { sent: 0, failed: 0, skipped: false };
    let sent = 0;
    let failed = 0;
    const invalidTokens: string[] = [];
    // FCM accepts at most 500 registration tokens per multicast request.
    for (let offset = 0; offset < devices.length; offset += 500) {
      const batch = devices.slice(offset, offset + 500);
      const response = await this.messaging.sendEachForMulticast({
        tokens: batch.map((device) => device.token),
        notification: { title: notification.title, body: notification.body },
        data: notification.link ? { link: notification.link } : undefined,
        android: { priority: 'high', notification: { channelId: 'suguba_messages' } },
        apns: { payload: { aps: { sound: 'default' } } },
      });
      sent += response.successCount;
      failed += response.failureCount;
      invalidTokens.push(...response.responses.flatMap((result, index) => {
        if (result.success) return [];
        const code = result.error?.code;
        if (code === 'messaging/invalid-registration-token' || code === 'messaging/registration-token-not-registered') {
          return [batch[index].token];
        }
        this.logger.warn(`Échec FCM pour un appareil (code: ${code ?? 'inconnu'}).`);
        return [];
      }));
    }
    if (invalidTokens.length) {
      await this.prisma.pushDevice.updateMany({
        where: { token: { in: invalidTokens } },
        data: { revokedAt: new Date() },
      });
    }
    return { sent, failed, skipped: false };
  }
}
