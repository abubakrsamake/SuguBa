export type AnalyticsPeriod = 7 | 30 | 90;
export type AnalyticsDailyPoint = { date: string; orders: number; sales: number; volume: number };
export type AnalyticsReport = {
  days: number; start: string; end: string; timeZone: 'UTC';
  summary: { orders: number; salesOrders: number; salesVolume: number; products: number; activeShops: number | null; users: number | null; outOfStock: number; lowStock: number };
  daily: AnalyticsDailyPoint[];
  status: Array<{ status: string; count: number }>;
  payments: Array<{ method: string; count: number; volume: number }>;
  topProducts: Array<{ id: string; name: string; quantity: number; volume: number }>;
};
export type AnalyticsScope = { role: 'ADMIN' | 'MERCHANT'; shopId?: string };
