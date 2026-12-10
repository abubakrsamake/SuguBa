import { useCallback, useEffect, useState } from 'react';
import { apiRequest, jsonOptions } from '../../services/api';

type Driver = { id: string; name: string; phone: string | null; status: string; driverAvailable: boolean };
type Order = {
  id: string; status: string; paymentMethod: string; paymentReference?: string | null;
  totalAmount: number | string; paidAt?: string | null; deliveredAt?: string | null;
  cancellationReason?: string | null; notes?: string | null; createdAt: string; updatedAt?: string;
  shop?: { id: string; name: string }; customer?: { id: string; name: string };
  driver?: { id: string; name: string; phone: string | null } | null;
  audits?: Array<{ id: string; action: string; fromStatus?: string | null; toStatus?: string | null; previousDriverId?: string | null; newDriverId?: string | null; reason?: string | null; createdAt: string; actor: { id: string; name: string; role: string } }>;
  payments?: Array<{ id: string; provider: string; status: string; amount: number | string; currency: string; providerReference?: string | null; paidAt?: string | null; createdAt: string }>;
  claims?: Array<{ id: string; subject: string; category: string; priority: string; status: string; createdAt: string }>;
  items: Array<{ id: string; quantity: number; unitPrice: number | string; totalPrice: number | string; product?: { name: string }; variant?: { sku?: string | null; size?: string | null; color?: string | null } }>;
};
type Props = { search: string; canAssignDriver: boolean; canChangeStatus: boolean; canCancel: boolean };
type PageResult = { items: Order[]; total: number; page: number; limit: number };

const labels: Record<string, string> = {
  PENDING: 'En attente', CONFIRMED: 'Confirmée', DELIVERING: 'En livraison',
  DELIVERED: 'Livrée', CANCELLED: 'Annulée', PARTIALLY_REFUNDED: 'Partiellement remboursée', REFUNDED: 'Remboursée',
};
const statuses = ['PENDING', 'CONFIRMED', 'DELIVERING', 'DELIVERED', 'CANCELLED', 'PARTIALLY_REFUNDED', 'REFUNDED'];
const money = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'XOF', maximumFractionDigits: 0 });
const date = (value?: string | null) => value ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '—';

