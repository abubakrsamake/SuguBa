import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from "@nestjs/common";
import { Permission } from "../../lib/permissions";

export const SHOP_PERMISSION_KEY = "shop_permission";

/**
 * Exige une permission spécifique sur la boutique active (propriétaire ou ShopMember actif).
 * Exemple : @RequireShopPermission(PERMISSIONS.CHANGE_PRODUCT)
 */
export const RequireShopPermission = (permission: Permission) =>
  SetMetadata(SHOP_PERMISSION_KEY, permission);

export type ActiveShopContext = {
  id: string;
  userId: string;
  name: string;
  slug: string;
  isPublished: boolean;
  isVerified: boolean;
  accessRole: "ADMIN" | "OWNER" | "MANAGER" | "SALES_AGENT" | "CATALOG_AGENT";
  permissions: Permission[];
  subscription: {
    plan: string;
    status: string;
    endsAt: Date | null;
    isActive: boolean;
  } | null;
};

/**
 * Injecte la boutique active résolue par ActiveShopGuard.
 * Usage : @CurrentShop() shop: ActiveShopContext ou @CurrentShop('id') shopId: string
 */
export const CurrentShop = createParamDecorator(
  (field: keyof ActiveShopContext | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const activeShop: ActiveShopContext | undefined = request.activeShop;
    if (!activeShop) return undefined;
    return field ? activeShop[field] : activeShop;
  },
);