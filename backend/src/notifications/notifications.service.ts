import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RequestUser } from '../common/types/request-user.type';
import { getEffectiveShopPermissions } from '../lib/permissions';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async registerDevice(user: RequestUser, input: { token: string; platform: string; deviceId?: string }) {
    const token = input.token.trim();
    const existing = await this.prisma.pushDevice.findUnique({ where: { token }, select: { id: true, userId: true } });
    if (existing && existing.userId !== user.id) {
      await this.prisma.pushDevice.update({ where: { token }, data: { userId: user.id, platform: input.platform, deviceId: input.deviceId ?? null, lastSeenAt: new Date(), revokedAt: null } });
    } else {
      await this.prisma.pushDevice.upsert({
        where: { token },
        create: { userId: user.id, token, platform: input.platform, deviceId: input.deviceId },
        update: { platform: input.platform, deviceId: input.deviceId ?? null, lastSeenAt: new Date(), revokedAt: null },
      });
    }
    return { success: true };
  }

  async revokeDevice(user: RequestUser, token: string) {
    await this.prisma.pushDevice.updateMany({ where: { userId: user.id, token, revokedAt: null }, data: { revokedAt: new Date() } });
    return { success: true };
  }

  async list(user: RequestUser) {
    const [items, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      this.prisma.notification.count({ where: { userId: user.id, readAt: null } }),
    ]);
    return { items, unreadCount };
  }

  async markRead(user: RequestUser, id: string) {
    const result = await this.prisma.notification.updateMany({
      where: { id, userId: user.id, readAt: null },
      data: { readAt: new Date() },
    });
    if (!result.count) {
      const exists = await this.prisma.notification.findFirst({ where: { id, userId: user.id }, select: { id: true } });
      if (!exists) throw new NotFoundException('Notification introuvable.');
    }
    return { success: true };
  }

  async markAllRead(user: RequestUser) {
    const result = await this.prisma.notification.updateMany({
      where: { userId: user.id, readAt: null },
      data: { readAt: new Date() },
    });
    return { success: true, updated: result.count };
  }
}

export async function notifyAdmins(
  prisma: PrismaService,
  notification: { type: string; title: string; message: string; link?: string },
) {
  const admins = await prisma.user.findMany({
    where: { role: 'ADMIN', status: 'ACTIVE' },
    select: { id: true },
  });
  if (!admins.length) return;
  await prisma.notification.createMany({
    data: admins.map(({ id }) => ({ userId: id, ...notification })),
  });
}


export async function notifyShopMembers(prisma: PrismaService, shopId: string, requiredPermission: string, notification: { type: string; title: string; message: string; link?: string }) {
  const shop = await prisma.shop.findUnique({ where: { id: shopId }, select: {
    userId: true, user: { select: { role: true, status: true } },
    members: { where: { isActive: true, user: { status: 'ACTIVE' } }, select: { userId: true, role: true, customPermissions: true } },
  } });
  if (!shop) return;
  const recipients = new Set<string>();
  if (shop.user?.role === 'MERCHANT' && shop.user.status === 'ACTIVE') recipients.add(shop.userId);
  for (const member of shop.members ?? []) {
    if (getEffectiveShopPermissions(member.role, member.customPermissions).includes(requiredPermission)) {
      recipients.add(member.userId);
    }
  }
  if (recipients.size) await prisma.notification.createMany({ data: [...recipients].map((userId) => ({ userId, ...notification })) });
}