export default function OrdersModule({ search, canAssignDriver, canChangeStatus, canCancel }: Props) {
  const [items, setItems] = useState<Order[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState<Order | null>(null);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dashboard, setDashboard] = useState<{
    periodDays: number; totalOrders: number; paidOrders: number; unpaidOrders: number;
    paidAmount: number; byStatus: Record<string, number>;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    const params = new URLSearchParams({ page: String(page), limit: '20' });
    if (status) params.set('status', status);
    if (search.trim()) params.set('q', search.trim());
    try {
      const result = await apiRequest<PageResult>(`/orders?${params.toString()}`);
      setItems(result.items); setTotal(result.total);
      setSelected((current) => current ? result.items.find((item) => item.id === current.id) ?? current : null);
    } catch (e) { setItems([]); setTotal(0); setError(e instanceof Error ? e.message : 'Chargement des commandes impossible.'); }
    finally { setLoading(false); }
  }, [page, status, search]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    apiRequest<NonNullable<typeof dashboard>>('/orders/dashboard')
      .then(setDashboard)
      .catch(() => setDashboard(null));
  }, [items.length, total]);
  useEffect(() => { setPage(1); }, [search, status]);
  useEffect(() => {
    if (!canAssignDriver) return;
    apiRequest<{ items: Driver[] }>('/drivers?status=ACTIVE&limit=100')
      .then((result) => setDrivers(result.items.filter((driver) => driver.status === 'ACTIVE' && driver.driverAvailable)))
      .catch(() => setDrivers([]));
  }, [canAssignDriver]);

  const open = async (order: Order) => {
    setSelected(order);
    try { setSelected(await apiRequest<Order>(`/orders/${order.id}`)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Détails indisponibles.'); }
  };
  const assign = async (driverId: string) => {
    if (!selected) return;
    setBusy(true); setError('');
    try {
      await apiRequest(`/orders/${selected.id}/driver`, jsonOptions('PATCH', { driverId: driverId || null }));
      await open(selected); await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Affectation impossible.'); }
    finally { setBusy(false); }
  };
  const changeStatus = async (next: string) => {
    if (!selected) return;
    const body: { status: string; reason?: string } = { status: next };
    if (next === 'CANCELLED') {
      const reason = window.prompt('Motif obligatoire de l’annulation (5 caractères minimum) :')?.trim();
      if (!reason) return;
      if (reason.length < 5) { setError('Le motif doit contenir au moins 5 caractères.'); return; }
      body.reason = reason;
    }
    setBusy(true); setError('');
    try {
      await apiRequest(`/orders/${selected.id}/status`, jsonOptions('PATCH', body));
      await open(selected); await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Transition impossible.'); }
    finally { setBusy(false); }
  };

  const pages = Math.max(1, Math.ceil(total / 20));
  return <div className="orders-page">
    {dashboard && <section className="orders-kpis" aria-label="Indicateurs des commandes sur 30 jours">
      <article className="stat-card"><span>Commandes (30 jours)</span><strong>{dashboard.totalOrders}</strong><small>{dashboard.paidOrders} payée(s)</small></article>
      <article className="stat-card"><span>À traiter / non payées</span><strong>{dashboard.unpaidOrders}</strong><small>{dashboard.byStatus.PENDING ?? 0} en attente</small></article>
      <article className="stat-card"><span>En livraison</span><strong>{dashboard.byStatus.DELIVERING ?? 0}</strong><small>{dashboard.byStatus.CONFIRMED ?? 0} confirmée(s)</small></article>
      <article className="stat-card"><span>Montant encaissé</span><strong>{money.format(dashboard.paidAmount)}</strong><small>{dashboard.paidOrders} paiement(s) confirmé(s)</small></article>
    </section>}
    <div className="module-grid orders-module">
    <section className="panel content-panel">
      <div className="panel-header"><div><p className="small-label">Opérations commerciales</p><h3>{total} commande(s)</h3></div><button className="ghost-btn" disabled={loading} onClick={() => void load()}>{loading ? 'Actualisation…' : 'Actualiser'}</button></div>
      <div className="user-filters">
        <label>Statut<select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Tous</option>{statuses.map((value) => <option key={value} value={value}>{labels[value]}</option>)}</select></label>
        <span className="filter-result">Page {page} / {pages}</span>
      </div>
      {error && <div className="error-box">{error}</div>}
      <div className="table-wrap"><table><thead><tr><th>Commande</th><th>Client / Boutique</th><th>Total</th><th>Paiement</th><th>Statut</th><th>Action</th></tr></thead><tbody>
        {items.length ? items.map((order) => <tr key={order.id}>
          <td><strong>#{order.id.slice(0, 8)}</strong><small className="order-subtitle">{date(order.createdAt)}</small></td>
          <td>{order.customer?.name ?? '—'}<small className="order-subtitle">{order.shop?.name ?? '—'}</small></td>
          <td>{money.format(Number(order.totalAmount))}</td><td>{order.paymentMethod}<small className="order-subtitle">{order.paidAt ? `Payée · ${date(order.paidAt)}` : 'Non confirmée'}</small></td>
          <td><span className={`status-pill ${order.status === 'DELIVERED' ? 'active' : order.status === 'CANCELLED' ? 'suspended' : 'pending'}`}>{labels[order.status] ?? order.status}</span></td>
          <td><button className="ghost-btn" onClick={() => void open(order)}>Détails</button></td>
        </tr>) : <tr><td colSpan={6} className="empty-cell">{loading ? 'Chargement…' : 'Aucune commande trouvée.'}</td></tr>}
      </tbody></table></div>
      <div className="pagination-row"><button className="ghost-btn" disabled={page <= 1 || loading} onClick={() => setPage((v) => v - 1)}>Précédent</button><span>{total} résultat(s)</span><button className="ghost-btn" disabled={page >= pages || loading} onClick={() => setPage((v) => v + 1)}>Suivant</button></div>
    </section>
    <section className="panel content-panel order-detail-panel">
      {!selected ? <div className="empty-state"><h3>Détail de la commande</h3><p>Sélectionnez une commande pour consulter son contenu et ses opérations.</p></div> : <>
        <div className="panel-header"><div><p className="small-label">Fiche commande</p><h3>#{selected.id.slice(0, 8)}</h3></div><span className="status-pill pending">{labels[selected.status] ?? selected.status}</span></div>
        <dl className="detail-grid">
          <div><dt>Client</dt><dd>{selected.customer?.name ?? '—'}</dd></div><div><dt>Boutique</dt><dd>{selected.shop?.name ?? '—'}</dd></div>
          <div><dt>Créée le</dt><dd>{date(selected.createdAt)}</dd></div><div><dt>Dernière mise à jour</dt><dd>{date(selected.updatedAt)}</dd></div>
          <div><dt>Montant</dt><dd>{money.format(Number(selected.totalAmount))}</dd></div><div><dt>Paiement</dt><dd>{selected.paymentMethod}</dd></div>
          <div><dt>État du paiement</dt><dd>{selected.paidAt ? `Payé le ${date(selected.paidAt)}` : 'Non confirmé'}</dd></div>
          <div><dt>Livreur</dt><dd>{selected.driver?.name ?? 'Non affecté'}</dd></div>
          {selected.cancellationReason && <div><dt>Motif d’annulation</dt><dd>{selected.cancellationReason}</dd></div>}
          {selected.notes && <div><dt>Note client</dt><dd>{selected.notes}</dd></div>}
        </dl>
        <h4>Articles</h4><div className="order-items">{selected.items?.map((item) => <div key={item.id}><span>{item.product?.name ?? 'Article'} · Qté {item.quantity}</span><strong>{money.format(Number(item.totalPrice))}</strong></div>)}</div>
        <h4>Paiements Mobile Money</h4>
        <div className="order-items">
          {selected.payments?.length ? selected.payments.map((payment) => <div key={payment.id}>
            <span><strong>{payment.provider}</strong><small className="order-subtitle">{payment.status} · {payment.providerReference ?? 'Référence non fournie'} · {payment.paidAt ? date(payment.paidAt) : date(payment.createdAt)}</small></span>
            <strong>{money.format(Number(payment.amount))}</strong>
          </div>) : <p className="order-note">Aucune transaction Mobile Money enregistrée.</p>}
        </div>
        <h4>Réclamations liées</h4>
        <div className="order-items">
          {selected.claims?.length ? selected.claims.map((claim) => <div key={claim.id}>
            <span><strong>{claim.subject}</strong><small className="order-subtitle">{claim.category} · {claim.priority} · {claim.status} · {date(claim.createdAt)}</small></span>
            <small>#{claim.id.slice(0, 8)}</small>
          </div>) : <p className="order-note">Aucune réclamation liée à cette commande.</p>}
        </div>
        <h4>Historique des opérations</h4>
        <div className="order-history">
          {selected.audits?.length ? selected.audits.map((event) => <div className="order-history-event" key={event.id}>
            <span className="order-history-dot" />
            <div><strong>{event.action === 'STATUS_CHANGED' ? `Statut : ${labels[event.fromStatus ?? ''] ?? event.fromStatus ?? '—'} → ${labels[event.toStatus ?? ''] ?? event.toStatus ?? '—'}` : event.action === 'DRIVER_ASSIGNED' ? 'Livreur affecté' : event.action === 'DRIVER_REASSIGNED' ? 'Livreur réaffecté' : event.action === 'DRIVER_UNASSIGNED' ? 'Livreur retiré' : event.action === 'DELIVERY_CONFIRMED' ? 'Livraison confirmée' : event.action}</strong>
              <small>{event.actor?.name ?? 'Compte inconnu'} · {date(event.createdAt)}</small>
              {event.reason && <p>Motif : {event.reason}</p>}
              {event.previousDriverId && <small>Ancien livreur : {event.previousDriverId.slice(0, 8)}</small>}
              {event.newDriverId && <small>Nouveau livreur : {event.newDriverId.slice(0, 8)}</small>}
            </div>
          </div>) : <p className="order-note">Aucun événement enregistré pour cette commande.</p>}
        </div>
        {canAssignDriver && ['CONFIRMED', 'DELIVERING'].includes(selected.status) && !['CANCELLED', 'DELIVERED', 'REFUNDED', 'PARTIALLY_REFUNDED'].includes(selected.status) && <label className="order-control">Affecter un livreur disponible<select disabled={busy} value={selected.driver?.id ?? ''} onChange={(e) => void assign(e.target.value)}><option value="">Non affecté</option>{drivers.map((driver) => <option key={driver.id} value={driver.id}>{driver.name} · {driver.phone ?? '—'}</option>)}</select><small>Seuls les comptes actifs déclarés disponibles sont proposés.</small></label>}
        {canChangeStatus && selected.status === 'PENDING' && <button className="primary-btn order-action" disabled={busy || !selected.paidAt} onClick={() => void changeStatus('CONFIRMED')}>Confirmer la commande payée</button>}
        {canChangeStatus && selected.status === 'CONFIRMED' && selected.driver && <button className="primary-btn order-action" disabled={busy} onClick={() => void changeStatus('DELIVERING')}>Démarrer la livraison</button>}
        {canCancel && !selected.paidAt && !['CANCELLED', 'DELIVERED'].includes(selected.status) && <button className="danger-btn order-action" disabled={busy} onClick={() => void changeStatus('CANCELLED')}>Annuler avec motif</button>}
        {selected.status === 'DELIVERED' && <p className="order-note">Livraison confirmée par le processus sécurisé de remise. Aucun code OTP n’est modifiable depuis ce module.</p>}
      </>}
    </section>
    </div>
  </div>;
}
