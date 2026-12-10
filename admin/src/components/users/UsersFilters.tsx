import type { Role, UserStatus } from '../../types/users.types';

export default function UsersFilters({ role, status, onRoleChange, onStatusChange, count, total }: {
  role: string; status: string; onRoleChange: (value: string) => void; onStatusChange: (value: string) => void; count: number; total: number;
}) {
  const roles: Role[] = ['ADMIN', 'MERCHANT', 'CLIENT', 'DRIVER'];
  const statuses: UserStatus[] = ['ACTIVE', 'PENDING', 'SUSPENDED', 'REFUSED', 'DELETED'];
  return <div className="user-filters" aria-label="Filtres utilisateurs">
    <label>Rôle<select value={role} onChange={e => onRoleChange(e.target.value)}><option value="">Tous les rôles</option>{roles.map(v => <option key={v}>{v}</option>)}</select></label>
    <label>Statut<select value={status} onChange={e => onStatusChange(e.target.value)}><option value="">Tous les statuts</option>{statuses.map(v => <option key={v}>{v}</option>)}</select></label>
    <span className="filter-result">{count} résultat(s) affiché(s) sur {total}</span>
  </div>;
}