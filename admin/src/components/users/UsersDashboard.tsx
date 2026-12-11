import type { User } from '../../types/users.types';
export default function UsersDashboard({ users, total }: { users: User[]; total: number }) {
  const active = users.filter(u=>u.status==='ACTIVE').length;
  const merchants = users.filter(u=>u.role==='MERCHANT').length;
  const clients = users.filter(u=>u.role==='CLIENT').length;
  return <div className="stats-grid users-summary"><article className="stat-card"><span>Total utilisateurs</span><strong>{total}</strong></article><article className="stat-card"><span>Actifs sur la page</span><strong>{active}</strong></article><article className="stat-card"><span>Commerçants sur la page</span><strong>{merchants}</strong></article><article className="stat-card"><span>Clients sur la page</span><strong>{clients}</strong></article></div>;
}