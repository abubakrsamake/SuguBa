import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';
import 'package:url_launcher/url_launcher.dart';

import '../cart_controller.dart';
import '../providers.dart';

class ProductScreen extends ConsumerStatefulWidget {
  const ProductScreen({required this.productId, super.key});

  final String productId;

  @override
  ConsumerState<ProductScreen> createState() => _ProductScreenState();
}

class _ProductScreenState extends ConsumerState<ProductScreen> {
  ProductVariant? _selectedVariant;
  int _quantity = 1;

  @override
  Widget build(BuildContext context) {
    final product = ref.watch(productProvider(widget.productId));
    return Scaffold(
      appBar: AppBar(title: const Text('Produit')),
      body: product.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, __) => Center(
          child: Text(error is ApiException ? error.message : error.toString()),
        ),
        data: (item) {
          _selectedVariant ??= item.variants.cast<ProductVariant?>().firstWhere(
            (variant) => variant!.stockQty > 0,
            orElse: () => item.variants.isEmpty ? null : item.variants.first,
          );
          final variant = _selectedVariant;
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 100),
            children: [
              AspectRatio(
                aspectRatio: 4 / 3,
                child: item.images.isEmpty
                    ? Container(
                        color: Colors.grey.shade200,
                        child: const Icon(Icons.image_outlined, size: 64),
                      )
                    : ClipRRect(
                        borderRadius: BorderRadius.circular(16),
                        child: Image.network(
                          item.images.first.url,
                          fit: BoxFit.cover,
                        ),
                      ),
              ),
              const SizedBox(height: 16),
              Text(item.name, style: Theme.of(context).textTheme.headlineSmall),
              if (variant != null)
                Text(
                  formatFcfa(variant.price),
                  style: Theme.of(context).textTheme.titleLarge
                      ?.copyWith(color: Theme.of(context).colorScheme.primary),
                ),
              if (item.description != null) ...[
                const SizedBox(height: 12),
                Text(item.description!),
              ],
              const SizedBox(height: 16),
              Text('Variante', style: Theme.of(context).textTheme.titleMedium),
              Wrap(
                spacing: 8,
                children: item.variants
                    .map(
                      (entry) => ChoiceChip(
                        label: Text(
                          [
                            entry.size,
                            entry.color,
                          ].whereType<String>().join(' / ').ifEmpty('Standard'),
                        ),
                        selected: entry.id == variant?.id,
                        onSelected: entry.stockQty == 0
                            ? null
                            : (_) => setState(() {
                                _selectedVariant = entry;
                                _quantity = item.minOrderQty;
                              }),
                      ),
                    )
                    .toList(),
              ),
              const SizedBox(height: 8),
              Text(
                variant == null || variant.stockQty == 0
                    ? 'Rupture de stock'
                    : '${variant.stockQty} disponible(s)',
              ),
              Row(
                children: [
                  const Text('Quantité'),
                  IconButton(
                    onPressed: _quantity <= item.minOrderQty
                        ? null
                        : () => setState(() => _quantity--),
                    icon: const Icon(Icons.remove_circle_outline),
                  ),
                  Text('$_quantity'),
                  IconButton(
                    onPressed: variant == null || _quantity >= variant.stockQty
                        ? null
                        : () => setState(() => _quantity++),
                    icon: const Icon(Icons.add_circle_outline),
                  ),
                ],
              ),
              if (item.shop != null) ...[
                const Divider(height: 32),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.store),
                  title: Text(item.shop!.name),
                  subtitle: Text(
                    '${item.shop!.neighborhood} • ${item.shop!.isVerified ? 'Vérifiée' : 'Boutique locale'}',
                  ),
                ),
                OverflowBar(
                  children: [
                    OutlinedButton.icon(
                      onPressed: () =>
                          _launch(Uri.parse('tel:${item.shop!.shopPhone}')),
                      icon: const Icon(Icons.call),
                      label: const Text('Appeler'),
                    ),
                    OutlinedButton.icon(
                      onPressed: () => _launch(
                        Uri.parse(
                          'https://wa.me/${item.shop!.whatsappPhone ?? item.shop!.shopPhone}',
                        ),
                      ),
                      icon: const Icon(Icons.chat),
                      label: const Text('WhatsApp'),
                    ),
                  ],
                ),
              ],
            ],
          );
        },
      ),
      bottomSheet: product.value == null || _selectedVariant == null
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: FilledButton.icon(
                  onPressed: _selectedVariant!.stockQty < _quantity
                      ? null
                      : () => _addToCart(product.value!),
                  icon: const Icon(Icons.shopping_bag),
                  label: const Text('Ajouter au panier'),
                ),
              ),
            ),
    );
  }

  void _addToCart(Product product) {
    try {
      ref
          .read(cartProvider.notifier)
          .add(product, _selectedVariant!, _quantity);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Produit ajouté au panier.')),
      );
    } on StateError catch (error) {
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(error.message)));
    }
  }

  Future<void> _launch(Uri uri) async {
    if (!await launchUrl(uri, mode: LaunchMode.externalApplication) &&
        mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Action indisponible sur cet appareil.')),
      );
    }
  }
}

extension on String {
  String ifEmpty(String fallback) => isEmpty ? fallback : this;
}
