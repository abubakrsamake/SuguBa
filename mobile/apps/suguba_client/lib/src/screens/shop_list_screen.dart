import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:suguba_shared/suguba_shared.dart';

import '../providers.dart';

class ShopListScreen extends ConsumerStatefulWidget {
  const ShopListScreen({super.key});

  @override
  ConsumerState<ShopListScreen> createState() => _ShopListScreenState();
}

class _ShopListScreenState extends ConsumerState<ShopListScreen> {
  int page = 1;

  @override
  Widget build(BuildContext context) {
    final shops = ref.watch(publicShopsProvider(page));
    return Scaffold(
      appBar: AppBar(title: const Text('Boutiques')),
      body: shops.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                error is ApiException
                    ? error.message
                    : 'Boutiques indisponibles.',
              ),
              TextButton(
                onPressed: () => ref.invalidate(publicShopsProvider(page)),
                child: const Text('Réessayer'),
              ),
            ],
          ),
        ),
        data: (result) => ListView(
          children: [
            if (result.items.isEmpty)
              const ListTile(title: Text('Aucune boutique disponible.')),
            for (final shop in result.items)
              ListTile(
                leading: shop.logoUrl == null
                    ? const Icon(Icons.storefront)
                    : Image.network(
                        shop.logoUrl!,
                        width: 48,
                        fit: BoxFit.cover,
                      ),
                title: Text(shop.name),
                subtitle: Text(
                  '${shop.neighborhood} · ${shop.region}${shop.isVerified ? ' · Vérifiée' : ''}',
                ),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/shops/${shop.id}'),
              ),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                TextButton(
                  onPressed: page > 1 ? () => setState(() => page--) : null,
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
    );
  }
}
