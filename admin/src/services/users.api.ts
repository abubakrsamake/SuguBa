import { apiRequest } from './api';
import type { Paginated, User } from '../types/users.types';

export type UsersQuery = { page: number; limit?: number; q?: string; role?: string; status?: string };

export function getUsers(query: UsersQuery) {
  const params = new URLSearchParams({ page: String(query.page), limit: String(query.limit ?? 20) });
  if (query.q?.trim()) params.set('q', query.q.trim());
  if (query.role) params.set('role', query.role);
  if (query.status) params.set('status', query.status);
  return apiRequest<Paginated<User>>(`/users?${params.toString()}`);
}
export const getUser = (id: string) => apiRequest<User>(`/users/${id}`);
export const createUser = (payload: Record<string, unknown>) => apiRequest<User>('/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
export const updateUser = (id: string, payload: Record<string, unknown>) => apiRequest<User>(`/users/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
export const disableUser = (id: string) => apiRequest(`/users/${id}`, { method: 'DELETE' });
