import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';

class CartLine {
  const CartLine({
    required this.product,
    required this.variant,
    required this.quantity,
  });

  final Product product;
  final ProductVariant variant;
  final int quantity;

  double get total => variant.totalFor(quantity);

  CartLine withQuantity(int value) =>
      CartLine(product: product, variant: variant, quantity: value);
}

class CartController extends StateNotifier<List<CartLine>> {
  CartController() : super(const []);

  void add(Product product, ProductVariant variant, int quantity) {
    if (quantity < product.minOrderQty || quantity > variant.stockQty) {
      throw StateError('Quantité indisponible pour cette variante.');
    }
    final index = state.indexWhere((line) => line.variant.id == variant.id);
    if (index == -1) {
      state = [
        ...state,
        CartLine(product: product, variant: variant, quantity: quantity),
      ];
      return;
    }
    final next = [...state];
    final newQuantity = next[index].quantity + quantity;
    if (newQuantity > variant.stockQty) {
      throw StateError('Stock insuffisant.');
    }
    next[index] = next[index].withQuantity(newQuantity);
    state = next;
  }

  void setQuantity(String variantId, int quantity) {
    state = state
        .map(
          (line) => line.variant.id == variantId
              ? line.withQuantity(
                  quantity.clamp(
                    line.product.minOrderQty,
                    line.variant.stockQty,
                  ),
                )
              : line,
        )
        .toList();
  }

  void remove(String variantId) {
    state = state.where((line) => line.variant.id != variantId).toList();
  }

  void clear() => state = const [];
}

final cartProvider = StateNotifierProvider<CartController, List<CartLine>>(
  (ref) => CartController(),
);

final cartTotalProvider = Provider<double>(
  (ref) => ref.watch(cartProvider).fold(0, (sum, line) => sum + line.total),
);
