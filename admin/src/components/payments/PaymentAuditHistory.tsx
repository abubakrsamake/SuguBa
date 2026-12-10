import type { PaymentTransactionDetail } from './types/payments.types';
export default function PaymentAuditHistory({ transaction }: { transaction: PaymentTransactionDetail }) {
  return <section className="payment-detail-section"><h4>Notifications opérateur</h4>
    {transaction.webhookEvents.length ? transaction.webhookEvents.map((event) => <div className="info-row" key={event.id}>
      <span>{event.provider} · {event.status}</span><small>{new Date(event.receivedAt).toLocaleString('fr-FR')}{event.processedAt ? ` · traité le ${new Date(event.processedAt).toLocaleString('fr-FR')}` : ''}</small>
    </div>) : <p className="muted">Aucun webhook enregistré.</p>}
  </section>;
}
