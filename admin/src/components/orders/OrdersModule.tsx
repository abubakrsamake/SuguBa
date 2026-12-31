import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest, jsonOptions } from '../../services/api';
import type { Driver, Order, OrdersDashboardData, OrdersPageResult } from './types/orders.types';
import OrdersDashboard from './OrdersDashboard';
import OrdersFilters from './OrdersFilters';
import OrdersTable from './OrdersTable';
import OrderDetails from './OrderDetails';
import OrderCustomerPanel from './OrderCustomerPanel';
import OrderMerchantPanel from './OrderMerchantPanel';
import OrderItems from './OrderItems';
import OrderDeliveryPanel from './OrderDeliveryPanel';
import OrderTimeline from './OrderTimeline';
import OrderMap from './OrderMap';
import OrderPaymentPanel from './OrderPaymentPanel';
import OrderDisputePanel from './OrderDisputePanel';
import DriverAssignmentDialog from './DriverAssignmentDialog';
import OrderCancelDialog from './OrderCancelDialog';
import OrderActionButtons from './OrderActionButtons';
import CodRefundPanel from './CodRefundPanel';

type Props = { search: string; targetOrderGroupId?: string; onTargetOrderGroupHandled?: () => void; canAssignDriver: boolean; canChangeStatus: boolean; canCancel: boolean };

