import { apiRequest } from './api';
import type { Customer } from '../types/customers.types';
import type { Paginated } from '../types';

export type CustomerQuery = {
  page?: number;
  limit?: number;
  q?: string;
  status?: string;
};

export const customersApi = {
  list(params: CustomerQuery = {}) {
    const query = new URLSearchParams({
      page: String(params.page ?? 1),
      limit: String(params.limit ?? 20),
      role: 'CLIENT',
    });
    if (params.q?.trim()) query.set('q', params.q.trim());
    if (params.status) query.set('status', params.status);
    return apiRequest<Paginated<Customer>>(`/users?${query.toString()}`);
  },

  get(id: string) {
    return apiRequest<Customer>(`/users/${encodeURIComponent(id)}`);
  },

  update(id: string, payload: Partial<Pick<Customer, 'name' | 'phone' | 'email' | 'status'>>) {
    return apiRequest<Customer>(`/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  suspend(id: string) {
    return apiRequest<unknown>(`/users/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
};
