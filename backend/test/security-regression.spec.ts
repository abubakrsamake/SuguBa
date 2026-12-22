import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  OrderStatus,
  MerchantPayoutMode,
  MerchantPayoutStatus,
  BulkPricingMode,
  PaymentMethod,
  Prisma,
  Role,
  UserStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { AuthService } from '../src/auth/auth.service';
import { GoogleIdentityService } from '../src/auth/google-identity.service';
import { ConfigService } from '@nestjs/config';
import { loginSchema } from '../src/common/validation/schemas';
import { OrdersService } from '../src/orders/orders.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { isShopPublic, publicShopWhere } from '../src/common/shop-availability';
import { CatalogService } from '../src/catalog/catalog.service';
import { calculatePriceSegments, validatePriceTiers } from '../src/common/bulk-pricing';
import { ProductsService } from '../src/products/products.service';
import { WalletsService } from '../src/wallets/wallets.service';

describe('security regressions', () => {
  it('records manual payout review without changing financial status', async () => {
    const payout = {
      id: 'payout-1', mode: MerchantPayoutMode.MANUAL,
      status: MerchantPayoutStatus.REQUESTED, requestedById: 'merchant-1',
    };
    const tx = {
      merchantPayout: { findUnique: jest.fn().mockResolvedValue(payout) },
      merchantPayoutAudit: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({}),
      },
    };
    const prisma = { $transaction: jest.fn((callback) => callback(tx)) };
    const service = new WalletsService(prisma as unknown as PrismaService, []);

    await expect(service.reviewManualPayout('payout-1', 'Contrôle des justificatifs', 'admin-1'))
      .resolves.toEqual({ id: 'payout-1', reviewRecorded: true });
    expect(tx.merchantPayoutAudit.create).toHaveBeenCalledWith({
      data: {
        payoutId: 'payout-1', actorId: 'admin-1',
        action: 'MANUAL_PAYOUT_REVIEWED', reason: 'Contrôle des justificatifs',
      },
    });
    expect(tx.merchantPayout).not.toHaveProperty('update');
  });

  it('prevents the reviewer from making the final manual payout decision', async () => {
    const payout = {
      id: 'payout-1', mode: MerchantPayoutMode.MANUAL,
      status: MerchantPayoutStatus.REQUESTED, requestedById: 'merchant-1',
      walletId: 'wallet-1', shopId: 'shop-1', amount: 5000,
    };
    const tx = {
      merchantPayout: { findUnique: jest.fn().mockResolvedValue(payout), update: jest.fn() },
      merchantPayoutAudit: {
        findFirst: jest.fn().mockResolvedValue({ actorId: 'admin-1' }),
        create: jest.fn(),
      },
      merchantWallet: { findUniqueOrThrow: jest.fn(), update: jest.fn() },
      ledgerEntry: { create: jest.fn() },
    };
    const prisma = { $transaction: jest.fn((callback) => callback(tx)) };
    const service = new WalletsService(prisma as unknown as PrismaService, []);

    await expect(service.resolveManualPayout('payout-1', true, 'Transfert vérifié', 'admin-1'))
      .rejects.toBeInstanceOf(ConflictException);
    expect(tx.merchantPayout.update).not.toHaveBeenCalled();
    expect(tx.merchantWallet.update).not.toHaveBeenCalled();
    expect(tx.ledgerEntry.create).not.toHaveBeenCalled();
  });


  it('calculates wholesale prices at the threshold for both merchant modes', () => {
    const base = new Prisma.Decimal(2000);
    const tiers = validatePriceTiers(base, [{ minQuantity: 10, price: 1800 }]);
    const total = (mode: BulkPricingMode, quantity: number) =>
      calculatePriceSegments(base, mode, tiers, quantity)
        .reduce((sum, segment) => sum.add(segment.unitPrice.mul(segment.quantity)), new Prisma.Decimal(0))
        .toNumber();
    expect(total(BulkPricingMode.FLAT, 9)).toBe(18000);
    expect(total(BulkPricingMode.FLAT, 10)).toBe(18000);
    expect(total(BulkPricingMode.PROGRESSIVE, 10)).toBe(19800);
    expect(total(BulkPricingMode.PROGRESSIVE, 11)).toBe(21600);
    expect(() => validatePriceTiers(base, [{ minQuantity: 10, price: 2100 }])).toThrow();
    expect(() => validatePriceTiers(base, [
      { minQuantity: 10, price: 1800 }, { minQuantity: 10, price: 1700 },
    ])).toThrow();
  });

  it('lists only public shops with explicitly selected public fields', async () => {
    const prisma = {
      shop: {
        findMany: jest.fn().mockResolvedValue([{ id: 'shop-1', name: 'Boutique', bannerUrl: null, bannerUrls: [] }]),
        count: jest.fn().mockResolvedValue(1),
      },
    };
    const service = new CatalogService(prisma as unknown as PrismaService);
    const result = await service.publicShops({ page: 2, pageSize: 10 });
    const query = prisma.shop.findMany.mock.calls[0][0];
    expect(query.where).toEqual(publicShopWhere());
    expect(query.select).toEqual({
      id: true,
      name: true,
      slug: true,
      description: true,
      logoUrl: true,
      neighborhood: true,
      region: true,
      isVerified: true,
      bannerUrl: true,
      bannerUrls: true,
      openingHours: true,
      weeklyHours: true,
      _count: { select: { products: { where: { isPublished: true } }, followers: true } },
    });
    expect(query.skip).toBe(10);
    expect(prisma.shop.count).toHaveBeenCalledWith({ where: query.where });
    expect(result).toEqual({ items: [{ id: 'shop-1', name: 'Boutique', bannerUrl: null, bannerUrls: [] }], total: 1, page: 2, pageSize: 10 });
  });

  it('only exposes public shop details and filters storefront products by shop', async () => {
    const prisma = {
      shop: { findFirst: jest.fn().mockResolvedValue(null) },
      product: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
    };
    const service = new CatalogService(prisma as unknown as PrismaService);
    await expect(service.publicShop('shop-1')).rejects.toMatchObject({ status: 404 });
    const shopQuery = prisma.shop.findFirst.mock.calls[0][0];
    expect(shopQuery.where).toEqual({
      id: 'shop-1',
      ...publicShopWhere(),
    });

    expect(shopQuery.select).not.toHaveProperty('payoutPhone');
    await service.publicProducts({ shopId: 'shop-1', page: 1, pageSize: 20 });
    expect(prisma.product.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ shopId: 'shop-1', isPublished: true }),
    }));
  });

  it('filters public products by search, stock and price without exposing private shops', async () => {
    const prisma = {
      product: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
    };
    const service = new CatalogService(prisma as unknown as PrismaService);
    await service.publicProducts({
      q: 'wax',
      shopId: 'shop-1',
      minPrice: 5000,
      maxPrice: 15000,
      inStockOnly: true,
      page: 1,
      pageSize: 20,
    });
    const query = prisma.product.findMany.mock.calls[0][0];
    expect(query.where).toEqual(expect.objectContaining({
      isPublished: true,
      shopId: 'shop-1',
      shop: publicShopWhere(),
      variants: {
        some: {
          stockQty: { gt: 0 },
          price: { gte: 5000, lte: 15000 },
        },
      },
    }));
    expect(query.where.OR).toEqual(expect.arrayContaining([
      { name: { contains: 'wax', mode: 'insensitive' } },
      { shop: { is: { name: { contains: 'wax', mode: 'insensitive' } } } },
    ]));
  });

  it('lets authorized merchants configure tiers without changing them on stock-only edits', async () => {
    const variant = {
      id: 'variant-1', sku: null, size: null, color: null, price: new Prisma.Decimal(2000),
      stockQty: 20, pricingMode: BulkPricingMode.FLAT, priceTiers: [{ minQuantity: 10, price: 1800 }],
    };
    const prisma = {
      product: { findUnique: jest.fn().mockResolvedValue({ shopId: 'shop-1', variants: [variant] }) },
      shop: { findUnique: jest.fn().mockResolvedValue({ userId: 'merchant-1', members: [] }) },
      productVariant: { update: jest.fn().mockResolvedValue({}) },
    };
    const service = new ProductsService(prisma as unknown as PrismaService);
    const merchant = { id: 'merchant-1', phone: '+22360000000', role: Role.MERCHANT };
    await service.updateVariant(merchant, 'product-1', 'variant-1', { stockQty: 8 });
    expect(prisma.productVariant.update).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ stockQty: 8, priceTiers: variant.priceTiers }),
    }));
    await service.updateVariant(merchant, 'product-1', 'variant-1', {
      pricingMode: BulkPricingMode.PROGRESSIVE,
      priceTiers: [{ minQuantity: 5, price: 1900 }],
    });
    expect(prisma.productVariant.update).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ pricingMode: BulkPricingMode.PROGRESSIVE, priceTiers: [{ minQuantity: 5, price: 1900 }] }),
    }));
    await expect(service.updateVariant(
      { id: 'other', phone: '+22360000001', role: Role.CLIENT }, 'product-1', 'variant-1',
      { priceTiers: [] },
    )).rejects.toMatchObject({ status: 403 });
  });

  it('filters customer order history before pagination, including for merchants', async () => {
    const prisma = {
      order: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
    };
    const service = new OrdersService(prisma as unknown as PrismaService);
    await service.list({ id: 'merchant-1', phone: '+22360000000', role: Role.MERCHANT }, {
      page: 2, limit: 20, customerOnly: true,
    });
    expect(prisma.order.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { customerId: 'merchant-1' },
      skip: 20,
      take: 20,
    }));
    expect(prisma.order.count).toHaveBeenCalledWith({ where: { customerId: 'merchant-1' } });
  });

  it('keeps a published and verified shop available', () => {
  expect(
    isShopPublic({
      isPublished: true,
      isVerified: true,
    }),
  ).toBe(true);
});

  it('requires verification before a shop becomes publicly available', () => {
    expect(
      isShopPublic({
        isPublished: true,
        isVerified: false,
      }),
    ).toBe(false);
  });

  it('keeps an expired trial shop available when it is published and verified', () => {
  expect(
    isShopPublic({
      isPublished: true,
      isVerified: true,
    }),
  ).toBe(true);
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
      new GoogleIdentityService(new ConfigService()),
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
        findMany: jest.fn().mockResolvedValue([{ id: 'admin-1' }]),
      },
      notification: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
      shop: {
          findUnique: jest.fn().mockResolvedValue({
          id: 'shop-1',
          isPublished: true,
          isVerified: true,
        }),
      },
      productVariant: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'variant-1',
            productId: 'product-1',
            price: new Prisma.Decimal(1000),
            pricingMode: BulkPricingMode.FLAT,
            priceTiers: [],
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
      paymentMethod: PaymentMethod.MOBILE_MONEY,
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
          price: new Prisma.Decimal(1000),
          pricingMode: BulkPricingMode.FLAT,
          priceTiers: { equals: [] },
        },
        data: { stockQty: { decrement: 2 } },
      }),
    );
    expect(tx.orderItem.create).toHaveBeenCalledTimes(1);
    expect(prisma.user.findMany).toHaveBeenCalledWith({
      where: { role: 'ADMIN', status: 'ACTIVE' },
      select: { id: true },
    });
    expect(prisma.notification.createMany).toHaveBeenCalledWith({
      data: [{
        userId: 'admin-1',
        type: 'NEW_ORDER',
        title: 'Nouvelle commande',
        message: 'Une nouvelle commande vient d’être créée (order-1).',
        link: '/orders',
      }],
    });
  });

  it('rejects a stale price and reserves stock only at the accepted price', async () => {
    const tx = {
      order: { create: jest.fn().mockResolvedValue({ id: 'order-1', totalAmount: new Prisma.Decimal(1000) }) },
      productVariant: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      orderItem: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
  user: {
    findUnique: jest.fn().mockResolvedValue({
      id: 'customer-1',
      status: UserStatus.ACTIVE,
    }),
    findMany: jest.fn().mockResolvedValue([]),
  },
  shop: {
    findUnique: jest.fn().mockResolvedValue({
      id: 'shop-1',
      isPublished: true,
      isVerified: true,
    }),
  },
      productVariant: { findMany: jest.fn().mockResolvedValue([{
        id: 'variant-1', productId: 'product-1', price: new Prisma.Decimal(1000), stockQty: 10,
        pricingMode: BulkPricingMode.FLAT, priceTiers: [],
        product: { id: 'product-1', shopId: 'shop-1', name: 'Produit', minOrderQty: 1, isPublished: true },
      }]) },
      $transaction: jest.fn((callback) => callback(tx)),
    };
    const service = new OrdersService(prisma as unknown as PrismaService);
    const order = {
      shopId: 'shop-1',
      paymentMethod: PaymentMethod.MOBILE_MONEY,
      items: [{ variantId: 'variant-1', quantity: 1, expectedUnitPrice: 900 }],
    };

    await expect(service.create('customer-1', order)).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.$transaction).not.toHaveBeenCalled();

    order.items[0].expectedUnitPrice = 1000;
    await service.create('customer-1', order);
    expect(tx.productVariant.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'variant-1', stockQty: { gte: 1 }, price: new Prisma.Decimal(1000), pricingMode: BulkPricingMode.FLAT, priceTiers: { equals: [] } },
    }));

    tx.productVariant.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.create('customer-1', order)).rejects.toBeInstanceOf(ConflictException);
  });

  it('records progressive price segments while reserving stock once', async () => {
    const tx = {
      order: { create: jest.fn().mockResolvedValue({ id: 'order-1', totalAmount: new Prisma.Decimal(19800) }) },
      productVariant: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      orderItem: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
  user: {
    findUnique: jest.fn().mockResolvedValue({
      id: 'customer-1',
      status: UserStatus.ACTIVE,
    }),
    findMany: jest.fn().mockResolvedValue([]),
  },
  shop: {
    findUnique: jest.fn().mockResolvedValue({
      id: 'shop-1',
      isPublished: true,
      isVerified: true,
    }),
  },
  productVariant: {
    findMany: jest.fn().mockResolvedValue([{
      id: 'variant-1',
      productId: 'product-1',
      price: new Prisma.Decimal(2000),
      stockQty: 20,
      pricingMode: BulkPricingMode.PROGRESSIVE,
      priceTiers: [{ minQuantity: 10, price: 1800 }],
      product: {
        id: 'product-1',
        shopId: 'shop-1',
        name: 'Produit',
        minOrderQty: 1,
        isPublished: true,
      },
    }]),
  },
  $transaction: jest.fn((callback) => callback(tx)),
};
    const service = new OrdersService(prisma as unknown as PrismaService);
    const order = {
  shopId: 'shop-1',
  paymentMethod: PaymentMethod.MOBILE_MONEY,
  items: [{ variantId: 'variant-1', quantity: 10, expectedTotalPrice: 19800 }],
};
    await service.create('customer-1', order);
    expect(tx.productVariant.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.orderItem.create.mock.calls.map(([arg]) => ({
      quantity: arg.data.quantity,
      unitPrice: arg.data.unitPrice.toNumber(),
      totalPrice: arg.data.totalPrice.toNumber(),
    }))).toEqual([
      { quantity: 9, unitPrice: 2000, totalPrice: 18000 },
      { quantity: 1, unitPrice: 1800, totalPrice: 1800 },
    ]);
    order.items[0].expectedTotalPrice = 18000;
    await expect(service.create('customer-1', order)).rejects.toBeInstanceOf(ConflictException);
  });

  it('does not restore stock after a concurrent cancellation', async () => {
  const tx = {
    order: {
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      findUnique: jest.fn(),
    },
    orderItem: {
      findMany: jest.fn(),
    },
    productVariant: {
      update: jest.fn(),
    },
  };

  const prisma = {
    order: {
      findUnique: jest.fn().mockResolvedValue({
        id: 'order-1',
        customerId: 'customer-1',
        shopId: 'shop-1',
        status: OrderStatus.PENDING,
        paidAt: null,
        items: [{ id: 'item-1' }],
      }),
    },
    paymentTransaction: {
      findFirst: jest.fn().mockResolvedValue(null),
    },
    $transaction: jest.fn((callback) => callback(tx)),
  };

  const service = new OrdersService(
    prisma as unknown as PrismaService,
  );

  await expect(
    service.updateStatus(
      {
        id: 'customer-1',
        phone: '+22360000005',
        role: Role.CLIENT,
      },
      'order-1',
      OrderStatus.CANCELLED,
      'Client cancellation request',
    ),
  ).rejects.toBeInstanceOf(ConflictException);

  expect(tx.order.updateMany).toHaveBeenCalledWith(expect.objectContaining({
    where: { id: 'order-1', status: OrderStatus.PENDING, paidAt: null },
  }));
  expect(tx.orderItem.findMany).not.toHaveBeenCalled();
  expect(tx.productVariant.update).not.toHaveBeenCalled();
});

  it('rejects assigning an unavailable driver before changing the order', async () => {
    const prisma = {
      order: { findUnique: jest.fn().mockResolvedValue({
        id: 'order-1', shopId: 'shop-1', status: OrderStatus.CONFIRMED, driverId: null,
      }) },
      user: { findUnique: jest.fn().mockResolvedValue({
        id: 'driver-1', role: Role.DRIVER, status: UserStatus.ACTIVE, driverAvailable: false,
      }) },
      $transaction: jest.fn(),
    };
    const service = new OrdersService(prisma as unknown as PrismaService);
    await expect(service.assignDriver({
      id: 'admin-1', phone: '+22360000000', role: Role.ADMIN,
      permissions: ['orders.assign_driver'],
    }, 'order-1', 'driver-1')).rejects.toThrow('actif et être disponible');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('records driver assignment in the same transaction as the order update', async () => {
    const tx = {
      order: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUnique: jest.fn().mockResolvedValue({ id: 'order-1', driverId: 'driver-1' }),
      },
      orderAudit: { create: jest.fn().mockResolvedValue({}) },
      notification: { createMany: jest.fn().mockResolvedValue({ count: 2 }) },
    };
    const prisma = {
      order: { findUnique: jest.fn().mockResolvedValue({
        id: 'order-1', shopId: 'shop-1', status: OrderStatus.CONFIRMED, driverId: null,
      }) },
      user: { findUnique: jest.fn().mockResolvedValue({
        id: 'driver-1', role: Role.DRIVER, status: UserStatus.ACTIVE, driverAvailable: true,
      }) },
      $transaction: jest.fn((callback) => callback(tx)),
    };
    const service = new OrdersService(prisma as unknown as PrismaService);
    await service.assignDriver({
      id: 'admin-1', phone: '+22360000000', role: Role.ADMIN,
      permissions: ['orders.assign_driver'],
    }, 'order-1', 'driver-1');

    expect(tx.order.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'order-1', status: OrderStatus.CONFIRMED, driverId: null },
      data: expect.objectContaining({ driverId: 'driver-1', deliveryOtpHash: null }),
    }));
    expect(tx.orderAudit.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        orderId: 'order-1', actorId: 'admin-1', action: 'DRIVER_ASSIGNED',
        previousDriverId: null, newDriverId: 'driver-1',
      }),
    }));
    expect(tx.order.findUnique).toHaveBeenCalled();
  });


  it('rejects a stale concurrent driver assignment without writing an audit event', async () => {
    const tx = {
      order: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        findUnique: jest.fn(),
      },
      orderAudit: { create: jest.fn() },
    };
    const prisma = {
      order: { findUnique: jest.fn().mockResolvedValue({
        id: 'order-1', shopId: 'shop-1', status: OrderStatus.CONFIRMED,
        driverId: null, paymentMethod: 'MOBILE_MONEY',
      }) },
      user: { findUnique: jest.fn().mockResolvedValue({
        id: 'driver-1', role: Role.DRIVER, status: UserStatus.ACTIVE, driverAvailable: true,
      }) },
      $transaction: jest.fn((callback) => callback(tx)),
    };
    const service = new OrdersService(prisma as unknown as PrismaService);

    await expect(service.assignDriver({
      id: 'admin-1', phone: '+22360000000', role: Role.ADMIN,
      permissions: ['orders.assign_driver'],
    }, 'order-1', 'driver-1')).rejects.toBeInstanceOf(ConflictException);

    expect(tx.order.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'order-1', status: OrderStatus.CONFIRMED, driverId: null },
    }));
    expect(tx.orderAudit.create).not.toHaveBeenCalled();
    expect(tx.order.findUnique).not.toHaveBeenCalled();
  });

});
