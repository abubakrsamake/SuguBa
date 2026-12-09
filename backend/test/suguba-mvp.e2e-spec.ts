import { Role, OrderStatus, SubscriptionStatus, SellerType, ShopMemberRole } from '@prisma/client';

// Lightweight smoke suite covering the SuguBa business rules without a full Nest app bootstrap.
// It validates the permission catalog and the contract expected by the API rules.

describe('SuguBa MVP smoke', () => {
  it('exposes the expected permission catalog and admin coverage', () => {
    const { PERMISSIONS, ROLE_PERMISSIONS, hasPermission, hasObjectPermission } = require('../src/lib/permissions');

    expect(PERMISSIONS.shops.view_shop).toBe('shops.view_shop');
    expect(PERMISSIONS.products.add_product).toBe('products.add_product');
    expect(ROLE_PERMISSIONS[Role.ADMIN]).toContain(PERMISSIONS.orders.change_order_status);
    expect(ROLE_PERMISSIONS[Role.MERCHANT]).toContain(PERMISSIONS.products.add_product);
    expect(ROLE_PERMISSIONS[Role.CLIENT]).not.toContain(PERMISSIONS.products.add_product);

    expect(hasPermission({ role: Role.ADMIN }, PERMISSIONS.shops.verify_shop)).toBe(true);
    expect(hasPermission({ role: Role.CLIENT }, PERMISSIONS.shops.verify_shop)).toBe(false);
    expect(hasObjectPermission({ id: 'u-1', role: Role.MERCHANT }, PERMISSIONS.shops.change_shop, 'u-1')).toBe(true);
    expect(hasObjectPermission({ id: 'u-1', role: Role.MERCHANT }, PERMISSIONS.shops.change_shop, 'u-2')).toBe(false);
  });

  it('allows only valid order transitions for each role', () => {
    const { canTransitionOrderStatus } = require('../src/lib/permissions');

    expect(canTransitionOrderStatus({ role: Role.CLIENT }, OrderStatus.PENDING, OrderStatus.CANCELLED)).toBe(true);
    expect(canTransitionOrderStatus({ role: Role.CLIENT }, OrderStatus.CONFIRMED, OrderStatus.CANCELLED)).toBe(false);

    expect(canTransitionOrderStatus({ role: Role.MERCHANT, id: 'merchant-1' }, OrderStatus.PENDING, OrderStatus.CONFIRMED, { shopOwnerId: 'merchant-1' })).toBe(true);
    expect(canTransitionOrderStatus({ role: Role.MERCHANT, id: 'merchant-2' }, OrderStatus.PENDING, OrderStatus.CONFIRMED, { shopOwnerId: 'merchant-1' })).toBe(false);

    expect(canTransitionOrderStatus({ role: Role.DRIVER }, OrderStatus.DELIVERING, OrderStatus.DELIVERED)).toBe(true);
    expect(canTransitionOrderStatus({ role: Role.ADMIN }, OrderStatus.PENDING, OrderStatus.CANCELLED)).toBe(true);
    expect(canTransitionOrderStatus({ role: Role.CLIENT }, OrderStatus.PENDING, OrderStatus.CONFIRMED, { shopAccess: true })).toBe(true);
  });

  it('defines distinct effective permissions for shop agents', () => {
    const {
      PERMISSIONS,
      SHOP_MEMBER_PERMISSIONS,
      getEffectiveShopPermissions,
      normalizePermissions,
    } = require('../src/lib/permissions');

    expect(SHOP_MEMBER_PERMISSIONS[ShopMemberRole.SALES_AGENT]).toContain(PERMISSIONS.orders.change_order_status);
    expect(SHOP_MEMBER_PERMISSIONS[ShopMemberRole.SALES_AGENT]).not.toContain(PERMISSIONS.products.change_product);
    expect(SHOP_MEMBER_PERMISSIONS[ShopMemberRole.CATALOG_AGENT]).toContain(PERMISSIONS.products.change_product);
    expect(SHOP_MEMBER_PERMISSIONS[ShopMemberRole.CATALOG_AGENT]).not.toContain(PERMISSIONS.orders.change_order_status);
    expect(getEffectiveShopPermissions(ShopMemberRole.CATALOG_AGENT, [PERMISSIONS.orders.view_order]))
      .toContain(PERMISSIONS.orders.view_order);

    const concatenated = [
      'orders.add_order',
      'orders.cancel_order',
      'orders.change_order_status',
      'orders.view_order',
    ].join('');
    expect(normalizePermissions(concatenated)).toEqual([
      PERMISSIONS.orders.view_order,
      PERMISSIONS.orders.add_order,
      PERMISSIONS.orders.change_order_status,
      PERMISSIONS.orders.cancel_order,
    ]);
    expect(getEffectiveShopPermissions(ShopMemberRole.CATALOG_AGENT, [concatenated]))
      .toContain(PERMISSIONS.orders.add_order);
  });

  it('honors an explicit permission revocation while retaining the legacy role fallback', () => {
    const { PERMISSIONS, hasPermission } = require('../src/lib/permissions');

    expect(hasPermission(
      { role: Role.MERCHANT, permissions: [] },
      PERMISSIONS.products.add_product,
    )).toBe(false);
    expect(hasPermission({ role: Role.MERCHANT }, PERMISSIONS.products.add_product)).toBe(true);
  });

  it('authorizes active shop members without granting inactive ones access', async () => {
    const { assertShopPermission, PERMISSIONS } = require('../src/lib/permissions');
    const prisma = {
      shop: {
        findUnique: jest.fn()
          .mockResolvedValueOnce({
            userId: 'owner-1',
            members: [{ role: ShopMemberRole.SALES_AGENT, customPermissions: [] }],
          })
          .mockResolvedValueOnce({ userId: 'owner-1', members: [] }),
      },
    };
    const agent = { id: 'agent-1', role: Role.CLIENT };

    await expect(assertShopPermission(prisma, agent, 'shop-1', PERMISSIONS.orders.view_order))
      .resolves.toBeUndefined();
    await expect(assertShopPermission(prisma, agent, 'shop-1', PERMISSIONS.products.add_product))
      .rejects.toMatchObject({ status: 403 });
  });

  it('keeps public catalog rules aligned with active subscriptions and verification', () => {
    const publicVisibleShop = {
      isPublished: true,
      isVerified: true,
      subscription: { status: SubscriptionStatus.ACTIVE, endsAt: new Date(Date.now() + 86400000) },
    };
    const expiredShop = {
      isPublished: true,
      isVerified: true,
      subscription: { status: SubscriptionStatus.EXPIRED, endsAt: new Date(Date.now() - 86400000) },
    };

    const canBePublic = (shop: any) =>
      shop.isPublished && shop.isVerified && [SubscriptionStatus.TRIAL, SubscriptionStatus.ACTIVE].includes(shop.subscription.status) && new Date(shop.subscription.endsAt) > new Date();

    expect(canBePublic(publicVisibleShop)).toBe(true);
    expect(canBePublic(expiredShop)).toBe(false);
  });

  it('requires shop and merchant identity to be consistent', () => {
    const merchantView = {
      id: 'merchant-1',
      userId: 'merchant-1',
      role: Role.MERCHANT,
      ownerId: 'merchant-1',
    };

    const { hasObjectPermission } = require('../src/lib/permissions');
    expect(hasObjectPermission(merchantView, 'shops.change_shop', merchantView.ownerId)).toBe(true);
    expect(hasObjectPermission(merchantView, 'shops.change_shop', 'merchant-2')).toBe(false);
  });

  it('respects seller type and address inputs for shop creation contract', () => {
    const { createShopSchema } = require('../src/common/validation/schemas');

    const valid = createShopSchema.parse({
      name: 'Boutique ACI',
      region: 'Bamako',
      neighborhood: 'ACI 2000',
      shopPhone: '+22376123456',
      sellerType: SellerType.RETAIL_SHOP,
    });

    expect(valid.name).toBe('Boutique ACI');
    expect(valid.region).toBe('Bamako');
    expect(valid.neighborhood).toBe('ACI 2000');

    expect(() => createShopSchema.parse({ name: 'X', region: 'Bamako', neighborhood: 'ACI', shopPhone: '' })).toThrow();
  });
});
