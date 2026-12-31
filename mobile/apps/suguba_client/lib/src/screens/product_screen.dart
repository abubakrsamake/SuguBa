import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:suguba_shared/suguba_shared.dart';
import 'package:url_launcher/url_launcher.dart';

import '../cart_controller.dart';
import '../providers.dart';
import '../session.dart';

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
          if (_selectedVariant == null) {
            _selectedVariant = item.variants.cast<ProductVariant?>().firstWhere(
              (variant) => variant!.stockQty >= item.minOrderQty,
              orElse: () => item.variants.isEmpty ? null : item.variants.first,
            );
            _quantity = item.minOrderQty;
          }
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
              if (item.images.length > 1)
                SizedBox(
                  height: 90,
                  child: ListView(
                    scrollDirection: Axis.horizontal,
                    children: item.images
                        .skip(1)
                        .map(
                          (image) => Padding(
                            padding: const EdgeInsets.only(right: 8, top: 8),
                            child: Image.network(
                              image.url,
                              width: 90,
                              fit: BoxFit.cover,
                            ),
                          ),
                        )
                        .toList(),
                  ),
                ),
              const SizedBox(height: 16),
              Text(item.name, style: Theme.of(context).textTheme.headlineSmall),
              OutlinedButton.icon(
                onPressed: () async {
                  if (!await requireClientSession(context, ref) || !mounted) {
                    return;
                  }
                  try {
                    await ref
                        .read(apiClientProvider)
                        .request<void>(
                          path: '/favorites/${item.id}',
                          method: 'PUT',
                          parser: (_) {},
                        );
                    if (context.mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(content: Text('Ajouté aux favoris.')),
                      );
                    }
                  } on ApiException catch (error) {
                    if (context.mounted) {
                      ScaffoldMessenger.of(context)
                          .showSnackBar(SnackBar(content: Text(error.message)));
                    }
                  }
                },
                icon: const Icon(Icons.favorite_border),
                label: const Text('Ajouter aux favoris'),
              ),
              if (variant != null)
                Text(
                  '${formatFcfa(variant.totalFor(_quantity))} pour $_quantity',
                  style: Theme.of(context).textTheme.titleLarge
                      ?.copyWith(color: Theme.of(context).colorScheme.primary),
                ),
              if (item.description != null) ...[
                const SizedBox(height: 12),
                Text(item.description!),
              ],
              if (item.attributes.isNotEmpty) ...[
                const SizedBox(height: 16),
                Text('Caractéristiques', style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 8),
                for (final entry in item.attributes.entries)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 4),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(child: Text(entry.key, style: const TextStyle(fontWeight: FontWeight.w600))),
                        const SizedBox(width: 12),
                        Expanded(child: Text(entry.value, textAlign: TextAlign.end)),
                      ],
                    ),
                  ),
              ],
              const SizedBox(height: 16),
              Text('Variante', style: Theme.of(context).textTheme.titleMedium),
              Wrap(
                spacing: 8,
                children: item.variants
                    .map(
                      (entry) => ChoiceChip(
                        label: Text(
                          '${[
                            entry.size,
                            entry.color,
                          ].whereType<String>().join(' / ').ifEmpty('Standard')} · ${formatFcfa(entry.price)}',
                        ),
                        selected: entry.id == variant?.id,
                        onSelected: entry.stockQty < item.minOrderQty
                            ? null
                            : (_) => setState(() {
                                _selectedVariant = entry;
                                _quantity = item.minOrderQty;
                              }),
                      ),
                    )
                    .toList(),
              ),
              if (variant?.sku != null && variant!.sku!.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 4),
                  child: Text('Référence : ${variant.sku}'),
                ),
              const SizedBox(height: 8),
              if (variant != null && variant.priceTiers.isNotEmpty) ...[
                Text(
                  variant.pricingMode == 'PROGRESSIVE'
                      ? 'Tarifs progressifs par tranche'
                      : 'Tarif applicable à toutes les unités',
                  style: Theme.of(context).textTheme.titleSmall,
                ),
                for (final tier in variant.priceTiers)
                  Text(
                    'Dès ${tier.minQuantity} unités : ${formatFcfa(tier.price)} / unité',
                  ),
              ],
              Text(
                variant == null || variant.stockQty < item.minOrderQty
                    ? 'Quantité minimale indisponible'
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
                  onTap: () => context.push('/shops/${item.shop!.id}'),
                  trailing: const Icon(Icons.chevron_right),
                ),
                OverflowBar(
                  children: [
                    OutlinedButton.icon(
                      onPressed: () async {
                        if (!await requireClientSession(context, ref) ||
                            !mounted) {
                          return;
                        }
                        if (context.mounted) {
                          context.push(
                            '/messages?shopId=${Uri.encodeQueryComponent(item.shopId)}',
                          );
                        }
                      },
                      icon: const Icon(Icons.forum_outlined),
                      label: const Text('Discuter sur SuguBa'),
                    ),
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
