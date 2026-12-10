
export type PaymentProvider =
  | 'ORANGE_MONEY'
  | 'WAVE'
  | 'MOOV_MONEY';

export type PaymentTransactionStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'PAID'
  | 'FAILED'
  | 'CANCELLED'
  | 'REFUNDED'
  | 'PARTIALLY_REFUNDED';

export type CommissionStatus =
  | 'HELD'
  | 'EARNED'
  | 'CANCELLED'
  | 'ADJUSTED';

export type PayoutStatus =
  | 'REQUESTED'
  | 'PROCESSING'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'CANCELLED';

export type RefundStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'SUCCEEDED'
  | 'FAILED';

export type LedgerAccount =
  | 'MOBILE_MONEY_CLEARING'
  | 'MERCHANT_PENDING'
  | 'MERCHANT_AVAILABLE'
  | 'PLATFORM_PENDING'
  | 'PLATFORM_EARNED'
  | 'PAYMENT_FEES'
  | 'CUSTOMER_REFUND'
  | 'PAYOUT_CLEARING';

export type LedgerDirection = 'DEBIT' | 'CREDIT';

export type LedgerEntryType =
  | 'PAYMENT_SETTLEMENT'
  | 'ESCROW_RELEASE'
  | 'REFUND'
  | 'REFUND_ADJUSTMENT'
  | 'MERCHANT_PAYOUT'
  | 'PAYOUT_REVERSAL';

export type MerchantWallet = {
  id: string;
  shopId: string;
  currency: 'XOF';
  pendingBalance: number | string;
  availableBalance: number | string;
  debtBalance: number | string;
  createdAt: string;
  updatedAt: string;
};

export type PaymentTransaction = {
  id: string;
  orderId: string;
  provider: PaymentProvider;
  status: PaymentTransactionStatus;
  amount: number | string;
  mobileMoneyFee: number | string;
  currency: string;
  phone: string;
  checkoutUrl?: string | null;
  providerReference?: string | null;
  externalTransactionId?: string | null;
  paidAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type OrderCommission = {
  id: string;
  orderId: string;
  shopId: string;
  commissionRateBps: number;
  subtotalProducts: number | string;
  discountAmount: number | string;
  commissionBase: number | string;
  deliveryFee: number | string;
  grossPlatformCommission: number | string;
  grossMerchantProducts: number | string;
  mobileMoneyFee: number | string;
  platformFeeShare: number | string;
  merchantFeeShare: number | string;
  netPlatformAmount: number | string;
  netMerchantAmount: number | string;
  refundedProductAmount: number | string;
  refundedDeliveryAmount: number | string;
  status: CommissionStatus;
  heldAt?: string | null;
  earnedAt?: string | null;
  cancelledAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MerchantPayout = {
  id: string;
  walletId: string;
  shopId: string;
  mode: 'MANUAL' | 'AUTOMATIC';
  provider?: PaymentProvider | null;
  amount: number | string;
  currency: string;
  destinationPhone: string;
  status: PayoutStatus;
  providerReference?: string | null;
  processedAt?: string | null;
  failureReason?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PaymentRefund = {
  id: string;
  orderId: string;
  paymentTransactionId: string;
  amount: number | string;
  productAmount: number | string;
  deliveryAmount: number | string;
  currency: string;
  status: RefundStatus;
  reason?: string | null;
  processedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type LedgerEntry = {
  id: string;
  journalId: string;
  walletId?: string | null;
  shopId?: string | null;
  orderId?: string | null;
  paymentTransactionId?: string | null;
  paymentRefundId?: string | null;
  merchantPayoutId?: string | null;
  type: LedgerEntryType;
  account: LedgerAccount;
  direction: LedgerDirection;
  amount: number | string;
  currency: string;
  idempotencyKey: string;
  referenceEntryId?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
};

export type FinanceOverview = {
  totalPayments: number | string;
  totalCommissions: number | string;
  totalRefunds: number | string;
  totalPayouts: number | string;
  pendingBalance: number | string;
  availableBalance: number | string;
  transactionCount: number;
};

export type FinanceFilters = {
  page?: number;
  limit?: number;
  startDate?: string;
  endDate?: string;
  status?: string;
  orderId?: string;
  provider?: PaymentProvider;
  shopId?: string;
};
