import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { OrderStatus, Prisma, Role } from '@prisma/client';
import { publicShopWhere } from '../common/shop-availability';
import { RequestUser } from '../common/types/request-user.type';
import { PrismaService } from '../prisma/prisma.service';

const salesStatuses: OrderStatus[] = [OrderStatus.CONFIRMED, OrderStatus.DELIVERING, OrderStatus.DELIVERED];

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async admin(user: RequestUser, days: number) {
    if (user.role !== Role.ADMIN) throw new ForbiddenException('Réservé aux administrateurs.');
    return this.report(days);
  }

  async shop(user: RequestUser, shopId: string, days: number) {
    const shop = await this.prisma.shop.findUnique({ where: { id: shopId }, select: { userId: true } });
    if (!shop) throw new NotFoundException('Boutique introuvable.');
    if (shop.userId !== user.id) throw new ForbiddenException('Statistiques réservées au propriétaire.');
    return this.report(days, shopId);
  }

  private async report(days: number, shopId?: string) {
    const now = new Date();
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
    const start = new Date(end.getTime() - days * 86_400_000);
    const createdAt = { gte: start, lt: end };
    const orderWhere: Prisma.OrderWhereInput = { createdAt, ...(shopId ? { shopId } : {}) };
    const salesWhere: Prisma.OrderWhereInput = { ...orderWhere, status: { in: salesStatuses } };
    const shopFilter = shopId ? Prisma.sql`AND o."shopId" = ${shopId}` : Prisma.empty;
    const stockFilter = shopId ? Prisma.sql`AND s."id" = ${shopId}` : Prisma.empty;
    const [
      status, payments, sales, products, shops, users, daily, topProducts, recentOrders, recentActivity, stock,
    ] = await this.prisma.$transaction(async (tx) => Promise.all([
      tx.order.groupBy({ by: ['status'], where: orderWhere, _count: { _all: true } }),
      tx.order.groupBy({ by: ['paymentMethod'], where: salesWhere, _count: { _all: true }, _sum: { totalAmount: true } }),
      tx.order.aggregate({ where: salesWhere, _count: { _all: true }, _sum: { totalAmount: true } }),
      tx.product.count({ where: shopId ? { shopId } : {} }),
      shopId ? Promise.resolve(null) : tx.shop.count({ where: publicShopWhere() }),
      shopId ? Promise.resolve(null) : tx.user.count(),
      tx.$queryRaw<Array<{ day: string; orders: number; sales: number; volume: Prisma.Decimal }>>`
        SELECT to_char(o."createdAt", 'YYYY-MM-DD') AS day,
          COUNT(*)::int AS orders,
          COUNT(*) FILTER (WHERE o.status IN ('CONFIRMED', 'DELIVERING', 'DELIVERED'))::int AS sales,
          COALESCE(SUM(o."totalAmount") FILTER (WHERE o.status IN ('CONFIRMED', 'DELIVERING', 'DELIVERED')), 0) AS volume
        FROM "orders" o
        WHERE o."createdAt" >= ${start} AND o."createdAt" < ${end} ${shopFilter}
        GROUP BY 1 ORDER BY 1`,
      tx.$queryRaw<Array<{ id: string; name: string; quantity: number; volume: Prisma.Decimal }>>`
        SELECT p.id, p.name, SUM(i.quantity)::int AS quantity, SUM(i."totalPrice") AS volume
        FROM "order_items" i
        JOIN "orders" o ON o.id = i."orderId"
        JOIN "products" p ON p.id = i."productId"
        WHERE o."createdAt" >= ${start} AND o."createdAt" < ${end}
          AND o.status IN ('CONFIRMED', 'DELIVERING', 'DELIVERED') ${shopFilter}
        GROUP BY p.id, p.name ORDER BY quantity DESC, p.id ASC LIMIT 10`,
      tx.order.findMany({
        where: orderWhere,
        orderBy: { createdAt: 'desc' },
        take: 6,
        select: {
          id: true, status: true, totalAmount: true, createdAt: true,
          customer: { select: { name: true } },
          shop: { select: { name: true } },
        },
      }),
      tx.orderAudit.findMany({
        where: shopId ? { order: { shopId } } : {},
        orderBy: { createdAt: 'desc' },
        take: 8,
        select: {
          id: true, action: true, fromStatus: true, toStatus: true, reason: true, createdAt: true,
          actor: { select: { name: true } },
          order: { select: { id: true, customer: { select: { name: true } } } },
        },
      }),
      tx.$queryRaw<Array<{ empty: number; low: number }>>`
        SELECT COUNT(*) FILTER (WHERE v."stockQty" = 0)::int AS empty,
          COUNT(*) FILTER (WHERE v."stockQty" > 0 AND v."stockQty" <= s."lowStockThreshold")::int AS low
        FROM "product_variants" v
        JOIN "products" p ON p.id = v."productId"
        JOIN "shops" s ON s.id = p."shopId"
        WHERE true ${stockFilter}`,
    ]), { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    const dailyByDate = new Map(daily.map((row) => [row.day, row]));
    const series = Array.from({ length: days }, (_, index) => {
      const date = new Date(start.getTime() + index * 86_400_000).toISOString().slice(0, 10);
      const row = dailyByDate.get(date);
      return { date, orders: row?.orders ?? 0, sales: row?.sales ?? 0, volume: row ? Number(row.volume) : 0 };
    });
    return {
      days, start: start.toISOString(), end: end.toISOString(), timeZone: 'UTC',
      summary: {
        orders: status.reduce((sum, row) => sum + row._count._all, 0),
        salesOrders: sales._count._all,
        salesVolume: Number(sales._sum.totalAmount ?? 0),
        products, activeShops: shops, users,
        outOfStock: stock[0].empty, lowStock: stock[0].low,
      },
      status: status.map((row) => ({ status: row.status, count: row._count._all })),
      payments: payments.map((row) => ({ method: row.paymentMethod, count: row._count._all, volume: Number(row._sum.totalAmount ?? 0) })),
      daily: series,
      topProducts: topProducts.map((row) => ({ ...row, volume: Number(row.volume) })),
      recentOrders: recentOrders.map((row) => ({ ...row, totalAmount: Number(row.totalAmount) })),
      recentActivity,
    };
  }
}
