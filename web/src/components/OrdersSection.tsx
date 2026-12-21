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
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const acceptQuote = async (groupId: string) => {
    if (!token || accepting) return;
    setAccepting(groupId); setActionError('');
    try { await request('/orders/groups/' + groupId + '/delivery-quote/accept', { method: 'PATCH', headers: { Authorization: 'Bearer ' + token } }); onRefresh(); }
    catch (reason) { setActionError(reason instanceof Error ? reason.message : 'Acceptation du devis impossible.'); }
    finally { setAccepting(null); }
  };
  const cancelOrder = async (orderId: string) => {
    if (!token || accepting || cancelling) return;
    const reason = window.prompt('Motif de l’annulation (5 caractères minimum) :');
    if (reason === null) return;
    if (reason.trim().length < 5) {
      setActionError('Le motif doit contenir au moins 5 caractères.');
      return;
    }
    setCancelling(orderId); setActionError('');
    try {
      await request(orderId.startsWith('group:') ? '/orders/groups/' + orderId.slice(6) + '/cancel' : '/orders/' + orderId + '/status', {
        method: 'PATCH',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify(orderId.startsWith('group:') ? { reason: reason.trim() } : { status: 'CANCELLED', reason: reason.trim() }),
      });
      onRefresh();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'Annulation impossible.');
    } finally {
      setCancelling(null);
    }
  };
  if (view !== 'orders') return null;
  const seenOrderGroups = new Set<string>();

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
          {!loading && !error && orders.map((order) => {
            const groupId = order.orderGroup?.id;
            const isFirstGroupOrder = !groupId || !seenOrderGroups.has(groupId);
            if (groupId) seenOrderGroups.add(groupId);
            return (
            <article className="order-line" key={order.id}>
              <div><strong>{order.shop?.name ?? 'Boutique'}</strong><p className="muted">Commande {order.id}</p></div>
              <span>{orderStatus[order.status] ?? order.status}</span><strong>{money(order.totalAmount)}</strong>
              <button type="button" className="text-button order-details-toggle" aria-expanded={expandedOrderId === order.id} onClick={() => setExpandedOrderId((current) => current === order.id ? null : order.id)}>{expandedOrderId === order.id ? 'Masquer les détails' : 'Détails'}</button>
              {expandedOrderId === order.id && <div className="customer-order-details"><dl><div><dt>Référence</dt><dd>{order.id}</dd></div>{order.createdAt && <div><dt>Date</dt><dd>{new Date(order.createdAt).toLocaleString('fr-FR')}</dd></div>}<div><dt>Articles</dt><dd>{order.items?.length ?? 0} ligne(s)</dd></div><div><dt>Paiement</dt><dd>{order.paymentMethod === 'CASH_ON_DELIVERY' ? 'Paiement à la livraison' : 'Mobile Money'} · {order.paidAt ? 'Payé' : 'En attente'}</dd></div><div><dt>Montant</dt><dd>{money(order.totalAmount)}</dd></div><div><dt>Boutique</dt><dd>{order.shop?.name ?? 'Boutique'}</dd></div></dl>{order.items?.length ? <ul>{order.items.map((item) => <li key={item.id}>Variante {item.variantId.slice(0, 8)} · Qté {item.quantity} · {money(item.totalPrice)}</li>)}</ul> : null}{order.cancellationReason && <p>Motif d’annulation : {order.cancellationReason}</p>}</div>}
              {order.orderGroup?.deliveryQuoteStatus === 'QUOTED' && isFirstGroupOrder && <div className="order-delivery-quote"><p>Devis transport : <strong>{money(order.orderGroup.transportQuoteAmount ?? 0)}</strong></p><p>{order.orderGroup.transportCompany ?? 'Transporteur à confirmer'} · {[order.orderGroup.deliveryRegion, order.orderGroup.deliveryCity, order.orderGroup.deliveryCountry].filter(Boolean).join(' — ') || 'Destination'}</p>{order.orderGroup.transportQuoteNote && <p>{order.orderGroup.transportQuoteNote}</p>}<button type="button" disabled={accepting !== null} onClick={() => void acceptQuote(order.orderGroup!.id)}>{accepting === order.orderGroup.id ? 'Acceptation…' : 'Accepter le devis et continuer'}</button></div>}
              {order.orderGroup?.deliveryQuoteStatus === 'QUOTE_REQUIRED' && isFirstGroupOrder && <p>Devis de transport en attente de SuguBa. Aucun frais ne sera ajouté avant votre acceptation.</p>}
              {order.status === 'PENDING' && !order.paidAt && isFirstGroupOrder && <button type="button" className="text-button" disabled={cancelling !== null || accepting !== null} onClick={() => void cancelOrder(order.orderGroup?.id ? 'group:' + order.orderGroup.id : order.id)}>{cancelling === (order.orderGroup?.id ? 'group:' + order.orderGroup.id : order.id) ? 'Annulation…' : 'Annuler la commande'}</button>}
              {order.status === 'CANCELLED' && <p className="muted">Commande annulée{order.cancellationReason ? ' : ' + order.cancellationReason : '.'}</p>}
            </article>
            );
          })}
          {!loading && !error && <Pagination page={page} total={total} pageSize={20} onChange={onPageChange} />}
        </>
      )}
    </main>
  );
}
