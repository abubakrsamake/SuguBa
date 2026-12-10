import type { PaymentStatus } from './types/payments.types';

const labels: Record<PaymentStatus, string> = {
  PENDING: 'En attente', PROCESSING: 'En traitement', PAID: 'Payé',
  FAILED: 'Échoué', CANCELLED: 'Annulé', REFUNDED: 'Remboursé',
  PARTIALLY_REFUNDED: 'Partiellement remboursé',
};

export default function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return <span className={`pay-status ${status.toLowerCase()}`}>{labels[status] ?? status}</span>;
}
