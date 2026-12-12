import { useCallback, useEffect, useState } from 'react';
import { claimsApi } from '../../services/claims.api';
import type { Claim, ClaimStatus } from '../../types/claims.types';
import ClaimStatusBadge from './ClaimStatusBadge';
import ClaimDetails from './ClaimDetails';
import ClaimResolutionDialog from './ClaimResolutionDialog';
import '../../styles/claims.css';

export default function ClaimsCenter({ compact = false, customerId, canManage = false, search = '' }: { compact?: boolean; customerId?: string; canManage?: boolean; search?: string }) {
  const [claims, setClaims] = useState<Claim[]>([]);
  const [selected, setSelected] = useState<Claim | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState<ClaimStatus | ''>('');
  const [resolving, setResolving] = useState<Claim | null>(null);
  const [message, setMessage] = useState('');
  const [internal, setInternal] = useState(false);
  const [sending, setSending] = useState(false);

  const openClaim = async (claim: Claim) => {
    setSelected(claim);
    setDetailLoading(true);
    try { setSelected(await claimsApi.get(claim.id)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Détails indisponibles.'); }
    finally { setDetailLoading(false); }
  };

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const result = await claimsApi.list({ page: 1, limit: 50, customerId, status: status || undefined, q: search });
      setClaims(result.items);
      setSelected((current) => {
        if (!current) return null;
        const updated = result.items.find((item) => item.id === current.id);
        if (updated) void openClaim(updated);
        return updated ?? null;
      });
    } catch (reason) {
      setClaims([]); setError(reason instanceof Error ? reason.message : 'Chargement des réclamations impossible.');
    } finally { setLoading(false); }
  }, [customerId, status, search]);

  useEffect(() => { void load(); }, [load]);

  const sendMessage = async () => {
    if (!selected || !message.trim() || !canManage) return;
    setSending(true); setError('');
    try {
      const updated = await claimsApi.addMessage(selected.id, message.trim(), internal);
      setSelected(updated); setMessage(''); setInternal(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Envoi du message impossible.');
    } finally { setSending(false); }
  };

  return <section className={compact ? 'claims-center claims-center-compact' : 'panel content-panel claims-center'}>
    {!compact && <div className="panel-header"><div><p className="small-label">Support client</p><h3>Centre des réclamations</h3></div><button className="ghost-btn" type="button" onClick={() => void load()} disabled={loading}>Actualiser</button></div>}
    <div className="claims-toolbar"><label>Statut <select value={status} onChange={(event) => setStatus(event.target.value as ClaimStatus | '')}><option value="">Tous les statuts</option><option value="OPEN">Ouvertes</option><option value="IN_PROGRESS">En cours</option><option value="WAITING_CUSTOMER">En attente client</option><option value="RESOLVED">Résolues</option><option value="REJECTED">Rejetées</option><option value="CLOSED">Clôturées</option></select></label><span>{claims.length} réclamation(s)</span></div>
    {error && <div className="error-box">{error}</div>}
    {loading ? <div className="empty-state">Chargement des réclamations…</div> : claims.length === 0 ? <div className="empty-state">Aucune réclamation enregistrée.</div> :
      <div className="claims-layout"><div className="claims-list">{claims.map((claim) => <button type="button" key={claim.id} className={selected?.id === claim.id ? 'claim-list-item selected' : 'claim-list-item'} onClick={() => void openClaim(claim)}><strong>{claim.subject}</strong><span>{claim.customer?.name ?? claim.customerId}</span><ClaimStatusBadge status={claim.status}/><small>{new Date(claim.createdAt).toLocaleString('fr-FR')}</small></button>)}</div>
      {selected && <div className="claim-detail-pane">{detailLoading ? <div className="empty-state">Chargement du dossier…</div> : <>
        <ClaimDetails claim={selected}/>
        {selected.status !== 'CLOSED' && selected.status !== 'RESOLVED' && selected.status !== 'REJECTED' && canManage && <button className="primary-btn" type="button" onClick={() => setResolving(selected)}>Traiter la réclamation</button>}
        <section className="claim-conversation"><div className="claims-section-heading"><h4>Échanges</h4><span>{selected.messages?.length ?? 0} message(s)</span></div>
          {selected.messages?.length ? selected.messages.map((item) => <article className={item.isInternal ? 'claim-message internal' : 'claim-message'} key={item.id}><div><strong>{item.sender.name}</strong><span>{item.isInternal ? 'Note interne' : 'Message client'}</span></div><p>{item.body}</p><small>{new Date(item.createdAt).toLocaleString('fr-FR')}</small></article>) : <p className="claims-muted">Aucun échange pour le moment.</p>}
          {canManage && <div className="claim-message-form"><label htmlFor="claim-message">Ajouter un message ou une note</label><textarea id="claim-message" value={message} onChange={(event) => setMessage(event.target.value)} rows={3} maxLength={4000} placeholder="Écrire une réponse au client…"/><label className="claim-internal-toggle"><input type="checkbox" checked={internal} onChange={(event) => setInternal(event.target.checked)}/> Note interne (non visible par le client)</label><button className="primary-btn" type="button" onClick={() => void sendMessage()} disabled={sending || !message.trim()}>{sending ? 'Envoi…' : 'Envoyer'}</button></div>}
        </section>
        <section className="claim-history"><div className="claims-section-heading"><h4>Historique des actions</h4></div>{selected.audits?.length ? selected.audits.map((audit) => <p key={audit.id}><strong>{audit.actor.name}</strong> · {audit.action} · {new Date(audit.createdAt).toLocaleString('fr-FR')}{audit.note ? ' — ' + audit.note : ''}</p>) : <p className="claims-muted">Aucun événement d’historique.</p>}</section>
      </>}</div>}</div>}
    {resolving && <ClaimResolutionDialog claim={resolving} onClose={() => setResolving(null)} onResolved={async () => { setResolving(null); await load(); }}/> }
  </section>;
}
