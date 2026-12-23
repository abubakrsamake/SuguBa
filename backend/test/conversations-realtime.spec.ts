import { ConversationsRealtimeService } from '../src/conversations/conversations-realtime.service';

describe('conversation realtime publisher', () => {
  it('publishes only to the user rooms supplied by the authorized service flow', () => {
    const emit = jest.fn();
    const to = jest.fn(() => ({ emit }));
    const realtime = new ConversationsRealtimeService();
    realtime.attach({ to } as any);
    const payload = { kind: 'SHOP', conversationId: 'conversation-1', message: { id: 'message-1' } };

    realtime.publishToUsers(['user-1', 'user-1', 'user-2'], 'message:new', payload);

    expect(to).toHaveBeenCalledTimes(2);
    expect(to).toHaveBeenNthCalledWith(1, 'user:user-1');
    expect(to).toHaveBeenNthCalledWith(2, 'user:user-2');
    expect(emit).toHaveBeenCalledTimes(2);
    expect(emit).toHaveBeenCalledWith('message:new', payload);
  });

  it('does not fail when the gateway is not attached yet', () => {
    const realtime = new ConversationsRealtimeService();
    expect(() => realtime.publishToUsers(['user-1'], 'message:new', {})).not.toThrow();
  });
});
