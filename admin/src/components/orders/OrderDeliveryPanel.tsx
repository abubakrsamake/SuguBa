import { openDeliveryProof } from '../../services/api';
import type { Order } from './types/orders.types';
import { orderDate } from './types/orders.types';

const confirmationStatusLabels: Record<string, string> = {
  AWAITING_CUSTOMER: 'En attente du client',
  APPROVED: 'Validée',
  REJECTED: 'Rejetée',
  DISPUTED: 'En litige',
  CLOSED: 'Clôturée',
};

export default function OrderDeliveryPanel({ order }: { order: Order }) {
  const confirmation = order.deliveryConfirmation;
  return (
    <section>
      <h4>Livraison</h4>
      {order.orderGroup && (
        <dl className="detail-grid">
          <div><dt>Zone</dt><dd>{order.orderGroup.deliveryZone}</dd></div>
          <div><dt>Région</dt><dd>{order.orderGroup.deliveryRegion ?? '—'}</dd></div>
          <div><dt>Ville / localité</dt><dd>{order.orderGroup.deliveryCity ?? '—'}</dd></div>
          <div><dt>Pays</dt><dd>{order.orderGroup.deliveryCountry ?? 'Mali'}</dd></div>
          <div><dt>Statut du devis</dt><dd>{order.orderGroup.deliveryQuoteStatus}</dd></div>
        </dl>
      )}
      <dl className="detail-grid">
        <div><dt>Livreur</dt><dd>{order.driver?.name ?? 'Non affecté'}</dd></div>
        <div><dt>Téléphone livreur</dt><dd>{order.driver?.phone ?? '—'}</dd></div>
        <div><dt>Livrée le</dt><dd>{orderDate(order.deliveredAt)}</dd></div>
        {confirmation && (
          <div><dt>Confirmation</dt><dd>{confirmationStatusLabels[confirmation.status] ?? confirmation.status}</dd></div>
        )}
      </dl>
      {confirmation?.reviewNote && (
        <p className="order-note"><strong>Note de confirmation :</strong> {confirmation.reviewNote}</p>
      )}
      {confirmation?.proofs?.length ? (
        <div className="order-note">
          <strong>Preuve(s) de remise ({confirmation.proofs.length})</strong>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            {confirmation.proofs.map((proof) => (
              <button
                key={proof.id}
                type="button"
                className="ghost-btn"
                onClick={() => void openDeliveryProof(order.id, proof.id)}
              >
                {proof.type === 'HANDOVER_SIGNATURE' ? 'Voir la signature' : 'Voir la photo'}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {!order.driver && order.suggestedDriver && (
        <div className="order-note">
          <strong>Proposition automatique : {order.suggestedDriver.name}</strong>
          <p>{order.driverSuggestionReason ?? 'Livreur recommandé selon sa disponibilité et sa charge.'}</p>
          <small>Cette proposition n’est pas une affectation : confirmez-la dans le panneau d’affectation ou choisissez un autre livreur.</small>
        </div>
      )}
      {!order.driver && order.driverSuggestionReason && !order.suggestedDriver && (
        <div className="order-note">
          <strong>Aucune proposition automatique</strong>
          <p>{order.driverSuggestionReason}</p>
        </div>
      )}
      <p className="order-note">La réception est confirmée directement par le client ou fait l’objet d’une preuve de dépôt examinée par l’administration. Aucun code à six chiffres n’est utilisé.</p>
    </section>
  );
}