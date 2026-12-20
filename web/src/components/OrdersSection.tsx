import { useState } from 'react';
import { request } from '../services/api/client';
import type { Order, View } from '../types/marketplace';
import { money } from '../utils/marketplace';
import { orderStatus } from '../constants/marketplace';
import { Pagination } from './shared';

type OrdersSectionProps = {
  view: View;
  token: string;
  orders: Order[];
  loading: boolean;
  error: string;
  page: number;
  total: number;
  onRefresh: () => void;
  onPageChange: (page: number) => void;
};

export default function OrdersSection({
  view,
  token,
  orders,
  loading,
  error,
  page,
  total,
  onRefresh,
  onPageChange,
}: OrdersSectionProps) {
  const [accepting, setAccepting] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const acceptQuote = async (groupId: string) => {
    if (!token || accepting) return;
    setAccepting(groupId); setActionError('');
    try { await request('/orders/groups/' + groupId + '/delivery-quote/accept', { method: 'PATCH', headers: { Authorization: 'Bearer ' + token } }); onRefresh(); }
    catch (reason) { setActionError(reason instanceof Error ? reason.message : 'Acceptation du devis impossible.'); }
    finally { setAccepting(null); }
  };
  if (view !== 'orders') return null;

  return (
    <main className="section-block">
      <div className="section-head"><div><p className="eyebrow">Suivi</p><h3>Mes commandes</h3></div></div>
      {!token ? <p>Connectez-vous dans votre compte pour consulter vos commandes.</p> : (
        <>
          <button type="button" onClick={onRefresh} disabled={loading}>Actualiser</button>
          {loading && <p>Chargement des commandes…</p>}
          {actionError && <p className="error" role="alert">{actionError}</p>}
          {error && <p className="error" role="alert">{error}</p>}
          {!loading && !error && orders.length === 0 && <p>Aucune commande sur cette page.</p>}
          {!loading && !error && orders.map((order) => (
            <article className="order-line" key={order.id}>
              <div><strong>{order.shop?.name ?? 'Boutique'}</strong><p className="muted">Commande {order.id}</p></div>
              <span>{orderStatus[order.status] ?? order.status}</span><strong>{money(order.totalAmount)}</strong>
              {order.orderGroup?.deliveryQuoteStatus === 'QUOTED' && <div className="order-delivery-quote"><p>Devis transport : <strong>{money(order.orderGroup.transportQuoteAmount ?? 0)}</strong></p><p>{order.orderGroup.transportCompany ?? 'Transporteur à confirmer'} · {order.orderGroup.deliveryRegion ?? order.orderGroup.deliveryCountry ?? 'Destination'}</p>{order.orderGroup.transportQuoteNote && <p>{order.orderGroup.transportQuoteNote}</p>}<button type="button" disabled={accepting !== null} onClick={() => void acceptQuote(order.orderGroup!.id)}>{accepting === order.orderGroup.id ? 'Acceptation…' : 'Accepter le devis et continuer'}</button></div>}
              {order.orderGroup?.deliveryQuoteStatus === 'QUOTE_REQUIRED' && <p>Devis de transport en attente de SuguBa. Aucun frais ne sera ajouté avant votre acceptation.</p>}
            </article>
          ))}
          {!loading && !error && <Pagination page={page} total={total} pageSize={20} onChange={onPageChange} />}
        </>
      )}
    </main>
  );
}
