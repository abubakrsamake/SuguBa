import { Prisma } from '@prisma/client';

type ShopAvailability = {
  isPublished: boolean;
  isVerified: boolean;
};

/** Subscription state no longer participates in public shop availability. */
export function isShopPublic(shop: ShopAvailability, _now = new Date()): boolean {
  return shop.isPublished && shop.isVerified;
}

export function publicShopWhere(_now = new Date()): Prisma.ShopWhereInput {
  return { isPublished: true, isVerified: true };
}
