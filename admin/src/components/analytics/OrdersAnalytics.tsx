import type { AnalyticsReport } from '../../types/analytics.types';
export default function OrdersAnalytics({ report }: { report: AnalyticsReport }) { return <section className="panel content-panel"><h3>Commandes</h3><p>{report.summary.orders.toLocaleString('fr-FR')} commandes sur la période.</p><ul>{report.status.map(x=><li key={x.status}>{x.status} : {x.count}</li>)}</ul></section>; }
