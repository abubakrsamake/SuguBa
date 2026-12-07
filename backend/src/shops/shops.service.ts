import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { Prisma, Role, SellerType, SubscriptionStatus, UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateShopDto } from './dto/create-shop.dto';
import { UpdateShopDto } from './dto/update-shop.dto';
import { RequestUser } from '../common/types/request-user.type';
import { PERMISSIONS, assertShopPermission } from '../lib/permissions';
import { CreateShopMemberDto, UpdateShopMemberDto } from './dto/shop-member.dto';
import { isShopPublic, isSubscriptionActive, publicShopWhere } from '../common/shop-availability';

@Injectable()
export class ShopsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    query: {
      page?: number;
      limit?: number;
      q?: string;
      region?: string;
      neighborhood?: string;
      sellerType?: SellerType;
      isVerified?: boolean;
      onlyPublished?: boolean;
    },
    user?: { id?: string; role?: string },
  ) {
    const page = Number(query.page ?? 1);
    const limit = Number(query.limit ?? 20);
    const search = query.q?.trim();
    const isAdmin = user?.role === Role.ADMIN;

    const where: Prisma.ShopWhereInput = publicShopWhere();

    if (query.onlyPublished === false) {
      delete where.isPublished;
      delete where.isVerified;
      delete where.subscription;
      delete where.OR;
    }

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { region: { contains: search, mode: 'insensitive' } },
        { neighborhood: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (query.region) {
      where.region = { contains: query.region, mode: 'insensitive' };
    }

    if (query.neighborhood) {
      where.neighborhood = { contains: query.neighborhood, mode: 'insensitive' };
    }

    if (query.sellerType) {
      where.sellerType = query.sellerType;
    }

    if (typeof query.isVerified === 'boolean') {
      where.isVerified = query.isVerified;
    }

    if (!isAdmin && user?.id && query.onlyPublished === false) {
      where.AND = [
        {
          OR: [
            { userId: user.id },
            { members: { some: { userId: user.id, isActive: true } } },
          ],
        },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.shop.findMany({
        where,
        include: { subscription: true, products: { include: { variants: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.shop.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
    };
  }

  async findByUserId(userId: string) {
    const shop = await this.prisma.shop.findFirst({
      where: { userId },
      include: { subscription: true, products: { include: { variants: true } } },
    });

    if (!shop) {
      throw new NotFoundException('Aucune boutique trouvée pour cet utilisateur.');
    }

    return shop;
  }

  async findById(user: RequestUser, id: string) {
    const shop = await this.prisma.shop.findUnique({
      where: { id },
      include: { subscription: true, products: { include: { variants: true } } },
    });

    if (!shop) {
      throw new NotFoundException('Boutique introuvable.');
    }

    if (!isShopPublic(shop)) {
      await assertShopPermission(this.prisma, user, id, PERMISSIONS.shops.view_shop);
    }

    return shop;
  }

  async create(userId: string, dto: CreateShopDto) {
    const owner = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, status: true },
    });
    if (!owner || owner.role !== Role.MERCHANT || owner.status !== UserStatus.ACTIVE) {
      throw new BadRequestException('Le propriétaire doit être un marchand actif.');
    }

    const existing = await this.prisma.shop.findFirst({ where: { userId } });
    if (existing) {
      throw new ConflictException('Vous avez déjà une boutique.');
    }

    const slug = dto.slug?.trim() || this.generateSlug(dto.name);
    const slugTaken = await this.prisma.shop.findUnique({ where: { slug } });
    if (slugTaken) {
      throw new ConflictException('Ce slug est déjà utilisé.');
    }

    return this.prisma.$transaction(async (tx) => {
      const shop = await tx.shop.create({
        data: {
          userId,
          name: dto.name,
          slug,
          description: dto.description ?? null,
          logoUrl: dto.logoUrl ?? null,
          bannerUrl: dto.bannerUrl ?? null,
          sellerType: dto.sellerType ?? SellerType.RETAIL_SHOP,
          region: dto.region,
          commune: dto.commune ?? null,
          neighborhood: dto.neighborhood,
          addressLandmark: dto.addressLandmark ?? null,
          latitude: dto.latitude ?? null,
          longitude: dto.longitude ?? null,
          shopPhone: dto.shopPhone,
          whatsappPhone: dto.whatsappPhone ?? null,
          email: dto.email ?? null,
          isPublished: dto.isPublished ?? false,
          openingHours: dto.openingHours ?? null,
          returnPolicy: dto.returnPolicy ?? null,
          payoutProvider: dto.payoutProvider ?? null,
          payoutPhone: dto.payoutPhone ?? null,
        },
      });
      const endsAt = new Date();
      endsAt.setDate(endsAt.getDate() + 30);
      await tx.merchantSubscription.create({
        data: {
          shopId: shop.id,
          status: SubscriptionStatus.TRIAL,
          endsAt,
          maxProducts: 50,
          maxAgents: 1,
        },
      });
      return tx.shop.findUniqueOrThrow({
        where: { id: shop.id },
        include: { subscription: true },
      });
    });
  }

  async update(currentUser: RequestUser, shopId: string, dto: UpdateShopDto) {
    const shop = await this.prisma.shop.findUnique({ where: { id: shopId } });
    if (!shop) {
      throw new NotFoundException('Boutique introuvable.');
    }

    const isAdmin = currentUser.role === Role.ADMIN;
    await assertShopPermission(this.prisma, currentUser, shopId, PERMISSIONS.shops.change_shop);

    if (dto.isVerified !== undefined && !isAdmin) {
      throw new ForbiddenException('Seul un administrateur peut valider une boutique.');
    }

    if (dto.slug) {
      const slugExists = await this.prisma.shop.findUnique({ where: { slug: dto.slug } });
      if (slugExists && slugExists.id !== shop.id) {
        throw new ConflictException('Ce slug est déjà utilisé.');
      }
    }

    const data: Prisma.ShopUpdateInput = {
      name: dto.name,
      slug: dto.slug,
      description: dto.description,
      logoUrl: dto.logoUrl,
      bannerUrl: dto.bannerUrl,
      sellerType: dto.sellerType,
      region: dto.region,
      commune: dto.commune,
      neighborhood: dto.neighborhood,
      addressLandmark: dto.addressLandmark,
      latitude: dto.latitude,
      longitude: dto.longitude,
      shopPhone: dto.shopPhone,
      whatsappPhone: dto.whatsappPhone,
      email: dto.email,
      isVerified: dto.isVerified,
      isPublished: dto.isPublished,
      openingHours: dto.openingHours,
      returnPolicy: dto.returnPolicy,
      payoutProvider: dto.payoutProvider,
      payoutPhone: dto.payoutPhone,
    };

    return this.prisma.shop.update({
      where: { id: shopId },
      data,
      include: { subscription: true },
    });
  }

  async deactivate(shopId: string) {
    const shop = await this.prisma.shop.findUnique({ where: { id: shopId } });
    if (!shop) throw new NotFoundException('Boutique introuvable.');

    return this.prisma.shop.update({
      where: { id: shopId },
      data: { isPublished: false, isVerified: false },
      select: { id: true, isPublished: true, isVerified: true },
    });
  }

  async listMembers(currentUser: RequestUser, shopId: string) {
    await this.assertOwnerOrAdmin(currentUser, shopId);

    return this.prisma.shopMember.findMany({
      where: { shopId },
      select: {
        id: true,
        shopId: true,
        userId: true,
        role: true,
        customPermissions: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        user: {
          select: { id: true, name: true, phone: true, photoUrl: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async addMember(currentUser: RequestUser, shopId: string, dto: CreateShopMemberDto) {
    await this.assertOwnerOrAdmin(currentUser, shopId);

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "merchant_subscriptions" WHERE "shopId" = ${shopId} FOR UPDATE
      `;

      const subscription = this.assertActiveSubscription(
        await tx.merchantSubscription.findUnique({ where: { shopId } }),
      );

      let memberUser = dto.userId
        ? await tx.user.findUnique({ where: { id: dto.userId } })
        : await tx.user.findUnique({ where: { phone: dto.phone! } });

      if (dto.userId && memberUser && dto.phone && memberUser.phone !== dto.phone) {
        throw new BadRequestException('Le téléphone ne correspond pas à l’utilisateur sélectionné.');
      }

      if (!memberUser) {
        if (!dto.phone) {
          throw new NotFoundException('Utilisateur introuvable.');
        }
        memberUser = await tx.user.create({
          data: {
            phone: dto.phone,
            name: dto.name?.trim() || dto.phone,
            role: Role.CLIENT,
            status: UserStatus.PENDING,
            isMock: false,
          },
        });
      }

      const shop = await tx.shop.findUnique({
        where: { id: shopId },
        select: { userId: true },
      });
      if (shop?.userId === memberUser.id) {
        throw new BadRequestException('Le propriétaire ne peut pas être ajouté comme agent.');
      }

      const existingMember = await tx.shopMember.findUnique({
        where: { shopId_userId: { shopId, userId: memberUser.id } },
      });

      if (!existingMember || !existingMember.isActive) {
        const activeCount = await tx.shopMember.count({ where: { shopId, isActive: true } });
        if (activeCount >= subscription.maxAgents) {
          throw new ForbiddenException({
            code: 'AGENT_LIMIT_REACHED',
            message: `La limite de ${subscription.maxAgents} agent(s) est atteinte.`,
          });
        }
      }

      return tx.shopMember.upsert({
        where: { shopId_userId: { shopId, userId: memberUser.id } },
        create: {
          shopId,
          userId: memberUser.id,
          role: dto.role,
          customPermissions: dto.customPermissions,
          isActive: true,
          invitedById: currentUser.id,
        },
        update: {
          role: dto.role,
          customPermissions: dto.customPermissions,
          isActive: true,
          invitedById: currentUser.id,
        },
        include: {
          user: { select: { id: true, name: true, phone: true, photoUrl: true } },
        },
      });
    });
  }

  async updateMember(
    currentUser: RequestUser,
    shopId: string,
    memberId: string,
    dto: UpdateShopMemberDto,
  ) {
    await this.assertOwnerOrAdmin(currentUser, shopId);

    return this.prisma.$transaction(async (tx) => {
      const member = await tx.shopMember.findFirst({ where: { id: memberId, shopId } });
      if (!member) {
        throw new NotFoundException('Agent introuvable dans cette boutique.');
      }

      if (dto.isActive === true && !member.isActive) {
        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "merchant_subscriptions" WHERE "shopId" = ${shopId} FOR UPDATE
        `;
        const subscription = this.assertActiveSubscription(
          await tx.merchantSubscription.findUnique({ where: { shopId } }),
        );
        const activeCount = await tx.shopMember.count({ where: { shopId, isActive: true } });
        if (activeCount >= subscription.maxAgents) {
          throw new ForbiddenException({
            code: 'AGENT_LIMIT_REACHED',
            message: `La limite de ${subscription.maxAgents} agent(s) est atteinte.`,
          });
        }
      }

      return tx.shopMember.update({
        where: { id: member.id },
        data: dto,
        include: {
          user: { select: { id: true, name: true, phone: true, photoUrl: true } },
        },
      });
    });
  }

  async removeMember(currentUser: RequestUser, shopId: string, memberId: string) {
    await this.assertOwnerOrAdmin(currentUser, shopId);
    const member = await this.prisma.shopMember.findFirst({ where: { id: memberId, shopId } });
    if (!member) {
      throw new NotFoundException('Agent introuvable dans cette boutique.');
    }

    return this.prisma.shopMember.update({
      where: { id: member.id },
      data: { isActive: false },
    });
  }

  private async assertOwnerOrAdmin(currentUser: RequestUser, shopId: string): Promise<void> {
    const shop = await this.prisma.shop.findUnique({
      where: { id: shopId },
      select: { userId: true },
    });
    if (!shop) {
      throw new NotFoundException('Boutique introuvable.');
    }
    if (currentUser.role !== Role.ADMIN && shop.userId !== currentUser.id) {
      throw new ForbiddenException('Seul le propriétaire ou un administrateur peut gérer les agents.');
    }
  }

  private assertActiveSubscription<T extends { status: SubscriptionStatus; endsAt: Date | null }>(
    subscription: T | null,
  ): T {
    if (!subscription) {
      throw new ForbiddenException('SUBSCRIPTION_INACTIVE');
    }
    if (
      (subscription.status !== SubscriptionStatus.TRIAL && subscription.status !== SubscriptionStatus.ACTIVE) ||
      (subscription.endsAt && subscription.endsAt <= new Date())
    ) {
      throw new ForbiddenException('SUBSCRIPTION_INACTIVE');
    }
    return subscription;
  }

  private isActiveSubscription(subscription: { status: SubscriptionStatus; endsAt: Date | null } | null): boolean {
    return isSubscriptionActive(subscription);
  }

  private generateSlug(name: string): string {
    return name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'boutique';
  }
}
