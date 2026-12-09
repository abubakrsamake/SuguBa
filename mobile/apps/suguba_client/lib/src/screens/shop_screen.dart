import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:suguba_shared/suguba_shared.dart';

import '../providers.dart';

class ShopScreen extends ConsumerStatefulWidget {
  const ShopScreen({super.key, required this.shopId});

  final String shopId;

  @override
  ConsumerState<ShopScreen> createState() => _ShopScreenState();
}

class _ShopScreenState extends ConsumerState<ShopScreen> {
  int page = 1;

  @override
  Widget build(BuildContext context) {
    final shop = ref.watch(publicShopProvider(widget.shopId));
    final products = ref.watch(
      shopProductsProvider((shopId: widget.shopId, page: page)),
    );
    return Scaffold(
      appBar: AppBar(title: const Text('Boutique')),
      body: shop.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => Center(
          child: Text(
            error is ApiException ? error.message : 'Boutique indisponible.',
          ),
        ),
        data: (shop) => ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text(shop.name, style: Theme.of(context).textTheme.headlineSmall),
            Text('${shop.neighborhood} · ${shop.region}'),
            if (shop.isVerified) const Text('Boutique vérifiée'),
            if (shop.description != null && shop.description!.isNotEmpty)
              Text(shop.description!),
            if (shop.shopPhone.isNotEmpty)
              Text('Téléphone : ${shop.shopPhone}'),
            if (shop.openingHours != null && shop.openingHours!.isNotEmpty)
              Text('Horaires : ${shop.openingHours}'),
            if (shop.returnPolicy != null && shop.returnPolicy!.isNotEmpty)
              Text('Retours : ${shop.returnPolicy}'),
            const SizedBox(height: 20),
            Text('Produits', style: Theme.of(context).textTheme.titleLarge),
            products.when(
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (error, _) => Column(
                children: [
                  Text(
                    error is ApiException
                        ? error.message
                        : 'Produits indisponibles.',
                  ),
                  TextButton(
                    onPressed: () => ref.invalidate(shopProductsProvider),
                    child: const Text('Réessayer'),
                  ),
                ],
              ),
              data: (result) => Column(
                children: [
                  if (result.items.isEmpty)
                    const Text('Aucun produit disponible.'),
                  for (final product in result.items)
                    ListTile(
                      leading: product.images.isEmpty
                          ? const Icon(Icons.inventory_2_outlined)
                          : Image.network(
                              product.images.first.url,
                              width: 52,
                              fit: BoxFit.cover,
                            ),
                      title: Text(product.name),
                      subtitle: Text(
                        product.variants.isEmpty
                            ? 'Indisponible'
                            : 'Prix de base : ${formatFcfa(product.variants.first.price)}',
                      ),
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () => context.push('/products/${product.id}'),
                    ),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      TextButton(
                        onPressed: page > 1
                            ? () => setState(() => page--)
                            : null,
                        child: const Text('Précédent'),
                      ),
                      Text('Page $page'),
                      TextButton(
                        onPressed: page * 20 < result.total
                            ? () => setState(() => page++)
                            : null,
                        child: const Text('Suivant'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
