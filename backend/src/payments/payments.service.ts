import {
  BadRequestException, ConflictException, Inject, Injectable,
  NotFoundException, ServiceUnavailableException,
} from '@nestjs/common';
import {
  LedgerAccount, LedgerDirection, LedgerEntryType, OrderStatus,
  PaymentProvider, PaymentTransactionStatus, Prisma,
} from '@prisma/client';
import { createHash, randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { notifyShopMembers } from '../notifications/notifications.service';
import { PERMISSIONS } from '../lib/permissions';
import { calculateCommission } from '../commissions/commission-calculator.service';
import { PAYMENT_ADAPTERS, PaymentProviderAdapter } from './payment-provider.port';

@Injectable()
export class PaymentsService {
  private readonly adapters: Map<PaymentProvider, PaymentProviderAdapter>;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(PAYMENT_ADAPTERS) adapters: PaymentProviderAdapter[],
  ) {
    this.adapters = new Map(adapters.map((adapter) => [adapter.provider, adapter]));
  }

  async initiate(orderId: string, provider: PaymentProvider, phone: string, idempotencyKey: string) {
    const adapter = this.adapters.get(provider);
    if (!adapter) throw new ServiceUnavailableException(`Le connecteur ${provider} n'est pas configuré.`);

    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Commande introuvable.');
    if (order.status !== OrderStatus.PENDING) throw new ConflictException('Cette commande ne peut plus être payée.');
    if (order.paymentMethod !== 'MOBILE_MONEY') {
      throw new BadRequestException('Seul Mobile Money est autorisé pour les nouvelles commandes.');
    }

    const amount = Number(order.totalAmount.toFixed(0));
    const transaction = await this.prisma.paymentTransaction.upsert({
      where: { idempotencyKey },
      create: {
        orderId, provider, amount: new Prisma.Decimal(amount),
        phone, idempotencyKey, currency: 'XOF',
      },
      update: {},
    });
    if (
      transaction.orderId !== orderId ||
      transaction.provider !== provider ||
      transaction.phone !== phone ||
      Number(transaction.amount.toFixed(0)) !== amount
    ) {
      throw new ConflictException('Clé idempotente déjà utilisée pour une demande de paiement différente.');
    }
    if (transaction.checkoutUrl) return transaction;

    const checkout = await adapter.initiate({
      transactionId: transaction.id, orderId, amount, currency: 'XOF', phone,
      callbackUrl: process.env.PAYMENT_WEBHOOK_BASE_URL ?? '',
    });
    return this.prisma.paymentTransaction.update({
      where: { id: transaction.id },
      data: { status: PaymentTransactionStatus.PROCESSING, providerReference: checkout.providerReference, checkoutUrl: checkout.checkoutUrl },
    });
  }

  /** Call only after the provider-specific adapter has authenticated the raw webhook. */
  async settleVerifiedEvent(provider: PaymentProvider, event: {
    deduplicationKey: string; externalTransactionId: string; providerReference?: string;
    transactionId: string; amount: number; mobileMoneyFee: number; currency: 'XOF'; paid: boolean;
  }) {
    if (!Number.isSafeInteger(event.amount) || !Number.isSafeInteger(event.mobileMoneyFee) || event.amount < 0 || event.mobileMoneyFee < 0) {
      throw new BadRequestException('Montants du webhook invalides.');
    }
    if (!event.externalTransactionId || !event.deduplicationKey || event.mobileMoneyFee > event.amount) {
      throw new BadRequestException('Identifiants ou frais du webhook invalides.');
    }
    const payloadHash = createHash('sha256').update(JSON.stringify(event)).digest('hex');
    const alreadySeen = await this.prisma.paymentWebhookEvent.findUnique({
      where: { provider_deduplicationKey: { provider, deduplicationKey: event.deduplicationKey } },
    });
    if (alreadySeen) {
      if (alreadySeen.payloadHash !== payloadHash) {
        throw new ConflictException('Identifiant de webhook déjà utilisé avec un contenu différent.');
      }
      return { accepted: true, duplicate: true };
    }

    if (!event.paid) {
      return this.prisma.$transaction(async (tx) => {
        const payment = await tx.paymentTransaction.findUnique({ where: { id: event.transactionId } });
        if (!payment || payment.provider !== provider) throw new NotFoundException('Transaction de paiement introuvable.');
        if (Number(payment.amount.toFixed(0)) !== event.amount || event.currency !== 'XOF') {
          throw new BadRequestException('Le montant ou la devise du webhook ne correspond pas à la transaction.');
        }
        await tx.paymentWebhookEvent.create({
          data: { provider, deduplicationKey: event.deduplicationKey, paymentTransactionId: payment.id, payloadHash },
        });
        await tx.paymentTransaction.updateMany({
          where: { id: payment.id, status: { in: [PaymentTransactionStatus.PENDING, PaymentTransactionStatus.PROCESSING] } },
          data: { status: PaymentTransactionStatus.FAILED, externalTransactionId: event.externalTransactionId },
        });
        await tx.paymentWebhookEvent.update({
          where: { provider_deduplicationKey: { provider, deduplicationKey: event.deduplicationKey } },
          data: { status: 'PROCESSED', processedAt: new Date() },
        });
        return { accepted: true, paid: false };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    }

    const settlement = await this.prisma.$transaction(async (tx) => {
      const payment = await tx.paymentTransaction.findUnique({
        where: { id: event.transactionId },
        include: { order: true },
      });
      if (!payment || payment.provider !== provider) throw new NotFoundException('Transaction de paiement introuvable.');
      if (Number(payment.amount.toFixed(0)) !== event.amount || event.currency !== 'XOF') {
        throw new BadRequestException('Le montant ou la devise du webhook ne correspond pas à la transaction.');
      }

      await tx.paymentWebhookEvent.create({
        data: {
          provider, deduplicationKey: event.deduplicationKey,
          paymentTransactionId: payment.id, payloadHash,
        },
      });

      const changed = await tx.paymentTransaction.updateMany({
        where: { id: payment.id, status: { in: [PaymentTransactionStatus.PENDING, PaymentTransactionStatus.PROCESSING] } },
        data: {
          status: PaymentTransactionStatus.PAID,
          externalTransactionId: event.externalTransactionId,
          providerReference: event.providerReference ?? payment.providerReference,
          mobileMoneyFee: new Prisma.Decimal(event.mobileMoneyFee),
          paidAt: new Date(),
        },
      });
      if (changed.count === 0) {
        await tx.paymentWebhookEvent.update({
          where: { provider_deduplicationKey: { provider, deduplicationKey: event.deduplicationKey } },
          data: { status: 'PROCESSED', processedAt: new Date() },
        });
        return { accepted: true, duplicate: true };
      }

      const order = payment.order;
      if (order.status !== OrderStatus.PENDING) throw new ConflictException('La commande n’est plus en attente de paiement.');

      const commissionSetting = await tx.platformCommissionSetting.findUnique({ where: { id: 'global' } });
      const commissionRateBps = commissionSetting?.rateBps ?? 1500;
      const calc = calculateCommission({
        subtotalProducts: Number(order.subtotalProducts.toFixed(0)),
        discountAmount: Number(order.discountAmount.toFixed(0)),
        deliveryFee: Number(order.deliveryFee.toFixed(0)),
        mobileMoneyFee: event.mobileMoneyFee,
        commissionRateBps,
      });
      if (calc.totalPayment !== event.amount) throw new BadRequestException('Le total payé ne correspond pas au total de la commande.');

      const wallet = await tx.merchantWallet.upsert({
        where: { shopId: order.shopId },
        create: { shopId: order.shopId },
        update: {},
      });

      await tx.orderCommission.create({
        data: {
          orderId: order.id, shopId: order.shopId,
          commissionRateBps,
          subtotalProducts: order.subtotalProducts,
          discountAmount: order.discountAmount,
          commissionBase: new Prisma.Decimal(calc.commissionBase),
          deliveryFee: order.deliveryFee,
          grossPlatformCommission: new Prisma.Decimal(calc.grossPlatformCommission),
          grossMerchantProducts: new Prisma.Decimal(calc.grossMerchantProducts),
          mobileMoneyFee: new Prisma.Decimal(event.mobileMoneyFee),
          platformFeeShare: new Prisma.Decimal(calc.platformFeeShare),
          merchantFeeShare: new Prisma.Decimal(calc.merchantFeeShare),
          netPlatformAmount: new Prisma.Decimal(calc.netPlatformAmount),
          netMerchantAmount: new Prisma.Decimal(calc.netMerchantAmount),
          heldAt: new Date(),
        },
      });

      await tx.merchantWallet.update({
        where: { id: wallet.id },
        data: { pendingBalance: { increment: new Prisma.Decimal(calc.netMerchantAmount) } },
      });

      const journalId = randomUUID();
      const fee = event.mobileMoneyFee;
      const merchantNet = calc.netMerchantAmount;
      const platformNet = calc.netPlatformAmount;
      const entries = [
        { account: LedgerAccount.MOBILE_MONEY_CLEARING, direction: LedgerDirection.DEBIT, amount: event.amount - fee, suffix: 'clearing' },
        ...(fee ? [{ account: LedgerAccount.PAYMENT_FEES, direction: LedgerDirection.DEBIT, amount: fee, suffix: 'fees' }] : []),
        { account: LedgerAccount.PLATFORM_PENDING, direction: LedgerDirection.CREDIT, amount: platformNet, suffix: 'platform-pending' },
        { account: LedgerAccount.MERCHANT_PENDING, direction: LedgerDirection.CREDIT, amount: merchantNet, suffix: 'merchant-pending' },
      ];
      for (const entry of entries) {
        if (!entry.amount) continue;
        await tx.ledgerEntry.create({
          data: {
            journalId, shopId: order.shopId, walletId: wallet.id, orderId: order.id,
            paymentTransactionId: payment.id, type: LedgerEntryType.PAYMENT_SETTLEMENT,
            account: entry.account, direction: entry.direction,
            amount: new Prisma.Decimal(entry.amount),
            idempotencyKey: `payment:${payment.id}:${entry.suffix}`,
          },
        });
      }

      await tx.order.update({
        where: { id: order.id },
        data: { paidAt: new Date(), status: OrderStatus.CONFIRMED },
      });
      await tx.paymentWebhookEvent.update({
        where: { provider_deduplicationKey: { provider, deduplicationKey: event.deduplicationKey } },
        data: { status: 'PROCESSED', processedAt: new Date() },
      });
      return { accepted: true, paid: true, commission: calc };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (settlement.paid) {
      const paymentRecord = await this.prisma.paymentTransaction.findUnique({ where: { id: event.transactionId }, select: { orderId: true } });
      const paidOrder = paymentRecord ? await this.prisma.order.findUnique({ where: { id: paymentRecord.orderId }, select: { id: true, shopId: true } }) : null;
      if (paidOrder) await notifyShopMembers(this.prisma, paidOrder.shopId, PERMISSIONS.wallets.view_transactions, { type: 'PAYMENT_CONFIRMED', title: 'Paiement confirmé', message: `Le paiement de la commande ${paidOrder.id.slice(0, 8)} a été confirmé.`, link: '/orders' });
    }
    return settlement;
  }

  async listAdminTransactions(input: {
    page?: number; limit?: number; status?: PaymentTransactionStatus;
    provider?: PaymentProvider; from?: Date; to?: Date; search?: string;
  }) {
    const page = Math.max(1, Math.floor(input.page ?? 1));
    const limit = Math.min(100, Math.max(1, Math.floor(input.limit ?? 20)));
    const where: Prisma.PaymentTransactionWhereInput = {
      ...(input.status ? { status: input.status } : {}),
      ...(input.provider ? { provider: input.provider } : {}),
      ...(input.from || input.to ? { createdAt: {
        ...(input.from ? { gte: input.from } : {}),
        ...(input.to ? { lte: input.to } : {}),
      } } : {}),
      ...(input.search ? { OR: [
        { id: { contains: input.search, mode: 'insensitive' } },
        { phone: { contains: input.search, mode: 'insensitive' } },
        { providerReference: { contains: input.search, mode: 'insensitive' } },
        { externalTransactionId: { contains: input.search, mode: 'insensitive' } },
        { order: { id: { contains: input.search, mode: 'insensitive' } } },
        { order: { customer: { name: { contains: input.search, mode: 'insensitive' } } } },
        { order: { shop: { name: { contains: input.search, mode: 'insensitive' } } } },
      ] } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.paymentTransaction.findMany({
        where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit,
        select: {
          id: true, orderId: true, provider: true, status: true, amount: true,
          mobileMoneyFee: true, currency: true, phone: true, providerReference: true,
          externalTransactionId: true, paidAt: true, createdAt: true, updatedAt: true,
          order: { select: {
            id: true, status: true, totalAmount: true,
            customer: { select: { id: true, name: true, phone: true } },
            shop: { select: { id: true, name: true } },
          } },
        },
      }),
      this.prisma.paymentTransaction.count({ where }),
    ]);
    return { items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async getAdminDashboard(days = 30) {
    const safeDays = Math.min(365, Math.max(1, Math.floor(days)));
    const from = new Date();
    from.setDate(from.getDate() - safeDays);
    const where = { createdAt: { gte: from } };
    const [total, paid, pending, processing, failed, cancelled, paidAggregate, providerVolumes] =
      await Promise.all([
        this.prisma.paymentTransaction.count({ where }),
        this.prisma.paymentTransaction.count({ where: { ...where, status: PaymentTransactionStatus.PAID } }),
        this.prisma.paymentTransaction.count({ where: { ...where, status: PaymentTransactionStatus.PENDING } }),
        this.prisma.paymentTransaction.count({ where: { ...where, status: PaymentTransactionStatus.PROCESSING } }),
        this.prisma.paymentTransaction.count({ where: { ...where, status: PaymentTransactionStatus.FAILED } }),
        this.prisma.paymentTransaction.count({ where: { ...where, status: PaymentTransactionStatus.CANCELLED } }),
        this.prisma.paymentTransaction.aggregate({
          where: { ...where, status: PaymentTransactionStatus.PAID },
          _sum: { amount: true, mobileMoneyFee: true },
        }),
        this.prisma.paymentTransaction.groupBy({
          by: ['provider'], where: { ...where, status: PaymentTransactionStatus.PAID },
          _sum: { amount: true }, _count: { _all: true },
        }),
      ]);
    return {
      periodDays: safeDays, total, paid, pending, processing, failed, cancelled,
      paidAmount: paidAggregate._sum.amount ?? 0,
      mobileMoneyFees: paidAggregate._sum.mobileMoneyFee ?? 0,
      providerVolumes,
    };
  }

  async getAdminTransaction(id: string) {
    const transaction = await this.prisma.paymentTransaction.findUnique({
      where: { id },
      include: {
        order: {
          select: {
            id: true, status: true, totalAmount: true, createdAt: true, paidAt: true,
            customer: { select: { id: true, name: true, phone: true } },
            shop: { select: { id: true, name: true, shopPhone: true } },
          },
        },
        refunds: { orderBy: { createdAt: 'desc' } },
        webhookEvents: { orderBy: { receivedAt: 'desc' }, select: {
          id: true, provider: true, status: true, receivedAt: true, processedAt: true,
        } },
        ledgerEntries: { orderBy: { createdAt: 'asc' }, select: {
          id: true, journalId: true, type: true, account: true, direction: true,
          amount: true, currency: true, idempotencyKey: true, createdAt: true,
        } },
      },
    });
    if (!transaction) throw new NotFoundException('Transaction de paiement introuvable.');
    return transaction;
  }

}
