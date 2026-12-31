import { ForbiddenException, ConflictException } from '@nestjs/common';
import { OrderStatus, Role } from '@prisma/client';
import { DeliveryService } from '../src/delivery/delivery.service';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Hybrid delivery confirmation security', () => {
  const order = {
    id: 'order-1',
    customerId: 'customer-1',
    driverId: 'driver-1',
    status: OrderStatus.DELIVERING,
    paymentMethod: 'CASH_ON_DELIVERY',
    paidAt: null,
  };

  it('returns null when no delivery confirmation exists for an authorized order participant', async () => {
    const prisma = {
      deliveryConfirmation: { findUnique: jest.fn().mockResolvedValue(null) },
      order: { findUnique: jest.fn().mockResolvedValue(order) },
    };
    const service = new DeliveryService(prisma as unknown as PrismaService);

    await expect(service.getDeliveryConfirmation(
      { id: 'customer-1', role: Role.CLIENT } as any,
      'order-1',
    )).resolves.toBeNull();
  });

  it('does not reveal whether a confirmation exists to an unrelated user', async () => {
    const prisma = {
      deliveryConfirmation: { findUnique: jest.fn().mockResolvedValue(null) },
      order: { findUnique: jest.fn().mockResolvedValue(order) },
    };
    const service = new DeliveryService(prisma as unknown as PrismaService);

    await expect(service.getDeliveryConfirmation(
      { id: 'customer-2', role: Role.CLIENT } as any,
      'order-1',
    )).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('accepts a private proof only from the currently assigned driver and records GPS plus attestation', async () => {
    const confirmation = { id: 'confirmation-1', status: 'AWAITING_CUSTOMER', method: 'UNATTENDED_DEPOSIT' };
    const proof = { id: 'proof-1', type: 'DEPOSIT_PHOTO', createdAt: new Date(), capturedAt: new Date() };
    const tx = {
      order: { findUnique: jest.fn().mockResolvedValue(order) },
      deliveryConfirmation: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn().mockResolvedValue(confirmation),
      },
      deliveryAuthorization: {
        findFirst: jest.fn().mockResolvedValue({ id: 'authorization-1', version: 1, latitude: 12.6392, longitude: -8.0029 }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      deliveryProof: { findUnique: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue(proof) },
      notification: { create: jest.fn().mockResolvedValue({}) },
      orderAudit: { create: jest.fn().mockResolvedValue({}) },
    };
    const service = new DeliveryService({
      $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    } as unknown as PrismaService);

    const result = await service.submitUnattendedDeliveryProof(
      { id: 'driver-1', role: Role.DRIVER } as any,
      'order-1',
      { filename: 'proof-file-key', mimetype: 'image/jpeg', size: 1234 },
      { latitude: 12.6392, longitude: -8.0029, capturedAt: new Date(), attestation: 'Colis déposé à la réception comme convenu avec le client.', idempotencyKey: 'proof-order1-key-0002' },
    );

    expect(result.confirmation).toEqual(confirmation);
    expect(tx.deliveryProof.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        confirmationId: confirmation.id,
        uploadedById: 'driver-1',
        storageKey: 'proof-file-key',
        latitude: 12.6392,
        longitude: -8.0029,
        attestationText: expect.stringContaining('Colis déposé'),
      }),
    }));
    expect(tx.orderAudit.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        action: 'DELIVERY_PROOF_SUBMITTED',
        details: expect.objectContaining({
          courierAttestation: expect.stringContaining('Colis déposé'),
        }),
      }),
    }));
    expect(tx.notification.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ userId: 'customer-1', type: 'DELIVERY_PROOF_SUBMITTED' }),
    }));
  });

  it('stores the assigned courier electronic signature and notifies the customer', async () => {
    const confirmation = { id: 'confirmation-1', status: 'AWAITING_CUSTOMER', method: 'CUSTOMER_PRESENT' };
    const proof = { id: 'signature-proof-1', type: 'HANDOVER_SIGNATURE', capturedAt: new Date(), createdAt: new Date() };
    const tx = {
      order: { findUnique: jest.fn().mockResolvedValue(order) },
      deliveryAuthorization: { findFirst: jest.fn().mockResolvedValue(null) },
      deliveryConfirmation: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn().mockResolvedValue(confirmation),
      },
      deliveryProof: { findUnique: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue(proof) },
      notification: { create: jest.fn().mockResolvedValue({}) },
      orderAudit: { create: jest.fn().mockResolvedValue({}) },
    };
    const service = new DeliveryService({
      $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    } as unknown as PrismaService);
    const capturedAt = new Date();

    const result = await service.submitHandoverSignature(
      { id: 'driver-1', role: Role.DRIVER } as any,
      'order-1',
      { filename: 'signature-file-key', mimetype: 'image/png', size: 2048 },
      capturedAt,
      'signature-order1-key-0001',
    );

    expect(result.confirmation).toEqual(confirmation);
    expect(tx.deliveryProof.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        uploadedById: 'driver-1',
        type: 'HANDOVER_SIGNATURE',
        storageKey: 'signature-file-key',
        mimeType: 'image/png',
      }),
    }));
    expect(tx.notification.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ userId: 'customer-1', type: 'DELIVERY_HANDOVER_SIGNATURE_SUBMITTED' }),
    }));
  });

  it('refuses an unattended deposit when the customer has not authorized it', async () => {
    const tx = {
      order: { findUnique: jest.fn().mockResolvedValue(order) },
      deliveryAuthorization: { findFirst: jest.fn().mockResolvedValue(null), updateMany: jest.fn() },
      deliveryConfirmation: { findUnique: jest.fn().mockResolvedValue(null), upsert: jest.fn() },
      deliveryProof: { findUnique: jest.fn().mockResolvedValue(null), create: jest.fn() },
    };
    const service = new DeliveryService({
      $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    } as unknown as PrismaService);

    await expect(service.submitUnattendedDeliveryProof(
      { id: 'driver-1', role: Role.DRIVER } as any,
      'order-1',
      { filename: 'proof-file-key', mimetype: 'image/jpeg', size: 1234 },
      { latitude: 12, longitude: -8, capturedAt: new Date(), attestation: 'Colis déposé à la réception comme convenu avec le client.', idempotencyKey: 'proof-order1-key-0001' },
    )).rejects.toBeInstanceOf(ConflictException);

    expect(tx.deliveryProof.create).not.toHaveBeenCalled();
    expect(tx.deliveryAuthorization.updateMany).not.toHaveBeenCalled();
  });

  it('creates a versioned authorization only for the owning customer', async () => {
    const authorization = { id: 'authorization-1', orderId: 'order-1', customerId: 'customer-1', version: 1, status: 'ACTIVE' };
    const tx = {
      order: { findUnique: jest.fn().mockResolvedValue(order) },
      deliveryConfirmation: { findUnique: jest.fn().mockResolvedValue(null) },
      deliveryAuthorization: {
        findFirst: jest.fn().mockResolvedValue(null),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        create: jest.fn().mockResolvedValue(authorization),
      },
      orderAudit: { create: jest.fn().mockResolvedValue({}) },
      notification: { create: jest.fn().mockResolvedValue({}) },
    };
    const service = new DeliveryService({
      $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    } as unknown as PrismaService);

    await expect(service.authorizeUnattendedDeposit(
      { id: 'customer-1', role: Role.CLIENT } as any,
      'order-1',
      { depositAddress: 'Réception de l’immeuble', latitude: 12, longitude: -8 },
    )).resolves.toEqual(authorization);
    expect(tx.deliveryAuthorization.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ customerId: 'customer-1', version: 1, status: 'ACTIVE' }),
    }));
  });

  it('rejects authorization attempts from a different customer', async () => {
    const tx = { order: { findUnique: jest.fn().mockResolvedValue(order) } };
    const service = new DeliveryService({
      $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    } as unknown as PrismaService);

    await expect(service.authorizeUnattendedDeposit(
      { id: 'customer-2', role: Role.CLIENT } as any,
      'order-1',
      { depositAddress: 'Réception de l’immeuble' },
    )).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('revokes an active authorization before proof submission', async () => {
    const authorization = { id: 'authorization-1', version: 1, status: 'ACTIVE' };
    const tx = {
      order: { findUnique: jest.fn().mockResolvedValue(order) },
      deliveryConfirmation: { findUnique: jest.fn().mockResolvedValue(null) },
      deliveryAuthorization: {
        findFirst: jest.fn().mockResolvedValue(authorization),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      orderAudit: { create: jest.fn().mockResolvedValue({}) },
    };
    const service = new DeliveryService({
      $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    } as unknown as PrismaService);

    const result = await service.revokeUnattendedDepositAuthorization(
      { id: 'customer-1', role: Role.CLIENT } as any,
      'order-1',
    );
    expect(result).not.toBeNull();
    expect(result?.status).toBe('REVOKED');
    expect(tx.deliveryAuthorization.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'authorization-1', status: 'ACTIVE' },
    }));
  });

  it('rejects a former or unrelated driver after reassignment', async () => {
    const tx = {
      order: { findUnique: jest.fn().mockResolvedValue({ ...order, driverId: 'driver-current' }) },
      deliveryConfirmation: { findUnique: jest.fn(), upsert: jest.fn() },
      deliveryProof: { findUnique: jest.fn().mockResolvedValue(null), create: jest.fn() },
      orderAudit: { create: jest.fn() },
    };
    const service = new DeliveryService({
      $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    } as unknown as PrismaService);

    await expect(service.submitUnattendedDeliveryProof(
      { id: 'driver-former', role: Role.DRIVER } as any,
      'order-1',
      { filename: 'proof-file-key', mimetype: 'image/jpeg', size: 1234 },
      { latitude: 12, longitude: -8, capturedAt: new Date(), attestation: 'Le colis a été déposé à la réception.', idempotencyKey: 'proof-order1-key-0004' },
    )).rejects.toBeInstanceOf(ForbiddenException);

    expect(tx.deliveryProof.create).not.toHaveBeenCalled();
  });

  it('confirms a COD handover without marking the order paid or touching the escrow', async () => {
    const delivered = { ...order, status: OrderStatus.DELIVERED, paidAt: null };
    const tx = {
      order: {
        findUnique: jest.fn().mockResolvedValue(order),
        update: jest.fn().mockResolvedValue(delivered),
        count: jest.fn().mockResolvedValue(0),
      },
      deliveryConfirmation: {
        findUnique: jest.fn().mockResolvedValue({ id: 'confirmation-1', status: 'AWAITING_CUSTOMER', method: 'CUSTOMER_PRESENT' }),
        upsert: jest.fn().mockResolvedValue({ id: 'confirmation-1', status: 'APPROVED', method: 'CUSTOMER_PRESENT' }),
      },
      deliveryProof: { findFirst: jest.fn().mockResolvedValue({ id: 'signature-proof-1' }) },
      orderAudit: { create: jest.fn().mockResolvedValue({}) },
      notification: { createMany: jest.fn().mockResolvedValue({ count: 2 }) },
      user: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    const service = new DeliveryService({
      $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    } as unknown as PrismaService);

    const result = await service.confirmDeliveryByCustomer(
      { id: 'customer-1', role: Role.CLIENT } as any,
      'order-1',
    );

    expect((result as any).order).toEqual(delivered);
    expect(result.order.paidAt).toBeNull();
    expect(tx.order.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'order-1' },
      data: expect.objectContaining({ status: OrderStatus.DELIVERED }),
    }));
    expect(tx.notification.createMany).toHaveBeenCalled();
  });

  it('refuses customer confirmation until the assigned courier submits an electronic signature', async () => {
    const tx = {
      order: { findUnique: jest.fn().mockResolvedValue(order) },
      deliveryConfirmation: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
      deliveryProof: { findFirst: jest.fn() },
    };
    const service = new DeliveryService({
      $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    } as unknown as PrismaService);

    await expect(service.confirmDeliveryByCustomer(
      { id: 'customer-1', role: Role.CLIENT } as any,
      'order-1',
    )).rejects.toBeInstanceOf(ConflictException);
    expect(tx.deliveryProof.findFirst).not.toHaveBeenCalled();
  });

  it('keeps a customer dispute open and never settles the order', async () => {
    const tx = {
      order: { findUnique: jest.fn().mockResolvedValue(order) },
      deliveryConfirmation: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn().mockResolvedValue({ id: 'confirmation-1', status: 'DISPUTED' }),
      },
      orderAudit: { create: jest.fn().mockResolvedValue({}) },
    };
    const service = new DeliveryService({
      $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    } as unknown as PrismaService);
    const settle = jest.spyOn(service as any, 'settleDelivery');

    await service.disputeDelivery(
      { id: 'customer-1', role: Role.CLIENT } as any,
      'order-1',
      'Je n’ai pas reçu le colis à mon adresse.',
    );

    expect(tx.deliveryConfirmation.upsert).toHaveBeenCalledWith(expect.objectContaining({
      update: expect.objectContaining({ status: 'DISPUTED', reviewNote: 'Je n’ai pas reçu le colis à mon adresse.' }),
    }));
    expect(settle).not.toHaveBeenCalled();
  });

  it('does not settle or release funds when an administrator rejects a proof', async () => {
    const confirmation = {
      id: 'confirmation-1',
      status: 'AWAITING_CUSTOMER',
      order: { ...order },
    };
    const tx = {
      deliveryConfirmation: {
        findUnique: jest.fn().mockResolvedValue(confirmation),
        update: jest.fn().mockResolvedValue({ ...confirmation, status: 'REJECTED' }),
      },
      notification: { create: jest.fn().mockResolvedValue({}) },
      orderAudit: { create: jest.fn().mockResolvedValue({}) },
    };
    const service = new DeliveryService({
      $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    } as unknown as PrismaService);
    const settle = jest.spyOn(service as any, 'settleDelivery');

    await service.reviewDeliveryConfirmation(
      { id: 'admin-1', role: Role.ADMIN } as any,
      'order-1',
      'REJECT',
      'La photo ne permet pas de vérifier la remise.',
    );

    expect(tx.deliveryConfirmation.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'REJECTED', reviewedById: 'admin-1' }),
    }));
    expect(settle).not.toHaveBeenCalled();
  });

  it('reopens a closed rejected case cleanly when the assigned driver submits a new proof', async () => {
    const tx = {
      order: { findUnique: jest.fn().mockResolvedValue(order) },
      deliveryConfirmation: {
        findUnique: jest.fn().mockResolvedValue({ id: 'confirmation-1', status: 'CLOSED' }),
        upsert: jest.fn().mockResolvedValue({ id: 'confirmation-1', status: 'AWAITING_CUSTOMER' }),
      },
      deliveryAuthorization: {
        findFirst: jest.fn().mockResolvedValue({ id: 'authorization-2', version: 2, latitude: 12, longitude: -8 }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      deliveryProof: { findUnique: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ id: 'proof-new', createdAt: new Date(), capturedAt: new Date() }) },
      notification: { create: jest.fn().mockResolvedValue({}) },
      orderAudit: { create: jest.fn().mockResolvedValue({}) },
    };
    const service = new DeliveryService({
      $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    } as unknown as PrismaService);

    await service.submitUnattendedDeliveryProof(
      { id: 'driver-1', role: Role.DRIVER } as any,
      'order-1',
      { filename: 'new-proof-key', mimetype: 'image/jpeg', size: 1234 },
      { latitude: 12, longitude: -8, capturedAt: new Date(), attestation: 'Nouvelle preuve de dépôt vérifiable à la réception.', idempotencyKey: 'proof-order1-key-0003' },
    );

    expect(tx.deliveryConfirmation.upsert).toHaveBeenCalledWith(expect.objectContaining({
      update: expect.objectContaining({
        status: 'AWAITING_CUSTOMER',
        reviewedById: null,
        reviewedAt: null,
        closedById: null,
        closedAt: null,
        reviewNote: null,
      }),
    }));
  });

  it('settles only after an explicit administrator approval of the disputed proof', async () => {
    const confirmation = {
      id: 'confirmation-1',
      status: 'DISPUTED',
      method: 'UNATTENDED_DEPOSIT',
      order: { ...order },
    };
    const delivered = { ...order, status: OrderStatus.DELIVERED };
    const tx = {
      deliveryConfirmation: {
        findUnique: jest.fn().mockResolvedValue(confirmation),
        update: jest.fn().mockResolvedValue({ ...confirmation, status: 'APPROVED' }),
      },
      deliveryProof: { findFirst: jest.fn().mockResolvedValue({ id: 'proof-1' }) },
      notification: { create: jest.fn().mockResolvedValue({}) },
      orderAudit: { create: jest.fn().mockResolvedValue({}) },
    };
    const service = new DeliveryService({
      $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    } as unknown as PrismaService);
    const settle = jest.spyOn(service as any, 'settleDelivery').mockResolvedValue(delivered);

    const result = await service.reviewDeliveryConfirmation(
      { id: 'admin-1', role: Role.ADMIN } as any,
      'order-1',
      'APPROVE',
      'La photo, la position et l’attestation ont été vérifiées.',
    );

    expect(settle).toHaveBeenCalledTimes(1);
    expect(settle).toHaveBeenCalledWith(tx, 'order-1', 'UNATTENDED_DEPOSIT');
    expect((result as any).order).toEqual(delivered);
    expect(tx.orderAudit.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: 'DELIVERY_APPROVED', toStatus: OrderStatus.DELIVERED }),
    }));
  });

  it('does not allow a customer to confirm another customer’s order', async () => {
    const tx = { order: { findUnique: jest.fn().mockResolvedValue(order) } };
    const service = new DeliveryService({
      $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    } as unknown as PrismaService);

    await expect(service.confirmDeliveryByCustomer(
      { id: 'customer-2', role: Role.CLIENT } as any,
      'order-1',
    )).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('blocks direct customer confirmation when a delivery dispute is open', async () => {
    const tx = {
      order: { findUnique: jest.fn().mockResolvedValue(order) },
      deliveryConfirmation: { findUnique: jest.fn().mockResolvedValue({ status: 'DISPUTED' }) },
    };
    const service = new DeliveryService({
      $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    } as unknown as PrismaService);

    await expect(service.confirmDeliveryByCustomer(
      { id: 'customer-1', role: Role.CLIENT } as any,
      'order-1',
    )).rejects.toBeInstanceOf(ConflictException);
  });

  it('does not expose proof files to a driver who was replaced', async () => {
    const service = new DeliveryService({
      deliveryProof: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'proof-1',
          confirmation: { orderId: 'order-1', order: { customerId: 'customer-1', driverId: 'driver-current' } },
          storageKey: 'private-key',
          mimeType: 'image/jpeg',
          fileSize: 1234,
        }),
      },
    } as unknown as PrismaService);

    await expect(service.getDeliveryProofFile(
      { id: 'driver-former', role: Role.DRIVER } as any,
      'order-1',
      'proof-1',
    )).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('requires orders.change_order_status permission for admin delivery review', async () => {
    const prisma = { $transaction: jest.fn() };
    const service = new DeliveryService(prisma as unknown as PrismaService);

    await expect(service.reviewDeliveryConfirmation(
      { id: 'admin-restricted', role: Role.ADMIN, permissions: ['products.view_product'] } as any,
      'order-1',
      'APPROVE',
      'Validation sans permission',
    )).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects admin delivery approval when the required proof is missing', async () => {
    const tx = {
      deliveryConfirmation: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'confirmation-1',
          orderId: 'order-1',
          status: 'AWAITING_CUSTOMER',
          method: 'UNATTENDED_DEPOSIT',
          order,
        }),
      },
      deliveryProof: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const service = new DeliveryService({
      $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    } as unknown as PrismaService);

    await expect(service.reviewDeliveryConfirmation(
      { id: 'admin-1', role: Role.ADMIN, permissions: ['orders.change_order_status'] } as any,
      'order-1',
      'APPROVE',
      'Preuve manquante',
    )).rejects.toBeInstanceOf(ConflictException);
  });

  it('allows customer to re-authorize unattended deposit after a rejected confirmation', async () => {
    const tx = {
      order: { findUnique: jest.fn().mockResolvedValue(order) },
      deliveryConfirmation: {
        findUnique: jest.fn().mockResolvedValue({ id: 'conf-1', status: 'REJECTED', submittedAt: new Date(), proofs: [{ id: 'old-proof' }] }),
      },
      deliveryAuthorization: {
        findFirst: jest.fn().mockResolvedValue({ version: 1 }),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        create: jest.fn().mockResolvedValue({ id: 'auth-2', version: 2, status: 'ACTIVE', depositAddress: 'Porte bleue', latitude: null, longitude: null, recipientName: null }),
      },
      orderAudit: { create: jest.fn().mockResolvedValue({}) },
      notification: { create: jest.fn().mockResolvedValue({}) },
    };
    const service = new DeliveryService({
      $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    } as unknown as PrismaService);

    const auth = await service.authorizeUnattendedDeposit(
      { id: 'customer-1', role: Role.CLIENT } as any,
      'order-1',
      { depositAddress: 'Porte bleue' },
    );

    expect(auth.version).toBe(2);
    expect(tx.deliveryAuthorization.create).toHaveBeenCalled();
  });

  it('rejects restricted admin without COD manage permission on cash collection verify', async () => {
    const prisma = { $transaction: jest.fn() };
    const service = new DeliveryService(prisma as unknown as PrismaService);

    await expect(service.verifyCashCollection(
      { id: 'admin-restricted', role: Role.ADMIN, permissions: ['users.view_user'] } as any,
      'collection-1',
    )).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
