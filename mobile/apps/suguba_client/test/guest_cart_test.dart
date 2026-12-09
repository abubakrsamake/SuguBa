import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:suguba_client/src/cart_controller.dart';
import 'package:suguba_client/src/providers.dart';
import 'package:suguba_client/src/screens/account_screen.dart';
import 'package:suguba_client/src/screens/cart_screen.dart';
import 'package:suguba_client/src/screens/product_screen.dart';
import 'package:suguba_shared/suguba_shared.dart';

class FakeClient extends ApiClient {
  FakeClient() : super(baseUrl: 'http://localhost');

  String? token;
  int orderCount = 0;

  @override
  Future<String?> readToken() async => token;

  @override
  Future<void> saveToken(String value) async => token = value;

  @override
  Future<T> request<T>({
    required String path,
    required T Function(dynamic data) parser,
    String method = 'GET',
    dynamic data,
    Map<String, dynamic>? queryParameters,
  }) async {
    if (path == '/auth/login') {
      return parser({
        'access_token': 'token',
        'user': {'role': 'CLIENT', 'name': 'Client'},
      });
    }
    if (path == '/auth/me') {
      return parser({
        'user': {'role': 'CLIENT'},
      });
    }
    if (path == '/orders') {
      orderCount++;
      return parser(null);
    }
    throw StateError('Unexpected request: $path');
  }
}

void main() {
  testWidgets('guest cart survives login and checkout requires a session', (
    tester,
  ) async {
    const variant = ProductVariant(
      id: 'variant',
      productId: 'product',
      price: 100,
      stockQty: 4,
    );
    const product = Product(
      id: 'product',
      shopId: 'shop',
      name: 'Produit',
      slug: 'produit',
      variants: [variant],
      images: [],
    );
    final client = FakeClient();
    final container = ProviderContainer(
      overrides: [
        apiClientProvider.overrideWithValue(client),
        productProvider('product').overrideWith((ref) async => product),
      ],
    );
    addTearDown(container.dispose);
    final router = GoRouter(
      initialLocation: '/product',
      routes: [
        GoRoute(
          path: '/product',
          builder: (_, __) => const ProductScreen(productId: 'product'),
        ),
        GoRoute(path: '/cart', builder: (_, __) => const CartScreen()),
        GoRoute(path: '/account', builder: (_, __) => const AccountScreen()),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp.router(routerConfig: router),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Ajouter au panier'));
    await tester.pumpAndSettle();
    expect(container.read(cartProvider).single.product.id, 'product');
    expect(client.token, isNull);

    router.go('/cart');
    await tester.pumpAndSettle();
    await tester.tap(find.text('Valider la commande'));
    await tester.pumpAndSettle();
    expect(client.orderCount, 0);
    expect(find.text('Mon compte'), findsOneWidget);

    await tester.enterText(find.byType(TextField).first, 'client');
    await tester.enterText(find.byType(TextField).last, 'password');
    await tester.tap(find.text('Se connecter'));
    await tester.pumpAndSettle();
    expect(container.read(cartProvider).single.quantity, 1);
    expect(client.token, 'token');

    router.pop();
    await tester.pumpAndSettle();
    await tester.tap(find.text('Valider la commande'));
    await tester.pumpAndSettle();
    expect(client.orderCount, 1);
    expect(container.read(cartProvider), isEmpty);
  });
}
