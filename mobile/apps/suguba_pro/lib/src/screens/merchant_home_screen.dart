import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';

import '../providers.dart';
import 'products_screen.dart';
import 'stock_alerts_screen.dart';

final _homeAnalyticsProvider = FutureProvider.autoDispose
    .family<Map<String, dynamic>, String>((ref, shopId) {
  return ref.read(apiClientProvider).request(
    path: '/analytics/shops/$shopId',
    queryParameters: {'days': 1},
    parser: (data) => Map<String, dynamic>.from(data as Map),
  );
});

final _homeStockProvider = FutureProvider.autoDispose
    .family<Map<String, dynamic>, String>((ref, shopId) {
  return ref.read(apiClientProvider).request(
    path: '/shops/$shopId/stock-alerts',
    queryParameters: {'page': 1, 'limit': 3},
    parser: (data) => Map<String, dynamic>.from(data as Map),
  );
});

final _homeOrdersProvider = FutureProvider.autoDispose
    .family<Map<String, dynamic>, String>((ref, shopId) {
  return ref.read(apiClientProvider).request(
    path: '/orders',
    queryParameters: {'shopId': shopId, 'page': 1, 'limit': 3},
    parser: (data) => Map<String, dynamic>.from(data as Map),
  );
});

class MerchantHomeScreen extends ConsumerWidget {
  const MerchantHomeScreen({
    required this.shopId,
    required this.shopName,
    required this.onProducts,
    required this.onOrders,
    super.key,
  });

  final String shopId;
  final String shopName;
  final VoidCallback onProducts;
  final VoidCallback onOrders;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final shop = ref.watch(activeShopProvider);
    final analytics = shop != null && PermissionChecker.isOwner(shop) ? ref.watch(_homeAnalyticsProvider(shopId)) : null;
    final stock = ref.watch(_homeStockProvider(shopId));
    final orders = ref.watch(_homeOrdersProvider(shopId));
    final canAdd = hasShopPermission(shop, SugubaPermissions.addProduct);

    return RefreshIndicator(
      onRefresh: () async {
        if (analytics != null) ref.invalidate(_homeAnalyticsProvider(shopId));
        ref.invalidate(_homeStockProvider(shopId));
        ref.invalidate(_homeOrdersProvider(shopId));
        final refreshes = <Future<Object?>>[
          if (analytics != null) ref.read(_homeAnalyticsProvider(shopId).future),
          ref.read(_homeStockProvider(shopId).future),
          ref.read(_homeOrdersProvider(shopId).future),
        ];
        await Future.wait(refreshes);
      },
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
        children: [
          Row(children: [
            CircleAvatar(
              backgroundColor: const Color(0xFFFFF1C7),
              child: const Icon(Icons.storefront, color: Color(0xFF14764E)),
            ),
            const SizedBox(width: 10),
            Expanded(child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Bonjour,', style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: Colors.black54)),
                Text(shopName, maxLines: 1, overflow: TextOverflow.ellipsis,
                  style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700)),
              ],
            )),
          ]),
          const SizedBox(height: 18),
          _SalesCard(report: analytics),
          const SizedBox(height: 16),
          Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
            Expanded(child: FilledButton.icon(
              onPressed: canAdd ? () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const ProductsScreen())) : null,
              icon: const Icon(Icons.add_circle_outline),
              label: const Text('Ajouter un produit'),
              style: FilledButton.styleFrom(
                backgroundColor: const Color(0xFF14764E),
                minimumSize: const Size(0, 52),
                padding: const EdgeInsets.symmetric(horizontal: 10),
              ),
            )),
            const SizedBox(width: 8),
            OutlinedButton(
              onPressed: onProducts,
              style: OutlinedButton.styleFrom(minimumSize: const Size(58, 52), padding: const EdgeInsets.symmetric(horizontal: 12)),
              child: const Icon(Icons.inventory_2_outlined),
            ),
          ]),
          const SizedBox(height: 22),
          _SectionHeading(
            icon: Icons.warning_amber_rounded,
            color: const Color(0xFFC99A24),
            title: 'Alertes de stock',
            action: TextButton(
              onPressed: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => StockAlertsScreen(shopId: shopId))),
              child: const Text('Tout voir'),
            ),
          ),
          _StockPreview(data: stock),
          const SizedBox(height: 18),
          _SectionHeading(
            icon: Icons.assignment_outlined,
            color: const Color(0xFF14764E),
            title: 'Commandes actives',
            action: TextButton(onPressed: onOrders, child: const Text('Tout voir')),
          ),
          _OrdersPreview(data: orders, onTap: onOrders),
        ],
      ),
    );
  }
}

class _SalesCard extends StatelessWidget {
  const _SalesCard({required this.report});
  final AsyncValue<Map<String, dynamic>>? report;

