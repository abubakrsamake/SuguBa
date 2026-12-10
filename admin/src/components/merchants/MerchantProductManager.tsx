import type { Product } from '../../types/merchants.types';
import MerchantProductsTab from './MerchantProductsTab';
export default function MerchantProductManager({products,onManage}:{products:Product[];onManage?:()=>void}) {
 return <section>{onManage&&<div className="panel-header"><h4>Catalogue produits</h4><button className="ghost-btn" onClick={onManage}>Gérer les produits</button></div>}<MerchantProductsTab products={products}/></section>;
}