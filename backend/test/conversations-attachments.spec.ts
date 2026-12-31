import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { ConversationsService } from '../src/conversations/conversations.service';
import { PrismaService } from '../src/prisma/prisma.service';

describe('conversation message attachments', () => {
  const user = { id: 'client-1', role: Role.CLIENT } as any;
  const file = {
    originalName: 'photo.webp',
    storageKey: 'random-storage-key',
    mimeType: 'image/webp',
    size: 2048,
  };

  it('attaches a file only to a message authored by the current participant', async () => {
    const prisma: any = {
      shopMessage: { findFirst: jest.fn().mockResolvedValue({ id: 'message-1', senderId: user.id }) },
      messageAttachment: {
        create: jest.fn().mockResolvedValue({ id: 'attachment-1', originalName: file.originalName }),
      },
    };
    const service = new ConversationsService(prisma as PrismaService);
    jest.spyOn(service as any, 'authorize').mockResolvedValue({ id: 'conversation-1' });

    await expect(service.attachShopMessage(user, 'conversation-1', 'message-1', file))
      .resolves.toEqual({ id: 'attachment-1', originalName: file.originalName });

    expect(prisma.messageAttachment.create).toHaveBeenCalledWith(expect.objectContaining({
      data: { shopMessageId: 'message-1', ...file },
    }));
  });

  it('rejects attaching a file to another participant’s message', async () => {
    const prisma: any = {
      shopMessage: { findFirst: jest.fn().mockResolvedValue({ id: 'message-1', senderId: 'client-2' }) },
      messageAttachment: { create: jest.fn() },
    };
    const service = new ConversationsService(prisma as PrismaService);
    jest.spyOn(service as any, 'authorize').mockResolvedValue({ id: 'conversation-1' });

    await expect(service.attachShopMessage(user, 'conversation-1', 'message-1', file))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.messageAttachment.create).not.toHaveBeenCalled();
  });

  it('rejects attaching a file to a message outside the selected conversation', async () => {
    const prisma: any = {
      shopMessage: { findFirst: jest.fn().mockResolvedValue(null) },
      messageAttachment: { create: jest.fn() },
    };
    const service = new ConversationsService(prisma as PrismaService);
    jest.spyOn(service as any, 'authorize').mockResolvedValue({ id: 'conversation-1' });

    await expect(service.attachShopMessage(user, 'conversation-1', 'foreign-message', file))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.messageAttachment.create).not.toHaveBeenCalled();
  });

  it('rejects new order attachments after the conversation becomes read-only', async () => {
    const prisma: any = {
      orderMessage: { findFirst: jest.fn() },
      messageAttachment: { create: jest.fn() },
    };
    const service = new ConversationsService(prisma as PrismaService);
    jest.spyOn(service as any, 'getAuthorizedOrderConversation').mockResolvedValue({
      id: 'order-conversation-1',
      order: { status: 'DELIVERED' },
    });

    await expect(service.attachOrderMessage(user, 'order-1', 'message-1', file))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.orderMessage.findFirst).not.toHaveBeenCalled();
    expect(prisma.messageAttachment.create).not.toHaveBeenCalled();
  });

  it('requires an authenticated conversation participant before returning a private file', async () => {
    const prisma: any = {
      messageAttachment: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'attachment-1',
          storageKey: file.storageKey,
          originalName: file.originalName,
          mimeType: file.mimeType,
          shopMessage: { conversationId: 'conversation-1' },
          orderMessage: null,
        }),
      },
    };
    const service = new ConversationsService(prisma as PrismaService);
    jest.spyOn(service as any, 'authorize').mockRejectedValue(new ForbiddenException());

    await expect(service.getAttachmentFile(user, 'attachment-1'))
      .rejects.toBeInstanceOf(ForbiddenException);
  });
});
