import { Body, Controller, ForbiddenException, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Min, MinLength } from 'class-validator';
import { MerchantPayoutMode, PaymentProvider, Role } from '@prisma/client';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequestUser } from '../common/types/request-user.type';
import { PrismaService } from '../prisma/prisma.service';
import { assertShopPermission, hasPermission, PERMISSIONS } from '../lib/permissions';
import { WalletsService } from './wallets.service';

class CreatePayoutDto {
  @IsInt() @Min(1) amount!: number;
  @IsEnum(MerchantPayoutMode) mode!: MerchantPayoutMode;
  @IsString() destinationPhone!: string;
  @IsOptional() @IsEnum(PaymentProvider) provider?: PaymentProvider;
  @IsString() @MinLength(12) idempotencyKey!: string;
}

class ReviewPayoutDto {\n  @IsString() @MinLength(5) reason!: string;\n}\n\nclass ResolvePayoutDto {
  @IsBoolean() succeeded!: boolean;
  @IsString() @MinLength(5) reason!: string;
}

@Controller()
@UseGuards(JwtAuthGuard)
export class WalletsController {
  constructor(private readonly wallets: WalletsService, private readonly prisma: PrismaService) {}

  @Post('merchant/:shopId/payouts')
  async createPayout(
    @CurrentUser() user: RequestUser,
    @Param('shopId') shopId: string,
    @Body() dto: CreatePayoutDto,
  ) {
    await assertShopPermission(this.prisma, user, shopId, PERMISSIONS.wallets.request_payout);
    const shop = await this.prisma.shop.findUnique({
      where: { id: shopId },
      select: { payoutPhone: true },
    });
    if (!shop) throw new ForbiddenException('Boutique introuvable.');
    if (!shop.payoutPhone || dto.destinationPhone !== shop.payoutPhone) {
      throw new ForbiddenException('Le numéro de reversement doit correspondre au numéro Mobile Money enregistré pour la boutique.');
    }
    return this.wallets.requestPayout({ ...dto, shopId, requestedById: user.id });
  }

  @Get('merchant/:shopId/payouts')
  async listPayouts(@CurrentUser() user: RequestUser, @Param('shopId') shopId: string) {
    await assertShopPermission(this.prisma, user, shopId, PERMISSIONS.wallets.view_transactions);
    return this.prisma.merchantPayout.findMany({
      where: { shopId }, orderBy: { createdAt: 'desc' }, take: 100,
    });
  }

  @Get('admin/payouts')
  async listAdminPayouts(@CurrentUser() user: RequestUser) {
    if (user.role !== Role.ADMIN && !user.isSuperAdmin) {
      throw new ForbiddenException('Accès réservé à ADMIN/SUPERADMIN.');
    }
    return this.prisma.merchantPayout.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        shopId: true,
        mode: true,
        provider: true,
        amount: true,
        currency: true,
        destinationPhone: true,
        status: true,
        providerReference: true,
        requestedById: true,
        processedAt: true,
        failureReason: true,
        createdAt: true,
        updatedAt: true,
        shop: { select: { name: true } },
        wallet: { select: { currency: true } },
        audits: {
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: {
            action: true,
            reason: true,
            createdAt: true,
            actor: { select: { name: true } },
          },
        },
      },
    });
  }

  @Post('admin/payouts/:payoutId/review')
  async reviewPayout(
    @CurrentUser() user: RequestUser,
    @Param('payoutId') payoutId: string,
    @Body() dto: ReviewPayoutDto,
  ) {
    if (!user.isSuperAdmin && !hasPermission(user, PERMISSIONS.wallets.approve_payout)) {
      throw new ForbiddenException('Permission wallets.approve_payout requise.');
    }
    return this.wallets.reviewManualPayout(payoutId, dto.reason, user.id);
  }

  @Patch('admin/payouts/:payoutId/resolve')
  async resolvePayout(
    @CurrentUser() user: RequestUser,
    @Param('payoutId') payoutId: string,
    @Body() dto: ResolvePayoutDto,
  ) {
    if (!user.isSuperAdmin && !hasPermission(user, PERMISSIONS.wallets.manage_payout)) {
      throw new ForbiddenException('Permission wallets.manage_payout requise.');
    }
    return this.wallets.resolveManualPayout(payoutId, dto.succeeded, dto.reason, user.id);
  }
}
