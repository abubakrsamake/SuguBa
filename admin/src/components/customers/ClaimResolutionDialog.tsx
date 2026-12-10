import { useState } from 'react';
import { claimsApi } from '../../services/claims.api';
import type { Claim } from '../../types/claims.types';
export default function ClaimResolutionDialog({ claim, onClose, onResolved }: { claim: Claim; onClose: () => void; onResolved: () => void | Promise<void> }) {
  const [status, setStatus] = useState<'RESOLVED' | 'REJECTED'>('RESOLVED');
  const [resolution, setResolution] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async () => { if (resolution.trim().length < 5) { setError('Veuillez saisir une résolution d’au moins 5 caractères.'); return; } setBusy(true); setError('');
    try { await claimsApi.resolve(claim.id, { status, resolution: resolution.trim() }); await onResolved(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'La mise à jour a échoué.'); } finally { setBusy(false); }
  };
  return <div className="customer-modal-backdrop" role="presentation"><section className="customer-modal customer-confirm" role="dialog" aria-modal="true"><div className="modal-header"><h3>Traiter la réclamation</h3><button type="button" onClick={onClose} disabled={busy}>×</button></div><div className="modal-body"><p><strong>{claim.subject}</strong></p>
    <label>Décision<select value={status} onChange={(event) => setStatus(event.target.value as 'RESOLVED' | 'REJECTED')}><option value="RESOLVED">Résoudre</option><option value="REJECTED">Rejeter</option></select></label>
    <label>Motif / résolution<textarea value={resolution} onChange={(event) => setResolution(event.target.value)} rows={4} maxLength={3000}/></label>{error && <div className="error-box">{error}</div>}
    <div className="form-actions"><button className="ghost-btn" type="button" onClick={onClose} disabled={busy}>Annuler</button><button className="primary-btn" type="button" onClick={() => void submit()} disabled={busy}>{busy ? 'Enregistrement…' : 'Confirmer'}</button></div></div></section></div>;
}