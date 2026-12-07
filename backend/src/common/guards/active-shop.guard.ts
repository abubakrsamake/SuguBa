import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Role, SubscriptionStatus } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import {
  ALL_PERMISSIONS,
  getUserPermissions,
  normalizePermissions,
  Permission,
  SHOP_MEMBER_PERMISSIONS,
} from "../../lib/permissions";
import {
  ActiveShopContext,
  SHOP_PERMISSION_KEY,
} from "../decorators/shop-context.decorator";

@Injectable()
export class ActiveShopGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user as { id?: string; role?: Role } | undefined;

    if (!user?.id || !user?.role) {
      throw new UnauthorizedException("Utilisateur non authentifié.");
    }

    // 1. Résolution du shopId : paramètre de route prioritaire, puis header x-shop-id
    const rawHeader = request.headers["x-shop-id"];
    const headerShopId = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    const shopId =
      request.params?.shopId ||
      request.params?.id ||
      headerShopId ||
      null;

    if (!shopId || typeof shopId !== "string") {
      throw new BadRequestException(
        "Identifiant de boutique manquant (paramètre :shopId ou header x-shop-id).",
      );
    }

    // 2. Récupération de la boutique, de son abonnement et de l'appartenance éventuelle
    const shop = await this.prisma.shop.findUnique({
      where: { id: shopId },
      select: {
        id: true,
        userId: true,
        name: true,
        slug: true,
        isPublished: true,
        isVerified: true,
        subscription: {
          select: {
            plan: true,
            status: true,
            endsAt: true,
          },
        },
        members: {
          where: { userId: user.id, isActive: true },
          select: {
            role: true,
            customPermissions: true,
          },
        },
      },
    });

    if (!shop) {
      throw new NotFoundException("Boutique introuvable.");
    }

    const now = new Date();
    const sub = shop.subscription;
    const formattedSub = sub
      ? {
          plan: sub.plan,
          status: sub.status,
          endsAt: sub.endsAt,
          isActive:
            (sub.status === SubscriptionStatus.ACTIVE ||
              sub.status === SubscriptionStatus.TRIAL) &&
            (sub.endsAt === null || sub.endsAt > now),
        }
      : null;

    // 3. Détermination du rôle d'accès et des permissions effectives sur cette boutique
    let accessRole: ActiveShopContext["accessRole"] | null = null;
    let effectivePermissions: Permission[] = [];

    if (user.role === Role.ADMIN) {
      accessRole = "ADMIN";
      effectivePermissions = [...ALL_PERMISSIONS];
    } else if (shop.userId === user.id) {
      accessRole = "OWNER";
      effectivePermissions = Array.from(ROLE_PERMISSIONS_SAFE(user.role));
    } else {
      const member = ((shop.members ?? []) as Array<{
        role: string;
        customPermissions?: string[] | null;
      }>)[0];

      if (member) {
        accessRole = member.role as ActiveShopContext["accessRole"];
        effectivePermissions = Array.from(
          new Set<Permission>([
            ...(SHOP_MEMBER_PERMISSIONS[
              member.role as keyof typeof SHOP_MEMBER_PERMISSIONS
            ] ?? []),
            ...normalizePermissions(member.customPermissions),
          ] as Permission[]),
        );
      }
    }

    if (!accessRole) {
      throw new ForbiddenException(
        "Vous n'avez aucun accès à cette boutique.",
      );
    }

    // 4. Vérification de la permission décorée si présente
    const requiredPermission =
      this.reflector.getAllAndOverride<Permission | undefined>(
        SHOP_PERMISSION_KEY,
        [context.getHandler(), context.getClass()],
      );

    if (requiredPermission) {
      const normalizedRequiredPermission = normalizePermissions(requiredPermission)[0] ?? requiredPermission;
      if (!effectivePermissions.includes(normalizedRequiredPermission as Permission)) {
        throw new ForbiddenException(
          `Permission refusée sur cette boutique : ${normalizedRequiredPermission}`,
        );
      }
    }

    request.activeShop = {
      id: shop.id,
      userId: shop.userId,
      name: shop.name,
      slug: shop.slug,
      isPublished: shop.isPublished,
      isVerified: shop.isVerified,
      accessRole,
      permissions: effectivePermissions,
      subscription: formattedSub,
    } satisfies ActiveShopContext;

    return true;
  }
}

function ROLE_PERMISSIONS_SAFE(role: Role): Set<Permission> {
  return new Set(getUserPermissions({ role }) as Permission[]);
}