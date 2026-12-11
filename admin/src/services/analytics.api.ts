import { apiRequest } from './api';
import type { AnalyticsPeriod, AnalyticsReport, AnalyticsScope } from '../types/analytics.types';

export async function getAnalyticsReport(scope: AnalyticsScope, days: AnalyticsPeriod, signal?: AbortSignal) {
  const path = scope.role === 'ADMIN' ? '/analytics/admin' : scope.shopId ? `/analytics/shops/${encodeURIComponent(scope.shopId)}` : '';
  if (!path) throw new Error('Aucune boutique propriétaire sélectionnée.');
  return apiRequest<AnalyticsReport>(`${path}?days=${days}`, { signal });
}