  @override
  Widget build(BuildContext context) {
    final summary = report?.valueOrNull?['summary'];
    final data = summary is Map ? Map<String, dynamic>.from(summary) : <String, dynamic>{};
    final volume = _asDouble(data['salesVolume']);
    final sales = _asDouble(data['salesOrders']).toInt();
    final average = sales == 0 ? 0 : volume / sales;

    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(18),
        gradient: const LinearGradient(
          colors: [Color(0xFF14764E), Color(0xFF0B6041)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
      ),
      child: report == null
          ? const Padding(padding: EdgeInsets.symmetric(vertical: 18), child: Text('Les statistiques détaillées sont réservées au propriétaire.', style: TextStyle(color: Colors.white)))
          : report!.when(
        loading: () => const SizedBox(height: 126, child: Center(child: CircularProgressIndicator(color: Colors.white))),
        error: (_, __) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Chiffre d’affaires du jour', style: TextStyle(color: Colors.white70)),
          const SizedBox(height: 8),
          const Text('Statistiques temporairement indisponibles.', style: TextStyle(color: Colors.white)),
        ]),
        data: (result) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Volume confirmé du jour', style: TextStyle(color: Colors.white70)),
          const SizedBox(height: 5),
          FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerLeft,
            child: Text(formatFcfa(volume), style: const TextStyle(color: Colors.white, fontSize: 30, fontWeight: FontWeight.w800))),
          const SizedBox(height: 14),
          Wrap(spacing: 8, runSpacing: 8, children: [
            _SalesPill(icon: Icons.trending_up, text: 'Commandes : $sales'),
            _SalesPill(icon: Icons.shopping_basket_outlined, text: 'Panier moyen : ${formatFcfa(average)}'),
          ]),
          const SizedBox(height: 8),
          const Text('Commandes confirmées, en livraison et livrées. Ce montant n’est pas un solde encaissé.', style: TextStyle(color: Colors.white70, fontSize: 11)),
        ]),
      ),
    );
  }
}

class _SalesPill extends StatelessWidget {
  const _SalesPill({required this.icon, required this.text});
  final IconData icon;
  final String text;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 6),
    decoration: BoxDecoration(color: Colors.white.withValues(alpha: .16), borderRadius: BorderRadius.circular(20)),
    child: Row(mainAxisSize: MainAxisSize.min, children: [
      Icon(icon, size: 15, color: Colors.white),
      const SizedBox(width: 5),
      Text(text, style: const TextStyle(color: Colors.white, fontSize: 12)),
    ]),
  );
}

class _SectionHeading extends StatelessWidget {
  const _SectionHeading({required this.icon, required this.color, required this.title, required this.action});
  final IconData icon;
  final Color color;
  final String title;
  final Widget action;
  @override
  Widget build(BuildContext context) => Row(children: [
    Icon(icon, color: color),
    const SizedBox(width: 8),
    Expanded(child: Text(title, style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700))),
    action,
  ]);
}

class _StockPreview extends StatelessWidget {
  const _StockPreview({required this.data});
  final AsyncValue<Map<String, dynamic>> data;
  @override
  Widget build(BuildContext context) => data.when(
    loading: () => const LinearProgressIndicator(),
    error: (_, __) => const _CompactMessage('Alertes de stock indisponibles.'),
    data: (result) {
      final rawItems = result['items'];
      final items = rawItems is List ? rawItems.whereType<Map>().toList() : <Map>[];
      if (items.isEmpty) return const _CompactMessage('Aucune alerte de stock.');
      return Card(
        margin: EdgeInsets.zero,
        clipBehavior: Clip.antiAlias,
        child: Column(children: [
          for (var i = 0; i < items.length; i++) ...[
            if (i > 0) const Divider(height: 1),
            ListTile(
              dense: true,
              leading: const Icon(Icons.warning_amber_rounded, color: Color(0xFFC99A24)),
              title: Text('${(items[i]['product'] as Map?)?['name'] ?? 'Produit'}', maxLines: 1, overflow: TextOverflow.ellipsis),
              subtitle: Text('Stock restant : ${items[i]['stockQty'] ?? 0}'),
            ),
          ],
        ]),
      );
    },
  );
}

class _OrdersPreview extends StatelessWidget {
  const _OrdersPreview({required this.data, required this.onTap});
  final AsyncValue<Map<String, dynamic>> data;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => data.when(
    loading: () => const LinearProgressIndicator(),
    error: (_, __) => const _CompactMessage('Commandes indisponibles.'),
    data: (result) {
      final rawItems = result['items'];
      final items = rawItems is List ? rawItems.whereType<Map>().toList() : <Map>[];
      final active = items.where((item) => !['DELIVERED', 'CANCELLED'].contains(item['status'])).toList();
      if (active.isEmpty) return const _CompactMessage('Aucune commande active.');
      return Column(children: [
        for (final order in active.take(3))
          Card(
            margin: const EdgeInsets.only(bottom: 8),
            child: ListTile(
              onTap: onTap,
              title: Text('Commande #${(order['orderNumber'] ?? order['id'] ?? '').toString().substring(0, ((order['orderNumber'] ?? order['id'] ?? '').toString().length).clamp(0, 8))} · ${formatFcfa(_asDouble(order['totalAmount']))}',
                maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600)),
              subtitle: Text('${(order['customer'] as Map?)?['name'] ?? 'Client'} · ${_orderStatus(order['status'] as String? ?? '')}', maxLines: 1, overflow: TextOverflow.ellipsis),
              trailing: const Icon(Icons.chevron_right),
            ),
          ),
      ]);
    },
  );
}

double _asDouble(dynamic value) {
  if (value is num) return value.toDouble();
  if (value is String) {
    final normalized = value.trim().replaceAll(' ', '').replaceAll(',', '.');
    return double.tryParse(normalized) ?? 0;
  }
  return 0;
}

String _orderStatus(String status) => switch (status) {
  'PENDING' => 'En attente',
  'CONFIRMED' => 'Confirmée',
  'DELIVERING' => 'À livrer',
  'DELIVERED' => 'Livrée',
  'CANCELLED' => 'Annulée',
  _ => status,
};

class _CompactMessage extends StatelessWidget {
  const _CompactMessage(this.message);
  final String message;
  @override
  Widget build(BuildContext context) => Card(margin: EdgeInsets.zero, child: Padding(padding: const EdgeInsets.all(14), child: Text(message)));
}
