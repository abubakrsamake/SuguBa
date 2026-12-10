import type { MerchantShop, Product } from '../../types/merchants.types';
import type { User } from '../../types';
import MerchantsDashboard from './MerchantsDashboard';
import MerchantsFilters from './MerchantsFilters';
import MerchantsTable from './MerchantsTable';
export default function MerchantsModule({shops,users,search,verification,publication,products,onVerificationChange,onPublicationChange,onView,onEdit,onDeactivate,canCreate,onCreate}:{shops:MerchantShop[];users:User[];search:string;verification:string;publication:string;products:Product[];onVerificationChange:(v:string)=>void;onPublicationChange:(v:string)=>void;onView:(s:MerchantShop)=>void;onEdit:(s:MerchantShop)=>void;onDeactivate:(s:MerchantShop)=>void;canCreate:boolean;onCreate:()=>void}) {
 const filtered=shops.filter(s=>(!search.trim()||`${s.name} ${s.slug} ${s.region} ${s.neighborhood} ${users.find(u=>u.id===s.userId)?.name??''}`.toLowerCase().includes(search.trim().toLowerCase()))&&(!verification||(verification==='verified'?s.isVerified:!s.isVerified))&&(!publication||(publication==='published'?s.isPublished:!s.isPublished)));
 const names=Object.fromEntries(users.map(u=>[u.id,u.name]));
 return <section className="panel content-panel"><div className="panel-header"><div><p className="small-label">Gestion des boutiques</p><h3>{shops.length} boutiques commerçantes</h3></div>{canCreate && <button type="button" className="primary-btn" onClick={onCreate}><span aria-hidden="true">＋</span> Créer une boutique</button>}</div>
 <MerchantsDashboard shops={shops} totalMerchants={shops.length}/><MerchantsFilters verification={verification} publication={publication} onVerificationChange={onVerificationChange} onPublicationChange={onPublicationChange} count={filtered.length}/>
 <MerchantsTable shops={filtered} ownerNames={names} onView={onView} onEdit={onEdit} onDeactivate={onDeactivate}/></section>;
}