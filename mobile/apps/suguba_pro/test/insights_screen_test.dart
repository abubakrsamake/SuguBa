import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:suguba_pro/src/providers.dart';
import 'package:suguba_pro/src/screens/insights_screen.dart';
import 'package:suguba_shared/suguba_shared.dart';

class FakeApiClient extends ApiClient {
  FakeApiClient() : super(baseUrl: 'http://localhost');
  String? path;
  Map<String, dynamic>? query;

  @override
  Future<T> request<T>({
    required String path,
    required T Function(dynamic data) parser,
    String method = 'GET',
    dynamic data,
    Map<String, dynamic>? queryParameters,
  }) async {
    this.path = path;
    query = queryParameters;
    return parser({
      'summary': {
        'salesOrders': 2,
        'salesVolume': 4200,
        'orders': 3,
        'products': 4,
        'outOfStock': 1,
        'lowStock': 2,
      },
      'daily': [
        {'date': '2026-12-08', 'orders': 3, 'sales': 2, 'volume': 4200},
      ],
      'status': [
        {'status': 'CONFIRMED', 'count': 2},
      ],
      'payments': [
        {'method': 'CASH_ON_DELIVERY', 'count': 2, 'volume': 4200},
      ],
      'topProducts': [
        {'name': 'Produit test', 'quantity': 4, 'volume': 4200},
      ],
    });
  }
}

void main() {
  testWidgets('loads the selected shop and displays its real metrics', (
    tester,
  ) async {
    final client = FakeApiClient();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [apiClientProvider.overrideWithValue(client)],
        child: const MaterialApp(
          home: Scaffold(body: InsightsScreen(shopId: 'shop-1')),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(client.path, '/analytics/shops/shop-1');
    expect(client.query, {'days': 30});
    expect(find.text('Tableau de bord'), findsOneWidget);
    expect(find.text(formatFcfa(4200)), findsWidgets);
    await tester.scrollUntilVisible(find.text('Produit test'), 400);
    expect(find.text('Produit test'), findsOneWidget);
  });
}
