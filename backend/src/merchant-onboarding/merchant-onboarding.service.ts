import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateShopDto } from '../shops/dto/create-shop.dto';
import { SubscriptionStatus } from '@prisma/client';

@Injectable()
export class MerchantOnboardingService {
  constructor(private readonly prisma: PrismaService) {}

  async onboard(userId: string, dto: CreateShopDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true },
    });

    if (!user) {
      throw new NotFoundException('Utilisateur introuvable.');
    }

    if (user.role !== 'MERCHANT') {
      throw new ConflictException('Rôle marchand requis pour l’onboarding.');
    }

    const existingShop = await this.prisma.shop.findFirst({
      where: { userId },
    });

    if (existingShop) {
      throw new ConflictException('Cette boutique existe déjà pour cet utilisateur.');
    }

    const slug = (dto.slug ?? '').trim() || this.generateSlug(dto.name);
    const slugTaken = await this.prisma.shop.findUnique({ where: { slug } });

    if (slugTaken) {
      throw new ConflictException('Ce slug est déjà utilisé.');
    }

    const shop = await this.prisma.shop.create({
      data: {
        userId,
        name: dto.name,
        slug,
        description: dto.description ?? null,
        logoUrl: dto.logoUrl ?? null,
        region: dto.region,
        neighborhood: dto.neighborhood,
        shopPhone: dto.shopPhone,
        sellerType: dto.sellerType ?? 'RETAIL_SHOP',
        isPublished: false,
      },
    });

    const trialEndsAt = new Date();
    trialEndsAt.setDate(trialEndsAt.getDate() + 30);

    const subscription = await this.prisma.merchantSubscription.create({
      data: {
        shopId: shop.id,
        plan: 'STANDARD',
        status: SubscriptionStatus.TRIAL,
        startedAt: new Date(),
        endsAt: trialEndsAt,
        maxProducts: 50,
        maxAgents: 1,
      },
    });

    return {
      shop,
      subscription,
      message: 'Boutique créée avec un essai gratuit de 30 jours.',
    };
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
