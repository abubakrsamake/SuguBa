import { ConfigService } from '@nestjs/config';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { FirebasePushService } from '../src/notifications/firebase-push.service';

jest.mock('firebase-admin/app', () => ({
  getApps: jest.fn(),
  initializeApp: jest.fn(),
  cert: jest.fn((value) => value),
}));
jest.mock('firebase-admin/messaging', () => ({
  getMessaging: jest.fn(),
}));

describe('FirebasePushService', () => {
  const config = { get: jest.fn() } as unknown as ConfigService;
  const prisma = {
    pushDevice: {
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
  };
  const messaging = { sendEachForMulticast: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    (getApps as jest.Mock).mockReturnValue([]);
    (getMessaging as jest.Mock).mockReturnValue(messaging);
    (config.get as jest.Mock).mockImplementation((key: string) => ({
      FIREBASE_PROJECT_ID: 'suguba-test',
      FIREBASE_CLIENT_EMAIL: 'firebase@suguba-test.iam.gserviceaccount.com',
      FIREBASE_PRIVATE_KEY: 'private-key',
    })[key]);
  });

  it('keeps push disabled when Firebase credentials are absent', async () => {
    (config.get as jest.Mock).mockReturnValue(undefined);
    const service = new FirebasePushService(config, prisma as any);
    service.onModuleInit();
    await expect(service.sendToUsers(['user-1'], { title: 'Test', body: 'Message' }))
      .resolves.toEqual({ sent: 0, failed: 0, skipped: true });
    expect(getMessaging).not.toHaveBeenCalled();
  });

  it('sends to registered devices and revokes invalid registration tokens', async () => {
    const service = new FirebasePushService(config, prisma as any);
    service.onModuleInit();
    prisma.pushDevice.findMany.mockResolvedValue([
      { id: 'device-1', token: 'valid-token' },
      { id: 'device-2', token: 'expired-token' },
    ]);
    messaging.sendEachForMulticast.mockResolvedValue({
      successCount: 1,
      failureCount: 1,
      responses: [
        { success: true },
        { success: false, error: { code: 'messaging/registration-token-not-registered' } },
      ],
    });

    await expect(service.sendToUsers(['user-1'], { title: 'Nouveau message', body: 'Bonjour' }))
      .resolves.toEqual({ sent: 1, failed: 1, skipped: false });
    expect(messaging.sendEachForMulticast).toHaveBeenCalledWith(expect.objectContaining({
      tokens: ['valid-token', 'expired-token'],
      notification: { title: 'Nouveau message', body: 'Bonjour' },
    }));
    expect(prisma.pushDevice.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { token: { in: ['expired-token'] } },
    }));
  });

  it('does not send when the recipient has no active device', async () => {
    const service = new FirebasePushService(config, prisma as any);
    service.onModuleInit();
    prisma.pushDevice.findMany.mockResolvedValue([]);
    await expect(service.sendToUsers(['user-1'], { title: 'Test', body: 'Message' }))
      .resolves.toEqual({ sent: 0, failed: 0, skipped: false });
    expect(messaging.sendEachForMulticast).not.toHaveBeenCalled();
  });

  it('propagates Firebase transport errors so the caller can record the failure', async () => {
    const service = new FirebasePushService(config, prisma as any);
    service.onModuleInit();
    prisma.pushDevice.findMany.mockResolvedValue([{ id: 'device-1', token: 'token' }]);
    messaging.sendEachForMulticast.mockRejectedValue(new Error('Firebase unavailable'));
    await expect(service.sendToUsers(['user-1'], { title: 'Test', body: 'Message' }))
      .rejects.toThrow('Firebase unavailable');
  });
});
