import type { PaymentTransactionDetail } from './types/payments.types';
const money = (value: number | string) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'XOF', maximumFractionDigits: 0 }).format(Number(value));
export default function FinancialLedger({ transaction }: { transaction: PaymentTransactionDetail }) {
  return <section className="payment-detail-section"><h4>Écritures comptables</h4>
    {transaction.ledgerEntries.length ? <div className="table-wrap"><table className="data-table">
      <thead><tr><th>Compte</th><th>Type</th><th>Sens</th><th>Montant</th><th>Date</th></tr></thead>
      <tbody>{transaction.ledgerEntries.map((entry) => <tr key={entry.id}>
        <td>{entry.account}</td><td>{entry.type}</td><td>{entry.direction}</td><td>{money(entry.amount)}</td><td>{new Date(entry.createdAt).toLocaleString('fr-FR')}</td>
      </tr>)}</tbody>
    </table></div> : <p className="muted">Aucune écriture liée à cette transaction.</p>}
  </section>;
}
