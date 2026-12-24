import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { QUEUE_NAMES } from '../queues/queues.module';
import { FirebasePushService } from './firebase-push.service';

export interface NotificationPushJob {
  userIds: string[];
  notification: { title: string; body: string; link?: string };
}

@Processor(QUEUE_NAMES.NOTIFICATIONS, { concurrency: 10 })
export class NotificationPushProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationPushProcessor.name);

  constructor(private readonly push: FirebasePushService) {
    super();
  }

  async process(job: Job<NotificationPushJob>) {
    if (job.name !== 'send-push') {
      throw new Error(`Type de tâche de notification non pris en charge : ${job.name}`);
    }
    const userIds = [...new Set(job.data.userIds)].filter((id) => typeof id === 'string' && id.length > 0);
    if (!userIds.length) return { sent: 0, failed: 0, skipped: true };

    const result = await this.push.sendToUsers(userIds, job.data.notification);
    this.logger.log(`Push traité (job ${job.id}) : ${result.sent} envoyé(s), ${result.failed} échec(s).`);
    return result;
  }
}
