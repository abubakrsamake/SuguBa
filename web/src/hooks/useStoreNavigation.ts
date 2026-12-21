import { useState } from 'react';
import type { Product, View } from '../types/marketplace';

export function useStoreNavigation() {
  const [view, setView] = useState<View>('home');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedShopId, setSelectedShopId] = useState('');
  const [detailQuantity, setDetailQuantity] = useState(1);

  const openShop = (shopId: string, resetPage: (page: number) => void) => {
    setSelectedShopId(shopId);
    resetPage(1);
    setView('shop');
  };

  const openProduct = (product: Product) => {
    setSelectedProduct(product);
    setDetailQuantity(product.minOrderQty);
    setView('product');
  };

  return {
    view,
    setView,
    selectedProduct,
    setSelectedProduct,
    selectedShopId,
    setSelectedShopId,
    detailQuantity,
    setDetailQuantity,
    openShop,
    openProduct,
  };
}
