import { CanActivate, ExecutionContext, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * @deprecated Kept temporarily to avoid breaking route decorators.
 * Subscription billing and product quotas are no longer access requirements.
 */
@Injectable()
export class RequireActiveSubscriptionGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const shopId = request.params?.shopId ?? request.body?.shopId ?? request.params?.id;
    if (!shopId) throw new ForbiddenException('Identifiant boutique requis.');

    const shop = await this.prisma.shop.findUnique({ where: { id: shopId } });
    if (!shop) throw new NotFoundException('Boutique introuvable.');
    request.shop = shop;
    return true;
  }
}
