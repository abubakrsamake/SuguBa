import type { PaymentTransactionDetail } from './types/payments.types';
import PaymentStatusBadge from './PaymentStatusBadge';
import PaymentAuditHistory from './PaymentAuditHistory';
import FinancialLedger from './FinancialLedger';

const money = (value: number | string) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'XOF', maximumFractionDigits: 0 }).format(Number(value));
const providerLabels: Record<string, string> = { ORANGE_MONEY: 'Orange Money', WAVE: 'Wave', MOOV_MONEY: 'Moov Money' };

export default function TransactionDetails({ transaction, loading, onClose }: {
  transaction: PaymentTransactionDetail | null; loading: boolean; onClose: () => void;
}) {
  return <aside className="panel payment-detail-panel" aria-label="Détail de transaction" aria-busy={loading}>
    <div className="panel-header"><div><p className="small-label">Consultation</p><h3>Détail de transaction</h3></div><button className="ghost-btn" type="button" onClick={onClose} aria-label="Fermer le détail">Fermer</button></div>
    {loading && <p className="muted" role="status">Chargement du détail…</p>}
    {!loading && !transaction && <div className="payment-detail-empty"><p>Sélectionnez une transaction pour afficher son détail.</p><small>Les informations de paiement, les notifications opérateur et les écritures comptables apparaîtront ici.</small></div>}
    {!loading && transaction && <>
      <div className="payment-detail-heading"><div><span>Montant de la transaction</span><strong>{money(transaction.amount)}</strong></div><PaymentStatusBadge status={transaction.status} /></div>
      <dl className="detail-grid payment-detail-grid">
        <div><dt>Identifiant</dt><dd>{transaction.id}</dd></div><div><dt>Commande</dt><dd>{transaction.orderId}</dd></div>
        <div><dt>Client</dt><dd>{transaction.order.customer.name} · {transaction.order.customer.phone ?? '—'}</dd></div>
        <div><dt>Boutique</dt><dd>{transaction.order.shop.name}</dd></div><div><dt>Opérateur</dt><dd>{providerLabels[transaction.provider] || transaction.provider}</dd></div>
        <div><dt>Téléphone payé</dt><dd>{transaction.phone ?? '—'}</dd></div><div><dt>Référence opérateur</dt><dd>{transaction.providerReference ?? '—'}</dd></div>
        <div><dt>ID externe</dt><dd>{transaction.externalTransactionId ?? '—'}</dd></div>
        <div><dt>Frais Mobile Money</dt><dd>{money(transaction.mobileMoneyFee)}</dd></div>
        <div><dt>Payé le</dt><dd>{transaction.paidAt ? new Date(transaction.paidAt).toLocaleString('fr-FR') : '—'}</dd></div>
        <div><dt>Créé le</dt><dd>{new Date(transaction.createdAt).toLocaleString('fr-FR')}</dd></div>
      </dl>
      <PaymentAuditHistory transaction={transaction} />
      <FinancialLedger transaction={transaction} />
      <section className="payment-detail-section"><h4>Remboursements liés</h4>
        {transaction.refunds.length ? transaction.refunds.map((refund) => <div className="info-row" key={refund.id}>
          <span>{money(refund.amount)} · {refund.status}</span><small>{refund.reason ?? 'Sans motif'} · {new Date(refund.createdAt).toLocaleString('fr-FR')}</small>
        </div>) : <p className="muted">Aucun remboursement associé.</p>}
      </section>
      <p className="warning-box">Consultation uniquement. Cette interface ne déclenche aucun paiement ni remboursement.</p>
    </>}
  </aside>;
}
