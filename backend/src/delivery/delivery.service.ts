import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DeliveryConfirmationMethod, LedgerAccount, LedgerDirection, LedgerEntryType, OrderStatus, CommissionStatus, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DeliveryService {
  constructor(private readonly prisma: PrismaService) {}

  /** Call only after OTP/admin/timeout authorization has been validated. */
  async confirmDelivery(orderId: string, method: DeliveryConfirmationMethod) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id: orderId } });
      if (!order) throw new NotFoundException('Commande introuvable.');
      if (order.status !== OrderStatus.DELIVERING) {
        throw new ConflictException('La commande doit être en cours de livraison avant sa confirmation.');
      }

      const commission = await tx.orderCommission.findUnique({ where: { orderId } });
      if (!commission || commission.status !== CommissionStatus.HELD) {
        throw new ConflictException('Aucun séquestre actif à libérer.');
      }
      const released = await tx.orderCommission.updateMany({
        where: { id: commission.id, status: CommissionStatus.HELD },
        data: { status: CommissionStatus.EARNED, earnedAt: new Date() },
      });
      if (released.count !== 1) throw new ConflictException('Le séquestre a déjà été libéré.');

      const wallet = await tx.merchantWallet.findUnique({ where: { shopId: order.shopId } });
      if (!wallet) throw new ConflictException('Portefeuille commerçant introuvable.');
      const merchantAmount = commission.netMerchantAmount;
      const walletUpdate = await tx.merchantWallet.updateMany({
        where: { id: wallet.id, pendingBalance: { gte: merchantAmount } },
        data: {
          pendingBalance: { decrement: merchantAmount },
          availableBalance: { increment: merchantAmount },
        },
      });
      if (walletUpdate.count !== 1) throw new ConflictException('Solde en séquestre incohérent.');

      const journalId = randomUUID();
      const entries = [
        { account: LedgerAccount.MERCHANT_PENDING, direction: LedgerDirection.DEBIT, amount: merchantAmount, suffix: 'merchant-pending' },
        { account: LedgerAccount.MERCHANT_AVAILABLE, direction: LedgerDirection.CREDIT, amount: merchantAmount, suffix: 'merchant-available' },
        { account: LedgerAccount.PLATFORM_PENDING, direction: LedgerDirection.DEBIT, amount: commission.netPlatformAmount, suffix: 'platform-pending' },
        { account: LedgerAccount.PLATFORM_EARNED, direction: LedgerDirection.CREDIT, amount: commission.netPlatformAmount, suffix: 'platform-earned' },
      ];
      for (const entry of entries) {
        if (entry.amount.isZero()) continue;
        await tx.ledgerEntry.create({
          data: {
            journalId, shopId: order.shopId, walletId: wallet.id, orderId,
            type: LedgerEntryType.ESCROW_RELEASE, account: entry.account,
            direction: entry.direction, amount: entry.amount,
            idempotencyKey: `delivery:${orderId}:${entry.suffix}`,
          },
        });
      }
      return tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.DELIVERED, deliveredAt: new Date(),
          deliveryConfirmationMethod: method,
          ...(method === DeliveryConfirmationMethod.CUSTOMER_OTP ? { deliveryOtpVerifiedAt: new Date() } : {}),
        },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }
}
