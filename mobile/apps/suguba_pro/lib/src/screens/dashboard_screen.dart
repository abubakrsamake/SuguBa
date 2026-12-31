import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';

import '../providers.dart';
import 'insights_screen.dart';
import 'merchant_home_screen.dart';
import 'messages_screen.dart';
import 'orders_screen.dart';
import 'products_screen.dart';
import 'shop_profile_screen.dart';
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
    if (me == null) return const Scaffold(body: Center(child: CircularProgressIndicator()));
    if (shop == null) {
      return Scaffold(
        appBar: AppBar(title: const Text('SuguBa Pro'), actions: [
          IconButton(tooltip: 'Déconnexion', onPressed: () => ref.read(authControllerProvider.notifier).logout(), icon: const Icon(Icons.logout)),
        ]),
        body: const Center(child: Text('Aucune boutique accessible. Contactez un administrateur.')),
      );
    }

    final owner = PermissionChecker.isOwner(shop);
    final canProducts = hasShopPermission(shop, SugubaPermissions.viewProduct);
    final canOrders = hasShopPermission(shop, SugubaPermissions.viewOrder);
    final canMessages = owner || hasShopPermission(shop, SugubaPermissions.viewMessage);
    final canWallet = owner;
    final pages = <Widget>[
      MerchantHomeScreen(
        key: ValueKey('home-${shop.shopId}'),
        shopId: shop.shopId,
        shopName: shop.shopName,
        onProducts: () => _selectTabForLabel('Produits', shop),
        onOrders: () => _selectTabForLabel('Commandes', shop),
      ),
      if (canProducts) ProductsScreen(key: ValueKey('products-${shop.shopId}')),
      if (canOrders) MerchantOrdersScreen(key: ValueKey('orders-${shop.shopId}'), shopId: shop.shopId),
      if (canWallet) _WalletScreen(shopId: shop.shopId),
    ];
    final destinations = <NavigationDestination>[
      const NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home), label: 'Tableau'),
      if (canProducts) const NavigationDestination(icon: Icon(Icons.sell_outlined), selectedIcon: Icon(Icons.sell), label: 'Produits'),
      if (canOrders) const NavigationDestination(icon: Icon(Icons.receipt_long_outlined), selectedIcon: Icon(Icons.receipt_long), label: 'Commandes'),
      if (canWallet) const NavigationDestination(icon: Icon(Icons.account_balance_wallet_outlined), selectedIcon: Icon(Icons.account_balance_wallet), label: 'Portefeuille'),
    ];

    if (_index >= pages.length) _index = 0;
    return Scaffold(
      appBar: AppBar(
        title: Row(mainAxisSize: MainAxisSize.min, children: [
          const Icon(Icons.storefront, color: Color(0xFFC99A24)),
          const SizedBox(width: 8),
          const Text('SuguBa', style: TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF14764E))),
          const SizedBox(width: 8),
          Flexible(child: Text(shop.shopName, style: Theme.of(context).textTheme.bodySmall, overflow: TextOverflow.ellipsis)),
        ]),
        actions: [
          IconButton(
            tooltip: 'Notifications',
            onPressed: () => ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Les notifications sont accessibles depuis les alertes de commandes et de messages.'))),
            icon: const Icon(Icons.notifications_none),
          ),
          PopupMenuButton<String>(
            tooltip: 'Plus',
            icon: const Icon(Icons.more_vert),
            onSelected: (value) => _openSecondary(value, shop, canMessages),
            itemBuilder: (_) => [
              if (owner) const PopupMenuItem(value: 'insights', child: ListTile(leading: Icon(Icons.query_stats), title: Text('Statistiques'), dense: true)),
              if (owner) const PopupMenuItem(value: 'team', child: ListTile(leading: Icon(Icons.groups_outlined), title: Text('Équipe'), dense: true)),
              if (canMessages) const PopupMenuItem(value: 'messages', child: ListTile(leading: Icon(Icons.forum_outlined), title: Text('Messages'), dense: true)),
              if (owner || hasShopPermission(shop, SugubaPermissions.changeShop))
                const PopupMenuItem(value: 'profile', child: ListTile(leading: Icon(Icons.settings_outlined), title: Text('Profil boutique'), dense: true)),
              const PopupMenuDivider(),
              const PopupMenuItem(value: 'logout', child: ListTile(leading: Icon(Icons.logout), title: Text('Déconnexion'), dense: true)),
            ],
          ),
        ],
      ),
      body: IndexedStack(index: _index, children: pages),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: (index) => setState(() => _index = index),
        destinations: destinations,
      ),
    );
  }

  void _selectTabForLabel(String label, AccessibleShop shop) {
    final destinations = <String>['Tableau'];
    if (hasShopPermission(shop, SugubaPermissions.viewProduct)) destinations.add('Produits');
    if (hasShopPermission(shop, SugubaPermissions.viewOrder)) destinations.add('Commandes');
    if (PermissionChecker.isOwner(shop)) destinations.add('Portefeuille');
    final index = destinations.indexOf(label);
    if (index >= 0 && mounted) setState(() => _index = index);
  }

  void _openSecondary(String value, AccessibleShop shop, bool canMessages) {
    Widget? page;
    switch (value) {
      case 'insights':
        page = InsightsScreen(shopId: shop.shopId);
        break;
      case 'team':
        page = const TeamScreen();
        break;
      case 'messages':
        if (canMessages) {
          page = MessagesScreen(
            shopId: shop.shopId,
            canReply: PermissionChecker.isOwner(shop) || hasShopPermission(shop, SugubaPermissions.replyMessage),
          );
        }
        break;
      case 'profile':
        page = ShopProfileScreen(shopId: shop.shopId);
        break;
      case 'logout':
        ref.read(activeShopIdProvider.notifier).state = null;
        ref.read(authControllerProvider.notifier).logout();
        return;
    }
    if (page != null && mounted) Navigator.push(context, MaterialPageRoute<void>(builder: (_) => page!));
  }
}

