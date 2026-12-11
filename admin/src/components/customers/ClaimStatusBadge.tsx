import type { ClaimStatus } from '../../types/claims.types';
export default function ClaimStatusBadge({ status }: { status: ClaimStatus }) {
  const labels: Record<ClaimStatus,string> = { OPEN:'Ouverte', IN_PROGRESS:'En cours', WAITING_CUSTOMER:'En attente client', RESOLVED:'Résolue', REJECTED:'Rejetée', CLOSED:'Clôturée' };
  return <span className={'status-pill ' + (status === 'RESOLVED' || status === 'CLOSED' ? 'active' : 'pending')}>{labels[status]}</span>;
}