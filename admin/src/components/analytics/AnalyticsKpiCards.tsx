import type { AnalyticsReport } from '../../types/analytics.types';
const money = (n: number) => `${n.toLocaleString('fr-FR')} FCFA`;
export default function AnalyticsKpiCards({ report }: { report: AnalyticsReport }) {
 const s = report.summary;
 const items: Array<[string,string|number]> = [['Volume confirmé',money(s.salesVolume)],['Commandes',s.orders],['Commandes confirmées',s.salesOrders],['Produits',s.products],['Ruptures',s.outOfStock],['Stock faible',s.lowStock]];
 return <section className="stats-grid">{items.map(([label,value])=><article className="stat-card" key={label}><span>{label}</span><strong>{value}</strong></article>)}</section>;
}
