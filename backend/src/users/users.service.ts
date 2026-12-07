import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateUserInput,
  UpdateUserInput,
  UserListQueryInput,
} from '../common/validation/schemas';
import { ROLE_PERMISSIONS } from '../lib/permissions';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: UserListQueryInput) {
    const where: Prisma.UserWhereInput = {};

    if (query.q) {
      where.OR = [
        { name: { contains: query.q, mode: 'insensitive' } },
        { phone: { contains: query.q, mode: 'insensitive' } },
        { username: { contains: query.q, mode: 'insensitive' } },
      ];
    }
    if (query.role) where.role = query.role;
    if (query.status) where.status = query.status as UserStatus;

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          phone: true,
          username: true,
          name: true,
          photoUrl: true,
          role: true,
          status: true,
          isMock: true,
          createdAt: true,
          updatedAt: true,
          _count: { select: { shops: true, shopMemberships: true, customerOrders: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: items.map((user) => ({
        ...user,
        permissions: [...(ROLE_PERMISSIONS[user.role] ?? [])],
      })),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        phone: true,
        username: true,
        name: true,
        photoUrl: true,
        role: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        shops: {
          select: { id: true, name: true, isPublished: true, isVerified: true },
        },
        shopMemberships: {
          select: {
            id: true,
            role: true,
            isActive: true,
            customPermissions: true,
            shop: { select: { id: true, name: true } },
          },
        },
        _count: { select: { customerOrders: true, processedOrders: true } },
      },
    });
    if (!user) throw new NotFoundException('Utilisateur introuvable.');

    return { ...user, permissions: [...(ROLE_PERMISSIONS[user.role] ?? [])] };
  }

  async create(dto: CreateUserInput) {
    await this.assertUniqueIdentity(dto.phone, dto.username);
    const passwordHash = await bcrypt.hash(dto.password, 12);

    return this.prisma.user.create({
      data: {
        phone: dto.phone,
        username: dto.username || null,
        passwordHash,
        name: dto.name,
        role: dto.role,
        status: dto.status as UserStatus,
        photoUrl: dto.photoUrl || null,
        isMock: false,
      },
      select: {
        id: true,
        phone: true,
        username: true,
        name: true,
        role: true,
        status: true,
        createdAt: true,
      },
    });
  }

  async update(id: string, dto: UpdateUserInput) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Utilisateur introuvable.');

    if (dto.phone || dto.username !== undefined) {
      await this.assertUniqueIdentity(dto.phone, dto.username, id);
    }

    return this.prisma.user.update({
      where: { id },
      data: {
        phone: dto.phone,
        username:
          dto.username === undefined ? undefined : dto.username || null,
        name: dto.name,
        role: dto.role,
        status: dto.status as UserStatus | undefined,
        photoUrl:
          dto.photoUrl === undefined ? undefined : dto.photoUrl || null,
        passwordHash: dto.password
          ? await bcrypt.hash(dto.password, 12)
          : undefined,
      },
      select: {
        id: true,
        phone: true,
        username: true,
        name: true,
        role: true,
        status: true,
        updatedAt: true,
      },
    });
  }

  async deactivate(id: string, currentUserId: string) {
    if (id === currentUserId) {
      throw new BadRequestException('Vous ne pouvez pas désactiver votre propre compte.');
    }
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Utilisateur introuvable.');

    return this.prisma.user.update({
      where: { id },
      data: { status: UserStatus.DELETED },
      select: { id: true, status: true },
    });
  }

  private async assertUniqueIdentity(
    phone?: string,
    username?: string | null,
    exceptId?: string,
  ) {
    if (!phone && !username) return;
    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [
          ...(phone ? [{ phone }] : []),
          ...(username ? [{ username }] : []),
        ],
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { phone: true, username: true },
    });
    if (existing?.phone === phone) {
      throw new ConflictException('Ce téléphone est déjà utilisé.');
    }
    if (username && existing?.username === username) {
      throw new ConflictException('Ce pseudo est déjà utilisé.');
    }
  }
}