final _walletProvider = FutureProvider.autoDispose.family<Map<String, dynamic>, String>((ref, shopId) {
  return ref.read(apiClientProvider).request(
    path: '/merchant/$shopId/wallet',
    parser: (data) => Map<String, dynamic>.from(data as Map),
  );
});

class _WalletScreen extends ConsumerWidget {
  const _WalletScreen({required this.shopId});
  final String shopId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final wallet = ref.watch(_walletProvider(shopId));
    return RefreshIndicator(
      onRefresh: () => ref.refresh(_walletProvider(shopId).future),
      child: ListView(padding: const EdgeInsets.all(16), children: [
        Text('Votre portefeuille', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700)),
        const SizedBox(height: 12),
        wallet.when(
          loading: () => const Padding(padding: EdgeInsets.all(28), child: Center(child: CircularProgressIndicator())),
          error: (error, _) => Card(child: Padding(padding: const EdgeInsets.all(16), child: Column(children: [
            const Text('Impossible de charger le portefeuille.'),
            TextButton(onPressed: () => ref.invalidate(_walletProvider(shopId)), child: const Text('Réessayer')),
          ]))),
          data: (data) => Column(children: [
            _BalanceCard(title: 'Solde disponible', amount: data['availableBalance']),
            const SizedBox(height: 10),
            _BalanceCard(title: 'Solde en attente', amount: data['pendingBalance']),
            const SizedBox(height: 12),
            const Card(child: ListTile(leading: Icon(Icons.info_outline), title: Text('Les montants en attente deviennent disponibles après validation des opérations concernées.'), dense: true)),
          ]),
        ),
      ]),
    );
  }
}

class _BalanceCard extends StatelessWidget {
  const _BalanceCard({required this.title, required this.amount});
  final String title;
  final dynamic amount;
  @override
  Widget build(BuildContext context) {
    final value = amount is num ? amount.toDouble() : double.tryParse('$amount') ?? 0;
    return Card(
      margin: EdgeInsets.zero,
      child: Padding(padding: const EdgeInsets.all(18), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(title, style: Theme.of(context).textTheme.bodyMedium),
        const SizedBox(height: 6),
        Text(formatFcfa(value), style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800, color: const Color(0xFF14764E))),
      ])),
    );
  }
}
