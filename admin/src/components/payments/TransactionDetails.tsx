import type { PaymentTransactionDetail } from './types/payments.types';
import PaymentStatusBadge from './PaymentStatusBadge';
import PaymentAuditHistory from './PaymentAuditHistory';
import FinancialLedger from './FinancialLedger';

const money = (value: number | string) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'XOF', maximumFractionDigits: 0 }).format(Number(value));
export default function TransactionDetails({ transaction, loading, onClose }: {
  transaction: PaymentTransactionDetail | null; loading: boolean; onClose: () => void;
}) {
  return <aside className="panel payment-detail-panel">
    <div className="panel-header"><h3>Détail de transaction</h3><button className="ghost-btn" type="button" onClick={onClose}>Fermer</button></div>
    {loading && <p className="muted">Chargement du détail…</p>}
    {!loading && !transaction && <p className="muted">Sélectionnez une transaction pour afficher son détail.</p>}
    {transaction && <>
      <div className="payment-detail-heading"><strong>{money(transaction.amount)}</strong><PaymentStatusBadge status={transaction.status} /></div>
      <dl className="detail-grid">
        <dt>Identifiant</dt><dd>{transaction.id}</dd><dt>Commande</dt><dd>{transaction.orderId}</dd>
        <dt>Client</dt><dd>{transaction.order.customer.name} · {transaction.order.customer.phone ?? '—'}</dd>
        <dt>Boutique</dt><dd>{transaction.order.shop.name}</dd><dt>Opérateur</dt><dd>{transaction.provider}</dd>
        <dt>Téléphone payé</dt><dd>{transaction.phone ?? '—'}</dd><dt>Référence opérateur</dt><dd>{transaction.providerReference ?? '—'}</dd>
        <dt>ID externe</dt><dd>{transaction.externalTransactionId ?? '—'}</dd>
        <dt>Frais Mobile Money</dt><dd>{money(transaction.mobileMoneyFee)}</dd>
        <dt>Payé le</dt><dd>{transaction.paidAt ? new Date(transaction.paidAt).toLocaleString('fr-FR') : '—'}</dd>
        <dt>Créé le</dt><dd>{new Date(transaction.createdAt).toLocaleString('fr-FR')}</dd>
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
