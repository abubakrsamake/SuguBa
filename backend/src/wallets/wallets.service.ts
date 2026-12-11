import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { LedgerAccount, LedgerDirection, LedgerEntryType, MerchantPayoutMode, MerchantPayoutStatus, PaymentProvider, Prisma } from '@prisma/client';
import { createHash, randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { PAYMENT_ADAPTERS, PaymentProviderAdapter } from '../payments/payment-provider.port';

@Injectable()
export class WalletsService {
  private readonly adapters: Map<PaymentProvider, PaymentProviderAdapter>;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(PAYMENT_ADAPTERS) adapters: PaymentProviderAdapter[],
  ) {
    this.adapters = new Map(adapters.map((adapter) => [adapter.provider, adapter]));
  }

  async requestPayout(input: {
    shopId: string; amount: number; mode: MerchantPayoutMode;
    destinationPhone: string; requestedById: string;
    provider?: PaymentProvider; idempotencyKey: string;
  }) {
    if (!Number.isSafeInteger(input.amount) || input.amount <= 0) {
      throw new ConflictException('Le montant du reversement doit être un entier FCFA positif.');
    }
    const adapter = input.mode === MerchantPayoutMode.AUTOMATIC
      ? this.adapters.get(input.provider!)
      : undefined;
    if (input.mode === MerchantPayoutMode.AUTOMATIC && !adapter) {
      throw new ServiceUnavailableException('Le connecteur de reversement automatique n’est pas configuré.');
    }

    const existing = await this.prisma.merchantPayout.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
    });
    if (existing) {
      const sameRequest =
        existing.shopId === input.shopId &&
        Number(existing.amount.toFixed(0)) === input.amount &&
        existing.mode === input.mode &&
        existing.provider === (input.provider ?? null) &&
        existing.destinationPhone === input.destinationPhone &&
        existing.requestedById === input.requestedById;
      if (!sameRequest) {
        throw new ConflictException('Clé idempotente déjà utilisée pour une demande de reversement différente.');
      }
      return existing;
    }

    const payout = await this.prisma.$transaction(async (tx) => {
      const wallet = await tx.merchantWallet.findUnique({ where: { shopId: input.shopId } });
      if (!wallet) throw new NotFoundException('Portefeuille introuvable.');
      const reserved = await tx.merchantWallet.updateMany({
        where: { id: wallet.id, availableBalance: { gte: new Prisma.Decimal(input.amount) } },
        data: { availableBalance: { decrement: new Prisma.Decimal(input.amount) } },
      });
      if (reserved.count !== 1) throw new ConflictException('Solde disponible insuffisant.');

      const created = await tx.merchantPayout.create({
        data: {
          walletId: wallet.id, shopId: input.shopId,
          mode: input.mode, provider: input.provider ?? null,
          amount: new Prisma.Decimal(input.amount),
          destinationPhone: input.destinationPhone,
          requestedById: input.requestedById,
          idempotencyKey: input.idempotencyKey,
          status: input.mode === MerchantPayoutMode.AUTOMATIC
            ? MerchantPayoutStatus.PROCESSING : MerchantPayoutStatus.REQUESTED,
        },
      });
      const journalId = randomUUID();
      for (const entry of [
        { account: LedgerAccount.MERCHANT_AVAILABLE, direction: LedgerDirection.DEBIT, suffix: 'available' },
        { account: LedgerAccount.PAYOUT_CLEARING, direction: LedgerDirection.CREDIT, suffix: 'clearing' },
      ]) {
        await tx.ledgerEntry.create({
          data: {
            journalId, walletId: wallet.id, shopId: input.shopId,
            merchantPayoutId: created.id, type: LedgerEntryType.MERCHANT_PAYOUT,
            account: entry.account, direction: entry.direction,
            amount: new Prisma.Decimal(input.amount),
            idempotencyKey: `payout:${created.id}:${entry.suffix}`,
          },
        });
      }
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    const shopOwner = await this.prisma.shop.findUnique({ where: { id: input.shopId }, select: { userId: true } });
    if (shopOwner) {
      await this.prisma.notification.create({
        data: {
          userId: shopOwner.userId,
          type: 'PAYOUT_REQUESTED',
          title: 'Demande de reversement enregistrée',
          message: `Une demande de reversement de ${input.amount} FCFA a été enregistrée.`,
          link: '/?view=merchant-space',
        },
      });
    }

    if (input.mode === MerchantPayoutMode.AUTOMATIC && adapter) {
      // Keep PROCESSING on transport ambiguity; reconcile with provider status before retrying.
      const result = await adapter.payout({
        phone: input.destinationPhone, amount: input.amount, idempotencyKey: input.idempotencyKey,
      });
      return this.prisma.merchantPayout.update({
        where: { id: payout.id },
        data: { externalPayoutId: result.externalPayoutId, processedAt: new Date() },
      });
    }
    return payout;
  }

  /** Records operator-statement evidence without changing the payout's financial status. */
  async recordPayoutReconciliation(payoutId: string, input: {
    providerReference: string; reportedAmount: number;
    providerStatus: 'CONFIRMED_PAID' | 'PENDING' | 'NOT_FOUND';
    statementDate: string; notes?: string;
  }, actorId: string) {
    if (!Number.isSafeInteger(input.reportedAmount) || input.reportedAmount < 0) {
      throw new ConflictException('Le montant relevé doit être un entier FCFA positif ou nul.');
    }
    const reference = input.providerReference.trim();
    if (!reference) throw new ConflictException('La référence opérateur est obligatoire.');
    const statementDate = new Date(input.statementDate);
    if (Number.isNaN(statementDate.getTime())) throw new ConflictException('Date du relevé invalide.');
    return this.prisma.$transaction(async (tx) => {
      const payout = await tx.merchantPayout.findUnique({ where: { id: payoutId } });
      if (!payout) throw new NotFoundException('Reversement introuvable.');
      const amountMatches = Number(payout.amount.toFixed(0)) === input.reportedAmount;
      const referenceMatches = !payout.providerReference || payout.providerReference === reference;
      const reconciliationStatus = input.providerStatus === 'CONFIRMED_PAID' && amountMatches && referenceMatches
        ? 'MATCHED'
        : input.providerStatus === 'PENDING' ? 'PENDING'
        : 'MISMATCH';
      const reason = (input.notes?.trim() || 'Rapprochement manuel à partir du relevé opérateur.').slice(0, 1000);
      const audit = await tx.merchantPayoutAudit.create({
        data: {
          payoutId, actorId, action: 'PAYOUT_RECONCILIATION_RECORDED', reason,
          details: {
            reconciliationStatus,
            provider: payout.provider,
            providerReference: reference,
            expectedProviderReference: payout.providerReference,
            expectedAmount: Number(payout.amount.toFixed(0)),
            reportedAmount: input.reportedAmount,
            providerStatus: input.providerStatus,
            statementDate: statementDate.toISOString(),
            recordedAt: new Date().toISOString(),
          },
        },
      });
      return { audit, reconciliationStatus, payoutStatusUnchanged: payout.status };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  /** First administrator records an independent review; no money/status changes occur here. */
  async reviewManualPayout(payoutId: string, reason: string, actorId: string) {
    const normalizedReason = reason.trim();
    if (normalizedReason.length < 5) throw new ConflictException('Un motif d’au moins 5 caractères est obligatoire.');
    return this.prisma.$transaction(async (tx) => {
      const payout = await tx.merchantPayout.findUnique({ where: { id: payoutId } });
      if (!payout) throw new NotFoundException('Reversement introuvable.');
      if (payout.mode !== MerchantPayoutMode.MANUAL || payout.status !== MerchantPayoutStatus.REQUESTED) {
        throw new ConflictException('Ce reversement ne peut pas être examiné manuellement.');
      }
      if (payout.requestedById === actorId) {
        throw new ConflictException('Le demandeur ne peut pas examiner son propre reversement.');
      }
      const priorReview = await tx.merchantPayoutAudit.findFirst({
        where: { payoutId, action: 'MANUAL_PAYOUT_REVIEWED' },
        orderBy: { createdAt: 'desc' },
      });
      if (priorReview) throw new ConflictException('Ce reversement a déjà été examiné et attend une décision par un autre administrateur.');
      await tx.merchantPayoutAudit.create({
        data: { payoutId, actorId, action: 'MANUAL_PAYOUT_REVIEWED', reason: normalizedReason },
      });
      return { id: payoutId, reviewRecorded: true };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  /** A second administrator records the externally verified outcome. */
  async resolveManualPayout(payoutId: string, succeeded: boolean, reason: string, actorId: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const payout = await tx.merchantPayout.findUnique({ where: { id: payoutId } });
      if (!payout) throw new NotFoundException('Reversement introuvable.');
      if (payout.mode !== MerchantPayoutMode.MANUAL || payout.status !== MerchantPayoutStatus.REQUESTED) {
        throw new ConflictException('Ce reversement ne peut pas être traité manuellement.');
      }
      const normalizedReason = reason.trim();
      if (normalizedReason.length < 5) throw new ConflictException('Un motif d’au moins 5 caractères est obligatoire.');
      if (payout.requestedById === actorId) {
        throw new ConflictException('Le demandeur ne peut pas traiter son propre reversement.');
      }
      const review = await tx.merchantPayoutAudit.findFirst({
        where: { payoutId, action: 'MANUAL_PAYOUT_REVIEWED' },
        orderBy: { createdAt: 'desc' },
      });
      if (!review) throw new ConflictException('Un premier examen par un administrateur est obligatoire.');
      if (review.actorId === actorId) {
        throw new ConflictException('La décision finale doit être prise par un administrateur différent de celui qui a examiné le reversement.');
      }
      if (succeeded) {
        const updated = await tx.merchantPayout.update({
          where: { id: payoutId },
          data: { status: MerchantPayoutStatus.SUCCEEDED, processedAt: new Date() },
        });
        await tx.merchantPayoutAudit.create({ data: { payoutId, actorId, action: 'MANUAL_PAYOUT_SUCCEEDED', reason: normalizedReason } });
        return updated;
      }

      const wallet = await tx.merchantWallet.findUniqueOrThrow({ where: { id: payout.walletId } });
      await tx.merchantWallet.update({
        where: { id: wallet.id },
        data: { availableBalance: { increment: payout.amount } },
      });
      const journalId = randomUUID();
      for (const entry of [
        { account: LedgerAccount.PAYOUT_CLEARING, direction: LedgerDirection.DEBIT, suffix: 'clearing-reversal' },
        { account: LedgerAccount.MERCHANT_AVAILABLE, direction: LedgerDirection.CREDIT, suffix: 'available-reversal' },
      ]) {
        await tx.ledgerEntry.create({
          data: {
            journalId, walletId: wallet.id, shopId: payout.shopId,
            merchantPayoutId: payout.id, type: LedgerEntryType.PAYOUT_REVERSAL,
            account: entry.account, direction: entry.direction,
            amount: payout.amount,
            idempotencyKey: `payout:${payout.id}:${entry.suffix}`,
          },
        });
      }
      const updated = await tx.merchantPayout.update({
        where: { id: payoutId },
        data: { status: MerchantPayoutStatus.FAILED, failureReason: normalizedReason, processedAt: new Date() },
      });
      await tx.merchantPayoutAudit.create({ data: { payoutId, actorId, action: 'MANUAL_PAYOUT_FAILED', reason: normalizedReason } });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    const shop = await this.prisma.shop.findUnique({ where: { id: result.shopId }, select: { userId: true } });
    if (shop) {
      await this.prisma.notification.create({
        data: {
          userId: shop.userId,
          type: result.status === MerchantPayoutStatus.SUCCEEDED ? 'PAYOUT_SUCCEEDED' : 'PAYOUT_FAILED',
          title: result.status === MerchantPayoutStatus.SUCCEEDED ? 'Reversement effectué' : 'Reversement refusé',
          message: result.status === MerchantPayoutStatus.SUCCEEDED
            ? 'Votre demande de reversement a été exécutée.'
            : `Votre demande de reversement a échoué : ${result.failureReason ?? 'motif communiqué par l’administration'}.`,
          link: '/?view=merchant-space',
        },
      });
    }
    return result;
  }
}
