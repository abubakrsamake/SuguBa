import type { FinanceSummary } from '../../types/finance.types';
const labels: Record<string,string> = { ORANGE_MONEY: 'Orange Money', MOOV_MONEY: 'Moov Money', WAVE: 'Wave' };
const money = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'XOF', maximumFractionDigits: 0 });
export default function FinanceCharts({ data }: { data: FinanceSummary }) {
  const max = Math.max(1, ...data.providerVolumes.map(x => Number(x._sum.amount || 0)));
  return <section className="finance-section"><h3>Encaissements confirmés par opérateur</h3>{data.providerVolumes.length ? data.providerVolumes.map(item => <div className="finance-bar" key={item.provider}><div><strong>{labels[item.provider] ?? item.provider}</strong><span>{money.format(Number(item._sum.amount || 0))} · {item._count._all} transaction(s)</span></div><div className="finance-track"><div style={{width: `${Number(item._sum.amount || 0) / max * 100}%`}} /></div></div>) : <p className="muted">Aucun paiement confirmé sur la période disponible.</p>}</section>;
}
