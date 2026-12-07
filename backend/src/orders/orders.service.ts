import { Injectable, NotFoundException, ForbiddenException, ConflictException, BadRequestException } from '@nestjs/common';
import { Prisma, OrderStatus, Role, SubscriptionStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { RequestUser } from '../common/types/request-user.type';
import { PERMISSIONS, assertShopPermission, canTransitionOrderStatus } from '../lib/permissions';
import { isShopPublic } from '../common/shop-availability';

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: RequestUser, query: { page?: number; limit?: number; status?: string }) {
    const page = Number(query.page ?? 1);
    const limit = Number(query.limit ?? 20);
    const where: any = {};

    if (user.role !== Role.ADMIN && user.role !== Role.DRIVER) {
      const shops = await this.prisma.shop.findMany({
        where: {
          OR: [
            { userId: user.id },
            { members: { some: { userId: user.id, isActive: true } } },
          ],
        },
        select: { id: true },
      });
      const accessibleShopIds: string[] = [];
      for (const shop of shops) {
        try {
          await assertShopPermission(this.prisma, user, shop.id, PERMISSIONS.orders.view_order);
          accessibleShopIds.push(shop.id);
        } catch (error) {
          if (!(error instanceof ForbiddenException)) throw error;
        }
      }
      where.OR = [
        { customerId: user.id },
        ...(accessibleShopIds.length ? [{ shopId: { in: accessibleShopIds } }] : []),
      ];
    }

    if (query.status) {
      where.status = query.status;
    }

    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: { items: true, shop: true },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.order.count({ where }),
    ]);

    return { items, total, page, limit };
  }

  async create(customerId: string, dto: CreateOrderDto) {
    const customer = await this.prisma.user.findUnique({
      where: { id: customerId },
      select: { id: true, status: true },
    });
    if (!customer || customer.status !== 'ACTIVE') {
      throw new ForbiddenException('Le client sélectionné n’est pas actif.');
    }

    const shop = await this.prisma.shop.findUnique({
      where: { id: dto.shopId },
      include: { subscription: true },
    });

    if (!shop) throw new NotFoundException('Boutique introuvable.');
    if (!isShopPublic(shop)) {
      throw new ForbiddenException('Cette boutique n’est pas publiquement disponible.');
    }

    const requestedQuantities = new Map<string, number>();
    for (const item of dto.items) {
      requestedQuantities.set(
        item.variantId,
        (requestedQuantities.get(item.variantId) ?? 0) + item.quantity,
      );
    }

    const variantIds = [...requestedQuantities.keys()];
    const variants = await this.prisma.productVariant.findMany({
      where: { id: { in: variantIds } },
      include: { product: true },
    });

    if (variants.length !== variantIds.length) {
      const missing = variantIds.filter((id) => !variants.some((variant) => variant.id === id));
      throw new NotFoundException(`Variantes introuvables: ${missing.join(', ')}`);
    }

    const variantMap = new Map(variants.map((variant) => [variant.id, variant]));
    const itemsWithValidation = variantIds.map((variantId) => {
      const variant = variantMap.get(variantId);
      const quantity = requestedQuantities.get(variantId)!;
      if (!variant) {
        throw new NotFoundException(`Variation ${variantId} introuvable.`);
      }
      if (variant.product.shopId !== shop.id) {
        throw new BadRequestException(`La variation ${variantId} ne correspond pas à cette boutique.`);
      }
      if (!variant.product.isPublished) {
        throw new ForbiddenException(`Le produit de la variante ${variant.id} n’est pas disponible.`);
      }
      if (quantity < variant.product.minOrderQty) {
        throw new BadRequestException(
          `La quantité minimale pour ${variant.product.name} est de ${variant.product.minOrderQty}.`,
        );
      }
      if (variant.stockQty < quantity) {
        throw new ConflictException(`Stock insuffisant pour la variante ${variant.id}.`);
      }
      return {
        variant,
        quantity,
      };
    });

    const total = itemsWithValidation.reduce((sum, { variant, quantity }) => {
      return sum.add(variant.price.mul(quantity));
    }, new Prisma.Decimal(0));

    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.create({
        data: {
          customerId,
          shopId: dto.shopId,
          paymentMethod: dto.paymentMethod,
          paymentReference: dto.paymentReference || null,
          notes: dto.notes || null,
          totalAmount: total,
          status: OrderStatus.PENDING,
        },
      });

      for (const { variant, quantity } of itemsWithValidation) {
        const stockUpdate = await tx.productVariant.updateMany({
          where: { id: variant.id, stockQty: { gte: quantity } },
          data: { stockQty: { decrement: quantity } },
        });
        if (stockUpdate.count !== 1) {
          throw new ConflictException(`Stock insuffisant pour la variante ${variant.id}.`);
        }

        await tx.orderItem.create({
          data: {
            orderId: order.id,
            productId: variant.productId,
            variantId: variant.id,
            quantity,
            unitPrice: variant.price,
            totalPrice: variant.price.mul(quantity),
          },
        });
      }

      return { ...order, totalAmount: Number(order.totalAmount) };
    });
  }

  async findOne(user: RequestUser, orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });

    if (!order) throw new NotFoundException('Commande introuvable.');
    if (order.customerId !== user.id && user.role !== Role.DRIVER) {
      await assertShopPermission(this.prisma, user, order.shopId, PERMISSIONS.orders.view_order);
    }

    return order;
  }

  async getOrderForTransition(orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { shop: { select: { userId: true } } },
    });

    if (!order) {
      throw new NotFoundException('Commande introuvable.');
    }

    return order;
  }

  async updateStatus(user: RequestUser, orderId: string, status: OrderStatus) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });

    if (!order) throw new NotFoundException('Commande introuvable.');
    let allowed: boolean;
    if (order.customerId === user.id) {
      allowed = canTransitionOrderStatus({ ...user, role: Role.CLIENT }, order.status, status);
    } else if (user.role === Role.DRIVER) {
      allowed = canTransitionOrderStatus(user, order.status, status);
    } else {
      const permission = status === OrderStatus.CANCELLED
        ? PERMISSIONS.orders.cancel_order
        : PERMISSIONS.orders.change_order_status;
      await assertShopPermission(this.prisma, user, order.shopId, permission);
      allowed = canTransitionOrderStatus(user, order.status, status, { shopAccess: true });
    }
    if (!allowed) {
      throw new ForbiddenException('Transition de statut non autorisée pour ce rôle.');
    }

    if (status === OrderStatus.CANCELLED) {
      return this.prisma.$transaction(async (tx) => {
        const transition = await tx.order.updateMany({
          where: {
            id: orderId,
            status: order.status,
          },
          data: { status: OrderStatus.CANCELLED, processedById: user.id },
        });
        if (transition.count !== 1) {
          throw new ConflictException('Le statut de la commande a changé. Rechargez puis réessayez.');
        }

        const items = await tx.orderItem.findMany({ where: { orderId } });
        for (const item of items) {
          await tx.productVariant.update({
            where: { id: item.variantId },
            data: { stockQty: { increment: item.quantity } },
          });
        }

        return tx.order.findUnique({
          where: { id: orderId },
          include: { items: true },
        });
      });
    }

    if (order.status === OrderStatus.CANCELLED) {
      throw new BadRequestException('Une commande annulée ne peut pas être réactivée.');
    }

    const transition = await this.prisma.order.updateMany({
      where: { id: orderId, status: order.status },
      data: { status, processedById: user.id },
    });
    if (transition.count !== 1) {
      throw new ConflictException('Le statut de la commande a changé. Rechargez puis réessayez.');
    }
    return this.prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  }
}
