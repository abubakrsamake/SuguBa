import type { User } from '../../types/users.types';

export default function UserActivity({ user }: { user: User }) {
  return <section><h4>Activité du compte</h4><div className="metric-grid">
    {user.role === 'CLIENT' && <><div className="metric-card"><span>Commandes passées</span><strong>{user._count?.customerOrders ?? 0}</strong></div><div className="metric-card"><span>Commandes traitées</span><strong>{user._count?.processedOrders ?? 0}</strong></div></>}
    {user.role === 'MERCHANT' && <><div className="metric-card"><span>Boutiques possédées</span><strong>{user._count?.shops ?? user.shops?.length ?? 0}</strong></div><div className="metric-card"><span>Accès agent</span><strong>{user._count?.shopMemberships ?? user.shopMemberships?.length ?? 0}</strong></div></>}
  </div></section>;
}