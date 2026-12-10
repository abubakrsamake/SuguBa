import type { UserStatus } from '../../types/users.types';

const labels: Record<UserStatus, string> = {
  ACTIVE: 'Actif', PENDING: 'En attente', SUSPENDED: 'Suspendu', REFUSED: 'Refusé', DELETED: 'Supprimé',
};

export default function UserStatusBadge({ status }: { status: UserStatus }) {
  return <span className={`status-pill ${status === 'ACTIVE' ? 'active' : status === 'SUSPENDED' || status === 'REFUSED' || status === 'DELETED' ? 'suspended' : 'pending'}`}>{labels[status]}</span>;
}