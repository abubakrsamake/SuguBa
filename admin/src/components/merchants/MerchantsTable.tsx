import type { MerchantShop } from '../../types/merchants.types';
import MerchantStatusBadge from './MerchantStatusBadge';
import MerchantActionButtons from './MerchantActionButtons';
export default function MerchantsTable({shops,ownerNames,onView,onEdit,onDeactivate}:{shops:MerchantShop[];ownerNames:Record<string,string>;onView:(s:MerchantShop)=>void;onEdit:(s:MerchantShop)=>void;onDeactivate:(s:MerchantShop)=>void}) {
 return <div className="table-wrap"><table><thead><tr>{['Boutique','Propriétaire','Zone','Statut','Actions'].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>
 {shops.length===0?<tr><td colSpan={5}><div className="empty-state">Aucune boutique trouvée.</div></td></tr>:shops.map(s=><tr key={s.id}><td><strong>{s.name}</strong><small className="cell-subtitle">{s.slug}</small></td><td>{ownerNames[s.userId]??s.userId.slice(0,8)}</td><td>{s.region} / {s.neighborhood}</td><td><MerchantStatusBadge verified={s.isVerified} published={s.isPublished}/></td><td><MerchantActionButtons onView={()=>onView(s)} onEdit={()=>onEdit(s)} onDeactivate={()=>onDeactivate(s)}/></td></tr>)}
 </tbody></table></div>;
}