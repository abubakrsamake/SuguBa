import type { AnalyticsDailyPoint } from '../../types/analytics.types';
export default function AnalyticsCharts({ daily }: { daily: AnalyticsDailyPoint[] }) {
 const max=Math.max(1,...daily.map(x=>x.volume));
 return <section className="panel content-panel"><h3>Évolution du volume confirmé</h3>{daily.length ? <div className="analytics-history" aria-label="Volume confirmé journalier">{daily.map(x=><div className="analytics-day" key={x.date} title={`${x.date} · ${x.volume.toLocaleString('fr-FR')} FCFA`}><div className="analytics-column" style={{height:`${100*x.volume/max}%`}}/></div>)}</div> : <p>Aucune donnée disponible.</p>}</section>;
}
