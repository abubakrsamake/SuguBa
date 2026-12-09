import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ReportingService {
  constructor(private readonly prisma: PrismaService) {}

  async merchantWallet(shopId: string) {
    const wallet = await this.prisma.merchantWallet.findUnique({ where: { shopId } });
    return wallet ?? { shopId, currency: 'XOF', pendingBalance: '0', availableBalance: '0' };
  }

  async merchantLedger(shopId: string, page = 1, limit = 50) {
    const where = { shopId };
    const [items, total] = await Promise.all([
      this.prisma.ledgerEntry.findMany({
        where, orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit, take: Math.min(limit, 100),
      }),
      this.prisma.ledgerEntry.count({ where }),
    ]);
    return { items, total, page, limit: Math.min(limit, 100) };
  }


  async merchantSalesSummary(shopId: string) {
    const [sales, commission, fees] = await Promise.all([
      this.prisma.order.aggregate({
        where: { shopId, paidAt: { not: null } },
        _sum: { totalAmount: true }, _count: { _all: true },
      }),
      this.prisma.orderCommission.aggregate({
        where: { shopId }, _sum: { grossPlatformCommission: true, netPlatformAmount: true },
      }),
      this.prisma.orderCommission.aggregate({
        where: { shopId }, _sum: { merchantFeeShare: true, platformFeeShare: true },
      }),
    ]);
    return {
      paidOrderCount: sales._count._all,
      paidSalesTotal: sales._sum.totalAmount ?? 0,
      grossPlatformCommission: commission._sum.grossPlatformCommission ?? 0,
      platformNetCommission: commission._sum.netPlatformAmount ?? 0,
      merchantMobileMoneyFees: fees._sum.merchantFeeShare ?? 0,
      platformMobileMoneyFees: fees._sum.platformFeeShare ?? 0,
    };
  }

  async adminFinanceSummary() {
    const [earned, held, wallets, byProvider] = await Promise.all([
      this.prisma.ledgerEntry.aggregate({
        where: { account: 'PLATFORM_EARNED', direction: 'CREDIT' },
        _sum: { amount: true },
      }),
      this.prisma.ledgerEntry.aggregate({
        where: { account: 'PLATFORM_PENDING', direction: 'CREDIT' },
        _sum: { amount: true },
      }),
      this.prisma.merchantWallet.aggregate({
        _sum: { pendingBalance: true, availableBalance: true },
      }),
      this.prisma.paymentTransaction.groupBy({
        by: ['provider'], where: { status: 'PAID' },
        _sum: { amount: true }, _count: { _all: true },
      }),
    ]);
    return {
      earnedPlatformCommission: earned._sum.amount ?? 0,
      platformEscrow: held._sum.amount ?? 0,
      merchantPending: wallets._sum.pendingBalance ?? 0,
      merchantAvailable: wallets._sum.availableBalance ?? 0,
      providerVolumes: byProvider,
    };
  }
}
