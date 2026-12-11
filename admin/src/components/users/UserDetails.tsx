import type { User } from '../../types/users.types';
import UserActivity from './UserActivity';
import UserStatusBadge from './UserStatusBadge';
import RolesPermissions from './RolesPermissions';

export default function UserDetails({ user }: { user: User }) {
  return <div>
    <dl className="detail-grid"><dt>Identifiant</dt><dd>{user.id}</dd><dt>Téléphone</dt><dd>{user.phone ?? '—'}</dd><dt>Pseudo</dt><dd>{user.username ?? '—'}</dd><dt>E-mail</dt><dd>{user.email ?? '—'}</dd><dt>Rôle</dt><dd>{user.role}</dd><dt>Statut</dt><dd><UserStatusBadge status={user.status} /></dd><dt>Créé le</dt><dd>{new Date(user.createdAt).toLocaleString('fr-FR')}</dd><dt>Mis à jour le</dt><dd>{new Date(user.updatedAt).toLocaleString('fr-FR')}</dd></dl>
    <UserActivity user={user} />
    {user.role === 'MERCHANT' && <><h4>Boutiques</h4>{user.shops?.length ? <div className="list-stack">{user.shops.map(s => <div className="info-row" key={s.id}><strong>{s.name}</strong><span>{s.isVerified && s.isPublished ? 'Active' : 'À régulariser'}</span></div>)}</div> : <p>Aucune boutique associée.</p>}</>}
    <h4>Permissions globales</h4><RolesPermissions permissions={user.permissions ?? []} />
    <h4>Accès aux boutiques</h4>{user.shopMemberships?.length ? <div className="list-stack">{user.shopMemberships.map(m => <div className="info-row" key={m.id}><strong>{m.shop.name}</strong><span>{m.isActive ? 'Actif' : 'Désactivé'} · {m.customPermissions.length} permissions</span></div>)}</div> : <p>Aucun accès agent.</p>}
  </div>;
}