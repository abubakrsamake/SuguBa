import { useEffect, useMemo, useRef, useState } from 'react';
import { openPrivateFile, request } from '../services/api/client';
import type { Order, View } from '../types/marketplace';
import { money } from '../utils/marketplace';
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
  onOpenMessages: (orderId?: string, shopId?: string) => void;
  onOpenShopMessages: (shopId: string) => void;
};

type OrderFilter = 'ACTIVE' | 'COMPLETED' | 'CANCELLED';

const filterFor = (order: Order): OrderFilter => {
  if (order.status === 'CANCELLED') return 'CANCELLED';
  if (order.status === 'DELIVERED') return 'COMPLETED';
  return 'ACTIVE';
};

const shortId = (id: string) => id.length > 16 ? id.slice(-8).toUpperCase() : id.toUpperCase();
const dateLabel = (value?: string) => value ? new Date(value).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Date non renseignée';

export default function OrdersSection({ view, token, orders, loading, error, page, total, onRefresh, onPageChange, onOpenMessages, onOpenShopMessages }: OrdersSectionProps) {
  const [accepting, setAccepting] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [notificationOrder, setNotificationOrder] = useState<any>(null);
  const [focusDeliveryProof, setFocusDeliveryProof] = useState(false);
  const deliveryProofRef = useRef<HTMLElement>(null);
  const [orderDetail, setOrderDetail] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [filter, setFilter] = useState<OrderFilter>('ACTIVE');
  const [search, setSearch] = useState('');
  const [deliveryConfirmation, setDeliveryConfirmation] = useState<any>(null);
  const [deliveryActionBusy, setDeliveryActionBusy] = useState(false);
  const [depositAuthorization, setDepositAuthorization] = useState<any>(null);
  const [authorizationEditing, setAuthorizationEditing] = useState(false);
  const [authorizationLoading, setAuthorizationLoading] = useState(false);
  const [authorizationBusy, setAuthorizationBusy] = useState(false);
  const [depositAddress, setDepositAddress] = useState('');
  const [depositInstructions, setDepositInstructions] = useState('');
  const [depositLatitude, setDepositLatitude] = useState('');
  const [depositLongitude, setDepositLongitude] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [authorizationError, setAuthorizationError] = useState('');
  const [authorizationMessage, setAuthorizationMessage] = useState('');

  const visibleOrders = useMemo(() => orders.filter((order) => {
    const matchesFilter = filterFor(order) === filter;
    const term = search.trim().toLowerCase();
    const matchesSearch = !term || order.id.toLowerCase().includes(term) || (order.shop?.name ?? '').toLowerCase().includes(term);
    return matchesFilter && matchesSearch;
  }), [orders, filter, search]);

  const selectedOrder = visibleOrders.find((order) => order.id === selectedOrderId)
    ?? (notificationOrder?.id === selectedOrderId ? notificationOrder : null)
    ?? visibleOrders[0] ?? null;

  useEffect(() => {
    const handleNotificationOrder = (event: Event) => {
      const detail = (event as CustomEvent<{ orderId?: string; focus?: string }>).detail;
      if (!detail?.orderId) return;
      setFilter('ACTIVE');
      setSearch('');
      setNotificationOrder({ id: detail.orderId, shop: { name: 'Commande' } });
      setSelectedOrderId(detail.orderId);
      setModalOpen(true);
      setFocusDeliveryProof(detail.focus === 'delivery-proof');
    };
    window.addEventListener('suguba:open-order', handleNotificationOrder);
    return () => window.removeEventListener('suguba:open-order', handleNotificationOrder);
  }, []);

  useEffect(() => {
    if (!token || !selectedOrder?.id) { setOrderDetail(null); return; }
    let active = true;
    setDetailLoading(true);
    request('/orders/' + selectedOrder.id, { headers: { Authorization: 'Bearer ' + token } })
      .then((detail) => { if (active) { setOrderDetail(detail); setNotificationOrder(detail); } })
      .catch(() => { if (active) setOrderDetail(null); })
      .finally(() => { if (active) setDetailLoading(false); });
    return () => { active = false; };
  }, [token, selectedOrder?.id, orders]);

  const detailOrder = orderDetail?.id === selectedOrder?.id ? orderDetail : selectedOrder;

  useEffect(() => {
    if (!token || !selectedOrder?.id || detailOrder?.status !== 'DELIVERING') {
      setDeliveryConfirmation(null);
      return;
    }
    let active = true;
    request<any>('/delivery/orders/' + selectedOrder.id + '/confirmation', {
      headers: { Authorization: 'Bearer ' + token },
    }).then((value) => { if (active) setDeliveryConfirmation(value); })
      .catch(() => { if (active) setDeliveryConfirmation(null); });
    return () => { active = false; };
  }, [token, selectedOrder?.id, detailOrder?.status, orders]);

  useEffect(() => {
    if (!focusDeliveryProof || !deliveryConfirmation || !selectedOrder?.id) return;
    const frame = window.requestAnimationFrame(() => {
      deliveryProofRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setFocusDeliveryProof(false);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusDeliveryProof, deliveryConfirmation, selectedOrder?.id]);

  const confirmReceipt = async () => {
    if (!token || !selectedOrder?.id || deliveryActionBusy) return;
    setDeliveryActionBusy(true); setActionError('');
    try {
      await request('/delivery/orders/' + selectedOrder.id + '/customer-confirmation', {
        method: 'POST', headers: { Authorization: 'Bearer ' + token },
      });
      await onRefresh();
      const value = await request<any>('/delivery/orders/' + selectedOrder.id + '/confirmation', {
        headers: { Authorization: 'Bearer ' + token },
      });
      setDeliveryConfirmation(value);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'Confirmation impossible.');
    } finally { setDeliveryActionBusy(false); }
  };

  const disputeReceipt = async () => {
    if (!token || !selectedOrder?.id || deliveryActionBusy) return;
    const reason = window.prompt('Décrivez le problème rencontré (10 caractères minimum) :');
    if (reason === null) return;
    if (reason.trim().length < 10) { setActionError('Le motif doit contenir au moins 10 caractères.'); return; }
    setDeliveryActionBusy(true); setActionError('');
    try {
      await request('/delivery/orders/' + selectedOrder.id + '/dispute', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reason.trim() }),
      });
      const value = await request<any>('/delivery/orders/' + selectedOrder.id + '/confirmation', {
        headers: { Authorization: 'Bearer ' + token },
      });
      setDeliveryConfirmation(value);
      setActionError('');
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'Signalement impossible.');
    } finally { setDeliveryActionBusy(false); }
  };

  useEffect(() => {
    if (!token || !selectedOrder?.id || ['DELIVERED', 'CANCELLED'].includes(detailOrder?.status ?? '')) {
      setDepositAuthorization(null);
      return;
    }
    let active = true;
    setAuthorizationLoading(true);
    request<any>('/delivery/orders/' + selectedOrder.id + '/delivery-authorization', {
      headers: { Authorization: 'Bearer ' + token },
    }).then((value) => {
      if (!active) return;
      setDepositAuthorization(value);
      setAuthorizationEditing(false);
      if (value) {
        setDepositAddress(value.depositAddress ?? '');
        setDepositInstructions(value.depositInstructions ?? '');
        setDepositLatitude(value.latitude == null ? '' : String(value.latitude));
        setDepositLongitude(value.longitude == null ? '' : String(value.longitude));
        setRecipientName(value.recipientName ?? '');
        setRecipientPhone(value.recipientPhone ?? '');
      } else {
        setDepositAddress('');
        setDepositInstructions('');
        setDepositLatitude('');
        setDepositLongitude('');
        setRecipientName('');
        setRecipientPhone('');
      }
    }).catch((reason) => {
      if (active) setAuthorizationError(reason instanceof Error ? reason.message : 'Lecture de l’autorisation impossible.');
    }).finally(() => { if (active) setAuthorizationLoading(false); });
    return () => { active = false; };
  }, [token, selectedOrder?.id, detailOrder?.status, orders]);

  const saveDepositAuthorization = async () => {
    if (!token || !selectedOrder?.id || authorizationBusy) return;
    const address = depositAddress.trim();
    if (address.length < 5) { setAuthorizationError('Indiquez une adresse de dépôt précise (5 caractères minimum).'); return; }
    if ((depositLatitude.trim() && !depositLongitude.trim()) || (!depositLatitude.trim() && depositLongitude.trim())) {
      setAuthorizationError('Renseignez la latitude et la longitude ensemble.'); return;
    }
    const latitude = depositLatitude.trim() ? Number(depositLatitude) : undefined;
    const longitude = depositLongitude.trim() ? Number(depositLongitude) : undefined;
    if ((latitude !== undefined && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) ||
        (longitude !== undefined && (!Number.isFinite(longitude) || longitude < -180 || longitude > 180))) {
      setAuthorizationError('Les coordonnées GPS ne sont pas valides.'); return;
    }
    setAuthorizationBusy(true); setAuthorizationError(''); setAuthorizationMessage('');
    try {
      const value = await request<any>('/delivery/orders/' + selectedOrder.id + '/delivery-authorization', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          depositAddress: address,
          depositInstructions: depositInstructions.trim() || undefined,
          latitude, longitude,
          recipientName: recipientName.trim() || undefined,
          recipientPhone: recipientPhone.trim() || undefined,
        }),
      });
      setDepositAuthorization(value);
      setAuthorizationEditing(false);
      setAuthorizationMessage('Votre autorisation de dépôt sans présence est enregistrée.');
      onRefresh();
    } catch (reason) {
      setAuthorizationError(reason instanceof Error ? reason.message : 'Enregistrement impossible.');
    } finally { setAuthorizationBusy(false); }
  };

  const revokeDepositAuthorization = async () => {
    if (!token || !selectedOrder?.id || authorizationBusy) return;
    if (!window.confirm('Retirer l’autorisation de dépôt sans présence pour cette commande ?')) return;
    setAuthorizationBusy(true); setAuthorizationError(''); setAuthorizationMessage('');
    try {
      await request('/delivery/orders/' + selectedOrder.id + '/delivery-authorization', {
        method: 'DELETE', headers: { Authorization: 'Bearer ' + token },
      });
      setDepositAuthorization(null);
      setAuthorizationEditing(false);
      setAuthorizationMessage('L’autorisation a été retirée. Le livreur ne peut plus effectuer de dépôt sans présence.');
      onRefresh();
    } catch (reason) {
      setAuthorizationError(reason instanceof Error ? reason.message : 'Retrait impossible.');
    } finally { setAuthorizationBusy(false); }
  };

  const [tracking, setTracking] = useState<any>(null);
  const [trackingError, setTrackingError] = useState('');

  useEffect(() => {
    if (!token || !selectedOrder?.id || detailOrder?.status !== 'DELIVERING') {
      setTracking(null);
      setTrackingError('');
      return;
    }
    let active = true;
    const loadTracking = async () => {
      try {
        const result = await request<any>('/orders/' + selectedOrder.id + '/tracking', {
          headers: { Authorization: 'Bearer ' + token },
        });
        if (active) { setTracking(result); setTrackingError(''); }
      } catch (reason) {
        if (active) setTrackingError(reason instanceof Error ? reason.message : 'Suivi GPS indisponible.');
      }
    };
    void loadTracking();
    const interval = setInterval(() => { void loadTracking(); }, 5000);
    return () => { active = false; clearInterval(interval); };
  }, [token, selectedOrder?.id, detailOrder?.status]);



  const acceptQuote = async (groupId: string) => {
    if (!token || accepting) return;
    setAccepting(groupId); setActionError('');
    try {
      await request('/orders/groups/' + groupId + '/delivery-quote/accept', { method: 'PATCH', headers: { Authorization: 'Bearer ' + token } });
      onRefresh();
    } catch (reason) { setActionError(reason instanceof Error ? reason.message : 'Acceptation du devis impossible.'); }
    finally { setAccepting(null); }
  };

  const cancelOrder = async (orderId: string) => {
    if (!token || accepting || cancelling) return;
    const reason = window.prompt('Motif de l’annulation (5 caractères minimum) :');
    if (reason === null) return;
    if (reason.trim().length < 5) { setActionError('Le motif doit contenir au moins 5 caractères.'); return; }
    setCancelling(orderId); setActionError('');
    try {
      await request(orderId.startsWith('group:') ? '/orders/groups/' + orderId.slice(6) + '/cancel' : '/orders/' + orderId + '/status', {
        method: 'PATCH',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify(orderId.startsWith('group:') ? { reason: reason.trim() } : { status: 'CANCELLED', reason: reason.trim() }),
      });
      onRefresh();
    } catch (reason) { setActionError(reason instanceof Error ? reason.message : 'Annulation impossible.'); }
    finally { setCancelling(null); }
  };

  if (view !== 'orders' && !modalOpen) return null;

  const counts = {
    ACTIVE: orders.filter((order) => filterFor(order) === 'ACTIVE').length,
    COMPLETED: orders.filter((order) => filterFor(order) === 'COMPLETED').length,
    CANCELLED: orders.filter((order) => filterFor(order) === 'CANCELLED').length,
  };
  const status = detailOrder?.status ?? '';
  const progress = status === 'DELIVERED' ? 3 : status === 'DELIVERING' ? 2 : status === 'CONFIRMED' ? 1 : 0;
  const group = selectedOrder?.orderGroup;
  const quotePending = group?.deliveryQuoteStatus === 'QUOTE_REQUIRED';
  const quoted = group?.deliveryQuoteStatus === 'QUOTED';
  const isPending = status === 'PENDING' && !detailOrder?.paidAt;

  return (
    <main className={view === 'orders' ? 'orders-page' : 'orders-page orders-modal-host'} onClick={view === 'orders' ? undefined : () => setModalOpen(false)}>
      {view === 'orders' && <div className="orders-breadcrumb"><span>Accueil</span><span>›</span><strong>Mes commandes</strong></div>}
      {!token ? <div className="orders-empty">Connectez-vous dans votre compte pour consulter vos commandes.</div> : (
        <div className={view === 'orders' ? 'orders-layout' : 'orders-layout orders-modal-layout'} onClick={view === 'orders' ? undefined : (event) => event.stopPropagation()}>
          {view === 'orders' && <aside className="orders-history">
            <div className="orders-heading"><div><p className="eyebrow">Votre espace</p><h1>Historique des commandes</h1></div><button type="button" className="orders-refresh" onClick={onRefresh} disabled={loading} aria-label="Actualiser">↻</button></div>
            <div className="orders-tabs" role="tablist" aria-label="Filtrer les commandes">
              <button type="button" role="tab" aria-selected={filter === 'ACTIVE'} className={filter === 'ACTIVE' ? 'active' : ''} onClick={() => setFilter('ACTIVE')}>En cours ({counts.ACTIVE})</button>
              <button type="button" role="tab" aria-selected={filter === 'COMPLETED'} className={filter === 'COMPLETED' ? 'active' : ''} onClick={() => setFilter('COMPLETED')}>Terminées ({counts.COMPLETED})</button>
              <button type="button" role="tab" aria-selected={filter === 'CANCELLED'} className={filter === 'CANCELLED' ? 'active' : ''} onClick={() => setFilter('CANCELLED')}>Annulées ({counts.CANCELLED})</button>
            </div>
            <label className="orders-search"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Rechercher par #commande ou boutique…" /></label>
            {loading && <p className="orders-feedback">Chargement des commandes…</p>}
            {error && <p className="error orders-feedback" role="alert">{error}</p>}
            {actionError && <p className="error orders-feedback" role="alert">{actionError}</p>}
            {!loading && !error && visibleOrders.length === 0 && <div className="orders-empty">Aucune commande dans cette catégorie.</div>}
            <div className="orders-list">
              {visibleOrders.map((order) => (
                <button type="button" key={order.id} className={'order-history-card' + (selectedOrder?.id === order.id ? ' selected' : '')} onClick={() => setSelectedOrderId(order.id)}>
                  <span className="order-card-top"><strong>Commande #SB-{shortId(order.id)}</strong><time>{dateLabel(order.createdAt)}</time></span>
                  <span className="order-card-shop">{order.shop?.name ?? 'Boutique SuguBa'}</span>
                  <span className="order-card-description">{order.items?.length ?? 0} article(s) · {order.paymentMethod === 'CASH_ON_DELIVERY' ? 'Paiement à la livraison' : 'Mobile Money'}</span>
                  <span className="order-card-bottom"><span className={'order-status-chip ' + (order.status === 'CANCELLED' ? 'cancelled' : order.status === 'DELIVERED' ? 'delivered' : 'active')}>{order.status === 'CANCELLED' ? '× Annulée' : order.status === 'DELIVERED' ? '✓ Livrée' : order.status === 'DELIVERING' ? '⌁ En livraison' : order.status === 'CONFIRMED' ? '✓ Confirmée' : '◷ En attente'}</span><strong>{money(order.totalAmount)}</strong></span>
                </button>
              ))}
            </div>
            {!loading && total > 20 && <Pagination page={page} total={total} pageSize={20} onChange={onPageChange} />}
          </aside>}

          <section className={view === 'orders' ? 'order-detail-panel' : 'order-detail-panel order-detail-modal'} role={view === 'orders' ? undefined : 'dialog'} aria-modal={view === 'orders' ? undefined : true} aria-label="Détail de la commande" aria-live="polite">
            {!selectedOrder ? <div className="orders-empty orders-detail-empty">Sélectionnez une commande pour afficher ses détails.</div> : (
              <>
                <header className="order-detail-header">
                  <div><h2>Détails de la commande #SB-{shortId(selectedOrder.id)}</h2><div className="order-detail-meta"><span className={'order-status-chip ' + (status === 'CANCELLED' ? 'cancelled' : status === 'DELIVERED' ? 'delivered' : 'active')}>{orderStatusLabel(status)}</span><span>Date : {selectedOrder.createdAt ? new Date(selectedOrder.createdAt).toLocaleString('fr-FR') : '—'}</span></div></div>
                  <div className="order-detail-header-actions"><button type="button" className="orders-refresh" onClick={onRefresh} disabled={loading} aria-label="Actualiser les détails">↻</button>{view !== 'orders' && <button type="button" className="order-modal-close" onClick={() => setModalOpen(false)} aria-label="Fermer le détail de la commande">×</button>}</div>
                </header>

                {status !== 'CANCELLED' && (
                  <div className="order-progress" aria-label="Progression de la commande">
                    {['Confirmée', 'En préparation', 'En livraison', 'Livrée'].map((label, index) => (
                      <div className={'order-progress-step ' + (index <= progress ? 'done' : '') + (index === progress ? ' current' : '')} key={label}><span className="progress-dot">{index < progress ? '✓' : index === progress ? '•' : ''}</span><span><strong>{label}</strong><small>{index === progress ? 'Statut actuel' : index < progress ? 'Étape terminée' : 'À venir'}</small></span></div>
                    ))}
                  </div>
                )}

                {status !== 'DELIVERED' && status !== 'CANCELLED' && (
                  <section className="order-deposit-authorization">
                    <div className="order-deposit-heading">
                      <div><strong>Autoriser un dépôt sans présence</strong><p>Si vous ne pouvez pas être présent, vous pouvez autoriser le livreur à déposer le colis à un endroit précis. Cette autorisation est facultative et révocable tant qu’aucune preuve n’a été soumise.</p></div>
                      <span className={depositAuthorization?.status === 'ACTIVE' ? 'authorization-status active' : 'authorization-status'}>{authorizationLoading ? 'Chargement…' : depositAuthorization?.status === 'ACTIVE' ? 'Autorisation active' : 'Non autorisé'}</span>
                    </div>
                    {authorizationError && <p className="error authorization-feedback" role="alert">{authorizationError}</p>}
                    {authorizationMessage && <p className="authorization-success" role="status">{authorizationMessage}</p>}
                    {depositAuthorization?.status === 'ACTIVE' && (
                      <div className="authorization-current">
                        <strong>Adresse autorisée : {depositAuthorization.depositAddress}</strong>
                        {depositAuthorization.depositInstructions && <p>Consignes : {depositAuthorization.depositInstructions}</p>}
                        {(depositAuthorization.latitude != null && depositAuthorization.longitude != null) && <small>GPS : {Number(depositAuthorization.latitude).toFixed(5)}, {Number(depositAuthorization.longitude).toFixed(5)}</small>}
                        {(depositAuthorization.recipientName || depositAuthorization.recipientPhone) && <small>Tiers désigné : {[depositAuthorization.recipientName, depositAuthorization.recipientPhone].filter(Boolean).join(' · ')}</small>}
                        <div className="authorization-current-actions">
                          <button type="button" className="authorization-edit" disabled={authorizationBusy || authorizationLoading || !!deliveryConfirmation?.proofs?.length} onClick={() => { setAuthorizationEditing(true); setAuthorizationMessage(''); setAuthorizationError(''); }}>{'Modifier les consignes'}</button>
                          <button type="button" className="authorization-revoke" disabled={authorizationBusy || authorizationLoading || !!deliveryConfirmation?.proofs?.length} onClick={() => void revokeDepositAuthorization()}>{authorizationBusy ? 'Traitement…' : 'Retirer l’autorisation'}</button>
                        </div>
                        {deliveryConfirmation?.proofs?.length > 0 && <small>Une preuve a déjà été soumise : le retrait doit être demandé au support.</small>}
                      </div>
                    )}
                    {!authorizationLoading && (!depositAuthorization || authorizationEditing) && (
                      <div className="authorization-form">
                        <label>Adresse précise du dépôt<input value={depositAddress} onChange={(event) => setDepositAddress(event.target.value)} placeholder="Ex. : chez le gardien, entrée B, immeuble…" maxLength={500} /></label>
                        <label>Consignes complémentaires<textarea value={depositInstructions} onChange={(event) => setDepositInstructions(event.target.value)} placeholder="Précisez où et comment laisser le colis en sécurité." maxLength={2000} rows={2} /></label>
                        <div className="authorization-coordinate-fields">
                          <label>Latitude (facultatif)<input type="number" min="-90" max="90" step="any" value={depositLatitude} onChange={(event) => setDepositLatitude(event.target.value)} placeholder="12.6392" /></label>
                          <label>Longitude (facultatif)<input type="number" min="-180" max="180" step="any" value={depositLongitude} onChange={(event) => setDepositLongitude(event.target.value)} placeholder="-8.0029" /></label>
                        </div>
                        <div className="authorization-coordinate-fields">
                          <label>Nom du tiers (facultatif)<input value={recipientName} onChange={(event) => setRecipientName(event.target.value)} placeholder="Nom de la personne désignée" maxLength={160} /></label>
                          <label>Téléphone du tiers (facultatif)<input value={recipientPhone} onChange={(event) => setRecipientPhone(event.target.value)} placeholder="+223…" maxLength={32} /></label>
                        </div>
                        <p className="authorization-disclaimer">En enregistrant, vous autorisez explicitement le dépôt à cette adresse même en votre absence. Le livreur devra fournir une photo, sa position GPS et l’heure du dépôt. La commande ne sera pas clôturée automatiquement.</p>
                        <div className="authorization-form-actions">
                          <button type="button" className="authorization-save" disabled={authorizationBusy || authorizationLoading || !depositAddress.trim()} onClick={() => void saveDepositAuthorization()}>{authorizationBusy ? 'Enregistrement…' : depositAuthorization ? 'Enregistrer les modifications' : 'Autoriser le dépôt sans présence'}</button>
                          {depositAuthorization && <button type="button" className="authorization-cancel-edit" disabled={authorizationBusy} onClick={() => { setAuthorizationEditing(false); setAuthorizationError(''); }}>Annuler la modification</button>}
                        </div>
                      </div>
                    )}
                  </section>
                )}

                {status === 'DELIVERING' && (
                  <section ref={deliveryProofRef} className="order-state-note" aria-label="Confirmation de réception">
                    <strong>Confirmation de réception</strong>
                    {deliveryConfirmation?.status === 'AWAITING_CUSTOMER' ? (
                      <p>Le livreur a déposé une preuve photo avec sa position GPS et son attestation. Vérifiez la remise avant de confirmer.</p>
                    ) : deliveryConfirmation?.status === 'DISPUTED' ? (
                      <p>Votre signalement est enregistré. La confirmation et le règlement restent bloqués jusqu’à l’examen du dossier par SuguBa.</p>
                    ) : (
                      <p>Lorsque vous avez reçu votre commande, confirmez directement ici. Aucun code à six chiffres n’est nécessaire.</p>
                    )}
                    {deliveryConfirmation?.reviewNote && <p>{deliveryConfirmation.reviewNote}</p>}
                    {Array.isArray(deliveryConfirmation?.proofs) && deliveryConfirmation.proofs.length > 0 && (
                      <div className="order-proof-summary">
                        {deliveryConfirmation.proofs.map((proof: any) => (
                          <p key={proof.id}>
                            <strong>{proof.type === 'HANDOVER_SIGNATURE' ? 'Signature électronique du livreur' : proof.type === 'DEPOSIT_PHOTO' ? 'Photo du dépôt sans présence' : 'Preuve de remise'}</strong> · {proof.capturedAt ? new Date(proof.capturedAt).toLocaleString('fr-FR') : 'Date non renseignée'}
                            {proof.latitude != null && proof.longitude != null ? ` · GPS ${Number(proof.latitude).toFixed(5)}, ${Number(proof.longitude).toFixed(5)}` : ''}
                            {proof.attestationText && <span> · Attestation du livreur : {proof.attestationText}</span>}{' '}<button type="button" onClick={() => void openPrivateFile('/delivery/orders/' + selectedOrder.id + '/proofs/' + proof.id + '/file', token).catch((reason) => setActionError(reason instanceof Error ? reason.message : 'Ouverture de la preuve impossible.'))}>{proof.type === 'HANDOVER_SIGNATURE' ? 'Voir la signature' : 'Voir la photo'}</button>
                          </p>
                        ))}
                      </div>
                    )}
                    {deliveryConfirmation?.status === 'AWAITING_CUSTOMER' && !deliveryConfirmation?.proofs?.some((proof: any) => proof.type === 'HANDOVER_SIGNATURE' || proof.type === 'DEPOSIT_PHOTO') && (
                      <p>En attente de la preuve de remise du livreur.</p>
                    )}
                    {deliveryConfirmation?.status === 'AWAITING_CUSTOMER' && deliveryConfirmation?.proofs?.some((proof: any) => proof.type === 'HANDOVER_SIGNATURE' || proof.type === 'DEPOSIT_PHOTO') && (
                      <div className="order-confirmation-actions">
                        <button type="button" disabled={deliveryActionBusy} onClick={() => void confirmReceipt()}>
                          {deliveryActionBusy ? 'Traitement…' : 'Confirmer la réception'}
                        </button>
                        <button type="button" className="secondary" disabled={deliveryActionBusy} onClick={() => void disputeReceipt()}>
                          Signaler un problème
                        </button>
                      </div>
                    )}
                  </section>
                )}

                {status === 'DELIVERING' ? (
                  <div className="order-live-tracking">
                    {tracking?.trackingAvailable && tracking.position ? <>
                      <div className="tracking-live-heading"><span className="tracking-live-dot"></span><strong>Position du livreur actualisée</strong><small>Actualisation automatique toutes les 5 secondes</small></div>
                      <div className="tracking-coordinate-row"><span>Latitude : {tracking.position.latitude.toFixed(5)}</span><span>Longitude : {tracking.position.longitude.toFixed(5)}</span></div>
                      {tracking.destination?.latitude != null && tracking.destination?.longitude != null ? (
                        <div className="tracking-map-frame">
                          <iframe
                            title="Carte de suivi de la livraison"
                            loading="lazy"
                            referrerPolicy="no-referrer-when-downgrade"
                            src={'https://www.google.com/maps?output=embed&saddr=' + tracking.position.latitude + ',' + tracking.position.longitude + '&daddr=' + tracking.destination.latitude + ',' + tracking.destination.longitude}
                          />
                        </div>
                      ) : (
                        <p className="tracking-destination-missing">La carte intégrée sera disponible dès que les coordonnées GPS de destination seront renseignées.</p>
                      )}
                      <a className="tracking-map-link" href={'https://www.google.com/maps/dir/' + tracking.position.latitude + ',' + tracking.position.longitude + '/' + (tracking.destination?.latitude != null && tracking.destination?.longitude != null ? tracking.destination.latitude + ',' + tracking.destination.longitude : '')} target="_blank" rel="noreferrer">Ouvrir l’itinéraire dans Google Maps ↗</a>
                      <small>Dernière position reçue : {new Date(tracking.position.updatedAt).toLocaleString('fr-FR')}</small>
                    </> : <div className="tracking-unavailable"><strong>{trackingError ? 'Suivi temporairement indisponible' : 'En attente de la position GPS du livreur'}</strong><small>{tracking?.reason === 'LOCATION_STALE' ? 'La dernière position reçue est trop ancienne. Le suivi reprendra dès réception d’une nouvelle position.' : 'Le livreur doit démarrer le partage GPS depuis son application.'}</small></div>}
                  </div>
                ) : status === 'CANCELLED' ? (
                  <div className="order-state-note cancelled-note">Cette commande a été annulée.{selectedOrder.cancellationReason ? ' Motif : ' + selectedOrder.cancellationReason : ''}</div>
                ) : quotePending || quoted ? (
                  <div className="order-state-note"><strong>{quoted ? 'Devis de transport disponible' : 'Devis de transport en préparation'}</strong><p>{quoted ? 'Le transporteur et le montant sont renseignés ci-dessous. La suite sera débloquée après votre acceptation.' : 'SuguBa prépare le devis pour votre destination. Aucun frais ne sera ajouté avant votre acceptation.'}</p></div>
                ) : (
                  <div className="order-state-note"><strong>Suivi de votre commande</strong><p>Le statut sera actualisé dès que la boutique ou le livreur fera avancer la commande.</p></div>
                )}

                {group?.deliveryQuoteStatus === 'QUOTED' && (
                  <div className="order-delivery-quote"><div><strong>Devis transport : {money(group.transportQuoteAmount ?? 0)}</strong><p>{group.transportCompany ?? 'Transporteur à confirmer'} · {[group.deliveryRegion, group.deliveryCity, group.deliveryCountry].filter(Boolean).join(' — ') || 'Destination'}</p>{group.transportQuoteNote && <p>{group.transportQuoteNote}</p>}</div><button type="button" disabled={accepting !== null} onClick={() => void acceptQuote(group.id)}>{accepting === group.id ? 'Acceptation…' : 'Accepter le devis'}</button></div>
                )}

                {detailOrder?.driver && <div className="order-driver-contact"><span className="driver-avatar" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v10M7 12h10"/></svg></span><span><strong>{detailOrder.driver.name}</strong><small>Livreur SuguBa · Affecté à votre commande</small></span><div className="order-contact-actions">{detailOrder.driver.phone && <a href={'tel:' + detailOrder.driver.phone}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h3l2 5-2 2a15 15 0 0 0 5 5l2-2 5 2v3c0 1-1 2-2 2A16 16 0 0 1 3 6c0-1 1-2 2-2Z"/></svg> Appeler le livreur</a>}<button type="button" onClick={() => onOpenMessages(selectedOrder.id)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.5-3A7.5 7.5 0 1 1 20 11.5Z"/></svg> Message livreur</button></div></div>}
                <div className="order-detail-shop"><div className="order-shop-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 10h18l-2-6H5l-2 6Z"/><path d="M4 10v10h16V10M9 20v-6h6v6M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/></svg></div><div><strong>{selectedOrder.shop?.name ?? 'Boutique SuguBa'}</strong><small>{[detailOrder?.shop?.neighborhood, detailOrder?.shop?.region].filter(Boolean).join(' · ') || (detailLoading ? 'Chargement de l’adresse…' : 'Adresse non renseignée')}</small></div><div className="order-shop-actions"><button type="button" disabled={!detailOrder?.shop?.id && !selectedOrder?.shop?.id} onClick={() => { const shopId = detailOrder?.shop?.id ?? selectedOrder?.shop?.id; if (shopId) onOpenShopMessages(shopId); }}>Message boutique <span aria-hidden="true">◌</span></button></div></div>
                <div className="order-items-list">
                  <h3>Articles commandés</h3>
                  {(detailOrder?.items ?? selectedOrder.items ?? []).map((item: any) => <div className="order-item-row" key={item.id}><span><strong>{item.product?.name ?? 'Article'}</strong><small>{[item.variant?.size, item.variant?.color].filter(Boolean).join(' · ') || 'Variante'}</small></span><span>× {item.quantity}</span><strong>{money(item.totalPrice)}</strong></div>)}
                  {!(detailOrder?.items ?? selectedOrder.items)?.length && <p className="muted">Le détail des articles n’est pas disponible.</p>}
                </div>
                <div className="order-payment-address">
                  <div><h3>▣ Paiement</h3><strong>{detailOrder?.paymentMethod === 'CASH_ON_DELIVERY' ? 'Paiement à la livraison' : 'Mobile Money'}</strong><small>{detailOrder?.paidAt ? 'Paiement confirmé' : 'Paiement en attente de confirmation'}</small>{detailOrder?.paidAt && <small>Payé le {dateLabel(detailOrder?.paidAt)}</small>}</div>
                  <div><h3><svg className="inline-order-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg> Livraison</h3><strong>{group?.deliveryCity || group?.deliveryRegion || (group?.deliveryZone === 'BAMAKO' ? 'Bamako' : 'Adresse de livraison')}</strong><small>{[group?.deliveryRegion, group?.deliveryCountry].filter(Boolean).join(' · ') || 'Adresse communiquée lors de la commande'}</small></div>
                </div>
                <div className="order-total-summary"><div><span>Sous-total / commande</span><strong>{money(selectedOrder.totalAmount)}</strong></div>{group?.deliveryQuoteStatus === 'QUOTED' && <div><span>Devis transport (à accepter)</span><strong>{money(group.transportQuoteAmount ?? 0)}</strong></div>}<div className="order-total-line"><strong>Total de la commande</strong><strong>{money(selectedOrder.totalAmount)}</strong></div></div>
                <footer className="order-detail-footer"><button type="button" className="order-invoice-button" onClick={() => window.print()}>▤ Télécharger la facture</button><span>Référence : {selectedOrder.id}</span>{isPending && <button type="button" className="order-cancel-button" disabled={cancelling !== null || accepting !== null} onClick={() => void cancelOrder(group?.id ? 'group:' + group.id : selectedOrder.id)}>{cancelling ? 'Annulation…' : 'Annuler la commande'}</button>}</footer>
              </>
            )}
          </section>
        </div>
      )}
    </main>
  );
}

function orderStatusLabel(status: string) {
  if (status === 'DELIVERING') return 'En cours de livraison';
  if (status === 'DELIVERED') return 'Livrée';
  if (status === 'CONFIRMED') return 'Confirmée';
  if (status === 'CANCELLED') return 'Annulée';
  return 'En attente';
}
