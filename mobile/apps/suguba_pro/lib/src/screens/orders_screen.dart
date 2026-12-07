import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';

import '../providers.dart';

class MerchantOrdersScreen extends ConsumerWidget {
  const MerchantOrdersScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final orders = ref.watch(merchantOrdersProvider);
    final shop = ref.watch(activeShopProvider);
    final canTransition = hasShopPermission(
      shop,
      SugubaPermissions.changeOrderStatus,
    );
    return orders.when(
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (error, __) => Center(
        child: Text(error is ApiException ? error.message : error.toString()),
      ),
      data: (items) => RefreshIndicator(
        onRefresh: () => ref.refresh(merchantOrdersProvider.future),
        child: items.isEmpty
            ? ListView(
                children: const [
                  SizedBox(height: 140),
                  Center(child: Text('Aucune commande.')),
                ],
              )
            : ListView.builder(
                itemCount: items.length,
                itemBuilder: (_, index) {
                  final order = items[index];
                  final next = switch (order.status) {
                    'PENDING' => 'CONFIRMED',
                    'CONFIRMED' => 'DELIVERING',
                    'DELIVERING' => 'DELIVERED',
                    _ => null,
                  };
                  return Card(
                    margin: const EdgeInsets.fromLTRB(12, 8, 12, 0),
                    child: ListTile(
                      title: Text(
                        '${formatFcfa(order.totalAmount)} • ${order.status}',
                      ),
                      subtitle: Text(
                        '${order.items.fold<int>(0, (sum, item) => sum + item.quantity)} article(s) • ${order.paymentMethod}',
                      ),
                      trailing: canTransition && next != null
                          ? FilledButton.tonal(
                              onPressed: () =>
                                  _updateStatus(context, ref, order.id, next),
                              child: Text(next),
                            )
                          : const Icon(Icons.chevron_right),
                    ),
                  );
                },
              ),
      ),
    );
  }

  Future<void> _updateStatus(
    BuildContext context,
    WidgetRef ref,
    String orderId,
    String next,
  ) async {
    try {
      await ref
          .read(apiClientProvider)
          .request<void>(
            method: 'PATCH',
            path: '/orders/$orderId/status',
            data: {'status': next},
            parser: (_) {},
          );
      ref.invalidate(merchantOrdersProvider);
    } on ApiException catch (error) {
      if (context.mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(error.message)));
      }
    }
  }
}
