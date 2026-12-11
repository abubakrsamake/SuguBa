import type { Product } from '../../types/merchants.types';
export default function MerchantProductsTab({products}:{products:Product[]}) {
 return products.length?<div className="list-stack">{products.map(p=><div className="info-row" key={p.id}><div><strong>{p.name}</strong><small className="cell-subtitle">{p.slug}</small></div><span>{p.isPublished?'Publié':'Brouillon'} · {p.variants.reduce((n,v)=>n+v.stockQty,0)} en stock</span></div>)}</div>:<div className="empty-state">Aucun produit associé dans les données chargées.</div>;
}