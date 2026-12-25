import { Job } from 'bullmq';
import { NotificationPushProcessor, NotificationPushJob } from '../src/notifications/notification-push.processor';

describe('NotificationPushProcessor', () => {
  it('dispatches a queued push to Firebase', async () => {
    const push = { sendToUsers: jest.fn().mockResolvedValue({ sent: 1, failed: 0, skipped: false }) };
    const processor = new NotificationPushProcessor(push as any);
    const job = {
      id: 'push-message-1',
      name: 'send-push',
      data: { userIds: ['user-1', 'user-1'], notification: { title: 'Nouveau message', body: 'Bonjour' } },
    } as Job<NotificationPushJob>;

    await expect(processor.process(job)).resolves.toEqual({ sent: 1, failed: 0, skipped: false });
    expect(push.sendToUsers).toHaveBeenCalledWith(
      ['user-1'],
      { title: 'Nouveau message', body: 'Bonjour' },
    );
  });

  it('rejects unknown notification job types so they are not silently discarded', async () => {
    const processor = new NotificationPushProcessor({ sendToUsers: jest.fn() } as any);
    const job = {
      id: 'bad-job',
      name: 'unknown',
      data: { userIds: [], notification: { title: '', body: '' } },
    } as unknown as Job<NotificationPushJob>;
    await expect(processor.process(job)).rejects.toThrow('Type de tâche de notification non pris en charge');
  });
});
