import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';

import '../providers.dart';
import 'orders_screen.dart';
import 'products_screen.dart';
import 'team_screen.dart';

class DashboardScreen extends ConsumerStatefulWidget {
  const DashboardScreen({super.key});

  @override
  ConsumerState<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends ConsumerState<DashboardScreen> {
  int _index = 0;

  @override
  Widget build(BuildContext context) {
    final me = ref.watch(authControllerProvider).value;
    final shop = ref.watch(activeShopProvider);
    if (me == null) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    if (shop == null) {
      return Scaffold(
        appBar: AppBar(
          title: const Text('SuguBa Pro'),
          actions: [
            IconButton(
              tooltip: 'Déconnexion',
              onPressed: () =>
                  ref.read(authControllerProvider.notifier).logout(),
              icon: const Icon(Icons.logout),
            ),
          ],
        ),
        body: const Center(
          child: Text(
            'Aucune boutique accessible. Contactez un administrateur.',
          ),
        ),
      );
    }
    final canProducts = hasShopPermission(shop, SugubaPermissions.viewProduct);
    final canOrders = hasShopPermission(shop, SugubaPermissions.viewOrder);
    final destinations = <NavigationDestination>[
      if (canProducts)
        const NavigationDestination(
          icon: Icon(Icons.inventory_2_outlined),
          label: 'Produits',
        ),
      if (canOrders)
        const NavigationDestination(
          icon: Icon(Icons.receipt_long),
          label: 'Commandes',
        ),
      if (PermissionChecker.isOwner(shop))
        const NavigationDestination(
          icon: Icon(Icons.groups_outlined),
          label: 'Équipe',
        ),
    ];
    final pages = <Widget>[
      if (canProducts) const ProductsScreen(),
      if (canOrders) const MerchantOrdersScreen(),
      if (PermissionChecker.isOwner(shop)) const TeamScreen(),
    ];
    if (pages.isEmpty) {
      return Scaffold(
        appBar: AppBar(title: Text(shop.shopName)),
        body: const Center(
          child: Text(
            'Votre accès ne contient aucune permission opérationnelle.',
          ),
        ),
      );
    }
    if (_index >= pages.length) _index = 0;

    return Scaffold(
      appBar: AppBar(
        title: DropdownButtonHideUnderline(
          child: DropdownButton<String>(
            value: shop.shopId,
            onChanged: (value) {
              ref.read(activeShopIdProvider.notifier).state = value;
              setState(() => _index = 0);
            },
            items: me.accessibleShops
                .map(
                  (entry) => DropdownMenuItem(
                    value: entry.shopId,
                    child: Text(entry.shopName),
                  ),
                )
                .toList(),
          ),
        ),
        actions: [
          IconButton(
            tooltip: 'Déconnexion',
            onPressed: () async {
              ref.read(activeShopIdProvider.notifier).state = null;
              await ref.read(authControllerProvider.notifier).logout();
            },
            icon: const Icon(Icons.logout),
          ),
        ],
      ),
      body: Column(
        children: [
          _SubscriptionBanner(shop: shop),
          Expanded(child: pages[_index]),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: (index) => setState(() => _index = index),
        destinations: destinations,
      ),
    );
  }
}

class _SubscriptionBanner extends StatelessWidget {
  const _SubscriptionBanner({required this.shop});

  final AccessibleShop shop;

  @override
  Widget build(BuildContext context) {
    final subscription = shop.subscription;
    return Material(
      color: subscription?.status == 'EXPIRED'
          ? Colors.red.shade50
          : Colors.green.shade50,
      child: ListTile(
        dense: true,
        leading: Icon(
          subscription?.isActive == true
              ? Icons.workspace_premium
              : Icons.warning_amber,
        ),
        title: Text(
          '${shop.accessRole} • ${subscription?.status ?? 'AUCUN ABONNEMENT'}',
        ),
        subtitle: Text(
          'Produits: ${subscription?.maxProducts ?? 0} • Agents: ${subscription?.maxAgents ?? 0}',
        ),
      ),
    );
  }
}
