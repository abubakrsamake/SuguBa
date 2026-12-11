import type { MerchantShop } from '../../types/merchants.types';
import MerchantStatusBadge from './MerchantStatusBadge';
export default function MerchantInfoTab({shop,ownerName}:{shop:MerchantShop;ownerName:string}) {
 return <dl className="detail-grid">
  <dt>Boutique</dt><dd>{shop.name}</dd>
  <dt>Propriétaire</dt><dd>{ownerName}</dd>
  <dt>Identifiant</dt><dd>{shop.id}</dd>
  <dt>Slug</dt><dd>{shop.slug}</dd>
  <dt>Téléphone</dt><dd>{shop.shopPhone}</dd>
  <dt>E-mail de contact</dt><dd>{shop.email || shop.owner?.email || 'Non renseigné'}</dd>
  <dt>Localisation</dt><dd>{shop.region}, {shop.neighborhood}</dd>
  <dt>Type</dt><dd>{shop.sellerType}</dd>
  <dt>Code marchand</dt><dd>{shop.merchantCode || 'Non renseigné'}</dd>
  <dt>Opérateur / organisme du code</dt><dd>{shop.merchantCodeProvider || 'Non renseigné'}</dd>
  <dt>Statut</dt><dd><MerchantStatusBadge verified={shop.isVerified} published={shop.isPublished}/></dd>
  <dt>Description</dt><dd>{shop.description??'—'}</dd>
 </dl>;
}
