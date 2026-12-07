import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';

import '../providers.dart';

class OrdersScreen extends ConsumerWidget {
  const OrdersScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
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
                Text(
                  error is ApiException
                      ? error.message
                      : 'Impossible de charger vos commandes.',
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 8),
                TextButton(
                  onPressed: () => ref.invalidate(clientOrdersProvider),
                  child: const Text('Réessayer'),
                ),
              ],
            ),
          ),
        ),
        data: (items) => RefreshIndicator(
          onRefresh: () => ref.refresh(clientOrdersProvider.future),
          child: items.isEmpty
              ? ListView(
                  children: const [
                    SizedBox(height: 160),
                    Center(child: Text('Aucune commande.')),
                  ],
                )
              : ListView.builder(
                  itemCount: items.length,
                  itemBuilder: (_, index) {
                    final order = items[index];
                    return Card(
                      margin: const EdgeInsets.fromLTRB(12, 8, 12, 0),
                      child: ListTile(
                        title: Text(
                          order.shop?.name ??
                              'Commande ${order.id.substring(0, 8)}',
                        ),
                        subtitle: Text(
                          '${order.items.fold<int>(0, (sum, item) => sum + item.quantity)} article(s) • ${formatFcfa(order.totalAmount)}',
                        ),
                        trailing: _OrderStatus(status: order.status),
                      ),
                    );
                  },
                ),
        ),
      ),
    );
  }
}

class _OrderStatus extends StatelessWidget {
  const _OrderStatus({required this.status});

  final String status;

  @override
  Widget build(BuildContext context) =>
      Chip(label: Text(status), visualDensity: VisualDensity.compact);
}
