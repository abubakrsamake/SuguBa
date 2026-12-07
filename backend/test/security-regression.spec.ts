import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  OrderStatus,
  PaymentMethod,
  Prisma,
  Role,
  SubscriptionStatus,
  UserStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { AuthService } from '../src/auth/auth.service';
import { loginSchema } from '../src/common/validation/schemas';
import { OrdersService } from '../src/orders/orders.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { isShopPublic } from '../src/common/shop-availability';

describe('security regressions', () => {
  it('keeps a published trial shop available before verification', () => {
    const future = new Date(Date.now() + 60_000);
    expect(
      isShopPublic({
        isPublished: true,
        isVerified: false,
        subscription: { status: SubscriptionStatus.TRIAL, endsAt: future },
      }),
    ).toBe(true);
  });

  it('requires verification when the shop subscription becomes active', () => {
    expect(
      isShopPublic({
        isPublished: true,
        isVerified: false,
        subscription: { status: SubscriptionStatus.ACTIVE, endsAt: null },
      }),
    ).toBe(false);
  });

  it('hides an expired trial shop and its products', () => {
    expect(
      isShopPublic({
        isPublished: true,
        isVerified: true,
        subscription: {
          status: SubscriptionStatus.TRIAL,
          endsAt: new Date(Date.now() - 60_000),
        },
      }),
    ).toBe(false);
  });

  it('requires a password in the login contract', () => {
    expect(loginSchema.safeParse({ phone: '+22360000005' }).success).toBe(false);
    expect(
      loginSchema.safeParse({
        phone: '+22360000005',
        password: 'SuguBa@2026',
      }).success,
    ).toBe(true);
  });

  it('rejects inactive accounts even when the password is correct', async () => {
    const password = 'SuguBa@2026';
    const prisma = {
      user: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'user-1',
          phone: '+22360000005',
          name: 'Inactive User',
          username: null,
          role: Role.CLIENT,
          status: UserStatus.SUSPENDED,
          passwordHash: await bcrypt.hash(password, 4),
        }),
      },
    };
    const service = new AuthService(
      new JwtService(),
      prisma as unknown as PrismaService,
    );

    await expect(
      service.login({ phone: '+22360000005', password }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('aggregates duplicate variants before reserving stock', async () => {
    const tx = {
      order: {
        create: jest.fn().mockResolvedValue({
          id: 'order-1',
          totalAmount: new Prisma.Decimal(2000),
        }),
      },
      productVariant: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      orderItem: {
        create: jest.fn().mockResolvedValue({}),
      },
    };
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'customer-1',
          status: UserStatus.ACTIVE,
        }),
      },
      shop: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'shop-1',
          isPublished: true,
          isVerified: true,
          subscription: {
            status: SubscriptionStatus.ACTIVE,
            endsAt: null,
          },
        }),
      },
      productVariant: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'variant-1',
            productId: 'product-1',
            price: new Prisma.Decimal(1000),
            stockQty: 10,
            product: {
              id: 'product-1',
              shopId: 'shop-1',
              name: 'Produit',
              minOrderQty: 2,
              isPublished: true,
            },
          },
        ]),
      },
      $transaction: jest.fn((callback) => callback(tx)),
    };
    const service = new OrdersService(prisma as unknown as PrismaService);

    await service.create('customer-1', {
      shopId: 'shop-1',
      paymentMethod: PaymentMethod.CASH_ON_DELIVERY,
      items: [
        { variantId: 'variant-1', quantity: 1 },
        { variantId: 'variant-1', quantity: 1 },
      ],
    });

    expect(tx.productVariant.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.productVariant.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'variant-1',
          stockQty: { gte: 2 },
        },
        data: { stockQty: { decrement: 2 } },
      }),
    );
    expect(tx.orderItem.create).toHaveBeenCalledTimes(1);
  });

  it('does not restore stock after a concurrent cancellation', async () => {
    const tx = {
      order: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        findUnique: jest.fn(),
      },
      orderItem: { findMany: jest.fn() },
      productVariant: { update: jest.fn() },
    };
    const prisma = {
      order: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'order-1',
          customerId: 'customer-1',
          shopId: 'shop-1',
          status: OrderStatus.PENDING,
          items: [{ id: 'item-1' }],
        }),
      },
      $transaction: jest.fn((callback) => callback(tx)),
    };
    const service = new OrdersService(prisma as unknown as PrismaService);

    await expect(
      service.updateStatus(
        {
          id: 'customer-1',
          phone: '+22360000005',
          role: Role.CLIENT,
        },
        'order-1',
        OrderStatus.CANCELLED,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.orderItem.findMany).not.toHaveBeenCalled();
    expect(tx.productVariant.update).not.toHaveBeenCalled();
  });
});
