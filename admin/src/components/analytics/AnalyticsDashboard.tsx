import { useEffect, useState } from 'react';
import { API_BASE, apiRequest } from '../../services/api';
import type { AuthProfileResponse, AuthUser } from '../../types';

type Report = {
  summary: { orders: number; salesOrders: number; salesVolume: number; products: number; activeShops: number | null; users: number | null; outOfStock: number; lowStock: number };
  daily: Array<{ date: string; orders: number; sales: number; volume: number }>;
  status: Array<{ status: string; count: number }>;
  payments: Array<{ method: string; count: number; volume: number }>;
  topProducts: Array<{ id: string; name: string; quantity: number; volume: number }>;
};

const money = (value: number) => `${value.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} FCFA`;
const statuses: Record<string, string> = { PENDING: 'En attente', CONFIRMED: 'Confirmées', DELIVERING: 'En livraison', DELIVERED: 'Livrées', CANCELLED: 'Annulées' };
const methods: Record<string, string> = { CASH_ON_DELIVERY: 'À la livraison', MOBILE_MONEY: 'Mobile Money' };

function Bars({ rows }: { rows: Array<{ label: string; value: number; detail: string }> }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  if (!rows.length) return <p>Aucune donnée pour cette période.</p>;
  return <div className="analytics-bars">{rows.map((row, index) => <div key={`${row.label}-${index}`} className="analytics-bar-row">
    <div><strong>{row.label}</strong><span>{row.detail}</span></div>
    <div className="analytics-track"><div style={{ width: `${100 * row.value / max}%` }} /></div>
  </div>)}</div>;
}

function History({ title, daily, metric }: { title: string; daily: Report['daily']; metric: 'volume' | 'orders' }) {
  const max = Math.max(1, ...daily.map((day) => day[metric]));
  return <section className="panel content-panel">
    <h3>{title}</h3>
    <div className="analytics-history" role="img" aria-label={`${title}, les valeurs détaillées sont affichées au survol`}>
      {daily.map((day) => <div className="analytics-day" key={day.date} title={`${day.date} : ${metric === 'volume' ? money(day.volume) : `${day.orders} commandes`}`}>
        <div className="analytics-column" style={{ height: `${100 * day[metric] / max}%` }} />
      </div>)}
    </div>
    <div className="analytics-dates"><span>{daily[0]?.date}</span><span>{daily[daily.length - 1]?.date}</span></div>
    <details><summary>Voir les valeurs journalières</summary><ul>{daily.map((day) => <li key={day.date}>{day.date} : {metric === 'volume' ? money(day.volume) : `${day.orders} commandes`}</li>)}</ul></details>
  </section>;
}

