import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';

const _configuredApiBaseUrl = String.fromEnvironment(
  'API_BASE_URL',
  defaultValue: '',
);

String get apiBaseUrl {
  if (_configuredApiBaseUrl.isNotEmpty) return _configuredApiBaseUrl;
  if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
    return 'http://10.0.2.2:3000/api/v1';
  }
  return 'http://localhost:3000/api/v1';
}

final apiClientProvider = Provider<ApiClient>(
  (ref) => ApiClient(baseUrl: apiBaseUrl),
);

typedef CatalogQuery = ({String q, String categoryId, String neighborhood});

final catalogProvider = FutureProvider.autoDispose
    .family<List<Product>, CatalogQuery>((ref, query) {
      final client = ref.watch(apiClientProvider);
      return client.request(
        path: '/catalog/products',
        queryParameters: {
          if (query.q.isNotEmpty) 'q': query.q,
          if (query.categoryId.isNotEmpty) 'categoryId': query.categoryId,
          if (query.neighborhood.isNotEmpty) 'neighborhood': query.neighborhood,
          'inStockOnly': true,
        },
        parser: (data) {
          final items = (data as Map<String, dynamic>)['items'] as List;
          var products = items
              .map(
                (item) =>
                    Product.fromJson(Map<String, dynamic>.from(item as Map)),
              )
              .where(
                (product) =>
                    product.variants.any((variant) => variant.stockQty > 0),
              )
              .toList();
          if (query.neighborhood.isNotEmpty) {
            products = products
                .where(
                  (product) => product.shop?.neighborhood == query.neighborhood,
                )
                .toList();
          }
          return products;
        },
      );
    });

final productProvider = FutureProvider.autoDispose.family<Product, String>((
  ref,
  id,
) {
  return ref
      .watch(apiClientProvider)
      .request(
        path: '/catalog/products/$id',
        parser: (data) =>
            Product.fromJson(Map<String, dynamic>.from(data as Map)),
      );
});

final clientOrdersProvider = FutureProvider.autoDispose<List<Order>>((ref) {
  return ref
      .watch(apiClientProvider)
      .request(
        path: '/orders',
        parser: (data) => ((data as Map<String, dynamic>)['items'] as List)
            .map(
              (item) => Order.fromJson(Map<String, dynamic>.from(item as Map)),
            )
            .toList(),
      );
});
