import type { Order } from './types/orders.types';
import { coordinatesMapUrl } from '../../utils/driverLocation';

export default function OrderMap({ order }: { order?: Order }) {
  const hasCoordinates = order?.deliveryLatitude != null && order?.deliveryLongitude != null;
  const hasAddress = Boolean(order?.deliveryAddress || order?.deliveryNeighborhood);
  return (
    <section className="order-map-panel">
      <h4>Localisation de livraison</h4>
      {hasAddress || hasCoordinates ? (
        <dl className="detail-grid">
          {order?.deliveryNeighborhood && <div><dt>Quartier</dt><dd>{order.deliveryNeighborhood}</dd></div>}
          {order?.deliveryAddress && <div><dt>Adresse</dt><dd>{order.deliveryAddress}</dd></div>}
          {hasCoordinates && (
            <div>
              <dt>Coordonnées GPS</dt>
              <dd>
                <a
                  href={coordinatesMapUrl(order!.deliveryLatitude!, order!.deliveryLongitude!)}
                  target="_blank"
                  rel="noreferrer"
                  className="driver-map-link"
                >
                  {order!.deliveryLatitude!.toFixed(5)}, {order!.deliveryLongitude!.toFixed(5)} · Voir la carte
                </a>
              </dd>
            </div>
          )}
        </dl>
      ) : (
        <p className="order-note">Aucune coordonnée GPS ni adresse renseignée pour cette commande.</p>
      )}
    </section>
  );
}