import { allocateRefund } from './refund-allocation';

describe('allocateRefund', () => {
  it('rétrocède la commission sur les produits et rend la livraison à la boutique', () => {
    expect(allocateRefund({
      productRefund: 1_000,
      deliveryRefund: 200,
      commissionBase: 10_000,
      grossPlatformCommission: 1_500,
      alreadyRefundedProduct: 0,
    })).toEqual({
      platformProductRefund: 150,
      merchantProductRefund: 850,
      merchantDeliveryRefund: 200,
    });
  });
});
