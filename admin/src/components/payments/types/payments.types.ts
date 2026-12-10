export type PaymentStatus = 'PENDING' | 'PROCESSING' | 'PAID' | 'FAILED' | 'CANCELLED' | 'REFUNDED' | 'PARTIALLY_REFUNDED';
export type PaymentProvider = 'ORANGE_MONEY' | 'WAVE' | 'MOOV_MONEY';

export type PaymentTransaction = {
  id: string; orderId: string; provider: PaymentProvider; status: PaymentStatus;
  amount: number | string; mobileMoneyFee: number | string; currency: string;
  phone: string | null; providerReference: string | null; externalTransactionId: string | null;
  paidAt: string | null; createdAt: string; updatedAt: string;
  order: {
    id: string; status: string; totalAmount: number | string;
    customer: { id: string; name: string; phone: string | null };
    shop: { id: string; name: string };
  };
};

export type PaymentPage = {
  items: PaymentTransaction[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
};

export type PaymentDashboardData = {
  periodDays: number; total: number; paid: number; pending: number; processing: number;
  failed: number; cancelled: number; paidAmount: number | string;
  mobileMoneyFees: number | string;
  providerVolumes: Array<{ provider: PaymentProvider; _sum: { amount: number | string | null }; _count: { _all: number } }>;
};

export type PaymentTransactionDetail = PaymentTransaction & {
  refunds: Array<Record<string, unknown> & { id: string; amount: number | string; status: string; createdAt: string; reason: string | null }>;
  webhookEvents: Array<{ id: string; provider: PaymentProvider; status: string; receivedAt: string; processedAt: string | null }>;
  ledgerEntries: Array<{ id: string; journalId: string; type: string; account: string; direction: string; amount: number | string; currency: string; idempotencyKey: string; createdAt: string }>;
};
