import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'screens/cart_screen.dart';
import 'screens/catalog_screen.dart';
import 'screens/orders_screen.dart';
import 'screens/product_screen.dart';
import 'screens/shop_screen.dart';
import 'screens/shop_list_screen.dart';
import 'screens/account_screen.dart';
import 'screens/favorites_screen.dart';
import 'screens/messages_screen.dart';
import 'providers.dart';

final routerProvider = Provider<GoRouter>(
  (ref) => GoRouter(
    initialLocation: '/',
    routes: [
      GoRoute(path: '/account', builder: (_, __) => const AccountScreen()),
      GoRoute(path: '/favorites', builder: (_, __) => const FavoritesScreen()),
      GoRoute(
        path: '/messages',
        builder: (_, state) =>
            MessagesScreen(shopId: state.uri.queryParameters['shopId']),
      ),
      StatefulShellRoute.indexedStack(
        builder: (_, __, child) => Scaffold(
          body: child,
          bottomNavigationBar: const _ClientNavigation(),
        ),
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/',
                builder: (_, __) => const CatalogScreen(),
                routes: [
                  GoRoute(
                    path: 'products/:id',
                    builder: (_, state) =>
                        ProductScreen(productId: state.pathParameters['id']!),
                  ),
                ],
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/shops',
                builder: (_, __) => const ShopListScreen(),
                routes: [
                  GoRoute(
                    path: ':id',
                    builder: (_, state) =>
                        ShopScreen(shopId: state.pathParameters['id']!),
                  ),
                ],
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(path: '/cart', builder: (_, __) => const CartScreen()),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/orders',
                builder: (_, __) => const OrdersScreen(),
              ),
            ],
          ),
        ],
      ),
    ],
  ),
);

class SugubaClientApp extends ConsumerStatefulWidget {
  const SugubaClientApp({super.key});

  @override
  ConsumerState<SugubaClientApp> createState() => _SugubaClientAppState();
}

class _SugubaClientAppState extends ConsumerState<SugubaClientApp> {
  StreamSubscription<Map<String, String>>? _notificationSubscription;
  Map<String, String>? _pendingNotification;

  @override
  void initState() {
    super.initState();
    _notificationSubscription = PushNotificationsService.notificationTaps.listen(_handleNotificationTap);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _handleNotificationTap(PushNotificationsService.takeInitialTap() ?? const {});
    });
  }

  @override
  void dispose() {
    _notificationSubscription?.cancel();
    super.dispose();
  }

  void _handleNotificationTap(Map<String, String> data) {
    if (data.isEmpty) return;
    _pendingNotification = data;
    _openPendingNotification();
  }

  void _openPendingNotification() {
    final data = _pendingNotification;
    if (data == null || !mounted) return;
    final link = data['link'];
    if (link == null || link.isEmpty) return;
    final uri = Uri.tryParse('https://suguba.local$link');
    if (uri == null) return;
    final path = uri.path.replaceAll(RegExp(r'^/+|/+
      title: 'SuguBa',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF167A52)),
        useMaterial3: true,
      ),
      routerConfig: ref.watch(routerProvider),
    );
  }
}

class _ClientNavigation extends StatelessWidget {
  const _ClientNavigation();

  @override
  Widget build(BuildContext context) {
    final location = GoRouterState.of(context).uri.path;
    final selected = location.startsWith('/shops')
        ? 1
        : location.startsWith('/cart')
        ? 2
        : location.startsWith('/orders')
        ? 3
        : 0;
    return NavigationBar(
      selectedIndex: selected,
      onDestinationSelected: (index) {
        if (index == 4) {
          context.push('/account');
        } else {
          context.go(['/', '/shops', '/cart', '/orders'][index]);
        }
      },
      destinations: const [
        NavigationDestination(icon: Icon(Icons.storefront), label: 'Catalogue'),
        NavigationDestination(
          icon: Icon(Icons.store_outlined),
          label: 'Boutiques',
        ),
        NavigationDestination(
          icon: Icon(Icons.shopping_bag_outlined),
          label: 'Panier',
        ),
        NavigationDestination(
          icon: Icon(Icons.receipt_long),
          label: 'Commandes',
        ),
        NavigationDestination(
          icon: Icon(Icons.person_outline),
          label: 'Compte',
        ),
      ],
    );
  }
}
), '');
    final router = ref.read(routerProvider);
    _pendingNotification = null;
    if (path == 'orders' || uri.queryParameters['view'] == 'orders' ||
        (uri.queryParameters['conversationId'] ?? '').startsWith('order:')) {
      router.go('/orders');
    } else if (path == 'messages') {
      final shopId = uri.queryParameters['shopId'];
      router.go('/messages${shopId == null ? '' : '?shopId=${Uri.encodeQueryComponent(shopId)}'}');
    } else if (path == 'products' || path.startsWith('products/')) {
      final productId = uri.queryParameters['productId'] ?? (path.startsWith('products/') ? path.split('/').last : null);
      router.go(productId == null ? '/' : '/products/${Uri.encodeComponent(productId)}');
    } else if (path == 'shops' || path.startsWith('shops/')) {
      final shopId = uri.queryParameters['shopId'] ?? (path.startsWith('shops/') ? path.split('/').last : null);
      router.go(shopId == null ? '/shops' : '/shops/${Uri.encodeComponent(shopId)}');
    } else if (path == 'account' || path == 'customers') {
      router.go('/account');
    } else {
      router.go('/');
    }
  }

  @override
  Widget build(BuildContext context) {
    ref.watch(clientRealtimeMessagesProvider);
    return MaterialApp.router(
      title: 'SuguBa',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF167A52)),
        useMaterial3: true,
      ),
      routerConfig: ref.watch(routerProvider),
    );
  }
}

class _ClientNavigation extends StatelessWidget {
  const _ClientNavigation();

  @override
  Widget build(BuildContext context) {
    final location = GoRouterState.of(context).uri.path;
    final selected = location.startsWith('/shops')
        ? 1
        : location.startsWith('/cart')
        ? 2
        : location.startsWith('/orders')
        ? 3
        : 0;
    return NavigationBar(
      selectedIndex: selected,
      onDestinationSelected: (index) {
        if (index == 4) {
          context.push('/account');
        } else {
          context.go(['/', '/shops', '/cart', '/orders'][index]);
        }
      },
      destinations: const [
        NavigationDestination(icon: Icon(Icons.storefront), label: 'Catalogue'),
        NavigationDestination(
          icon: Icon(Icons.store_outlined),
          label: 'Boutiques',
        ),
        NavigationDestination(
          icon: Icon(Icons.shopping_bag_outlined),
          label: 'Panier',
        ),
        NavigationDestination(
          icon: Icon(Icons.receipt_long),
          label: 'Commandes',
        ),
        NavigationDestination(
          icon: Icon(Icons.person_outline),
          label: 'Compte',
        ),
      ],
    );
  }
}
