import 'package:flutter_test/flutter_test.dart';
import 'package:suguba_shared/suguba_shared.dart';

void main() {
  test('calculates wholesale totals at the threshold in both modes', () {
    const flat = ProductVariant(
      id: 'variant',
      productId: 'product',
      price: 2000,
      stockQty: 20,
      priceTiers: [PriceTier(minQuantity: 10, price: 1800)],
    );
    const progressive = ProductVariant(
      id: 'variant',
      productId: 'product',
      price: 2000,
      stockQty: 20,
      pricingMode: 'PROGRESSIVE',
      priceTiers: [PriceTier(minQuantity: 10, price: 1800)],
    );
    expect(flat.totalFor(9), 18000);
    expect(flat.totalFor(10), 18000);
    expect(progressive.totalFor(10), 19800);
    expect(progressive.totalFor(11), 21600);
  });
}
