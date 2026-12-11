import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  DeliveryConfirmationMethod,
  LedgerAccount,
  LedgerDirection,
  LedgerEntryType,
  OrderStatus,
  CommissionStatus,
  Prisma,
  Role,
} from '@prisma/client';
import { createHmac, randomInt, timingSafeEqual } from 'crypto';
import { RequestUser } from '../common/types/request-user.type';
import { PrismaService } from '../prisma/prisma.service';

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

@Injectable()
export class DeliveryService {
  constructor(private readonly prisma: PrismaService) {}

  private getOtpSecret(): string {
    const secret = process.env.DELIVERY_OTP_SECRET;
    if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
      throw new ServiceUnavailableException(
        'DELIVERY_OTP_SECRET doit être configuré avec au moins 32 caractères.',
      );
    }
    return secret;
  }

  private hashOtp(orderId: string, otp: string): Buffer {
    return createHmac('sha256', this.getOtpSecret())
      .update(`${orderId}:${otp}`)
      .digest();
  }

  async requestDeliveryOtp(user: RequestUser, orderId: string) {
    if (user.role !== Role.CLIENT && user.role !== Role.MERCHANT) {
      throw new ForbiddenException('Seul le client de la commande peut demander le code.');
    }

    // Until an SMS/WhatsApp provider is configured, never create a production
    // OTP that cannot actually be delivered to the customer.
    if (process.env.NODE_ENV !== 'development' && process.env.NODE_ENV !== 'test') {
      throw new ServiceUnavailableException(
        'Le canal d’envoi du code de livraison (SMS/WhatsApp) n’est pas encore configuré.',
      );
    }

    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Commande introuvable.');
    if (order.customerId !== user.id) throw new ForbiddenException('Cette commande ne vous appartient pas.');
    if (order.status !== OrderStatus.DELIVERING || !order.paidAt || !order.driverId) {
      throw new ConflictException('Le code est disponible uniquement pour une commande payée, affectée et en cours de livraison.');
    }
    if (order.deliveryOtpVerifiedAt) {
      throw new ConflictException('La livraison a déjà été confirmée.');
    }

    const now = new Date();
    if (
      order.deliveryOtpRequestedAt &&
      now.getTime() - order.deliveryOtpRequestedAt.getTime() < OTP_RESEND_COOLDOWN_MS
    ) {
      throw new ConflictException('Veuillez attendre avant de demander un nouveau code.');
    }

    const otp = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const issued = await this.prisma.order.updateMany({
      where: {
        id: orderId,
        customerId: user.id,
        status: OrderStatus.DELIVERING,
        driverId: { not: null },
        OR: [
          { deliveryOtpRequestedAt: null },
          { deliveryOtpRequestedAt: { lte: new Date(now.getTime() - OTP_RESEND_COOLDOWN_MS) } },
        ],
      },
      data: {
        deliveryOtpHash: this.hashOtp(orderId, otp).toString('hex'),
        deliveryOtpExpiresAt: new Date(now.getTime() + OTP_TTL_MS),
        deliveryOtpRequestedAt: now,
        deliveryOtpAttempts: 0,
        deliveryOtpVerifiedAt: null,
      },
    });
    if (issued.count !== 1) {
      throw new ConflictException('Un code vient d’être demandé. Veuillez patienter avant de réessayer.');
    }

    // Development-only response so the end-to-end flow can be tested.
    // Production must be wired to a real, verified SMS/WhatsApp provider.
    return {
      message: 'Code de livraison généré (mode développement uniquement).',
      ...(process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test' ? { developmentOtp: otp } : {}),
      expiresAt: new Date(now.getTime() + OTP_TTL_MS).toISOString(),
    };
  }

  async confirmDeliveryWithOtp(user: RequestUser, orderId: string, otp: string) {
    if (user.role !== Role.DRIVER) {
      throw new ForbiddenException('Seul le livreur affecté peut confirmer la livraison avec le code.');
    }
    if (!/^\d{6}$/.test(otp)) throw new BadRequestException('Le code doit contenir 6 chiffres.');

    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Commande introuvable.');
    if (order.driverId !== user.id) throw new ForbiddenException('Cette commande ne vous est pas affectée.');
    if (order.status !== OrderStatus.DELIVERING || !order.paidAt) {
      throw new ConflictException('La commande n’est pas éligible à une confirmation de livraison.');
    }
    if (order.deliveryOtpVerifiedAt) throw new ConflictException('Ce code a déjà été utilisé.');
    if (!order.deliveryOtpHash || !order.deliveryOtpExpiresAt) {
      throw new BadRequestException('Aucun code de livraison actif.');
    }
    if (order.deliveryOtpExpiresAt.getTime() <= Date.now()) {
      throw new BadRequestException('Le code de livraison a expiré. Le client doit en demander un nouveau.');
    }
    if (order.deliveryOtpAttempts >= MAX_OTP_ATTEMPTS) {
      throw new ForbiddenException('Nombre maximal de tentatives atteint. Demandez un nouveau code au client.');
    }

    // Persist the attempt before returning an error; throwing inside a transaction
    // would roll back the counter and make brute-force protection ineffective.
    const attempt = await this.prisma.order.updateMany({
      where: {
        id: orderId,
        driverId: user.id,
        deliveryOtpVerifiedAt: null,
        deliveryOtpAttempts: { lt: MAX_OTP_ATTEMPTS },
        deliveryOtpHash: order.deliveryOtpHash,
        deliveryOtpExpiresAt: { gt: new Date() },
        status: OrderStatus.DELIVERING,
      },
      data: { deliveryOtpAttempts: { increment: 1 } },
    });
    if (attempt.count !== 1) throw new ConflictException('Le code a déjà été utilisé ou le nombre de tentatives est atteint.');

    const expected = Buffer.from(order.deliveryOtpHash, 'hex');
    const supplied = this.hashOtp(orderId, otp);
    const matches = expected.length === supplied.length && timingSafeEqual(expected, supplied);
    if (!matches) throw new BadRequestException('Code de livraison incorrect.');

    return this.prisma.$transaction(async (tx) => {
      const verified = await tx.order.updateMany({
        where: {
          id: orderId,
          driverId: user.id,
          deliveryOtpVerifiedAt: null,
          deliveryOtpHash: order.deliveryOtpHash,
          deliveryOtpExpiresAt: { gt: new Date() },
          status: OrderStatus.DELIVERING,
        },
        data: { deliveryOtpVerifiedAt: new Date() },
      });
      if (verified.count !== 1) throw new ConflictException('Le code a expiré ou a déjà été validé.');
      return this.settleDelivery(tx, orderId, DeliveryConfirmationMethod.CUSTOMER_OTP);
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  private async settleDelivery(
    tx: Prisma.TransactionClient,
    orderId: string,
    method: DeliveryConfirmationMethod,
  ) {
      const order = await tx.order.findUnique({ where: { id: orderId } });
      if (!order) throw new NotFoundException('Commande introuvable.');
      if (order.status !== OrderStatus.DELIVERING) {
        throw new ConflictException('La commande doit être en cours de livraison avant sa confirmation.');
      }
      if (
        method === DeliveryConfirmationMethod.CUSTOMER_OTP &&
        (!order.deliveryOtpVerifiedAt || !order.deliveryOtpHash)
      ) {
        throw new ForbiddenException('La vérification du code client est obligatoire.');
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

      const journalId = `delivery:${orderId}`;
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
      if (order.driverId) {
        await tx.orderAudit.create({
          data: {
            orderId,
            actorId: order.driverId,
            action: 'DELIVERY_CONFIRMED',
            fromStatus: OrderStatus.DELIVERING,
            toStatus: OrderStatus.DELIVERED,
            details: { confirmationMethod: method },
          },
        });
      }
      return tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.DELIVERED,
          deliveredAt: new Date(),
          deliveryConfirmationMethod: method,
          deliveryOtpHash: null,
        },
      });
  }
}