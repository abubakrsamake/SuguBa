import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface CreateReviewInput {
  orderId: string;
  rating: number;
  comment?: string;
  productId?: string;
}

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(customerId: string, input: CreateReviewInput) {
    const order = await this.prisma.order.findUnique({
      where: { id: input.orderId },
      include: {
        items: { select: { productId: true } },
        review: { select: { id: true } },
      },
    });

    if (!order) {
      throw new NotFoundException('Commande introuvable');
    }

    if (order.customerId !== customerId) {
      throw new ForbiddenException('Vous ne pouvez évaluer que vos propres commandes');
    }

    if (order.status !== OrderStatus.DELIVERED) {
      throw new BadRequestException(
        'Vous ne pouvez laisser un avis qu’après la livraison de la commande',
      );
    }

    if (order.review) {
      throw new ConflictException('Cette commande a déjà été évaluée');
    }

    let resolvedProductId: string | null = input.productId ?? null;
    if (resolvedProductId) {
      const hasProduct = order.items.some((item) => item.productId === resolvedProductId);
      if (!hasProduct) {
        throw new BadRequestException('Ce produit ne figure pas dans la commande');
      }
    } else if (order.items.length > 0) {
      resolvedProductId = order.items[0].productId;
    }

    return this.prisma.review.create({
      data: {
        orderId: order.id,
        customerId,
        shopId: order.shopId,
        productId: resolvedProductId,
        rating: input.rating,
        comment: input.comment?.trim() || null,
      },
      include: {
        customer: { select: { id: true, name: true } },
      },
    });
  }

  async listByShop(shopId: string, page = 1, limit = 20) {
    const where = { shopId, isVisible: true };
    const [items, total, aggregate] = await Promise.all([
      this.prisma.review.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          customer: { select: { id: true, name: true } },
          product: { select: { id: true, name: true } },
        },
      }),
      this.prisma.review.count({ where }),
      this.prisma.review.aggregate({
        where,
        _avg: { rating: true },
      }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        averageRating: aggregate._avg.rating ? Number(aggregate._avg.rating.toFixed(2)) : 0,
      },
    };
  }

  async listByProduct(productId: string, page = 1, limit = 20) {
    const where = { productId, isVisible: true };
    const [items, total, aggregate] = await Promise.all([
      this.prisma.review.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          customer: { select: { id: true, name: true } },
        },
      }),
      this.prisma.review.count({ where }),
      this.prisma.review.aggregate({
        where,
        _avg: { rating: true },
      }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        averageRating: aggregate._avg.rating ? Number(aggregate._avg.rating.toFixed(2)) : 0,
      },
    };
  }

  async setVisibility(reviewId: string, isVisible: boolean) {
    const existing = await this.prisma.review.findUnique({ where: { id: reviewId } });
    if (!existing) {
      throw new NotFoundException('Avis introuvable');
    }

    return this.prisma.review.update({
      where: { id: reviewId },
      data: { isVisible },
    });
  }
}
