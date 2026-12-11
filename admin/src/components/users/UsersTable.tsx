import type { User } from '../../types/users.types';
import UserStatusBadge from './UserStatusBadge';
import UserActionsMenu from './UserActionsMenu';

export default function UsersTable({ users, canManage, onView, onEdit, onDisable }: {
  users: User[]; canManage: boolean; onView: (user: User) => void; onEdit: (user: User) => void; onDisable: (user: User) => void;
}) {
  return <div className="table-wrap"><table><thead><tr>{['Utilisateur','Contact','Rôle','Permissions','État','Actions'].map(c=><th key={c}>{c}</th>)}</tr></thead>
    <tbody>{users.length === 0 ? <tr><td colSpan={6}><div className="empty-state">Aucun utilisateur trouvé.</div></td></tr> : users.map(user=><tr key={user.id}>
      <td><strong>{user.name}</strong><small className="cell-subtitle">{user.username ?? user.id}</small></td>
      <td>{user.phone ?? '—'}{user.email && <small className="cell-subtitle">{user.email}</small>}</td><td>{user.role}</td><td>{user.permissions?.length ?? 0}</td><td><UserStatusBadge status={user.status}/></td>
      <td><UserActionsMenu onView={()=>onView(user)} onEdit={()=>onEdit(user)} onDisable={()=>onDisable(user)} canEdit={canManage}/></td>
    </tr>)}</tbody></table></div>;
}