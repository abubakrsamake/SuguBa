import type { MerchantShop } from '../../types/merchants.types';
export default function MerchantsDashboard({shops,totalMerchants}:{shops:MerchantShop[];totalMerchants:number}) {
 const verified=shops.filter(s=>s.isVerified).length, published=shops.filter(s=>s.isPublished).length;
 return <div className="stats-grid merchants-summary"><article className="stat-card"><span>Boutiques</span><strong>{totalMerchants}</strong></article><article className="stat-card"><span>Vérifiées</span><strong>{verified}</strong></article><article className="stat-card"><span>Publiées</span><strong>{published}</strong></article><article className="stat-card"><span>À traiter</span><strong>{shops.filter(s=>!s.isVerified).length}</strong></article></div>;
}