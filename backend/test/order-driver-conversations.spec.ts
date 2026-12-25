import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { OrderStatus, Role } from '@prisma/client';
import { ConversationsService } from '../src/conversations/conversations.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { RequestUser } from '../src/common/types/request-user.type';

describe('order driver conversations authorization', () => {
  const order = {
    id: 'order-1', customerId: 'client-1', driverId: 'driver-current',
    status: OrderStatus.DELIVERING, shop: { name: 'Boutique' },
  };
  const conversation = {
    id: 'conversation-1', customerId: order.customerId, driverId: order.driverId,
    order: { id: order.id, status: order.status, shop: order.shop },
    orders: [{ order: { id: order.id, status: order.status, shop: order.shop, items: [] } }],
    customer: { name: 'Client' }, driver: { name: 'Livreur' },
  };
  const client = { id: 'client-1', role: Role.CLIENT } as RequestUser;
  const currentDriver = { id: 'driver-current', role: Role.DRIVER } as RequestUser;

  function setup(currentOrder: any = order) {
    const prisma: any = {
      order: {
        findUnique: jest.fn().mockResolvedValue(currentOrder),
        findMany: jest.fn().mockResolvedValue([{ id: currentOrder.id }]),
      },
      orderConversation: {
        upsert: jest.fn().mockResolvedValue({ ...conversation, driverId: currentOrder.driverId }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({ ...conversation, driverId: currentOrder.driverId, order: { ...conversation.order, status: currentOrder.status } }),
        findMany: jest.fn().mockResolvedValue([{ ...conversation, orders: [{ order: { ...order, shop: order.shop } }] }]),
        count: jest.fn().mockResolvedValue(1),
        update: jest.fn().mockResolvedValue(conversation),
      },
      orderConversationOrder: { upsert: jest.fn().mockResolvedValue({}) },
      orderMessage: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(0),
      },
      notification: { count: jest.fn().mockResolvedValue(0), updateMany: jest.fn().mockResolvedValue({ count: 0 }), create: jest.fn().mockResolvedValue({}) },
      $transaction: jest.fn(async (callback: (tx: any) => Promise<unknown>) => callback({
        orderMessage: { create: jest.fn().mockResolvedValue({ id: 'message-1', createdAt: new Date(), body: 'Bonjour' }) },
        orderConversation: { update: jest.fn().mockResolvedValue(conversation) },
      })),
    };
    return { prisma, service: new ConversationsService(prisma as PrismaService) };
  }

  it('lists a single conversation with all orders for the same customer and driver', async () => {
    const { prisma, service } = setup();
    prisma.orderConversation.findMany.mockResolvedValue([{
      ...conversation,
      // Deliberately return links in the opposite order: the selection must use
      // Order.createdAt, not OrderConversationOrder.createdAt / relation order.
      orders: [
        { order: { id: 'order-2', status: OrderStatus.DELIVERING, createdAt: new Date('2026-12-22T10:00:00.000Z'), shop: { name: 'Boutique B' }, items: [] } },
        { order: { id: 'order-1', status: OrderStatus.DELIVERING, createdAt: new Date('2026-12-24T10:00:00.000Z'), shop: { name: 'Boutique A' }, items: [] } },
      ],
    }]);
    prisma.orderMessage.findFirst.mockResolvedValue({ body: 'Dernier message', createdAt: new Date(), orderId: 'order-2' });
    prisma.notification.count.mockImplementation(({ where }: any) =>
      Promise.resolve(where.link.endsWith('order:order-1') ? 1 : 2),
    );
    await expect(service.listOrderConversations(client, 1, 20)).resolves.toMatchObject({
      total: 1,
      items: [{
        id: conversation.id,
        orders: [{ id: 'order-1', unreadCount: 1 }, { id: 'order-2', unreadCount: 2 }],
        orderId: 'order-1',
        lastMessage: 'Dernier message',
        unreadCount: 3,
      }],
    });
  });

  it('allows the order owner to read the assigned-driver conversation', async () => {
    const { prisma, service } = setup();
    await expect(service.orderMessages(client, order.id, 1, 20)).resolves.toMatchObject({ conversation });
    expect(prisma.orderMessage.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { conversationId: conversation.id, orderId: order.id },
    }));
    expect(prisma.orderMessage.count).toHaveBeenCalledWith({
      where: { conversationId: conversation.id, orderId: order.id },
    });
    expect(prisma.notification.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: client.id, type: 'MESSAGE', link: `/messages?conversationId=order:${order.id}`, readAt: null },
    }));
    expect(prisma.orderConversation.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { customerId_driverId: { customerId: 'client-1', driverId: 'driver-current' } },
      create: { customerId: 'client-1', driverId: 'driver-current' },
    }));
  });

  it('allows only the currently assigned driver', async () => {
    const { service } = setup();
    await expect(service.orderMessages(currentDriver, order.id, 1, 20)).resolves.toMatchObject({ conversation });
    const previousDriver = { id: 'driver-previous', role: Role.DRIVER } as RequestUser;
    await expect(service.orderMessages(previousDriver, order.id, 1, 20)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('denies a different customer and roles outside client/driver', async () => {
    const { prisma, service } = setup();
    const otherClient = { id: 'client-other', role: Role.CLIENT } as RequestUser;
    await expect(service.orderMessages(otherClient, order.id, 1, 20)).rejects.toBeInstanceOf(NotFoundException);
    const admin = { id: 'admin-1', role: Role.ADMIN } as RequestUser;
    await expect(service.orderMessages(admin, order.id, 1, 20)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.orderConversation.upsert).not.toHaveBeenCalled();
  });

  it('allows the order owner to send a message while delivery is active', async () => {
    const { prisma, service } = setup();
    const createdAt = new Date('2026-12-23T10:00:00.000Z');
    const create = jest.fn().mockResolvedValue({
      id: 'message-1', senderId: client.id, body: 'Je suis disponible.', createdAt,
      sender: { name: 'Client', role: Role.CLIENT },
    });
    const update = jest.fn().mockResolvedValue(conversation);
    prisma.$transaction = jest.fn(async (callback: (tx: any) => Promise<unknown>) => callback({
      orderMessage: { create }, orderConversation: { update },
    }));

    await expect(service.sendOrderMessage(client, order.id, 'Je suis disponible.')).resolves.toMatchObject({
      id: 'message-1', senderId: client.id, body: 'Je suis disponible.',
    });
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      data: { conversationId: conversation.id, orderId: order.id, senderId: client.id, body: 'Je suis disponible.' },
    }));
    expect(update).toHaveBeenCalledWith({
      where: { id: conversation.id }, data: { updatedAt: createdAt },
    });
  });

  it('rejects sending after delivery is completed', async () => {
    const deliveredOrder = { ...order, status: OrderStatus.DELIVERED };
    const { prisma, service } = setup(deliveredOrder);
    await expect(service.sendOrderMessage(client, order.id, 'Encore un message')).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('keeps the conversation linked to the new driver after reassignment', async () => {
    const reassigned = { ...order, driverId: 'driver-new' };
    const { prisma, service } = setup(reassigned);
    const newDriver = { id: 'driver-new', role: Role.DRIVER } as RequestUser;
    await expect(service.orderMessages(newDriver, order.id, 1, 20)).resolves.toMatchObject({ conversation: { ...conversation, driverId: 'driver-new' } });
    expect(prisma.orderConversation.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { customerId_driverId: { customerId: 'client-1', driverId: 'driver-new' } },
      update: {},
    }));
    const oldDriver = { id: 'driver-current', role: Role.DRIVER } as RequestUser;
    await expect(service.orderMessages(oldDriver, order.id, 1, 20)).rejects.toBeInstanceOf(NotFoundException);
  });
});
