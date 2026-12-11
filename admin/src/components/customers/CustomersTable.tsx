import type { Customer } from '../../types/customers.types';
import CustomerActions from './CustomerActions';

export default function CustomersTable({ customers, onView, onEdit, onSuspend }: {
  customers: Customer[]; onView: (customer: Customer) => void; onEdit: (customer: Customer) => void; onSuspend: (customer: Customer) => void;
}) {
  return <div className="table-wrap"><table><thead><tr>{['Client','Téléphone','E-mail','Commandes','Statut','Actions'].map((label) => <th key={label}>{label}</th>)}</tr></thead>
    <tbody>{customers.length === 0 ? <tr><td colSpan={6}><div className="empty-state">Aucun client trouvé.</div></td></tr> : customers.map((customer) => <tr key={customer.id}>
      <td><strong>{customer.name}</strong><small className="cell-subtitle">{customer.username || customer.id}</small></td>
      <td>{customer.phone || '—'}</td><td>{customer.email || '—'}</td><td>{customer._count?.customerOrders ?? '—'}</td>
      <td><span className={`status-pill ${customer.status === 'ACTIVE' ? 'active' : 'pending'}`}>{customer.status}</span></td>
      <td><CustomerActions suspended={customer.status === 'SUSPENDED'} onView={() => onView(customer)} onEdit={() => onEdit(customer)} onSuspend={() => onSuspend(customer)}/></td>
    </tr>)}</tbody></table></div>;
}