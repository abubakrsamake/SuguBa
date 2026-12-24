import { Role } from '@prisma/client';
import { ConversationsService } from '../src/conversations/conversations.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { RequestUser } from '../src/common/types/request-user.type';

describe('shop conversation linked orders', () => {
  it('returns only the selected customer orders from the conversation shop', async () => {
    const conversation = {
      id: 'shop-conversation-1',
      shopId: 'shop-1',
      customerId: 'client-1',
      lastMessageAt: new Date('2026-12-24T08:00:00.000Z'),
      shop: { id: 'shop-1', userId: 'merchant-1', name: 'Boutique A', logoUrl: null, neighborhood: 'ACI', region: 'Bamako', isVerified: true },
      customer: { id: 'client-1', name: 'Client' },
    };
    const linkedOrder = {
      id: 'order-1',
      status: 'CONFIRMED',
      totalAmount: 12500,
      createdAt: new Date('2026-12-23T10:00:00.000Z'),
      items: [{ quantity: 2, totalPrice: 12500, product: { name: 'Sac' } }],
    };
    const prisma: any = {
      shopConversation: {
        findMany: jest.fn().mockResolvedValue([conversation]),
        count: jest.fn().mockResolvedValue(1),
      },
      shopMessage: {
        findFirst: jest.fn().mockResolvedValue({ body: 'Bonjour', createdAt: new Date('2026-12-24T08:00:00.000Z') }),
      },
      notification: { count: jest.fn().mockResolvedValue(0) },
      order: { findMany: jest.fn().mockResolvedValue([linkedOrder]) },
    };
    const service = new ConversationsService(prisma as PrismaService);
    const client = { id: 'client-1', role: Role.CLIENT } as RequestUser;

    await expect(service.list(client, undefined, 1, 20)).resolves.toMatchObject({
      total: 1,
      items: [{
        id: 'shop-conversation-1',
        order: { id: 'order-1', status: 'CONFIRMED', totalAmount: 12500 },
        orders: [{ id: 'order-1', items: [{ name: 'Sac', quantity: 2, totalPrice: 12500 }] }],
      }],
    });
    expect(prisma.order.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { customerId: 'client-1', shopId: 'shop-1' },
    }));
  });
});
