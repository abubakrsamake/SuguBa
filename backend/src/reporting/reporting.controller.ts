import { Controller, ForbiddenException, Get, Param, Query, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequestUser } from '../common/types/request-user.type';
import { PrismaService } from '../prisma/prisma.service';
import { assertShopPermission, PERMISSIONS } from '../lib/permissions';
import { ReportingService } from './reporting.service';

@Controller()
@UseGuards(JwtAuthGuard)
export class ReportingController {
  constructor(private readonly reports: ReportingService, private readonly prisma: PrismaService) {}

  @Get('merchant/:shopId/wallet')
  async merchantWallet(@CurrentUser() user: RequestUser, @Param('shopId') shopId: string) {
    await assertShopPermission(this.prisma, user, shopId, PERMISSIONS.shops.view_shop);
    return this.reports.merchantWallet(shopId);
  }

  @Get('merchant/:shopId/ledger')
  async merchantLedger(
    @CurrentUser() user: RequestUser,
    @Param('shopId') shopId: string,
    @Query('page') page = '1',
    @Query('limit') limit = '50',
  ) {
    await assertShopPermission(this.prisma, user, shopId, PERMISSIONS.shops.view_shop);
    return this.reports.merchantLedger(shopId, Math.max(1, Number(page)), Math.min(100, Math.max(1, Number(limit))));
  }

  @Get('merchant/:shopId/sales/summary')
  async merchantSummary(@CurrentUser() user: RequestUser, @Param('shopId') shopId: string) {
    await assertShopPermission(this.prisma, user, shopId, PERMISSIONS.shops.view_shop);
    return this.reports.merchantSalesSummary(shopId);
  }

  @Get('admin/finance/summary')
  async adminSummary(@CurrentUser() user: RequestUser) {
    if (user.role !== Role.ADMIN && !user.isSuperAdmin) {
      throw new ForbiddenException('Accès réservé à ADMIN/SUPERADMIN.');
    }
    return this.reports.adminFinanceSummary();
  }
}
