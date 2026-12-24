import { ConversationsRealtimeService } from '../src/conversations/conversations-realtime.service';
import { ConversationsService } from '../src/conversations/conversations.service';

describe('offline message push routing', () => {
  it('sends push only to recipients without an active realtime socket', async () => {
    const realtime = new ConversationsRealtimeService();
    realtime.registerSocket('online-user', 'socket-1');
    const push = { sendToUsers: jest.fn().mockResolvedValue({ sent: 1, failed: 0, skipped: false }) };
    const service = new ConversationsService({} as any, realtime, push as any);

    await (service as any).notifyOfflineUsers(
      ['online-user', 'offline-user', 'offline-user'],
      { title: 'Nouveau message', body: 'Bonjour' },
    );

    expect(push.sendToUsers).toHaveBeenCalledWith(
      ['offline-user'],
      { title: 'Nouveau message', body: 'Bonjour' },
    );
  });

  it('does not fail message processing when Firebase delivery throws', async () => {
    const realtime = new ConversationsRealtimeService();
    const push = { sendToUsers: jest.fn().mockRejectedValue(new Error('Firebase unavailable')) };
    const service = new ConversationsService({} as any, realtime, push as any);
    await expect((service as any).notifyOfflineUsers(
      ['offline-user'],
      { title: 'Nouveau message', body: 'Bonjour' },
    )).resolves.toBeUndefined();
  });
});
