import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';

import '../providers.dart';

class ProductsScreen extends ConsumerWidget {
  const ProductsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final products = ref.watch(merchantProductsProvider);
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
      body: products.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, __) => _ScreenError(
          error: error,
          onRetry: () => ref.invalidate(merchantProductsProvider),
        ),
        data: (items) => RefreshIndicator(
          onRefresh: () => ref.refresh(merchantProductsProvider.future),
          child: items.isEmpty
              ? ListView(
                  children: const [
                    SizedBox(height: 140),
                    Center(child: Text('Aucun produit dans cette boutique.')),
                  ],
                )
              : ListView.builder(
                  itemCount: items.length,
                  itemBuilder: (_, index) {
                    final product = items[index];
                    return Card(
                      margin: const EdgeInsets.fromLTRB(12, 8, 12, 0),
                      child: ExpansionTile(
                        leading: const Icon(Icons.inventory_2_outlined),
                        title: Text(product.name),
                        subtitle: Text(
                          product.isPublished ? 'Publié' : 'Brouillon',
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
                                '${formatFcfa(variant.price)} • Stock ${variant.stockQty}',
                              ),
                              trailing: canChange
                                  ? IconButton(
                                      tooltip: 'Modifier le stock',
                                      onPressed: () => _editVariant(
                                        context,
                                        ref,
                                        product,
                                        variant,
                                      ),
                                      icon: const Icon(Icons.edit),
                                    )
                                  : const Icon(Icons.visibility_outlined),
                            ),
                        ],
                      ),
                    );
                  },
                ),
        ),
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
    final result = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Variante'),
        content: Column(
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
                await ref
                    .read(apiClientProvider)
                    .request<void>(
                      method: 'PATCH',
                      path: '/products/${product.id}/variants/${variant.id}',
                      data: {
                        'price': double.parse(price.text),
                        'stockQty': int.parse(stock.text),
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
    );
    stock.dispose();
    price.dispose();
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
