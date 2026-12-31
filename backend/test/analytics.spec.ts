import { Role, ShopMemberRole } from '@prisma/client';
import { AnalyticsService } from '../src/analytics/analytics.service';
import { OrdersService } from '../src/orders/orders.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { ShopsService } from '../src/shops/shops.service';
import { ProductsService } from '../src/products/products.service';

describe('merchant analytics and operations', () => {
  const owner = { id: 'owner', phone: null, role: Role.MERCHANT };
  const other = { id: 'other', phone: null, role: Role.MERCHANT };

  it('only exposes shop statistics to the actual owner', async () => {
    const prisma = { shop: { findUnique: jest.fn().mockResolvedValue({ userId: 'owner' }) } };
    const service = new AnalyticsService(prisma as unknown as PrismaService);
    await expect(service.shop(other, 'shop', 30)).rejects.toMatchObject({ status: 403 });
    await expect(service.admin(other, 30)).rejects.toMatchObject({ status: 403 });
    await expect(service.shop({ ...other, role: Role.ADMIN }, 'shop', 30)).rejects.toMatchObject({ status: 403 });
  });

  it('calculates complete scoped statistics with UTC zero-filled days', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-08T10:00:00Z'));
    try {
      const prisma = {
        shop: { findUnique: jest.fn().mockResolvedValue({ userId: 'owner' }) },
        order: {
          groupBy: jest.fn()
            .mockResolvedValueOnce([{ status: 'PENDING', _count: { _all: 1 } }, { status: 'CONFIRMED', _count: { _all: 2 } }])
            .mockResolvedValueOnce([{ paymentMethod: 'CASH_ON_DELIVERY', _count: { _all: 2 }, _sum: { totalAmount: 300 } }]),
          aggregate: jest.fn().mockResolvedValue({ _count: { _all: 2 }, _sum: { totalAmount: 300 } }),
          findMany: jest.fn().mockResolvedValue([{ id: 'order', totalAmount: '300' }]),
        },
        orderAudit: { findMany: jest.fn().mockResolvedValue([{ id: 'audit' }]) },
        product: { count: jest.fn().mockResolvedValue(4) },
        $queryRaw: jest.fn()
          .mockResolvedValueOnce([{ day: '2026-12-08', orders: 3, sales: 2, volume: 300 }])
          .mockResolvedValueOnce([{ id: 'product', name: 'Produit', quantity: 3, volume: 300 }])
          .mockResolvedValueOnce([{ empty: 1, low: 2 }]),
        $transaction: jest.fn((callback) => callback(prisma)),
      };
      const service = new AnalyticsService(prisma as unknown as PrismaService);
      const report = await service.shop(owner, 'shop', 7);
      expect(report.summary).toMatchObject({ orders: 3, salesOrders: 2, salesVolume: 300, products: 4, outOfStock: 1, lowStock: 2 });
      expect(report.daily).toHaveLength(7);
      expect(report.daily[0]).toEqual({ date: '2026-12-02', orders: 0, sales: 0, volume: 0 });
      expect(report.daily[6]).toEqual({ date: '2026-12-08', orders: 3, sales: 2, volume: 300 });
      expect(report.recentOrders).toEqual([{ id: 'order', totalAmount: 300 }]);
      expect(report.recentActivity).toEqual([{ id: 'audit' }]);
      expect(prisma.order.aggregate).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ shopId: 'shop', status: { in: ['CONFIRMED', 'DELIVERING', 'DELIVERED'] } }),
      }));
      expect(prisma.order.groupBy.mock.calls[0][0].where.shopId).toBe('shop');
      expect(prisma.order.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ shopId: 'shop' }),
      }));
      expect(prisma.orderAudit.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { order: { shopId: 'shop' } },
      }));
    } finally { jest.useRealTimers(); }
  });

  it('requires access to the selected shop and scopes search before pagination', async () => {
    const prisma = {
      shop: { findUnique: jest.fn().mockResolvedValue({ userId: 'owner', members: [] }) },
      order: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
    };
    const service = new OrdersService(prisma as unknown as PrismaService);
    await expect(service.list(other, { shopId: 'shop', q: 'client', page: 2, limit: 20 })).rejects.toMatchObject({ status: 403 });
    await service.list(owner, { shopId: 'shop', q: 'client', page: 2, limit: 20 });
    const query = prisma.order.findMany.mock.calls[0][0];
    expect(query.where.shopId).toBe('shop');
    expect(query.where.AND[0].OR).toEqual(expect.arrayContaining([
      { orderGroupId: 'client' },
      { customer: { name: { contains: 'client', mode: 'insensitive' } } },
    ]));
    expect(query.skip).toBe(20);
  });

  it('restricts CSV to authorized shops and neutralizes spreadsheet formulas', async () => {
    const prisma = {
      shop: { findUnique: jest.fn().mockResolvedValue({ userId: 'owner', members: [] }) },
      order: { findMany: jest.fn().mockResolvedValue([{
        id: 'order', createdAt: new Date('2026-12-08T10:00:00Z'), status: 'PENDING',
        paymentMethod: 'CASH_ON_DELIVERY', totalAmount: 100,
        shop: { name: '=BAD()' }, customer: { name: 'Client, "A"' },
      }]) },
    };
    const service = new OrdersService(prisma as unknown as PrismaService);
    await expect(service.exportCsv(other)).rejects.toMatchObject({ status: 403 });
    await expect(service.exportCsv(other, 'shop')).rejects.toMatchObject({ status: 403 });
    const lines: string[] = [];
    for await (const line of await service.exportCsv(owner, 'shop')) lines.push(line);
    expect(lines[1]).toContain("\"'=BAD()\"");
    expect(lines[1]).toContain('"Client, ""A"""');
    expect(prisma.order.findMany.mock.calls[0][0].where).toEqual({ shopId: 'shop' });
  });

  it('uses the shop threshold for alerts and denies unauthorized agents', async () => {
    const findUnique = jest.fn()
      .mockResolvedValueOnce({ userId: 'owner', members: [{ role: ShopMemberRole.SALES_AGENT, customPermissions: [] }] })
      .mockResolvedValueOnce({ lowStockThreshold: 12 });
    const prisma = {
      shop: { findUnique },
      productVariant: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
    };
    const service = new ShopsService(prisma as unknown as PrismaService, {} as import('../src/notifications/notification-delivery.service').NotificationDeliveryService);
    const result = await service.stockAlerts(other, 'shop', 2, 20);
    expect(result.threshold).toBe(12);
    expect(prisma.productVariant.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { product: { shopId: 'shop' }, stockQty: { lte: 12 } }, skip: 20,
    }));
    findUnique.mockResolvedValueOnce({ userId: 'owner', members: [] });
    await expect(service.stockAlerts(other, 'shop', 1, 20)).rejects.toMatchObject({ status: 403 });
  });

  it('filters merchant products by the authorized shop before pagination', async () => {
    const prisma = {
      shop: {
        findMany: jest.fn().mockResolvedValue([{ id: 'shop' }]),
        findUnique: jest.fn().mockResolvedValue({ userId: 'owner', members: [] }),
      },
      product: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
    };
    const service = new ProductsService(prisma as unknown as PrismaService);
    await expect(service.listMerchantProducts(owner, { shopId: 'other-shop' })).rejects.toMatchObject({ status: 403 });
    await service.listMerchantProducts(owner, { shopId: 'shop', page: 2, limit: 20 });
    expect(prisma.product.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { shopId: 'shop' }, skip: 20, take: 20 }));
  });
});
