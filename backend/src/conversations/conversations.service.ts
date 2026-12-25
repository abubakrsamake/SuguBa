import { ForbiddenException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Role } from '@prisma/client';
import { publicShopWhere } from '../common/shop-availability';
import { RequestUser } from '../common/types/request-user.type';
import { PERMISSIONS, assertShopPermission, getEffectiveShopPermissions, getUserPermissions, hasPermission } from '../lib/permissions';
import { ConversationsRealtimeService } from './conversations-realtime.service';
import { PrismaService } from '../prisma/prisma.service';
import { notifyShopMembers } from '../notifications/notifications.service';
import { FirebasePushService } from '../notifications/firebase-push.service';

const conversationSelect = {
  id: true,
  shopId: true,
  customerId: true,
  lastMessageAt: true,
  shop: { select: { id: true, userId: true, name: true, logoUrl: true, neighborhood: true, region: true, isVerified: true, user: { select: { phone: true } } } },
  customer: { select: { id: true, name: true } },
} as const;

@Injectable()
export class ConversationsService {
  private readonly logger = new Logger(ConversationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: ConversationsRealtimeService = new ConversationsRealtimeService(),
    @Optional() private readonly push?: FirebasePushService,
    @Optional() @InjectQueue('notifications') private readonly notificationsQueue?: Queue,
  ) {}

  private async notifyOfflineUsers(
    userIds: string[],
    notification: { title: string; body: string; link?: string },
    messageId: string,
  ) {
    const offlineUsers = [...new Set(userIds)].filter((id) => !this.realtime.isOnline(id));
    if (!offlineUsers.length) return;

    // Production uses BullMQ; the direct path remains available for isolated unit tests
    // and for modules instantiated without the queue provider.
    if (this.notificationsQueue) {
      try {
        await this.notificationsQueue.add(
          'send-push',
          { userIds: offlineUsers, notification },
          {
            jobId: `push-${messageId.replace(/[^A-Za-z0-9_-]/g, '_')}`,
            attempts: 5,
            backoff: { type: 'exponential', delay: 1000 },
            removeOnComplete: 1000,
            removeOnFail: 5000,
          },
        );
      } catch (error) {
        // The message and in-app notification are already persisted; Redis failure must not
        // turn a successful message send into an HTTP failure.
        this.logger.error('Impossible de mettre le push en file ; le message reste enregistré.', error instanceof Error ? error.stack : undefined);
      }
      return;
    }

    if (!this.push) return;
    try {
      await this.push.sendToUsers(offlineUsers, notification);
    } catch (error) {
      this.logger.error('Échec de livraison push ; le message reste enregistré.', error instanceof Error ? error.stack : undefined);
    }
  }

  async open(user: RequestUser, shopId: string) {
    if (user.role !== Role.CLIENT && user.role !== Role.MERCHANT) {
      throw new ForbiddenException('Seuls les clients et marchands peuvent contacter une boutique.');
    }
    if (!hasPermission(user, PERMISSIONS.messages.view_message)) throw new ForbiddenException('Permission manquante pour consulter les messages.');
    const shop = await this.prisma.shop.findFirst({
      where: { id: shopId, ...publicShopWhere() },
      select: { id: true },
    });
    if (!shop) throw new NotFoundException('Boutique publique introuvable.');
    return this.prisma.shopConversation.upsert({
      where: { customerId_shopId: { customerId: user.id, shopId } },
      create: { customerId: user.id, shopId },
      update: {},
      select: conversationSelect,
    });
  }

