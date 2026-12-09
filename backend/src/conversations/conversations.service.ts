import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { publicShopWhere } from '../common/shop-availability';
import { RequestUser } from '../common/types/request-user.type';
import { PERMISSIONS, assertShopPermission, getUserPermissions, hasPermission } from '../lib/permissions';
import { PrismaService } from '../prisma/prisma.service';

const conversationSelect = {
  id: true,
  shopId: true,
  customerId: true,
  lastMessageAt: true,
  shop: { select: { id: true, name: true } },
  customer: { select: { id: true, name: true } },
} as const;

@Injectable()
export class ConversationsService {
  constructor(private readonly prisma: PrismaService) {}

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
    return { items, total, page, limit };
  }

  async messages(user: RequestUser, id: string, page: number, limit: number) {
    const conversation = await this.authorize(user, id, PERMISSIONS.messages.view_message);
    const where = { conversationId: id };
    const [items, total] = await Promise.all([
      this.prisma.shopMessage.findMany({
        where,
        select: { id: true, senderId: true, body: true, createdAt: true, sender: { select: { name: true } } },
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
    return this.prisma.$transaction(async (tx) => {
      const message = await tx.shopMessage.create({
        data: { conversationId: id, senderId: user.id, body },
        select: { id: true, senderId: true, body: true, createdAt: true, sender: { select: { name: true } } },
      });
      await tx.shopConversation.update({ where: { id }, data: { lastMessageAt: message.createdAt } });
      return message;
    });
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
