import { apiRequest } from './api';
import type { FinanceSummary, FinancePage, CommissionRecord, MerchantBalance, FinanceLedgerEntry, AdminPayout } from '../types/finance.types';

function query(params: Record<string, string | number | undefined>) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => { if (value !== undefined && value !== '') search.set(key, String(value)); });
  return search.toString();
}
export const financeApi = {
  summary: (days: number) => apiRequest<FinanceSummary>(`/admin/finance/summary?days=${days}`),
  commissions: (page: number, limit: number, status = '') =>
    apiRequest<FinancePage<CommissionRecord>>(`/admin/finance/commissions?${query({ page, limit, status })}`),
  balances: (page: number, limit: number, search = '') =>
    apiRequest<FinancePage<MerchantBalance>>(`/admin/finance/balances?${query({ page, limit, search })}`),
  ledger: (page: number, limit: number, account = '') =>
    apiRequest<FinancePage<FinanceLedgerEntry>>(`/admin/finance/ledger?${query({ page, limit, account })}`),
  payouts: () => apiRequest<AdminPayout[]>('/admin/payouts'),
};
