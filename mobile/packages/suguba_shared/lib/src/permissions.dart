import 'models.dart';

abstract final class SugubaPermissions {
  static const viewShop = 'shops.view_shop';
  static const addShop = 'shops.add_shop';
  static const changeShop = 'shops.change_shop';
  static const viewProduct = 'products.view_product';
  static const addProduct = 'products.add_product';
  static const changeProduct = 'products.change_product';
  static const deleteProduct = 'products.delete_product';
  static const viewSubscription = 'subscriptions.view_subscription';
  static const manageSubscription = 'subscriptions.manage_subscription';
  static const viewOrder = 'orders.view_order';
  static const addOrder = 'orders.add_order';
  static const changeOrderStatus = 'orders.change_order_status';
  static const cancelOrder = 'orders.cancel_order';
  static const viewMessage = 'messages.view_message';
  static const replyMessage = 'messages.reply_message';

  static const all = <String>[
    viewShop,
    addShop,
    changeShop,
    viewProduct,
    addProduct,
    changeProduct,
    deleteProduct,
    viewSubscription,
    manageSubscription,
    viewOrder,
    addOrder,
    changeOrderStatus,
    cancelOrder,
    viewMessage,
    replyMessage,
  ];
}

abstract final class PermissionChecker {
  static bool hasShopPermission(AccessibleShop? shop, String permission) {
    return shop?.permissions.contains(permission) ?? false;
  }

  static bool isOwner(AccessibleShop? shop) =>
      shop?.isOwner == true || shop?.accessRole == 'OWNER';

  static bool canEditProducts(AccessibleShop? shop) =>
      hasShopPermission(shop, SugubaPermissions.changeProduct);
}

bool hasShopPermission(AccessibleShop? shop, String permission) =>
    PermissionChecker.hasShopPermission(shop, permission);
