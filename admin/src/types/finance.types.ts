export type FinanceSummary = {
  earnedPlatformCommission: number | string;
  platformEscrow: number | string;
  merchantPending: number | string;
  merchantAvailable: number | string;
  providerVolumes: Array<{ provider: string; _sum: { amount: number | string | null }; _count: { _all: number } }>;
};
export type FinancePage<T> = { items: T[]; pagination: { page: number; limit: number; total: number; totalPages: number } };
export type CommissionRecord = {
  id: string; orderId: string; shopId: string; commissionRateBps: number; commissionBase: number | string;
  grossPlatformCommission: number | string; netPlatformAmount: number | string; netMerchantAmount: number | string;
  status: string; createdAt: string; earnedAt: string | null; shop: { name: string };
};
export type MerchantBalance = {
  id: string; shopId: string; currency: string; pendingBalance: number | string; availableBalance: number | string;
  debtBalance: number | string; updatedAt: string; shop: { name: string; region: string; neighborhood: string };
};
export type FinanceLedgerEntry = {
  id: string; journalId: string; shopId: string | null; orderId: string | null; type: string; account: string;
  direction: string; amount: number | string; currency: string; idempotencyKey: string; createdAt: string;
  shop: { name: string } | null;
};
export type AdminPayout = {
  id: string; mode: string; provider: string | null; amount: number | string; currency: string;
  destinationPhone: string; status: string; providerReference: string | null; processedAt: string | null;
  failureReason: string | null; createdAt: string; shop: { name: string };
  audits: Array<{ action: string; reason: string; createdAt: string; actor: { name: string } }>;
};
