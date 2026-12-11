import type { PaymentProvider, PaymentStatus } from './types/payments.types';

type Filters = { status: string; provider: string; from: string; to: string };
export default function PaymentFilters({ value, onChange }: {
  value: Filters; onChange: (next: Filters) => void;
}) {
  const update = (key: keyof Filters, next: string) => onChange({ ...value, [key]: next });
  return <div className="payment-filters">
    <label>Statut<select value={value.status} onChange={(e) => update('status', e.target.value)}>
      <option value="">Tous les statuts</option>
      {(['PENDING','PROCESSING','PAID','FAILED','CANCELLED','REFUNDED','PARTIALLY_REFUNDED'] as PaymentStatus[]).map((status) => <option key={status} value={status}>{status}</option>)}
    </select></label>
    <label>Opérateur<select value={value.provider} onChange={(e) => update('provider', e.target.value)}>
      <option value="">Tous les opérateurs</option>
      {(['ORANGE_MONEY','WAVE','MOOV_MONEY'] as PaymentProvider[]).map((provider) => <option key={provider} value={provider}>{provider.replace('_',' ')}</option>)}
    </select></label>
    <label>Du<input type="date" value={value.from} onChange={(e) => update('from', e.target.value)} /></label>
    <label>Au<input type="date" value={value.to} onChange={(e) => update('to', e.target.value)} /></label>
    <button type="button" className="ghost-btn" onClick={() => onChange({ status: '', provider: '', from: '', to: '' })}>Effacer</button>
  </div>;
}
