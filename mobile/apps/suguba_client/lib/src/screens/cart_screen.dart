import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';

import '../cart_controller.dart';
import '../providers.dart';

class CartScreen extends ConsumerStatefulWidget {
  const CartScreen({super.key});

  @override
  ConsumerState<CartScreen> createState() => _CartScreenState();
}

class _CartScreenState extends ConsumerState<CartScreen> {
  String _paymentMethod = 'CASH_ON_DELIVERY';
  bool _submitting = false;

  @override
  Widget build(BuildContext context) {
    final cart = ref.watch(cartProvider);
    final total = ref.watch(cartTotalProvider);
    final shopIds = cart.map((line) => line.product.shopId).toSet();
    return Scaffold(
      appBar: AppBar(title: const Text('Panier')),
      body: cart.isEmpty
          ? const Center(child: Text('Votre panier est vide.'))
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                for (final line in cart)
                  Card(
                    child: ListTile(
                      title: Text(line.product.name),
                      subtitle: Text(
                        '${line.variant.size ?? ''} ${line.variant.color ?? ''} • ${formatFcfa(line.variant.price)}',
                      ),
                      trailing: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          DropdownButton<int>(
                            value: line.quantity,
                            items:
                                List.generate(
                                      line.variant.stockQty,
                                      (index) => index + 1,
                                    )
                                    .where(
                                      (quantity) =>
                                          quantity >= line.product.minOrderQty,
                                    )
                                    .map(
                                      (quantity) => DropdownMenuItem(
                                        value: quantity,
                                        child: Text('$quantity'),
                                      ),
                                    )
                                    .toList(),
                            onChanged: (value) {
                              if (value != null) {
                                ref
                                    .read(cartProvider.notifier)
                                    .setQuantity(line.variant.id, value);
                              }
                            },
                          ),
                          IconButton(
                            onPressed: () => ref
                                .read(cartProvider.notifier)
                                .remove(line.variant.id),
                            icon: const Icon(Icons.delete_outline),
                          ),
                        ],
                      ),
                    ),
                  ),
                const SizedBox(height: 16),
                Text(
                  'Paiement',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                RadioListTile<String>(
                  title: const Text('Paiement à la livraison'),
                  value: 'CASH_ON_DELIVERY',
                  groupValue: _paymentMethod,
                  onChanged: (value) => setState(() => _paymentMethod = value!),
                ),
                RadioListTile<String>(
                  title: const Text('Mobile Money'),
                  value: 'MOBILE_MONEY',
                  groupValue: _paymentMethod,
                  onChanged: (value) => setState(() => _paymentMethod = value!),
                ),
                if (shopIds.length > 1)
                  const Card(
                    color: Color(0xFFFFF4E5),
                    child: Padding(
                      padding: EdgeInsets.all(12),
                      child: Text(
                        'Votre panier sera validé en une commande distincte par boutique.',
                      ),
                    ),
                  ),
                const SizedBox(height: 16),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text('Total'),
                    Text(
                      formatFcfa(total),
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                FilledButton(
                  onPressed: _submitting ? null : () => _checkout(cart),
                  child: Text(
                    _submitting ? 'Validation…' : 'Valider la commande',
                  ),
                ),
              ],
            ),
    );
  }

  Future<void> _checkout(List<CartLine> cart) async {
    final client = ref.read(apiClientProvider);
    if (await client.readToken() == null) {
      final loggedIn = await _showLoginDialog(client);
      if (!loggedIn || !mounted) return;
    }
    setState(() => _submitting = true);
    try {
      final grouped = <String, List<CartLine>>{};
      for (final line in cart) {
        grouped.putIfAbsent(line.product.shopId, () => []).add(line);
      }
      for (final entry in grouped.entries) {
        await client.request<void>(
          method: 'POST',
          path: '/orders',
          data: {
            'shopId': entry.key,
            'paymentMethod': _paymentMethod,
            'items': [
              for (final line in entry.value)
                {'variantId': line.variant.id, 'quantity': line.quantity},
            ],
          },
          parser: (_) {},
        );
        for (final line in entry.value) {
          ref.read(cartProvider.notifier).remove(line.variant.id);
        }
      }
      ref.invalidate(clientOrdersProvider);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              grouped.length == 1
                  ? 'Commande enregistrée.'
                  : '${grouped.length} commandes enregistrées.',
            ),
          ),
        );
      }
    } on ApiException catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(error.message)));
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<bool> _showLoginDialog(ApiClient client) async {
    final id = TextEditingController();
    final phone = TextEditingController();
    final password = TextEditingController();
    final result = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Connexion acheteur'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: id,
              decoration: const InputDecoration(
                labelText: 'Identifiant utilisateur',
              ),
            ),
            TextField(
              controller: phone,
              decoration: const InputDecoration(labelText: 'Téléphone'),
            ),
            TextField(
              controller: password,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'Mot de passe'),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Annuler'),
          ),
          FilledButton(
            onPressed: () async {
              try {
                final token = await client.request<String>(
                  method: 'POST',
                  path: '/auth/login',
                  data: {
                    if (id.text.trim().isNotEmpty) 'id': id.text.trim(),
                    if (phone.text.trim().isNotEmpty)
                      'phone': phone.text.trim(),
                    'password': password.text,
                  },
                  parser: (data) =>
                      (data as Map<String, dynamic>)['access_token'] as String,
                );
                await client.saveToken(token);
                if (context.mounted) Navigator.pop(context, true);
              } on ApiException catch (error) {
                if (context.mounted) {
                  ScaffoldMessenger.of(context)
                      .showSnackBar(SnackBar(content: Text(error.message)));
                }
              }
            },
            child: const Text('Se connecter'),
          ),
        ],
      ),
    );
    id.dispose();
    phone.dispose();
    password.dispose();
    return result ?? false;
  }
}
