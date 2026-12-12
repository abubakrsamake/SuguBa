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
  const [error, setError] = useState('');
  const [status, setStatus] = useState<ClaimStatus | ''>('');
  const [resolving, setResolving] = useState<Claim | null>(null);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const result = await claimsApi.list({ page: 1, limit: 50, customerId, status: status || undefined, q: search });
      setClaims(result.items);
      setSelected((current) => current ? result.items.find((item) => item.id === current.id) ?? null : null);
    } catch (reason) {
      setClaims([]); setError(reason instanceof Error ? reason.message : 'Chargement des réclamations impossible.');
    } finally { setLoading(false); }
  }, [customerId, status, search]);
  useEffect(() => { void load(); }, [load]);
  return <section className={compact ? 'claims-center claims-center-compact' : 'panel content-panel claims-center'}>
    {!compact && <div className="panel-header"><div><p className="small-label">Support client</p><h3>Centre des réclamations</h3></div><button className="ghost-btn" type="button" onClick={() => void load()} disabled={loading}>Actualiser</button></div>}
    <div className="claims-toolbar"><label>Statut <select value={status} onChange={(event) => setStatus(event.target.value as ClaimStatus | '')}><option value="">Tous les statuts</option><option value="OPEN">Ouvertes</option><option value="IN_PROGRESS">En cours</option><option value="WAITING_CUSTOMER">En attente client</option><option value="RESOLVED">Résolues</option><option value="REJECTED">Rejetées</option><option value="CLOSED">Clôturées</option></select></label><span>{claims.length} réclamation(s)</span></div>
    {error && <div className="error-box">{error}</div>}
    {loading ? <div className="empty-state">Chargement des réclamations…</div> : claims.length === 0 ? <div className="empty-state">Aucune réclamation enregistrée.</div> :
      <div className="claims-layout"><div className="claims-list">{claims.map((claim) => <button type="button" key={claim.id} className={selected?.id === claim.id ? 'claim-list-item selected' : 'claim-list-item'} onClick={() => setSelected(claim)}><strong>{claim.subject}</strong><span>{claim.customer?.name ?? claim.customerId}</span><ClaimStatusBadge status={claim.status}/><small>{new Date(claim.createdAt).toLocaleString('fr-FR')}</small></button>)}</div>
      {selected && <div className="claim-detail-pane"><ClaimDetails claim={selected}/>{canManage && selected.status !== 'CLOSED' && selected.status !== 'RESOLVED' && selected.status !== 'REJECTED' && <button className="primary-btn" type="button" onClick={() => setResolving(selected)}>Traiter la réclamation</button>}<div className="claim-history">{selected.audits?.map((audit) => <p key={audit.id}><strong>{audit.actor.name}</strong> · {audit.action} · {new Date(audit.createdAt).toLocaleString('fr-FR')}{audit.note ? ' — ' + audit.note : ''}</p>)}</div></div>}</div>}
    {resolving && <ClaimResolutionDialog claim={resolving} onClose={() => setResolving(null)} onResolved={async () => { setResolving(null); await load(); }}/>}
  </section>;
}