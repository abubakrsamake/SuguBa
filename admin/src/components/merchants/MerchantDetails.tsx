import { useState } from 'react';
import type { MerchantShop, Product, Order } from '../../types/merchants.types';
import MerchantInfoTab from './MerchantInfoTab';
import MerchantDocumentsPanel from './MerchantDocumentsPanel';
import MerchantProductsTab from './MerchantProductsTab';
import MerchantOrdersTab from './MerchantOrdersTab';
import MerchantFinanceTab from './MerchantFinanceTab';
import MerchantActivityTab from './MerchantActivityTab';
type Tab='info'|'documents'|'products'|'orders'|'finance'|'activity';
export default function MerchantDetails({shop,ownerName,products,orders,onApproval,canReviewDocuments}:{shop:MerchantShop;ownerName:string;products:Product[];orders?:Order[];onApproval:()=>void;canReviewDocuments:boolean}) {
 const [tab,setTab]=useState<Tab>('info');
 const tabs:Array<[Tab,string]>=[['info','Informations'],['documents','Documents'],['products','Produits'],['orders','Commandes'],['finance','Finance'],['activity','Activité']];
 return <div><div className="merchant-tabs">{tabs.map(([id,label])=><button key={id} className={tab===id?'active':''} onClick={()=>setTab(id)}>{label}</button>)}</div>
 {tab==='info'&&<><MerchantInfoTab shop={shop} ownerName={ownerName}/><div className="form-actions"><button className="primary-btn" onClick={onApproval}>Validation / publication</button></div></>}
 {tab==='documents'&&<MerchantDocumentsPanel shopId={shop.id} canReview={canReviewDocuments}/>}
 {tab==='products'&&<MerchantProductsTab products={products}/>}
 {tab==='orders'&&<MerchantOrdersTab orders={orders}/>}
 {tab==='finance'&&<MerchantFinanceTab/>}
 {tab==='activity'&&<MerchantActivityTab activity={shop.activity}/>}</div>;
}
