import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';

import '../providers.dart';
import 'stock_alerts_screen.dart';

class ProductsScreen extends ConsumerStatefulWidget {
  const ProductsScreen({super.key});

  @override
  ConsumerState<ProductsScreen> createState() => _ProductsScreenState();
}

class _ProductsScreenState extends ConsumerState<ProductsScreen> {
  int _page = 1;

  @override
  Widget build(BuildContext context) {
    final products = ref.watch(merchantProductsProvider(_page));
    final shop = ref.watch(activeShopProvider);
    final canAdd = hasShopPermission(shop, SugubaPermissions.addProduct);
    final canChange = hasShopPermission(shop, SugubaPermissions.changeProduct);
    return Scaffold(
      floatingActionButton: canAdd
          ? FloatingActionButton(
              tooltip: 'Ajouter un produit',
              onPressed: () => _showCreateProduct(context, ref),
              child: const Icon(Icons.add),
            )
          : null,
      body: Column(
        children: [
          if (shop != null)
            Align(
              alignment: Alignment.centerRight,
              child: TextButton.icon(
                onPressed: () => Navigator.push(
                  context,
                  MaterialPageRoute<void>(
                    builder: (_) => StockAlertsScreen(shopId: shop.shopId),
                  ),
                ),
                icon: const Icon(Icons.warning_amber),
                label: const Text('Alertes de stock'),
              ),
            ),
          Expanded(
            child: products.when(
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (error, __) => _ScreenError(
                error: error,
                onRetry: () => ref.invalidate(merchantProductsProvider),
              ),
              data: (result) => Column(
                children: [
                  Expanded(
                    child: RefreshIndicator(
                      onRefresh: () =>
                          ref.refresh(merchantProductsProvider(_page).future),
                      child: result.items.isEmpty
                          ? ListView(
                              children: const [
                                SizedBox(height: 140),
                                Center(
                                  child: Text(
                                    'Aucun produit dans cette boutique.',
                                  ),
                                ),
                              ],
                            )
                          : ListView.builder(
                              itemCount: result.items.length,
                              itemBuilder: (_, index) {
                                final product = result.items[index];
                                return Card(
                                  margin: const EdgeInsets.fromLTRB(
                                    12,
                                    8,
                                    12,
                                    0,
                                  ),
                                  child: ExpansionTile(
                                    leading: const Icon(
                                      Icons.inventory_2_outlined,
                                    ),
                                    title: Text(product.name),
                                    subtitle: Text(
                                      product.isPublished
                                          ? 'Publié'
                                          : 'Brouillon',
                                    ),
                                    children: [
                                      for (final variant in product.variants)
                                        ListTile(
                                          title: Text(
                                            [variant.size, variant.color]
                                                .whereType<String>()
                                                .join(' / ')
                                                .ifEmpty('Standard'),
                                          ),
                                          subtitle: Text(
                                            '${formatFcfa(variant.price)} • Stock ${variant.stockQty} • ${variant.priceTiers.length} palier(s)',
                                          ),
                                          trailing: canChange
                                              ? IconButton(
                                                  tooltip:
                                                      'Modifier la variante',
                                                  onPressed: () => _editVariant(
                                                    context,
                                                    ref,
                                                    product,
                                                    variant,
                                                  ),
                                                  icon: const Icon(Icons.edit),
                                                )
                                              : const Icon(
                                                  Icons.visibility_outlined,
                                                ),
                                        ),
                                    ],
                                  ),
                                );
                              },
                            ),
                    ),
                  ),
                  Row(
                    children: [
                      TextButton(
                        onPressed: _page <= 1
                            ? null
                            : () => setState(() => _page--),
                        child: const Text('Précédent'),
                      ),
                      Text('Page $_page · ${result.total} produit(s)'),
                      TextButton(
                        onPressed: _page * 20 >= result.total
                            ? null
                            : () => setState(() => _page++),
                        child: const Text('Suivant'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _showCreateProduct(BuildContext context, WidgetRef ref) async {
    final name = TextEditingController();
    final price = TextEditingController();
    final stock = TextEditingController(text: '1');
    final result = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Nouveau produit'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: name,
              decoration: const InputDecoration(labelText: 'Nom'),
            ),
            TextField(
              controller: price,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'Prix FCFA'),
            ),
            TextField(
              controller: stock,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'Stock'),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: const Text('Annuler'),
          ),
          FilledButton(
            onPressed: () async {
              try {
                final slug = name.text
                    .trim()
                    .toLowerCase()
                    .replaceAll(RegExp(r'[^a-z0-9]+'), '-')
                    .replaceAll(RegExp(r'^-|-$'), '');
                await ref
                    .read(apiClientProvider)
                    .request<void>(
                      method: 'POST',
                      path: '/products',
                      data: {
                        'name': name.text.trim(),
                        'slug': slug,
                        'isPublished': false,
                        'minOrderQty': 1,
                        'variants': [
                          {
                            'price': double.parse(price.text),
                            'stockQty': int.parse(stock.text),
                          },
                        ],
                      },
                      parser: (_) {},
                    );
                if (dialogContext.mounted) Navigator.pop(dialogContext, true);
              } on Object catch (error) {
                if (dialogContext.mounted) {
                  ScaffoldMessenger.of(dialogContext)
                      .showSnackBar(SnackBar(content: Text(_message(error))));
                }
              }
            },
            child: const Text('Créer'),
          ),
        ],
      ),
    );
    name.dispose();
    price.dispose();
    stock.dispose();
    if (result == true) ref.invalidate(merchantProductsProvider);
  }

  Future<void> _editVariant(
    BuildContext context,
    WidgetRef ref,
    Product product,
    ProductVariant variant,
  ) async {
    final stock = TextEditingController(text: '${variant.stockQty}');
    final price = TextEditingController(text: '${variant.price}');
    var pricingMode = variant.pricingMode;
    final tiers = variant.priceTiers
        .map(
          (tier) => (
            quantity: TextEditingController(text: '${tier.minQuantity}'),
            price: TextEditingController(text: '${tier.price}'),
          ),
        )
        .toList();
    final result = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (dialogContext, setDialogState) => AlertDialog(
          title: const Text('Variante'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: price,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'Prix FCFA'),
                ),
                TextField(
                  controller: stock,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'Stock'),
                ),
                DropdownButtonFormField<String>(
                  value: pricingMode,
                  decoration: const InputDecoration(
                    labelText: 'Calcul du prix de gros',
                  ),
                  items: const [
                    DropdownMenuItem(
                      value: 'FLAT',
                      child: Text('Palier sur toutes les unités'),
                    ),
                    DropdownMenuItem(
                      value: 'PROGRESSIVE',
                      child: Text('Par tranches progressives'),
                    ),
                  ],
                  onChanged: (value) =>
                      setDialogState(() => pricingMode = value ?? pricingMode),
                ),
                for (var index = 0; index < tiers.length; index++)
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: tiers[index].quantity,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(
                            labelText: 'Dès quantité',
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: TextField(
                          controller: tiers[index].price,
                          keyboardType: const TextInputType.numberWithOptions(
                            decimal: true,
                          ),
                          decoration: const InputDecoration(
                            labelText: 'Prix unitaire',
                          ),
                        ),
                      ),
                      IconButton(
                        tooltip: 'Retirer le palier',
                        onPressed: () => setDialogState(() {
                          final removed = tiers.removeAt(index);
                          removed.quantity.dispose();
                          removed.price.dispose();
                        }),
                        icon: const Icon(Icons.delete_outline),
                      ),
                    ],
                  ),
                TextButton(
                  onPressed: tiers.length >= 20
                      ? null
                      : () => setDialogState(() {
                          tiers.add((
                            quantity: TextEditingController(),
                            price: TextEditingController(),
                          ));
                        }),
                  child: const Text('Ajouter un palier'),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext),
              child: const Text('Annuler'),
            ),
            FilledButton(
              onPressed: () async {
                try {
                  await ref
                      .read(apiClientProvider)
                      .request<void>(
                        method: 'PATCH',
                        path: '/products/${product.id}/variants/${variant.id}',
                        data: {
                          'price': double.parse(price.text),
                          'stockQty': int.parse(stock.text),
                          'pricingMode': pricingMode,
                          'priceTiers': [
                            for (final tier in tiers)
                              {
                                'minQuantity': int.parse(tier.quantity.text),
                                'price': double.parse(tier.price.text),
                              },
                          ],
                        },
                        parser: (_) {},
                      );
                  if (dialogContext.mounted) Navigator.pop(dialogContext, true);
                } on Object catch (error) {
                  if (dialogContext.mounted) {
                    ScaffoldMessenger.of(dialogContext)
                        .showSnackBar(SnackBar(content: Text(_message(error))));
                  }
                }
              },
              child: const Text('Enregistrer'),
            ),
          ],
        ),
      ),
    );
    stock.dispose();
    price.dispose();
    for (final tier in tiers) {
      tier.quantity.dispose();
      tier.price.dispose();
    }
    if (result == true) ref.invalidate(merchantProductsProvider);
  }
}

class _ScreenError extends StatelessWidget {
  const _ScreenError({required this.error, required this.onRetry});

  final Object error;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => Center(
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(_message(error), textAlign: TextAlign.center),
        TextButton(onPressed: onRetry, child: const Text('Réessayer')),
      ],
    ),
  );
}

String _message(Object error) =>
    error is ApiException ? error.message : error.toString();

extension on String {
  String ifEmpty(String fallback) => isEmpty ? fallback : this;
}
