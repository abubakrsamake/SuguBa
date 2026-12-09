import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RequestUser } from '../common/types/request-user.type';
import { PERMISSIONS, assertShopPermission } from '../lib/permissions';

export interface CreateShopCategoryInput {
  name: string;
  slug?: string;
  parentId?: string;
}

export interface UpdateShopCategoryInput {
  name?: string;
  slug?: string;
  parentId?: string | null;
}

@Injectable()
export class ShopCategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async listByShop(shopId: string, user: RequestUser) {
    await assertShopPermission(
      this.prisma,
      user,
      shopId,
      PERMISSIONS.products.view_product,
    );

    return this.prisma.shopCategory.findMany({
      where: { shopId },
      include: {
        parent: { select: { id: true, name: true } },
        _count: { select: { children: true } },
      },
      orderBy: [{ parentId: 'asc' }, { name: 'asc' }],
    });
  }

  async create(shopId: string, user: RequestUser, dto: CreateShopCategoryInput) {
    await assertShopPermission(
      this.prisma,
      user,
      shopId,
      PERMISSIONS.products.change_product,
    );

    const slug = dto.slug || this.slugify(dto.name);
    await this.assertValidParent(shopId, dto.parentId, undefined);

    try {
      return await this.prisma.shopCategory.create({
        data: {
          shopId,
          name: dto.name,
          slug,
          parentId: dto.parentId || null,
        },
      });
    } catch (error) {
      this.rethrowConflict(error);
    }
  }

  async update(
    shopId: string,
    categoryId: string,
    user: RequestUser,
    dto: UpdateShopCategoryInput,
  ) {
    await assertShopPermission(
      this.prisma,
      user,
      shopId,
      PERMISSIONS.products.change_product,
    );

    const category = await this.prisma.shopCategory.findUnique({
      where: { id: categoryId },
    });
    if (!category || category.shopId !== shopId) {
      throw new NotFoundException('Catégorie introuvable.');
    }

    await this.assertValidParent(shopId, dto.parentId, categoryId);

    try {
      return await this.prisma.shopCategory.update({
        where: { id: categoryId },
        data: {
          name: dto.name,
          slug: dto.slug || (dto.name ? this.slugify(dto.name) : undefined),
          parentId:
            dto.parentId === undefined ? undefined : dto.parentId || null,
        },
      });
    } catch (error) {
      this.rethrowConflict(error);
    }
  }

  async remove(shopId: string, categoryId: string, user: RequestUser) {
    await assertShopPermission(
      this.prisma,
      user,
      shopId,
      PERMISSIONS.products.change_product,
    );

    const category = await this.prisma.shopCategory.findUnique({
      where: { id: categoryId },
      select: {
        id: true,
        shopId: true,
        _count: { select: { children: true, products: true } },
      },
    });

    if (!category || category.shopId !== shopId) {
      throw new NotFoundException('Catégorie introuvable.');
    }

    if (category._count.children || category._count.products) {
      throw new ConflictException(
        'Déplacez les sous-catégories et produits avant de supprimer cette catégorie.',
      );
    }

    await this.prisma.shopCategory.delete({ where: { id: categoryId } });
    return { ok: true };
  }

  private async assertValidParent(
    shopId: string,
    parentId: string | null | undefined,
    id?: string,
  ) {
    if (!parentId) return;

    if (parentId === id) {
      throw new ConflictException(
        'Une catégorie ne peut pas être son propre parent.',
      );
    }

    const parent = await this.prisma.shopCategory.findUnique({
      where: { id: parentId },
      select: { shopId: true, parentId: true },
    });

    if (!parent || parent.shopId !== shopId) {
      throw new NotFoundException('Catégorie parente introuvable.');
    }

    let currentId: string | null = parent.parentId;
    const visited = new Set<string>();

    while (currentId) {
      if (currentId === id) {
        throw new ConflictException(
          'Cette relation créerait une boucle de catégories.',
        );
      }
      if (visited.has(currentId)) {
        throw new ConflictException(
          'La hiérarchie de catégories contient déjà une boucle.',
        );
      }
      visited.add(currentId);

      const ancestor = await this.prisma.shopCategory.findUnique({
        where: { id: currentId },
        select: { parentId: true },
      });

      if (!ancestor) {
        throw new NotFoundException('Catégorie ancêtre introuvable.');
      }
      currentId = ancestor.parentId;
    }
  }

  private rethrowConflict(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException('Ce slug de catégorie est déjà utilisé dans cette boutique.');
    }
    throw error;
  }

  private slugify(value: string) {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }
}
