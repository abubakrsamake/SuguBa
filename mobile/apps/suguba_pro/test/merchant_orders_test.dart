import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:suguba_pro/src/providers.dart';
import 'package:suguba_pro/src/screens/orders_screen.dart';
import 'package:suguba_shared/suguba_shared.dart';

class FakeOrdersApi extends ApiClient {
  FakeOrdersApi() : super(baseUrl: 'http://localhost');
  Map<String, dynamic>? lastQuery;
  Map<String, dynamic>? statusChange;

  @override
  Future<T> request<T>({
    required String path,
    required T Function(dynamic data) parser,
    String method = 'GET',
    dynamic data,
    Map<String, dynamic>? queryParameters,
  }) async {
    if (path == '/orders') {
      lastQuery = queryParameters;
      return parser({
        'items': [
          {
            'id': 'order-1',
            'status': 'PENDING',
            'totalAmount': '1000',
            'paymentMethod': 'CASH_ON_DELIVERY',
            'customer': {'name': 'Client'},
          },
        ],
        'total': 1,
      });
    }
    if (path == '/orders/order-1/status') {
      statusChange = Map<String, dynamic>.from(data as Map);
      return parser({});
    }
    throw StateError('Unexpected request: $path');
  }
}

void main() {
  testWidgets('searches within the shop and confirms cancellation', (
    tester,
  ) async {
    final client = FakeOrdersApi();
    const shop = AccessibleShop(
      shopId: 'shop-1',
      shopName: 'Boutique',
      shopSlug: 'boutique',
      neighborhood: 'Quartier',
      accessRole: 'OWNER',
      isOwner: true,
      isPublished: true,
      isVerified: true,
      permissions: [],
    );
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          apiClientProvider.overrideWithValue(client),
          activeShopProvider.overrideWithValue(shop),
        ],
        child: const MaterialApp(
          home: Scaffold(body: MerchantOrdersScreen(shopId: 'shop-1')),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'Client');
    await tester.tap(find.byIcon(Icons.search));
    await tester.pumpAndSettle();
    expect(client.lastQuery, containsPair('shopId', 'shop-1'));
    expect(client.lastQuery, containsPair('q', 'Client'));
    await tester.tap(find.byType(PopupMenuButton<String>));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Annuler la commande'));
    await tester.pumpAndSettle();
    expect(client.statusChange, isNull);
    await tester.tap(find.text('Confirmer'));
    await tester.pumpAndSettle();
    expect(client.statusChange, {'status': 'CANCELLED'});
  });
}
