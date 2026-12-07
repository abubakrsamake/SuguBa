import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { Prisma, Role, SubscriptionStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RequestUser } from '../common/types/request-user.type';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { CreateProductVariantDto } from './dto/create-product-variant.dto';
import { PERMISSIONS, assertShopPermission } from '../lib/permissions';
import { isShopPublic, isSubscriptionActive, publicShopWhere } from '../common/shop-availability';

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: { shopId?: string; q?: string; categoryId?: string; page?: number; limit?: number; onlyPublished?: boolean }) {
    const page = Number(query.page ?? 1);
    const limit = Number(query.limit ?? 20);
    const where: any = {};

    if (query.shopId) {
      where.shopId = query.shopId;
    }

    if (query.categoryId) {
      where.categoryId = query.categoryId;
    }

    where.isPublished = true;

    if (query.q) {
      where.OR = [
        { name: { contains: query.q, mode: 'insensitive' } },
        { description: { contains: query.q, mode: 'insensitive' } },
      ];
    }

    where.shop = publicShopWhere();

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: {
          variants: true,
          images: { orderBy: { position: 'asc' } },
          shop: { include: { subscription: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.product.count({ where }),
    ]);

    return { items, total, page, limit };
  }

  async listMerchantProducts(user: RequestUser, query: { q?: string; categoryId?: string; page?: number; limit?: number; onlyPublished?: boolean }) {
    const shops = await this.prisma.shop.findMany({
      where: user.role === Role.ADMIN
        ? {}
        : {
            OR: [
              { userId: user.id },
              { members: { some: { userId: user.id, isActive: true } } },
            ],
          },
      select: { id: true },
    });

    const allowedShopIds: string[] = [];
    for (const shop of shops) {
      try {
        await assertShopPermission(this.prisma, user, shop.id, PERMISSIONS.products.view_product);
        allowedShopIds.push(shop.id);
      } catch (error) {
        if (!(error instanceof ForbiddenException)) throw error;
      }
    }
    if (!allowedShopIds.length) {
      throw new ForbiddenException('Vous ne pouvez consulter les produits d’aucune boutique.');
    }

    const page = Number(query.page ?? 1);
    const limit = Number(query.limit ?? 20);
    const where: Prisma.ProductWhereInput = {
      shopId: { in: allowedShopIds },
    };

    if (query.categoryId) {
      where.categoryId = query.categoryId;
    }

    if (typeof query.onlyPublished === 'boolean') {
      where.isPublished = query.onlyPublished;
    }

    if (query.q) {
      where.OR = [
        { name: { contains: query.q, mode: 'insensitive' } },
        { description: { contains: query.q, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: {
          variants: true,
          images: { orderBy: { position: 'asc' } },
          category: true,
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.product.count({ where }),
    ]);

    return { items, total, page, limit };
  }

  async listByShop(shopId: string, user: RequestUser) {
    const shop = await this.prisma.shop.findUnique({ where: { id: shopId }, include: { subscription: true } });
    if (!shop) throw new NotFoundException('Boutique introuvable.');
    await assertShopPermission(this.prisma, user, shopId, PERMISSIONS.products.view_product);

    return this.prisma.product.findMany({
      where: { shopId },
      include: { variants: true, images: { orderBy: { position: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findById(user: RequestUser, id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        variants: true,
        images: { orderBy: { position: 'asc' } },
        category: true,
        shop: {
          include: {
            subscription: true,
          },
        },
      },
    });

    if (!product) {
      throw new NotFoundException('Produit introuvable.');
    }

    if (!product.isPublished || !isShopPublic(product.shop)) {
      await assertShopPermission(this.prisma, user, product.shopId, PERMISSIONS.products.view_product);
    }

    return product;
  }

  async create(user: RequestUser, dto: CreateProductDto) {
    const shop = dto.shopId
      ? { id: dto.shopId }
      : await this.findAccessibleShop(user, PERMISSIONS.products.add_product);
    if (dto.shopId) {
      await assertShopPermission(this.prisma, user, dto.shopId, PERMISSIONS.products.add_product);
    }
    const shopWithProducts = await this.prisma.shop.findUnique({
      where: { id: shop.id },
      include: { subscription: true, products: true },
    });

    if (!shopWithProducts) throw new NotFoundException('Boutique introuvable.');
    this.assertActiveSubscription(shopWithProducts.subscription);
    this.ensureProductQuota(shopWithProducts);

    const slugExists = await this.prisma.product.findFirst({
      where: { shopId: shop.id, slug: dto.slug },
    });
    if (slugExists) {
      throw new ConflictException('Ce slug de produit est déjà utilisé dans cette boutique.');
    }

    const variantSkus = (dto.variants ?? [])
      .map((variant) => variant.sku)
      .filter((sku): sku is string => typeof sku === 'string' && sku.trim().length > 0);

    if (variantSkus.length) {
      const existingSku = await this.prisma.productVariant.findFirst({
        where: { sku: { in: variantSkus } },
      });
      if (existingSku) {
        throw new ConflictException(`Le SKU ${existingSku.sku} est déjà utilisé.`);
      }
    }

    return this.prisma.product.create({
      data: {
        shopId: shop.id,
        categoryId: dto.categoryId || null,
        name: dto.name,
        slug: dto.slug,
        description: dto.description ?? null,
        minOrderQty: dto.minOrderQty ?? 1,
        isPublished: dto.isPublished ?? false,
        variants: {
          create: dto.variants.map((variant) => ({
            size: variant.size || null,
            color: variant.color || null,
            sku: variant.sku || null,
            price: new Prisma.Decimal(Number(variant.price)),
            stockQty: variant.stockQty,
          })),
        },
        images: {
          create: (dto.images ?? []).map((image) => ({
            url: image.url,
            position: image.position ?? 0,
          })),
        },
      },
      include: {
        variants: true,
        images: { orderBy: { position: 'asc' } },
      },
    });
  }

  async update(user: RequestUser, productId: string, dto: UpdateProductDto) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      include: { shop: { include: { subscription: true } } },
    });

    if (!product) throw new NotFoundException('Produit introuvable.');
    await assertShopPermission(this.prisma, user, product.shopId, PERMISSIONS.products.change_product);

    const nextPublishedState = dto.isPublished ?? product.isPublished;
    if (nextPublishedState && !isSubscriptionActive(product.shop.subscription)) {
      throw new ForbiddenException(
        'Cette boutique doit disposer d’un abonnement actif avant de publier le produit.',
      );
    }

    if (dto.slug) {
      const slugExists = await this.prisma.product.findFirst({
        where: { shopId: product.shopId, slug: dto.slug },
      });
      if (slugExists && slugExists.id !== productId) {
        throw new ConflictException('Ce slug de produit est déjà utilisé dans cette boutique.');
      }
    }

    if (nextPublishedState) {
      const productCount = await this.prisma.product.count({ where: { shopId: product.shopId, isPublished: true } });
      const maxProducts = product.shop.subscription?.maxProducts ?? 0;
      if (productCount >= maxProducts && !product.isPublished) {
        throw new ForbiddenException('PRODUCT_LIMIT_REACHED');
      }
    }

    return this.prisma.product.update({
      where: { id: productId },
      data: {
        categoryId: dto.categoryId ?? undefined,
        name: dto.name,
        slug: dto.slug,
        description: dto.description,
        minOrderQty: dto.minOrderQty,
        isPublished: dto.isPublished,
      },
      include: { variants: true, images: { orderBy: { position: 'asc' } } },
    });
  }

  async remove(user: RequestUser, productId: string) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      include: { shop: { include: { subscription: true } } },
    });

    if (!product) throw new NotFoundException('Produit introuvable.');
    await assertShopPermission(this.prisma, user, product.shopId, PERMISSIONS.products.delete_product);

    await this.prisma.product.delete({ where: { id: productId } });
    return { ok: true };
  }

  async addVariant(user: RequestUser, productId: string, dto: CreateProductVariantDto) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      include: { shop: { include: { subscription: true } }, variants: true },
    });

    if (!product) throw new NotFoundException('Produit introuvable.');
    await assertShopPermission(this.prisma, user, product.shopId, PERMISSIONS.products.change_product);
    this.assertActiveSubscription(product.shop.subscription);

    if (dto.sku) {
      const existingSku = await this.prisma.productVariant.findUnique({ where: { sku: dto.sku } });
      if (existingSku) {
        throw new ConflictException('Ce SKU est déjà utilisé.');
      }
    }

    return this.prisma.productVariant.create({
      data: {
        productId,
        size: dto.size || null,
        color: dto.color || null,
        sku: dto.sku || null,
        price: new Prisma.Decimal(Number(dto.price)),
        stockQty: dto.stockQty,
      },
    });
  }

  async updateVariant(user: RequestUser, productId: string, variantId: string, dto: Partial<CreateProductVariantDto>) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      include: { shop: { include: { subscription: true } }, variants: true },
    });

    if (!product) throw new NotFoundException('Produit introuvable.');
    await assertShopPermission(this.prisma, user, product.shopId, PERMISSIONS.products.change_product);

    const variant = product.variants.find((item) => item.id === variantId);
    if (!variant) {
      throw new NotFoundException('Variante introuvable.');
    }

    if (dto.sku && dto.sku !== variant.sku) {
      const existingSku = await this.prisma.productVariant.findUnique({ where: { sku: dto.sku } });
      if (existingSku && existingSku.id !== variant.id) {
        throw new ConflictException('Ce SKU est déjà utilisé.');
      }
    }

    return this.prisma.productVariant.update({
      where: { id: variantId },
      data: {
        size: dto.size ?? variant.size,
        color: dto.color ?? variant.color,
        sku: dto.sku ?? variant.sku,
        price: dto.price !== undefined ? new Prisma.Decimal(Number(dto.price)) : variant.price,
        stockQty: dto.stockQty ?? variant.stockQty,
      },
    });
  }

  async deleteVariant(user: RequestUser, productId: string, variantId: string) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      include: { shop: { include: { subscription: true } }, variants: true },
    });

    if (!product) throw new NotFoundException('Produit introuvable.');
    await assertShopPermission(this.prisma, user, product.shopId, PERMISSIONS.products.change_product);

    const variant = product.variants.find((item) => item.id === variantId);
    if (!variant) {
      throw new NotFoundException('Variante introuvable.');
    }

    if (product.variants.length <= 1 && product.isPublished) {
      throw new ConflictException('Impossible de supprimer la dernière variante d’un produit publié.');
    }

    await this.prisma.productVariant.delete({ where: { id: variantId } });
    return { ok: true };
  }

  async addImage(user: RequestUser, productId: string, dto: { url: string; position?: number }) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      include: { shop: { include: { subscription: true } }, images: true },
    });

    if (!product) throw new NotFoundException('Produit introuvable.');
    await assertShopPermission(this.prisma, user, product.shopId, PERMISSIONS.products.change_product);

    const position = dto.position ?? product.images.length;
    const nextPosition = Math.max(0, position);

    return this.prisma.productImage.create({
      data: {
        productId,
        url: dto.url,
        position: nextPosition,
      },
    });
  }

  async deleteImage(user: RequestUser, productId: string, imageId: string) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      include: { shop: { include: { subscription: true } }, images: true },
    });

    if (!product) throw new NotFoundException('Produit introuvable.');
    await assertShopPermission(this.prisma, user, product.shopId, PERMISSIONS.products.change_product);

    const image = product.images.find((entry) => entry.id === imageId);
    if (!image) {
      throw new NotFoundException('Image introuvable.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.productImage.delete({ where: { id: imageId } });
      const remaining = await tx.productImage.findMany({
        where: { productId },
        orderBy: { position: 'asc' },
      });

      for (const [index, item] of remaining.entries()) {
        await tx.productImage.update({
          where: { id: item.id },
          data: { position: index },
        });
      }
    });

    return { ok: true };
  }

  private ensureProductQuota(shop: { products: unknown[]; subscription: { maxProducts: number } | null }) {
    if (!shop.subscription) {
      throw new ForbiddenException('La boutique n’a pas d’abonnement actif.');
    }

    if (shop.products.length >= shop.subscription.maxProducts) {
      throw new ForbiddenException('PRODUCT_LIMIT_REACHED');
    }
  }

  private async findAccessibleShop(user: RequestUser, permission: string) {
      const ownedShop = user.role === Role.ADMIN
        ? null
        : await this.prisma.shop.findFirst({ where: { userId: user.id }, select: { id: true } });
      if (ownedShop) {
        return ownedShop;
      }

      const shops = await this.prisma.shop.findMany({
        where: user.role === Role.ADMIN
          ? {}
          : { members: { some: { userId: user.id, isActive: true } } },
        select: { id: true },
        orderBy: { createdAt: 'asc' },
      });
      for (const shop of shops) {
        try {
          await assertShopPermission(this.prisma, user, shop.id, permission);
          return shop;
        } catch (error) {
          if (!(error instanceof ForbiddenException)) throw error;
        }
      }
      throw new ForbiddenException('Vous n’avez accès à aucune boutique pour cette action.');
  }

  private assertActiveSubscription(subscription: { status: SubscriptionStatus; endsAt: Date | null } | null) {
    if (!subscription) {
      throw new ForbiddenException('SUBSCRIPTION_INACTIVE');
    }

    if (!this.isActiveSubscription(subscription)) {
      throw new ForbiddenException('SUBSCRIPTION_INACTIVE');
    }
  }

  private isActiveSubscription(subscription: { status: SubscriptionStatus; endsAt: Date | null } | null): boolean {
    return isSubscriptionActive(subscription);
  }
}
