import type { Order } from '../../types/merchants.types';
export default function MerchantOrdersTab({orders}:{orders?:Order[]}) {
 if(!orders) return <div className="empty-state">Les commandes détaillées par boutique ne sont pas encore fournies par ce chargement API.</div>;
 return orders.length?<div className="list-stack">{orders.map(o=><div className="info-row" key={o.id}><strong>{o.id.slice(0,10)}</strong><span>{o.status} · {Number(o.totalAmount).toLocaleString('fr-FR')} XOF</span></div>)}</div>:<div className="empty-state">Aucune commande associée.</div>;
}