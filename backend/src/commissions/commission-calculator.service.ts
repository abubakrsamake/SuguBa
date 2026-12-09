export type CommissionInput = {
  subtotalProducts: number;
  discountAmount: number;
  deliveryFee: number;
  mobileMoneyFee: number;
  commissionRateBps?: number;
};

export type CommissionResult = {
  commissionBase: number;
  grossPlatformCommission: number;
  grossMerchantProducts: number;
  platformFeeShare: number;
  merchantFeeShare: number;
  netPlatformAmount: number;
  netMerchantAmount: number;
  totalPayment: number;
};

/** All values are integer FCFA. Half values round up; the complementary share
 * is computed by subtraction so the split always reconciles exactly. */
export function calculateCommission(input: CommissionInput): CommissionResult {
  const rate = input.commissionRateBps ?? 1500;
  const values = [
    input.subtotalProducts,
    input.discountAmount,
    input.deliveryFee,
    input.mobileMoneyFee,
    rate,
  ];
  if (values.some((v) => !Number.isSafeInteger(v) || v < 0)) {
    throw new Error('Les montants et le taux doivent être des entiers positifs sûrs.');
  }
  if (rate > 10000) throw new Error('Le taux de commission ne peut pas dépasser 100 %.');

  const commissionBase = input.subtotalProducts - input.discountAmount;
  if (commissionBase < 0) throw new Error('La remise dépasse le sous-total produits.');

  const roundHalfUp = (n: number) => Math.floor(n + 0.5);
  const grossPlatformCommission = roundHalfUp((commissionBase * rate) / 10000);
  const grossMerchantProducts = commissionBase - grossPlatformCommission;

  const platformFeeShare = roundHalfUp((input.mobileMoneyFee * rate) / 10000);
  const merchantFeeShare = input.mobileMoneyFee - platformFeeShare;

  if (input.mobileMoneyFee > commissionBase + input.deliveryFee) {
    throw new Error('Les frais Mobile Money dépassent le montant encaissable.');
  }

  const netPlatformAmount = grossPlatformCommission - platformFeeShare;
  const netMerchantAmount =
    grossMerchantProducts + input.deliveryFee - merchantFeeShare;

  if (netPlatformAmount < 0 || netMerchantAmount < 0) {
    throw new Error('Les frais Mobile Money rendent une part négative.');
  }

  return {
    commissionBase,
    grossPlatformCommission,
    grossMerchantProducts,
    platformFeeShare,
    merchantFeeShare,
    netPlatformAmount,
    netMerchantAmount,
    totalPayment: commissionBase + input.deliveryFee,
  };
}
