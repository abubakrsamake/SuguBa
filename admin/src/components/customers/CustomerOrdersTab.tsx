import type { Order } from '../../types';

export default function CustomerOrdersTab({ orders, loading }: { orders: Order[]; loading: boolean }) {
  if (loading) return <p className="helper-text">Chargement des commandes…</p>;
  return <div className="table-wrap"><table><thead><tr><th>Référence</th><th>Boutique</th><th>Montant</th><th>Statut</th><th>Date</th></tr></thead><tbody>
    {orders.length === 0 ? <tr><td colSpan={5}><div className="empty-state">Aucune commande trouvée pour ce client.</div></td></tr> : orders.map((order) => <tr key={order.id}>
      <td>{order.id.slice(0, 10)}</td><td>{order.shop?.name || order.shopId}</td><td>{new Intl.NumberFormat('fr-FR',{style:'currency',currency:'XOF',maximumFractionDigits:0}).format(Number(order.totalAmount))}</td><td>{order.status}</td><td>{new Date(order.createdAt).toLocaleDateString('fr-FR')}</td>
    </tr>)}
  </tbody></table></div>;
}