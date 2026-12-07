import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SubscriptionStatus } from '@prisma/client';
import { CatalogQueryDto } from './dto/catalog-query.dto';
import { publicShopWhere } from '../common/shop-availability';

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async publicProducts(query: CatalogQueryDto) {
    const where: any = {
      isPublished: true,
      shop: publicShopWhere(),
    };

    if (query.categoryId) {
      where.categoryId = query.categoryId;
    }

    if (query.neighborhood) {
      where.shop.neighborhood = query.neighborhood;
    }

    if (query.q) {
      where.OR = [
        { name: { contains: query.q, mode: 'insensitive' } },
        { description: { contains: query.q, mode: 'insensitive' } },
      ];
    }

    if (query.inStockOnly) {
      where.variants = {
        some: { stockQty: { gt: 0 } },
      };
    }

    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: {
          variants: true,
          images: { orderBy: { position: 'asc' } },
          category: true,
          shop: { include: { subscription: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.product.count({ where }),
    ]);

    return { items, total, page, pageSize };
  }

  async publicProduct(id: string) {
    const product = await this.prisma.product.findFirst({
      where: {
        id,
        isPublished: true,
        shop: publicShopWhere(),
      },
      include: {
        variants: true,
        images: { orderBy: { position: 'asc' } },
        category: true,
        shop: { include: { subscription: true } },
      },
    });

    if (!product) {
      throw new NotFoundException('Produit public introuvable.');
    }

    return product;
  }
}
