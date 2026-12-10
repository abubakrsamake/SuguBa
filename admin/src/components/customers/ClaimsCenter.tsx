import { claimsApi } from '../../services/claims.api';
export default function ClaimsCenter({ compact = false }: { compact?: boolean }) {
  return <section className={compact ? 'claims-center claims-center-compact' : 'panel content-panel claims-center'}>
    {!compact && <div className="panel-header"><div><p className="small-label">Support client</p><h3>Centre des réclamations</h3></div></div>}
    <div className="empty-state customer-integration-notice"><h4>Module en attente de connexion backend</h4><p>Aucune API de réclamations n'a été identifiée dans le backend inspecté. Le centre est prêt côté interface, mais n'affiche ni fausses réclamations ni faux statuts.</p><small>Service préparé : claimsApi · {typeof claimsApi.list === 'function' ? 'API contractuelle en attente' : 'indisponible'}</small></div>
  </section>;
}