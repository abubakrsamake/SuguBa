import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';

import '../providers.dart';

class OrdersScreen extends ConsumerStatefulWidget {
  const OrdersScreen({this.initialOrderId, super.key});
  final String? initialOrderId;

  @override
  ConsumerState<OrdersScreen> createState() => _OrdersScreenState();
}

class _OrdersScreenState extends ConsumerState<OrdersScreen> {
  bool _openedInitialOrder = false;

  Future<void> _openOrder(String id) async {
    try {
      final order = await ref.read(apiClientProvider).request<Map<String, dynamic>>(
        path: '/orders/$id',
        parser: (data) => Map<String, dynamic>.from(data as Map),
      );
      if (!mounted) return;
      final customer = Map<String, dynamic>.from(order['customer'] as Map? ?? const {});
      final items = (order['items'] as List? ?? const [])
          .map((item) => Map<String, dynamic>.from(item as Map))
          .toList();
      await showDialog<void>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: const Text('Détails de la commande'),
          content: SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text('Commande : ${(order['id'] ?? id).toString()}'),
                Text('Statut : ${order['status'] ?? '—'}'),
                if (customer['name'] != null) Text('Boutique / client : ${customer['name']}'),
                const Divider(),
                for (final item in items)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text((item['product'] as Map?)?['name']?.toString() ?? 'Article'),
                    subtitle: Text('Quantité : ${item['quantity'] ?? 1}'),
                    trailing: Text(formatFcfa(double.tryParse('${item['totalPrice'] ?? item['unitPrice'] ?? 0}') ?? 0)),
                  ),
                Text('Total : ${formatFcfa(double.tryParse('${order['totalAmount'] ?? 0}') ?? 0)}'),
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(dialogContext), child: const Text('Fermer')),
          ],
        ),
      );
    } on ApiException catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.message)));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final orders = ref.watch(clientOrdersProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Mes commandes')),
      body: orders.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, __) => Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(error is ApiException ? error.message : 'Impossible de charger vos commandes.', textAlign: TextAlign.center),
                const SizedBox(height: 8),
                TextButton(onPressed: () => ref.invalidate(clientOrdersProvider), child: const Text('Réessayer')),
              ],
            ),
          ),
        ),
        data: (items) {
          final targetId = widget.initialOrderId;
          if (!_openedInitialOrder && targetId != null && targetId.isNotEmpty) {
            _openedInitialOrder = true;
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (mounted) _openOrder(targetId);
            });
          }
          return RefreshIndicator(
            onRefresh: () => ref.refresh(clientOrdersProvider.future),
            child: items.isEmpty
                ? ListView(children: const [SizedBox(height: 160), Center(child: Text('Aucune commande.'))])
                : ListView.builder(
                    itemCount: items.length,
                    itemBuilder: (_, index) {
                      final order = items[index];
                      return Card(
                        margin: const EdgeInsets.fromLTRB(12, 8, 12, 0),
                        child: ListTile(
                          title: Text(order.shop?.name ?? 'Commande ${order.id.substring(0, 8)}'),
                          subtitle: Text('${order.items.fold<int>(0, (sum, item) => sum + item.quantity)} article(s) • ${formatFcfa(order.totalAmount)}'),
                          trailing: _OrderStatus(status: order.status),
                          onTap: () => _openOrder(order.id),
                        ),
                      );
                    },
                  ),
          );
        },
      ),
    );
  }
}

class _OrderStatus extends StatelessWidget {
  const _OrderStatus({required this.status});
  final String status;

  @override
  Widget build(BuildContext context) => Chip(label: Text(status), visualDensity: VisualDensity.compact);
}
