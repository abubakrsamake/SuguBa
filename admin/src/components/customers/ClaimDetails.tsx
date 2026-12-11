import type { Claim } from '../../types/claims.types';
import ClaimStatusBadge from './ClaimStatusBadge';
export default function ClaimDetails({ claim }: { claim: Claim }) {
  return <div className="detail-grid"><strong>Sujet</strong><span>{claim.subject}</span><strong>Client</strong><span>{claim.customerId}</span><strong>Commande</strong><span>{claim.orderId || '—'}</span><strong>Statut</strong><span><ClaimStatusBadge status={claim.status}/></span><strong>Description</strong><span>{claim.description}</span></div>;
}