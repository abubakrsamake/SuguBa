import { Prisma, SubscriptionStatus } from '@prisma/client';

type ShopAvailability = {
  isPublished: boolean;
  isVerified: boolean;
  subscription: {
    status: SubscriptionStatus;
    endsAt: Date | null;
  } | null;
};

export function isSubscriptionActive(
  subscription: ShopAvailability['subscription'],
  now = new Date(),
): boolean {
  return Boolean(
    subscription &&
      (subscription.status === SubscriptionStatus.TRIAL ||
        subscription.status === SubscriptionStatus.ACTIVE) &&
      (!subscription.endsAt || subscription.endsAt > now),
  );
}

export function isShopPublic(shop: ShopAvailability, now = new Date()): boolean {
  if (!shop.isPublished || !isSubscriptionActive(shop.subscription, now)) {
    return false;
  }

  return (
    shop.subscription?.status === SubscriptionStatus.TRIAL ||
    (shop.isVerified && shop.subscription?.status === SubscriptionStatus.ACTIVE)
  );
}

export function publicShopWhere(now = new Date()): Prisma.ShopWhereInput {
  return {
    isPublished: true,
    subscription: {
      OR: [{ endsAt: null }, { endsAt: { gt: now } }],
      status: { in: [SubscriptionStatus.TRIAL, SubscriptionStatus.ACTIVE] },
    },
    OR: [
      { subscription: { status: SubscriptionStatus.TRIAL } },
      {
        isVerified: true,
        subscription: { status: SubscriptionStatus.ACTIVE },
      },
    ],
  };
}
