import { useState } from 'react';
import type { CartLine, View } from '../types/marketplace';
import { lineTotal, money } from '../utils/marketplace';
import type { CheckoutPaymentProvider, PaymentOperator } from '../hooks/useCheckout';

type Props = {
  view: View; cart: CartLine[]; total: number; submitting: boolean; token: string;
  deliveryZone: 'BAMAKO' | 'MALI_REGION' | 'INTERNATIONAL'; deliveryRegion: string; deliveryCity: string; deliveryCountry: string;
  deliveryAddress: string; deliveryNeighborhood: string; deliveryLatitude: number | null; deliveryLongitude: number | null; deliveryNotes: string;
  uncertain: boolean; uncertainShop: string; paymentOperators: PaymentOperator[];
  onDeliveryZoneChange: (value: 'BAMAKO' | 'MALI_REGION' | 'INTERNATIONAL') => void;
  onDeliveryRegionChange: (value: string) => void; onDeliveryCityChange: (value: string) => void; onDeliveryCountryChange: (value: string) => void;
  onDeliveryAddressChange: (value: string) => void; onDeliveryNeighborhoodChange: (value: string) => void; onDeliveryNotesChange: (value: string) => void;
  onUseCurrentLocation: () => void; onClearLocation: () => void;
  onCheckout: (paymentMethod: 'CASH_ON_DELIVERY' | 'MOBILE_MONEY', provider?: CheckoutPaymentProvider, promoCode?: string) => void;
  onViewOrders: () => void; onResume: () => void; onLogin: () => void; onHome: () => void; onCart: () => void;
};

const providers: Array<{ code: CheckoutPaymentProvider; label: string; mark: string }> = [
  { code: 'ORANGE_MONEY', label: 'Orange Money', mark: 'OM' },
  { code: 'MOOV_MONEY', label: 'Moov Money', mark: 'M' },
  { code: 'WAVE', label: 'Wave', mark: 'W' },
];

