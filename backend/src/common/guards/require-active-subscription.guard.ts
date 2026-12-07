import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { SubscriptionStatus } from '@prisma/client';

@Injectable()
export class RequireActiveSubscriptionGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const shopId = request.params?.shopId ?? request.body?.shopId ?? request.params?.id;

    if (!shopId) {
      throw new ForbiddenException('Identifiant boutique requis pour vérifier l’abonnement.');
    }

    const shop = await this.prisma.shop.findUnique({
      where: { id: shopId },
      include: { subscription: true, products: true },
    });

    if (!shop) {
      throw new NotFoundException('Boutique introuvable.');
    }

    this.assertValid(shop);

    const productCount = shop.products.length;
    const maxProducts = shop.subscription?.maxProducts ?? 0;
    if (productCount >= maxProducts) {
      throw new ForbiddenException('Quota maximum d’articles atteint pour ce plan.');
    }

    request.shop = shop;
    return true;
  }

  private assertValid(shop: { subscription: { status: SubscriptionStatus; endsAt: Date | null } | null }) {
    const subscription = shop.subscription;

    if (!subscription) {
      throw new ForbiddenException('Cette boutique n’a pas d’abonnement actif.');
    }

    const isActive =
      subscription.status === SubscriptionStatus.TRIAL || subscription.status === SubscriptionStatus.ACTIVE;

    if (!isActive) {
      throw new ForbiddenException('L’abonnement de cette boutique n’est pas actif.');
    }

    if (subscription.endsAt && new Date(subscription.endsAt) <= new Date()) {
      throw new ForbiddenException('L’abonnement de cette boutique est expiré.');
    }
  }
}
