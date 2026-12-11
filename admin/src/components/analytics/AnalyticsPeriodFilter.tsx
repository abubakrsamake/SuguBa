import type { AnalyticsPeriod } from '../../types/analytics.types';
export default function AnalyticsPeriodFilter({ value,onChange }: { value: AnalyticsPeriod; onChange:(value:AnalyticsPeriod)=>void }) {
 return <label className="analytics-period-filter">Période <select value={value} onChange={e=>onChange(Number(e.target.value) as AnalyticsPeriod)}><option value={7}>7 jours</option><option value={30}>30 jours</option><option value={90}>90 jours</option></select></label>;
}