export default function OrdersModule({ search, targetOrderGroupId = '', onTargetOrderGroupHandled, canAssignDriver, canChangeStatus, canCancel }: Props) {
  const [items, setItems] = useState<Order[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState<Order | null>(null);
  const selectedRef = useRef<Order | null>(null);
  selectedRef.current = selected;
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dashboard, setDashboard] = useState<OrdersDashboardData | null>(null);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [quoteCompany, setQuoteCompany] = useState('');
  const [quoteAmount, setQuoteAmount] = useState('');
  const [quoteNote, setQuoteNote] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    const params = new URLSearchParams({ page: String(page), limit: '20' });
    if (status) params.set('status', status);
    if (targetOrderGroupId) params.set('q', targetOrderGroupId);
    else if (search.trim()) params.set('q', search.trim());
    try {
      const result = await apiRequest<OrdersPageResult>(`/orders?${params.toString()}`);
      setItems(result.items); setTotal(result.total);
    } catch (reason) {
      setItems([]); setTotal(0);
      setError(reason instanceof Error ? reason.message : 'Chargement des commandes impossible.');
    } finally { setLoading(false); }
  }, [page, status, search, targetOrderGroupId]);

  const refreshVisibleOrders = useCallback(async () => {
    if (document.visibilityState !== 'visible') return;
    await load();
    apiRequest<OrdersDashboardData>('/orders/dashboard').then(setDashboard).catch(() => setDashboard(null));
    const current = selectedRef.current;
    if (current) {
      try {
        const refreshed = await apiRequest<Order>(`/orders/${current.id}`);
        if (selectedRef.current?.id === current.id) setSelected(refreshed);
      } catch { /* Keep the currently displayed detail if a refresh temporarily fails. */ }
    }
  }, [load]);

  useEffect(() => {
    void refreshVisibleOrders();
    const timer = window.setInterval(() => void refreshVisibleOrders(), 30000);
    window.addEventListener('focus', refreshVisibleOrders);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refreshVisibleOrders); };
  }, [refreshVisibleOrders]);
  useEffect(() => { setPage(1); }, [search, status, targetOrderGroupId]);
  useEffect(() => {
    apiRequest<OrdersDashboardData>('/orders/dashboard').then(setDashboard).catch(() => setDashboard(null));
  }, []);
  useEffect(() => {
    if (!canAssignDriver) return;
    apiRequest<{ items: Driver[] }>('/drivers/available-for-assignment')
      .then((result) => setDrivers(result.items))
      .catch(() => setDrivers([]));
  }, [canAssignDriver]);

  const open = useCallback(async (order: Order) => {
    setSelected(order);
    try { setSelected(await apiRequest<Order>(`/orders/${order.id}`)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Détails indisponibles.'); }
  }, []);

  useEffect(() => {
    const targetId = targetOrderGroupId || search.trim();
    if (!/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(targetId)) return;
    const target = items.find((order) => order.id === targetId || order.orderGroup?.id === targetId);
    if (target && selectedRef.current?.id !== target.id) {
      onTargetOrderGroupHandled?.();
      void open(target);
    }
  }, [items, search, targetOrderGroupId, open, onTargetOrderGroupHandled]);

  const assign = async (driverId: string) => {
    if (!selected) return;
    setBusy(true); setError('');
    try {
      await apiRequest(`/orders/${selected.id}/driver`, jsonOptions('PATCH', { driverId: driverId || null }));
      await open(selected); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Affectation impossible.'); }
    finally { setBusy(false); }
  };

  const submitDeliveryQuote = async () => {
    if (!selected?.orderGroup?.id || !quoteCompany.trim() || !Number.isSafeInteger(Number(quoteAmount)) || Number(quoteAmount) <= 0) return;
    setBusy(true); setError('');
    try {
      await apiRequest('/orders/groups/' + selected.orderGroup.id + '/delivery-quote', jsonOptions('PATCH', { transportCompany: quoteCompany.trim(), amount: Number(quoteAmount), ...(quoteNote.trim() ? { note: quoteNote.trim() } : {}) }));
      setQuoteCompany(''); setQuoteAmount(''); setQuoteNote('');
      await open(selected); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Enregistrement du devis impossible.'); }
    finally { setBusy(false); }
  };

  const recordCodRefund = async (input: { productAmount: number; deliveryAmount: number; reason: string; reference: string; idempotencyKey: string }) => {
    if (!selected) return;
    setBusy(true); setError('');
    try {
      await apiRequest(`/admin/orders/${selected.id}/cod-refunds`, jsonOptions('POST', input));
      await open(selected);
      await load();
    } catch (reasonError) {
      throw reasonError instanceof Error ? reasonError : new Error('Enregistrement du remboursement COD impossible.');
    } finally { setBusy(false); }
  };

  const changeStatus = async (next: string, reason?: string) => {
    if (!selected) return;
    const body: { status: string; reason?: string } = { status: next };
    if (reason) body.reason = reason;
    setBusy(true); setError('');
    try {
      await apiRequest(`/orders/${selected.id}/status`, jsonOptions('PATCH', body));
      setCancelDialogOpen(false);
      await open(selected); await load();
    } catch (reasonError) { setError(reasonError instanceof Error ? reasonError.message : 'Transition impossible.'); }
    finally { setBusy(false); }
  };

  const pages = Math.max(1, Math.ceil(total / 20));
  return <div className="orders-page">
    <OrdersDashboard data={dashboard} />
    <div className="module-grid orders-module">
      <section className="panel content-panel">
        <div className="panel-header"><div><p className="small-label">Opérations commerciales</p><h3>{total} commande(s)</h3></div><button className="ghost-btn" disabled={loading} onClick={() => void refreshVisibleOrders()}>{loading ? 'Actualisation…' : 'Actualiser'}</button></div>
        <OrdersFilters status={status} onStatusChange={setStatus} page={page} pages={pages} />
        {error && <div className="error-box">{error}</div>}
        <OrdersTable items={items} loading={loading} onOpen={(order) => void open(order)} />
        <div className="pagination-row"><button className="ghost-btn" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>Précédent</button><span>{total} résultat(s)</span><button className="ghost-btn" disabled={page >= pages || loading} onClick={() => setPage((value) => value + 1)}>Suivant</button></div>
      </section>

      {selected && (
        <div className="modal-backdrop order-details-modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setSelected(null)}>
          <section className="modal-card order-details-modal" role="dialog" aria-modal="true" aria-labelledby="order-details-modal-title">
            <div className="modal-header">
              <h3 id="order-details-modal-title">Détails de la commande #{selected.id.slice(0, 8)}</h3>
              <button type="button" aria-label="Fermer les détails de la commande" onClick={() => setSelected(null)}>×</button>
            </div>
            <div className="modal-body">
              <OrderDetails order={selected}>
                {selected && <>
                  <dl className="detail-grid">
            <OrderCustomerPanel name={selected.customer?.name} />
            <OrderMerchantPanel name={selected.shop?.name} />
            <div><dt>Montant</dt><dd>{new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'XOF', maximumFractionDigits: 0 }).format(Number(selected.totalAmount))}</dd></div>
          </dl>
          {selected.orderGroup && (selected.orderGroup.orders?.length ?? 0) > 1 && <section className="panel order-group-shops-panel"><h4>Commande multi-boutiques · {selected.orderGroup.orders!.length} boutiques</h4><p>Cette commande regroupe plusieurs commandes boutique. Chaque boutique prépare et suit sa propre partie.</p><div className="order-group-shops-list">{selected.orderGroup.orders!.map((shopOrder) => <div className="order-group-shop-row" key={shopOrder.id}><div><strong>{shopOrder.shop?.name ?? 'Boutique'}</strong><small>#{shopOrder.id.slice(0, 8)} · {(shopOrder.items ?? []).length} ligne(s)</small></div><span className="order-status-pill">{shopOrder.status}</span><strong>{new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'XOF', maximumFractionDigits: 0 }).format(Number(shopOrder.totalAmount))}</strong></div>)}</div></section>}
          <OrderItems items={selected.items ?? []} />
          <OrderPaymentPanel order={selected} />
          {canChangeStatus && selected.orderGroup && selected.orderGroup.deliveryQuoteStatus !== 'NOT_REQUIRED' && selected.orderGroup.deliveryQuoteStatus !== 'ACCEPTED' && <section className="panel order-delivery-quote-admin"><h4>Devis transport · commande groupée</h4><p>Destination : {selected.orderGroup.deliveryRegion ?? selected.orderGroup.deliveryCountry ?? selected.orderGroup.deliveryZone}</p>{selected.orderGroup.deliveryQuoteStatus === 'QUOTED' ? <p>Devis envoyé : {selected.orderGroup.transportCompany} · {new Intl.NumberFormat('fr-FR',{style:'currency',currency:'XOF',maximumFractionDigits:0}).format(Number(selected.orderGroup.transportQuoteAmount ?? 0))}</p> : <><div className="order-quote-fields"><label>Transporteur<input value={quoteCompany} onChange={event=>setQuoteCompany(event.target.value)} placeholder="Nom de la compagnie" /></label><label>Montant du devis (FCFA)<input type="number" min="1" step="1" value={quoteAmount} onChange={event=>setQuoteAmount(event.target.value)} placeholder="Ex. 8500" /></label><label className="order-quote-note">Note client (facultatif)<textarea value={quoteNote} onChange={event=>setQuoteNote(event.target.value)} maxLength={500} /></label></div><button type="button" className="primary-btn" disabled={busy || !quoteCompany.trim() || !Number.isSafeInteger(Number(quoteAmount)) || Number(quoteAmount)<=0} onClick={()=>void submitDeliveryQuote()}>Envoyer le devis au client</button></>}</section>}
          {canChangeStatus && selected.paymentMethod === 'CASH_ON_DELIVERY' && <CodRefundPanel order={selected} busy={busy} onSubmit={recordCodRefund} />}
          <OrderDeliveryPanel order={selected} />
          <OrderMap order={selected} />
          <OrderDisputePanel claims={selected.claims} />
          <OrderTimeline audits={selected.audits} />
          {canAssignDriver && ['CONFIRMED', 'DELIVERING'].includes(selected.status) && !['CANCELLED', 'DELIVERED', 'REFUNDED', 'PARTIALLY_REFUNDED'].includes(selected.status) &&
            <DriverAssignmentDialog driverId={selected.driver?.id ?? ''} suggestedDriverId={selected.suggestedDriver?.id} drivers={drivers} busy={busy} onAssign={(driverId) => void assign(driverId)} />}
          <OrderActionButtons order={selected} canChangeStatus={canChangeStatus} canCancel={canCancel} busy={busy} onStatus={(next) => void changeStatus(next)} onCancelRequest={() => setCancelDialogOpen(true)} />
          {cancelDialogOpen && <OrderCancelDialog busy={busy} onCancel={(reason) => void changeStatus('CANCELLED', reason)} />}
                </>}
              </OrderDetails>
            </div>
          </section>
        </div>
      )}
    </div>
  </div>;
}