  async list(user: RequestUser, shopId: string | undefined, page: number, limit: number) {
    if (shopId) {
      await this.assertShopMessagePermission(user, shopId, PERMISSIONS.messages.view_message);
    } else if (!hasPermission(user, PERMISSIONS.messages.view_message)) {
      throw new ForbiddenException('Permission manquante pour consulter les messages.');
    }
    const where = shopId ? { shopId } : { customerId: user.id };
    const [items, total] = await Promise.all([
      this.prisma.shopConversation.findMany({
        where,
        select: conversationSelect,
        orderBy: [{ lastMessageAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.shopConversation.count({ where }),
    ]);
    const enriched = await Promise.all(items.map(async (item) => {
      const [last, unreadCount, linkedOrders] = await Promise.all([
        this.prisma.shopMessage.findFirst({ where: { conversationId: item.id }, orderBy: { createdAt: 'desc' }, select: { body: true, createdAt: true } }),
        this.prisma.notification.count({ where: { userId: user.id, type: 'MESSAGE', link: `/messages?conversationId=${item.id}`, readAt: null } }),
        this.prisma.order.findMany({
          where: { customerId: item.customerId, shopId: item.shopId },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: {
            id: true, reference: true, status: true, totalAmount: true, createdAt: true,
            items: { select: { quantity: true, totalPrice: true, product: { select: { name: true } } } },
          },
        }),
      ]);
      const orders = linkedOrders.map((order) => ({
        id: order.id,
        reference: order.reference,
        status: order.status,
        totalAmount: order.totalAmount,
        createdAt: order.createdAt,
        items: order.items.map((orderItem) => ({
          name: orderItem.product.name,
          quantity: orderItem.quantity,
          totalPrice: orderItem.totalPrice,
        })),
      }));
      const activeOrder = orders.find(({ status }) => !['DELIVERED', 'CANCELLED', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(status)) ?? orders[0] ?? null;
      return {
        ...item,
        order: activeOrder,
        orders,
        lastMessage: last?.body ?? '',
        updatedAt: last?.createdAt ?? item.lastMessageAt,
        unreadCount,
      };
    }));
    return { items: enriched, total, page, limit };
  }

  async messages(user: RequestUser, id: string, page: number, limit: number) {
    const conversation = await this.authorize(user, id, PERMISSIONS.messages.view_message);
    await this.prisma.notification.updateMany({ where: { userId: user.id, type: 'MESSAGE', link: `/messages?conversationId=${id}`, readAt: null }, data: { readAt: new Date() } });
    const readAt = new Date();
    const readRecipients = await this.getRealtimeReadRecipients(user, 'SHOP', id);
    this.realtime.publishToUsers(readRecipients, 'conversation:read', { kind: 'SHOP', conversationId: id, readerId: user.id, readAt });
    const where = { conversationId: id };
    const [items, total] = await Promise.all([
      this.prisma.shopMessage.findMany({
        where,
        select: { id: true, senderId: true, body: true, createdAt: true, sender: { select: { name: true } }, attachments: { select: { id: true, originalName: true, mimeType: true, size: true, createdAt: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.shopMessage.count({ where }),
    ]);
    return { conversation, items: items.reverse(), total, page, limit };
  }

  async send(user: RequestUser, id: string, body: string) {
    await this.authorize(user, id, PERMISSIONS.messages.reply_message);
    const message = await this.prisma.$transaction(async (tx) => {
      const created = await tx.shopMessage.create({
        data: { conversationId: id, senderId: user.id, body },
        select: { id: true, senderId: true, body: true, createdAt: true, sender: { select: { name: true } } },
      });
      await tx.shopConversation.update({ where: { id }, data: { lastMessageAt: created.createdAt } });
      return created;
    });
    const conversation = await this.prisma.shopConversation.findUnique({ where: { id }, select: { customerId: true, shopId: true } });
    if (conversation) {
      const link = `/messages?conversationId=${id}`;
      let recipients: string[] = [];
      if (user.id === conversation.customerId) {
        await notifyShopMembers(this.prisma, conversation.shopId, PERMISSIONS.messages.view_message, { type: 'MESSAGE', title: 'Nouveau message', message: 'Vous avez reçu un nouveau message dans votre boutique.', link });
        const shop = await this.prisma.shop.findUnique({
          where: { id: conversation.shopId },
          select: {
            userId: true,
            user: { select: { role: true, status: true } },
            members: { where: { isActive: true, user: { status: 'ACTIVE' } }, select: { userId: true, role: true, customPermissions: true } },
          },
        });
        if (shop?.user?.role === 'MERCHANT' && shop.user.status === 'ACTIVE') recipients.push(shop.userId);
        for (const member of shop?.members ?? []) {
          if (getEffectiveShopPermissions(member.role, member.customPermissions).includes(PERMISSIONS.messages.view_message)) recipients.push(member.userId);
        }
      } else {
        await this.prisma.notification.create({ data: { userId: conversation.customerId, type: 'MESSAGE', title: 'Nouveau message', message: 'Votre boutique vous a envoyé un message.', link } });
        recipients = [conversation.customerId];
      }
      this.realtime.publishToUsers(recipients, 'message:new', { kind: 'SHOP', conversationId: id, message });
      await this.notifyOfflineUsers(recipients, { title: 'Nouveau message', body: 'Vous avez reçu un nouveau message.', link }, message.id);
    }
    return message;
  }


  async listOrderConversations(user: RequestUser, page: number, limit: number) {
    if (user.role !== Role.CLIENT && user.role !== Role.DRIVER) throw new ForbiddenException('Messagerie réservée au client et au livreur.');
    const where = user.role === Role.CLIENT
      ? { customerId: user.id, orders: { some: {} } }
      : { driverId: user.id, orders: { some: {} } };
    const [items, total] = await Promise.all([
      this.prisma.orderConversation.findMany({
        where, orderBy: { updatedAt: 'desc' }, skip: (page - 1) * limit, take: limit,
        select: {
          id: true, customerId: true, driverId: true, updatedAt: true,
          orders: { select: { order: { select: {
            id: true, reference: true, status: true, createdAt: true, totalAmount: true,
            shop: { select: { name: true } },
            items: { select: { quantity: true, totalPrice: true, product: { select: { name: true } } } },
          } } } },
          customer: { select: { name: true } },
          driver: { select: { id: true, name: true, phone: true, photoUrl: true } },
        },
      }),
      this.prisma.orderConversation.count({ where }),
    ]);
    const enriched = await Promise.all(items.map(async (item) => {
      const [last, orderUnreadCounts] = await Promise.all([
        this.prisma.orderMessage.findFirst({ where: { conversationId: item.id }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: { body: true, createdAt: true, orderId: true } }),
        Promise.all(item.orders.map(({ order }) =>
          this.prisma.notification.count({
            where: {
              userId: user.id,
              type: 'MESSAGE',
              link: `/messages?conversationId=order:${order.id}`,
              readAt: null,
            },
          }),
        )),
      ]);
      const orders = item.orders.map(({ order }, index) => ({
        ...order,
        unreadCount: orderUnreadCounts[index] ?? 0,
        items: order.items.map((orderItem) => ({
          name: orderItem.product.name,
          quantity: orderItem.quantity,
          totalPrice: orderItem.totalPrice,
        })),
      }));
      const unreadCount = orderUnreadCounts.reduce((total, count) => total + count, 0);
      // Sort by the real order creation date, not OrderConversationOrder.createdAt
      // (which only records when the order was linked to this conversation).
      orders.sort((a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() ||
        b.id.localeCompare(a.id),
      );
      const latestOrder = orders[0];
      const activeOrder = orders.find(({ status }) => !['DELIVERED', 'CANCELLED', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(status)) ?? latestOrder;
      return {
        ...item,
        orderId: activeOrder?.id ?? latestOrder?.id ?? null,
        order: activeOrder ?? null,
        orders,
        lastMessage: last?.body ?? '',
        updatedAt: last?.createdAt ?? item.updatedAt,
        unreadCount,
      };
    }));
    return { items: enriched, total, page, limit };
  }

  async orderMessages(user: RequestUser, orderId: string, page: number, limit: number) {
    const conversation = await this.getAuthorizedOrderConversation(user, orderId);
    const orderLink = `/messages?conversationId=order:${orderId}`;
    await this.prisma.notification.updateMany({ where: { userId: user.id, type: 'MESSAGE', link: orderLink, readAt: null }, data: { readAt: new Date() } });
    const readAt = new Date();
    const readRecipientId = user.id === conversation.customerId ? conversation.driverId : conversation.customerId;
    this.realtime.publishToUsers([readRecipientId], 'conversation:read', { kind: 'ORDER', conversationId: conversation.id, orderId, readerId: user.id, readAt });
    // A customer/driver pair can share one conversation across several orders.
    // Keep the transcript scoped to the exact order selected by the participant.
    const where = { conversationId: conversation.id, orderId };
    const [items, total] = await Promise.all([
      this.prisma.orderMessage.findMany({
        where,
        select: { id: true, senderId: true, body: true, orderId: true, createdAt: true, sender: { select: { name: true, role: true } }, attachments: { select: { id: true, originalName: true, mimeType: true, size: true, createdAt: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * limit, take: limit,
      }),
      this.prisma.orderMessage.count({ where }),
    ]);
    return { conversation, items: items.reverse(), total, page, limit };
  }

  async sendOrderMessage(user: RequestUser, orderId: string, body: string) {
    const conversation = await this.getAuthorizedOrderConversation(user, orderId);
    if (['DELIVERED', 'CANCELLED', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(conversation.order.status)) {
      throw new ForbiddenException('Cette discussion est en lecture seule car la livraison est terminée.');
    }
    const message = await this.prisma.$transaction(async tx => {
      const created = await tx.orderMessage.create({
        data: { conversationId: conversation.id, orderId, senderId: user.id, body },
        select: { id: true, senderId: true, body: true, orderId: true, createdAt: true, sender: { select: { name: true, role: true } } },
      });
      await tx.orderConversation.update({ where: { id: conversation.id }, data: { updatedAt: created.createdAt } });
      return created;
    });
    const recipientId = user.id === conversation.customerId ? conversation.driverId : conversation.customerId;
    const link = `/messages?conversationId=order:${orderId}`;
    await this.prisma.notification.create({ data: { userId: recipientId, type: 'MESSAGE', title: 'Nouveau message de livraison', message: 'Vous avez reçu un nouveau message concernant une livraison.', link } });
    this.realtime.publishToUsers([recipientId], 'message:new', { kind: 'ORDER', conversationId: conversation.id, orderId, message });
    await this.notifyOfflineUsers([recipientId], { title: 'Nouveau message de livraison', body: 'Vous avez reçu un nouveau message concernant une livraison.', link }, message.id);
    return message;
  }


  private async getRealtimeReadRecipients(user: RequestUser, kind: 'SHOP' | 'ORDER', referenceId: string): Promise<string[]> {
    if (kind === 'ORDER') {
      const conversation = await this.getAuthorizedOrderConversation(user, referenceId);
      return [user.id === conversation.customerId ? conversation.driverId : conversation.customerId];
    }
    const conversation = await this.authorize(user, referenceId, PERMISSIONS.messages.view_message);
    if (user.id !== conversation.customerId) return [conversation.customerId];
    const shop = await this.prisma.shop.findUnique({
      where: { id: conversation.shopId },
      select: {
        userId: true,
        user: { select: { role: true, status: true } },
        members: { where: { isActive: true, user: { status: 'ACTIVE' } }, select: { userId: true, role: true, customPermissions: true } },
      },
    });
    const recipients: string[] = [];
    if (shop?.user?.role === 'MERCHANT' && shop.user.status === 'ACTIVE') recipients.push(shop.userId);
    for (const member of shop?.members ?? []) {
      if (getEffectiveShopPermissions(member.role, member.customPermissions).includes(PERMISSIONS.messages.view_message)) recipients.push(member.userId);
    }
    return [...new Set(recipients)].filter((id) => id !== user.id);
  }

  async getRealtimePresenceRecipients(user: RequestUser): Promise<string[]> {
    const peers = new Set<string>();
    if (user.role === Role.CLIENT) {
      const shopConversations = await this.prisma.shopConversation.findMany({
        where: { customerId: user.id }, select: { shopId: true },
      });
      const shopIds = [...new Set(shopConversations.map((item) => item.shopId))];
      if (shopIds.length) {
        const shops = await this.prisma.shop.findMany({
          where: { id: { in: shopIds } },
          select: { userId: true, user: { select: { role: true, status: true } },
            members: { where: { isActive: true, user: { status: 'ACTIVE' } }, select: { userId: true, role: true, customPermissions: true } } },
        });
        for (const shop of shops) {
          if (shop.user?.role === 'MERCHANT' && shop.user.status === 'ACTIVE') peers.add(shop.userId);
          for (const member of shop.members) {
            if (getEffectiveShopPermissions(member.role, member.customPermissions).includes(PERMISSIONS.messages.view_message)) peers.add(member.userId);
          }
        }
      }
      const orderConversations = await this.prisma.orderConversation.findMany({
        where: { customerId: user.id, orders: { some: {} } }, select: { driverId: true },
      });
      for (const item of orderConversations) peers.add(item.driverId);
    } else if (user.role === Role.DRIVER) {
      const orderConversations = await this.prisma.orderConversation.findMany({
        where: { driverId: user.id, orders: { some: {} } }, select: { customerId: true },
      });
      for (const item of orderConversations) peers.add(item.customerId);
    } else {
      const memberships = await this.prisma.shop.findMany({
        where: { OR: [{ userId: user.id }, { members: { some: { userId: user.id, isActive: true } } }] },
        select: { id: true },
      });
      const shopIds = memberships.map((item) => item.id);
      if (shopIds.length) {
        const conversations = await this.prisma.shopConversation.findMany({
          where: { shopId: { in: shopIds } }, select: { customerId: true },
        });
        for (const item of conversations) peers.add(item.customerId);
      }
    }
    peers.delete(user.id);
    return [...peers];
  }

  async getRealtimeRecipients(user: RequestUser, kind: 'SHOP' | 'ORDER', referenceId: string): Promise<string[]> {
    if (kind === 'ORDER') {
      const conversation = await this.getAuthorizedOrderConversation(user, referenceId);
      if (['DELIVERED', 'CANCELLED', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(conversation.order.status)) return [];
      return [user.id === conversation.customerId ? conversation.driverId : conversation.customerId];
    }

    const conversation = await this.authorize(user, referenceId, PERMISSIONS.messages.reply_message);
    if (user.id === conversation.customerId) {
      const shop = await this.prisma.shop.findUnique({
        where: { id: conversation.shopId },
        select: {
          userId: true,
          user: { select: { role: true, status: true } },
          members: { where: { isActive: true, user: { status: 'ACTIVE' } }, select: { userId: true, role: true, customPermissions: true } },
        },
      });
      const recipients: string[] = [];
      if (shop?.user?.role === 'MERCHANT' && shop.user.status === 'ACTIVE') recipients.push(shop.userId);
      for (const member of shop?.members ?? []) {
        if (getEffectiveShopPermissions(member.role, member.customPermissions).includes(PERMISSIONS.messages.view_message)) recipients.push(member.userId);
      }
      return [...new Set(recipients)].filter((id) => id !== user.id);
    }
    return [conversation.customerId];
  }

  async attachShopMessage(user: RequestUser, conversationId: string, messageId: string, file: { originalName: string; storageKey: string; mimeType: string; size: number }) {
    await this.authorize(user, conversationId, PERMISSIONS.messages.reply_message);
    const message = await this.prisma.shopMessage.findFirst({ where: { id: messageId, conversationId }, select: { id: true, senderId: true } });
    if (!message || message.senderId !== user.id) throw new NotFoundException('Message introuvable.');
    return this.prisma.messageAttachment.create({
      data: { shopMessageId: messageId, ...file },
      select: { id: true, originalName: true, mimeType: true, size: true, createdAt: true },
    });
  }

  async attachOrderMessage(user: RequestUser, orderId: string, messageId: string, file: { originalName: string; storageKey: string; mimeType: string; size: number }) {
    const conversation = await this.getAuthorizedOrderConversation(user, orderId);
    if (['DELIVERED', 'CANCELLED', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(conversation.order.status)) {
      throw new ForbiddenException('Cette discussion est en lecture seule.');
    }
    const message = await this.prisma.orderMessage.findFirst({ where: { id: messageId, conversationId: conversation.id }, select: { id: true, senderId: true } });
    if (!message || message.senderId !== user.id) throw new NotFoundException('Message introuvable.');
    return this.prisma.messageAttachment.create({
      data: { orderMessageId: messageId, ...file },
      select: { id: true, originalName: true, mimeType: true, size: true, createdAt: true },
    });
  }

  async getAttachmentFile(user: RequestUser, attachmentId: string) {
    const attachment = await this.prisma.messageAttachment.findUnique({
      where: { id: attachmentId },
      include: {
        shopMessage: { select: { conversationId: true } },
        orderMessage: { select: { conversationId: true, orderId: true } },
      },
    });
    if (!attachment) throw new NotFoundException('Pièce jointe introuvable.');
    if (attachment.shopMessage) {
      await this.authorize(user, attachment.shopMessage.conversationId, PERMISSIONS.messages.view_message);
    } else if (attachment.orderMessage?.orderId) {
      const currentConversation = await this.getAuthorizedOrderConversation(user, attachment.orderMessage.orderId);
      if (currentConversation.id !== attachment.orderMessage.conversationId) {
        throw new NotFoundException('Pièce jointe introuvable.');
      }
    } else {
      throw new NotFoundException('Pièce jointe introuvable.');
    }
    return { storageKey: attachment.storageKey, originalName: attachment.originalName, mimeType: attachment.mimeType };
  }

  private async getAuthorizedOrderConversation(user: RequestUser, orderId: string) {
    if (user.role !== Role.CLIENT && user.role !== Role.DRIVER) throw new ForbiddenException('Accès réservé au client et au livreur.');
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { id: true, customerId: true, driverId: true, status: true, shop: { select: { name: true } } },
    });
    if (!order) throw new NotFoundException('Commande introuvable.');
    const allowed = user.role === Role.CLIENT ? order.customerId === user.id : order.driverId === user.id;
    if (!allowed || !order.driverId) throw new NotFoundException('Discussion de livraison introuvable.');
    const conversation = await this.prisma.orderConversation.upsert({
      where: { customerId_driverId: { customerId: order.customerId, driverId: order.driverId } },
      create: { customerId: order.customerId, driverId: order.driverId },
      update: {},
    });
    // Attach every order currently assigned to this same customer/driver pair.
    // Upsert (rather than createMany) also moves orders away from a previous driver's thread after reassignment.
    const assignedOrders = await this.prisma.order.findMany({
      where: { customerId: order.customerId, driverId: order.driverId },
      select: { id: true },
    });
    await Promise.all(assignedOrders.map((assignedOrder) => this.prisma.orderConversationOrder.upsert({
      where: { orderId: assignedOrder.id },
      create: { orderId: assignedOrder.id, conversationId: conversation.id },
      update: { conversationId: conversation.id },
    })));
    return this.prisma.orderConversation.findUniqueOrThrow({
      where: { id: conversation.id },
      include: {
        orders: { orderBy: { createdAt: 'desc' }, include: { order: { select: { id: true, status: true, shop: { select: { name: true } } } } } },
        customer: { select: { name: true } },
        driver: { select: { name: true } },
      },
    }).then((result) => ({ ...result, order }));
  }

  private async authorize(user: RequestUser, id: string, permission: string) {
    const conversation = await this.prisma.shopConversation.findUnique({
      where: { id },
      select: conversationSelect,
    });
    if (!conversation) throw new NotFoundException('Discussion introuvable.');
    if (conversation.customerId !== user.id || !hasPermission(user, permission)) {
      await this.assertShopMessagePermission(user, conversation.shopId, permission);
    }
    return conversation;
  }

  private async assertShopMessagePermission(user: RequestUser, shopId: string, permission: string) {
    // Message access is restricted to shop owners and authorized members, even for admins.
    await assertShopPermission(this.prisma, { id: user.id, role: Role.CLIENT, permissions: getUserPermissions(user) }, shopId, permission);
  }
}