export default function CheckoutSection(props: Props) {
  const {
    view, cart, total, submitting, token, deliveryZone, deliveryRegion, deliveryCity, deliveryCountry,
    deliveryAddress, deliveryNeighborhood, deliveryLatitude, deliveryLongitude, deliveryNotes,
    uncertain, uncertainShop, paymentOperators, onDeliveryZoneChange, onDeliveryRegionChange, onDeliveryCityChange,
    onDeliveryCountryChange, onDeliveryAddressChange, onDeliveryNeighborhoodChange, onDeliveryNotesChange,
    onUseCurrentLocation, onClearLocation, onCheckout, onViewOrders, onResume, onLogin, onHome, onCart,
  } = props;
  const [paymentChoice, setPaymentChoice] = useState<'CASH_ON_DELIVERY' | CheckoutPaymentProvider>('CASH_ON_DELIVERY');
  const [promoInput, setPromoInput] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const hasGps = deliveryLatitude !== null && deliveryLongitude !== null;
  const count = cart.reduce((sum, line) => sum + line.quantity, 0);
  const groups = cart.reduce<Array<{ id: string; name: string; lines: CartLine[] }>>((acc, line) => {
    const group = acc.find((item) => item.id === line.product.shopId);
    if (group) group.lines.push(line);
    else acc.push({ id: line.product.shopId, name: line.product.shop.name, lines: [line] });
    return acc;
  }, []);
  const selectedOperator = paymentOperators.find((operator) => operator.code === paymentChoice);
  const invalidDestination = (!hasGps && deliveryAddress.trim().length < 5)
    || (deliveryZone === 'MALI_REGION' && (deliveryRegion.trim().length < 2 || deliveryCity.trim().length < 2))
    || (deliveryZone === 'INTERNATIONAL' && deliveryCountry.trim().length < 2);
  if (view !== 'checkout') return null;

  return <main className="checkout-page">
    <nav className="breadcrumb checkout-breadcrumb-nav" aria-label="Fil d’Ariane"><button type="button" onClick={onHome}>Accueil</button><span>›</span><button type="button" onClick={onCart}>Panier</button><span>›</span><strong>Finaliser la commande</strong></nav>
    <div className="checkout-layout">
      <section className="checkout-main-card">
        <h1>Finaliser la commande</h1>
        <div className="checkout-progress" aria-label="Étapes de commande">
          <span className="done">1. Panier ✓</span><i /><strong>2. Livraison & Paiement (En cours)</strong><i /><span>3. Confirmation</span>
        </div>
        <section className="checkout-block">
          <h2>1. Adresse & Options de Livraison</h2>
          <label className="field">Zone de livraison *
            <select value={deliveryZone} disabled={submitting} onChange={(event) => onDeliveryZoneChange(event.target.value as Props['deliveryZone'])}>
              <option value="BAMAKO">Bamako</option><option value="MALI_REGION">Autre région du Mali</option><option value="INTERNATIONAL">International</option>
            </select>
          </label>
          {deliveryZone === 'MALI_REGION' && <>
            <label className="field">Région de destination *<input required value={deliveryRegion} disabled={submitting} onChange={(event) => onDeliveryRegionChange(event.target.value)} placeholder="Ex. : Kayes, Ségou…" /></label>
            <label className="field">Ville / localité *<input required value={deliveryCity} disabled={submitting} onChange={(event) => onDeliveryCityChange(event.target.value)} placeholder="Votre ville" /></label>
          </>}
          {deliveryZone === 'INTERNATIONAL' && <label className="field">Pays de destination *<input required value={deliveryCountry} disabled={submitting} onChange={(event) => onDeliveryCountryChange(event.target.value)} placeholder="Pays de destination" /></label>}
          <div className="checkout-address-card">
            <div className="checkout-address-icon">⌖</div>
            <div className="checkout-address-copy"><strong>{deliveryAddress.trim() || 'Votre adresse de livraison'}</strong><span>{deliveryNeighborhood || 'Quartier / commune à préciser'}</span><small>{hasGps ? 'Position GPS enregistrée' : 'Ajoutez votre adresse ou partagez votre position GPS.'}</small></div>
            <button type="button" className="secondary-button" onClick={onUseCurrentLocation} disabled={submitting}>Utiliser GPS</button>
          </div>
          <div className="checkout-address-fields">
            <label className="field">Adresse complète *<textarea required={!hasGps} value={deliveryAddress} disabled={submitting} onChange={(event) => onDeliveryAddressChange(event.target.value)} placeholder="Rue, porte, repère et indications" /></label>
            <label className="field">Quartier / commune<input value={deliveryNeighborhood} disabled={submitting} onChange={(event) => onDeliveryNeighborhoodChange(event.target.value)} placeholder="Ex. : Badalabougou" /></label>
            {hasGps && <button type="button" className="text-button" onClick={onClearLocation}>Retirer la position GPS</button>}
          </div>
          <div className="checkout-delivery-option"><span>♧</span><div><strong>Livraison SuguBa Express</strong><small>{deliveryZone === 'BAMAKO' ? 'Estimation 25–35 min · Frais inclus dans les prix' : 'Transporteur et frais confirmés par devis'}</small></div><b>{deliveryZone === 'BAMAKO' ? 'Incluse' : 'Devis'}</b></div>
          <label className="field">Instructions pour le livreur (facultatif)<input value={deliveryNotes} disabled={submitting} onChange={(event) => onDeliveryNotesChange(event.target.value)} placeholder="Ex. : code porte, repère…" /></label>
        </section>
        <section className="checkout-block">
          <h2>2. Mode de Paiement</h2>
          <div className="checkout-payment-grid">
            <div className="checkout-payment-options">
              {providers.map((provider) => {
                const configured = paymentOperators.find((operator) => operator.code === provider.code);
                const enabled = Boolean(configured?.enabled && configured.phone);
                return <label key={provider.code} className={`checkout-payment-option ${paymentChoice === provider.code ? 'selected' : ''} ${!enabled ? 'unavailable' : ''}`}>
                  <input type="radio" name="checkout-payment" checked={paymentChoice === provider.code} disabled={!enabled} onChange={() => setPaymentChoice(provider.code)} />
                  <span className={`checkout-payment-mark ${provider.code.toLowerCase()}`}>{provider.mark}</span><span><strong>{provider.label}</strong><small>{enabled ? 'Paiement Mobile Money · vérification manuelle' : 'Bientôt disponible'}</small></span>
                </label>;
              })}
              <label className={`checkout-payment-option ${paymentChoice === 'CASH_ON_DELIVERY' ? 'selected' : ''}`}>
                <input type="radio" name="checkout-payment" checked={paymentChoice === 'CASH_ON_DELIVERY'} onChange={() => setPaymentChoice('CASH_ON_DELIVERY')} />
                <span className="checkout-payment-mark cash">▣</span><span><strong>Paiement à la livraison (Cash)</strong><small>Payez en espèces au livreur à l’arrivée</small></span>
              </label>
            </div>
            <div className="checkout-payment-info">
              {paymentChoice === 'CASH_ON_DELIVERY' ? <><strong>Paiement à la livraison</strong><p>Le règlement sera effectué directement auprès du livreur.</p></> : <><strong>{selectedOperator?.label}</strong><p>Numéro de paiement : {selectedOperator?.phone || 'Non configuré'}</p><p>Indiquez votre numéro Mobile Money lors de la validation. La preuve de transfert sera demandée ensuite.</p></>}
            </div>
          </div>
        </section>
        <section className="checkout-block checkout-promo-block">
          <h2>3. Informations Complémentaires</h2>
          <label className="field">Code promo
            <div className="checkout-promo-entry"><input value={promoInput} onChange={(event) => { setPromoInput(event.target.value); setPromoCode(''); }} placeholder="Saisir un code promo" /><button type="button" className="secondary-button" disabled={!promoInput.trim()} onClick={() => setPromoCode(promoInput.trim().toUpperCase())}>Appliquer</button></div>
          </label>
          {promoCode && <small>Code {promoCode} saisi. La remise sera confirmée par le serveur à la commande.</small>}
        </section>
      </section>
      <aside className="checkout-summary-card">
        <h2>Votre Commande</h2>
        <div className="checkout-summary-content">
          <h3>Résumé de la commande ({count} articles)</h3>
          {groups.map((group) => <section className="checkout-summary-shop" key={group.id}>
            <strong>🛍 {group.name}</strong>
            {group.lines.map((line) => <p key={line.variant.id}><span>{line.product.name} ×{line.quantity}</span><b>{money(lineTotal(line.variant, line.quantity))}</b></p>)}
          </section>)}
          <div className="checkout-summary-totals"><p><span>Sous-total produits</span><b>{money(total)}</b></p><p><span>Frais de livraison</span><b>{deliveryZone === 'BAMAKO' ? 'Inclus' : 'Sur devis'}</b></p>{promoCode && <p><span>Code promo</span><b>À confirmer</b></p>}</div>
          <div className="checkout-summary-grand-total"><span>TOTAL ESTIMÉ</span><strong>{money(total)}</strong></div>
          {token ? <button type="button" className="primary-button checkout-confirm-button" disabled={submitting || uncertain || invalidDestination || (paymentChoice !== 'CASH_ON_DELIVERY' && (!selectedOperator?.enabled || !selectedOperator.phone))} onClick={() => onCheckout(paymentChoice === 'CASH_ON_DELIVERY' ? 'CASH_ON_DELIVERY' : 'MOBILE_MONEY', paymentChoice === 'CASH_ON_DELIVERY' ? undefined : paymentChoice, promoCode)}>{submitting ? 'Validation en cours…' : `Confirmer & Commander · ${money(total)} →`}</button> : <button type="button" className="primary-button checkout-confirm-button" onClick={onLogin}>Se connecter pour commander</button>}
          <small className="cart-secure-note">🔒 Commande sécurisée par SuguBa · Notification envoyée aux vendeurs.</small>
        </div>
      </aside>
    </div>
    {uncertain && <div className="feedback error"><p>La commande pour {uncertainShop} a peut-être été enregistrée. Vérifiez « Mes commandes » avant de reprendre.</p><button type="button" onClick={onViewOrders}>Voir mes commandes</button><button type="button" onClick={onResume}>J’ai vérifié, reprendre</button></div>}
  </main>;
}
