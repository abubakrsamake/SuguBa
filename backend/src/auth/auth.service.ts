import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role, SubscriptionStatus, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { getEffectiveShopPermissions, ROLE_PERMISSIONS } from '../lib/permissions';
import { LoginInput } from '../common/validation/schemas';

@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async login(loginInput: LoginInput) {
    const user = await this.prisma.user.findFirst({
      where: {
        AND: [
          ...(loginInput.id ? [{ id: loginInput.id }] : []),
          ...(loginInput.username ? [{ username: loginInput.username }] : []),
          ...(loginInput.phone ? [{ phone: loginInput.phone }] : []),
        ],
      },
    });

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Identifiants invalides.');
    }

    const passwordMatches = await bcrypt.compare(loginInput.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedException('Identifiants invalides.');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Ce compte n’est pas actif.');
    }

    const permissions = this.getPermissionsForRole(user.role);
    const payload = {
      sub: user.id,
      phone: user.phone,
      username: user.username ?? user.name,
      role: user.role,
      status: user.status,
      permissions,
    };

    return {
      access_token: this.jwtService.sign(payload),
      user: {
        id: user.id,
        phone: user.phone,
        username: user.username ?? user.name,
        name: user.name,
        role: user.role,
        status: user.status,
        permissions,
      },
    };
  }

  private getPermissionsForRole(role: string): string[] {
    const roleKey = role as Role;
    return [...(ROLE_PERMISSIONS[roleKey] ?? [])];
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        phone: true,
        name: true,
        photoUrl: true,
        role: true,
        status: true,
      },
    });
    if (!user) {
      throw new NotFoundException('Utilisateur introuvable.');
    }

    const shops = await this.prisma.shop.findMany({
      where: {
        OR: [
          { userId },
          { members: { some: { userId, isActive: true } } },
        ],
      },
      select: {
        id: true,
        userId: true,
        name: true,
        slug: true,
        neighborhood: true,
        isPublished: true,
        isVerified: true,
        createdAt: true,
        subscription: {
          select: {
            plan: true,
            status: true,
            endsAt: true,
            maxProducts: true,
            maxAgents: true,
          },
        },
        members: {
          where: { userId, isActive: true },
          select: { role: true, customPermissions: true },
          take: 1,
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const globalPermissions = this.getPermissionsForRole(user.role);
    const accessibleShops = shops
      .map((shop) => {
        const isOwner = shop.userId === userId;
        const member = shop.members[0];
        if (!isOwner && !member) return null;

        const permissions = isOwner
          ? globalPermissions
          : getEffectiveShopPermissions(member.role, member.customPermissions);
        const subscriptionIsActive = Boolean(
          shop.subscription &&
          (shop.subscription.status === SubscriptionStatus.TRIAL ||
            shop.subscription.status === SubscriptionStatus.ACTIVE) &&
          (!shop.subscription.endsAt || shop.subscription.endsAt > new Date()),
        );

        return {
          shopId: shop.id,
          shopName: shop.name,
          shopSlug: shop.slug,
          neighborhood: shop.neighborhood,
          isPublished: shop.isPublished,
          isVerified: shop.isVerified,
          accessRole: isOwner ? 'OWNER' as const : member.role,
          isOwner,
          subscription: shop.subscription
            ? {
                plan: shop.subscription.plan,
                status: shop.subscription.status,
                endsAt: shop.subscription.endsAt,
                isActive: subscriptionIsActive,
                maxProducts: shop.subscription.maxProducts,
                maxAgents: shop.subscription.maxAgents,
              }
            : null,
          permissions,
        };
      })
      .filter((shop): shop is NonNullable<typeof shop> => Boolean(shop))
      .sort((a, b) => Number(b.isOwner) - Number(a.isOwner));

    return {
      user: {
        ...user,
        permissions: globalPermissions,
      },
      permissions: globalPermissions,
      activeShopId: accessibleShops[0]?.shopId ?? null,
      accessibleShops,
    };
  }
}