export default function AnalyticsDashboard({ user, profile, refresh }: { user: AuthUser; profile: AuthProfileResponse | null; refresh: number }) {
  const ownerShops = profile?.accessibleShops.filter((shop) => shop.isOwner) ?? [];
  const [shopId, setShopId] = useState(ownerShops[0]?.shopId ?? '');
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Report | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [requestVersion, setRequestVersion] = useState(0);
  const path = user.role === 'ADMIN' ? '/analytics/admin' : shopId ? `/analytics/shops/${shopId}` : '';

  useEffect(() => {
    const shops = profile?.accessibleShops.filter((shop) => shop.isOwner) ?? [];
    setShopId((current) => shops.some((shop) => shop.shopId === current) ? current : shops[0]?.shopId ?? '');
  }, [profile]);

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    setLoading(true); setError(''); setData(null);
    apiRequest<Report>(`${path}?days=${days}`, { signal: controller.signal })
      .then(setData)
      .catch((err: unknown) => { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Statistiques indisponibles.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [path, days, refresh, requestVersion]);

  const download = async () => {
    setExporting(true); setError('');
    try {
      const token = localStorage.getItem('suguba-admin-token');
      if (!token) throw new Error('Session expirée. Reconnectez-vous.');
      const response = await fetch(`${API_BASE}/orders/export${user.role === 'ADMIN' ? '' : `?shopId=${encodeURIComponent(shopId)}`}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error(`Export impossible (HTTP ${response.status}).`);
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a'); link.href = url; link.download = 'commandes-suguba.csv'; link.click();
      URL.revokeObjectURL(url);
    } catch (err) { setError(err instanceof Error ? err.message : 'Export impossible.'); }
    finally { setExporting(false); }
  };

  if (!path) return <section className="panel content-panel"><p>Les statistiques de boutique sont réservées à son propriétaire.</p></section>;
  return <>
    <section className="panel content-panel analytics-controls">
      {user.role !== 'ADMIN' && <label>Boutique <select value={shopId} onChange={(event) => setShopId(event.target.value)}>{ownerShops.map((shop) => <option key={shop.shopId} value={shop.shopId}>{shop.shopName}</option>)}</select></label>}
      <label>Période <select value={days} onChange={(event) => setDays(Number(event.target.value))}><option value={7}>7 jours</option><option value={30}>30 jours</option><option value={90}>90 jours</option></select></label>
      <button className="ghost-btn" disabled={loading} onClick={() => setRequestVersion((value) => value + 1)}>Actualiser les statistiques</button>
      <button className="ghost-btn" disabled={exporting} onClick={() => void download()}>{exporting ? 'Export…' : 'Exporter toutes les commandes CSV'}</button>
    </section>
    <p className="analytics-note">Jours UTC, selon la date de création et le statut actuel des commandes. Le volume confirmé inclut les commandes confirmées, en livraison et livrées ; ce n’est pas un montant encaissé. Les compteurs de catalogue et de stock sont actuels.</p>
    {error && <div className="error-box" role="alert">{error}</div>}
    {loading && <p>Chargement des statistiques…</p>}
    {data && <>
      <section className="stats-grid dashboard-stats">
        {[
          ['Volume confirmé', money(data.summary.salesVolume)],
          ['Commandes confirmées ou suivantes', data.summary.salesOrders],
          ['Commandes créées', data.summary.orders],
          ['Panier moyen confirmé', money(data.summary.salesOrders ? data.summary.salesVolume / data.summary.salesOrders : 0)],
          ['Produits', data.summary.products],
          ['Variantes en rupture', data.summary.outOfStock],
          ['Variantes en stock faible', data.summary.lowStock],
          ...(data.summary.activeShops === null ? [] : [['Boutiques actives', data.summary.activeShops]]),
          ...(data.summary.users === null ? [] : [['Utilisateurs', data.summary.users]]),
        ].map(([label, value]) => <article className="stat-card" key={String(label)}><span>{label}</span><strong>{value}</strong></article>)}
      </section>
      <div className="analytics-grid">
        <History title="Volume confirmé par jour" daily={data.daily} metric="volume" />
        <History title="Commandes créées par jour" daily={data.daily} metric="orders" />
        <section className="panel content-panel"><h3>Statuts des commandes</h3><Bars rows={data.status.map((item) => ({ label: statuses[item.status] ?? item.status, value: item.count, detail: `${item.count}` }))} /></section>
        <section className="panel content-panel"><h3>Modes de paiement choisis</h3><Bars rows={data.payments.map((item) => ({ label: methods[item.method] ?? item.method, value: item.count, detail: `${item.count} · ${money(item.volume)}` }))} /></section>
        <section className="panel content-panel"><h3>Produits les plus commandés</h3><Bars rows={data.topProducts.map((item) => ({ label: item.name, value: item.quantity, detail: `${item.quantity} unité(s) · ${money(item.volume)}` }))} /></section>
        <section className="panel content-panel"><h3>Disponibilité des variantes</h3><Bars rows={[{ label: 'Rupture', value: data.summary.outOfStock, detail: `${data.summary.outOfStock}` }, { label: 'Stock faible', value: data.summary.lowStock, detail: `${data.summary.lowStock}` }]} /></section>
      </div>
    </>}
  </>;
}
