import type { PaymentTransaction } from './types/payments.types';
import PaymentStatusBadge from './PaymentStatusBadge';

const money = (value: number | string) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'XOF', maximumFractionDigits: 0 }).format(Number(value));
export default function TransactionsTable({ items, loading, onOpen }: {
  items: PaymentTransaction[]; loading: boolean; onOpen: (item: PaymentTransaction) => void;
}) {
  if (loading) return <p className="muted">Chargement des transactions…</p>;
  if (!items.length) return <p className="muted">Aucune transaction ne correspond aux filtres.</p>;
  return <div className="table-wrap"><table className="data-table">
    <thead><tr><th>Transaction</th><th>Client / boutique</th><th>Opérateur</th><th>Montant</th><th>Statut</th><th>Date</th><th /></tr></thead>
    <tbody>{items.map((item) => <tr key={item.id}>
      <td><strong>{item.id.slice(0, 8)}</strong><small className="cell-subtitle">{item.orderId.slice(0, 8)} · {item.phone ?? 'Téléphone inconnu'}</small></td>
      <td>{item.order.customer.name}<small className="cell-subtitle">{item.order.shop.name}</small></td>
      <td>{item.provider.replace('_',' ')}</td><td>{money(item.amount)}</td>
      <td><PaymentStatusBadge status={item.status} /></td>
      <td>{new Date(item.createdAt).toLocaleString('fr-FR')}</td>
      <td><button type="button" className="table-action" onClick={() => onOpen(item)}>Détails</button></td>
    </tr>)}</tbody>
  </table></div>;
}
