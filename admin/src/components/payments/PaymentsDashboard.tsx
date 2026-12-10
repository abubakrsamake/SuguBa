import type { PaymentDashboardData } from './types/payments.types';

const money = (value: number | string | null | undefined) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'XOF', maximumFractionDigits: 0 }).format(Number(value ?? 0));
export default function PaymentsDashboard({ data, days, onDaysChange }: {
  data: PaymentDashboardData | null; days: number; onDaysChange: (days: number) => void;
}) {
  return <section className="payments-dashboard">
    <div className="panel-header"><div><p className="small-label">Suivi Mobile Money</p><h3>Vue d’ensemble des paiements</h3></div>
      <label className="payment-period">Période<select value={days} onChange={(e) => onDaysChange(Number(e.target.value))}><option value={7}>7 jours</option><option value={30}>30 jours</option><option value={90}>90 jours</option><option value={365}>12 mois</option></select></label>
    </div>
    {!data ? <p className="muted">Statistiques indisponibles.</p> : <>
      <div className="payments-kpis">
        <article><span>Transactions</span><strong>{data.total}</strong></article>
        <article><span>Paiements confirmés</span><strong>{data.paid}</strong></article>
        <article><span>Montant encaissé</span><strong>{money(data.paidAmount)}</strong></article>
        <article><span>Frais Mobile Money</span><strong>{money(data.mobileMoneyFees)}</strong></article>
      </div>
      <div className="payments-status-line">
        <span>En attente : <strong>{data.pending}</strong></span><span>En traitement : <strong>{data.processing}</strong></span>
        <span>Échecs : <strong>{data.failed}</strong></span><span>Annulés : <strong>{data.cancelled}</strong></span>
      </div>
      <div className="payments-provider-list"><h4>Volumes confirmés par opérateur</h4>
        {data.providerVolumes.length ? data.providerVolumes.map((item) => <div className="info-row" key={item.provider}>
          <strong>{item.provider.replace('_',' ')}</strong><span>{money(item._sum.amount)} · {item._count._all} transaction(s)</span>
        </div>) : <p className="muted">Aucun paiement confirmé sur cette période.</p>}
      </div>
    </>}
  </section>;
}
