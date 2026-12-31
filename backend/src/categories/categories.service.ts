import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateCategoryInput,
  UpdateCategoryInput,
} from '../common/validation/schemas';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.category.findMany({
      include: {
        parent: { select: { id: true, name: true } },
        _count: { select: { children: true, products: true } },
      },
      orderBy: [{ parentId: 'asc' }, { name: 'asc' }],
    });
  }

  async create(dto: CreateCategoryInput) {
    const slug = dto.slug || this.slugify(dto.name);
    await this.assertValidParent(dto.parentId, undefined);
    try {
      return await this.prisma.category.create({
        data: {\n          name: dto.name,\n          slug,\n          parentId: dto.parentId || null,\n          attributeTemplates: (dto.attributeTemplates ?? []) as Prisma.InputJsonValue,\n        },
      });
    } catch (error) {
      this.rethrowConflict(error);
    }
  }

  async update(id: string, dto: UpdateCategoryInput) {
    const category = await this.prisma.category.findUnique({ where: { id } });
    if (!category) throw new NotFoundException('Catégorie introuvable.');
    await this.assertValidParent(dto.parentId, id);

    try {
      return await this.prisma.category.update({
        where: { id },
        data: {
          name: dto.name,
          slug: dto.slug || (dto.name ? this.slugify(dto.name) : undefined),
          parentId:
            dto.parentId === undefined ? undefined : dto.parentId || null,\n          attributeTemplates: dto.attributeTemplates === undefined\n            ? undefined\n            : dto.attributeTemplates as Prisma.InputJsonValue,
        },
      });
    } catch (error) {
      this.rethrowConflict(error);
    }
  }

  async remove(id: string) {
    const category = await this.prisma.category.findUnique({
      where: { id },
      select: {
        id: true,
        _count: { select: { children: true, products: true } },
      },
    });
    if (!category) throw new NotFoundException('Catégorie introuvable.');
    if (category._count.children || category._count.products) {
      throw new ConflictException(
        'Déplacez les sous-catégories et produits avant de supprimer cette catégorie.',
      );
    }
    await this.prisma.category.delete({ where: { id } });
    return { ok: true };
  }

  private async assertValidParent(parentId: string | null | undefined, id?: string) {
    if (!parentId) return;
    if (parentId === id) {
      throw new ConflictException('Une catégorie ne peut pas être son propre parent.');
    }
    let currentId: string | null = parentId;
    const visited = new Set<string>();
    while (currentId) {
      if (currentId === id) {
        throw new ConflictException('Cette relation créerait une boucle de catégories.');
      }
      if (visited.has(currentId)) {
        throw new ConflictException('La hiérarchie de catégories contient déjà une boucle.');
      }
      visited.add(currentId);
      const parent: { parentId: string | null } | null =
        await this.prisma.category.findUnique({
          where: { id: currentId },
          select: { parentId: true },
        });
      if (!parent) {
        throw new NotFoundException('Catégorie parente introuvable.');
      }
      currentId = parent.parentId;
    }
  }

  private rethrowConflict(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException('Ce slug de catégorie est déjà utilisé.');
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
