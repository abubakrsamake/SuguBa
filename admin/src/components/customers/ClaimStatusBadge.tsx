import type { ClaimStatus } from '../../types/claims.types';
export default function ClaimStatusBadge({ status }: { status: ClaimStatus }) {
  const labels: Record<ClaimStatus,string> = { OPEN:'Ouverte', IN_PROGRESS:'En cours', RESOLVED:'Résolue', REJECTED:'Rejetée' };
  return <span className={`status-pill ${status === 'RESOLVED' ? 'active' : 'pending'}`}>{labels[status]}</span>;
}