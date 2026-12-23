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

class SugubaClientApp extends ConsumerWidget {
  const SugubaClientApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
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
