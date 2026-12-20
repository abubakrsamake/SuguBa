import { useState } from 'react';
import type { CartLine, View } from '../types/marketplace';
import { lineTotal, money, variantLabel } from '../utils/marketplace';
import type { CheckoutPaymentProvider, PaymentOperator, PaymentStep } from '../hooks/useCheckout';

type CartSectionProps = {
  view: View;
  cart: CartLine[];
  total: number;
  shopCount: number;
  submitting: boolean;
  token: string;
  deliveryZone: 'BAMAKO' | 'MALI_REGION' | 'INTERNATIONAL';
  deliveryRegion: string;
  deliveryCountry: string;
  deliveryAddress: string;
  deliveryNeighborhood: string;
  deliveryLatitude: number | null;
  deliveryLongitude: number | null;
  deliveryNotes: string;
  uncertain: boolean;
  uncertainShop: string;
  paymentOperators: PaymentOperator[];
  paymentStep: PaymentStep | null;
  paymentSubmitting: boolean;
  onQuantityChange: (variantId: string, delta: number) => void;
  onRemove: (variantId: string) => void;
  onDeliveryZoneChange: (value: 'BAMAKO' | 'MALI_REGION' | 'INTERNATIONAL') => void;
  onDeliveryRegionChange: (value: string) => void;
  onDeliveryCountryChange: (value: string) => void;
  onDeliveryAddressChange: (value: string) => void;
  onDeliveryNeighborhoodChange: (value: string) => void;
  onDeliveryNotesChange: (value: string) => void;
  onUseCurrentLocation: () => void;
  onClearLocation: () => void;
  onCheckout: (paymentMethod: 'CASH_ON_DELIVERY' | 'MOBILE_MONEY', provider?: CheckoutPaymentProvider, promoCode?: string) => void;
  onSubmitPayment: (input: { payerPhone: string; transactionReference: string; proof: File }) => void;
  onViewOrders: () => void;
  onResume: () => void;
  onLogin: () => void;
};

function PaymentMark({ code }: { code: 'CASH_ON_DELIVERY' | CheckoutPaymentProvider }) {
  if (code === 'CASH_ON_DELIVERY') {
    return <span className="payment-mark payment-mark-cash" aria-hidden="true">
      <svg viewBox="0 0 32 32" role="presentation"><rect x="3" y="8" width="26" height="17" rx="3" /><circle cx="16" cy="16.5" r="4.5" /><path d="M7 12h2m14 0h2M7 21h2m14 0h2" /></svg>
    </span>;
  }
  const marks = {
    ORANGE_MONEY: { text: 'OM', className: 'payment-mark-orange' },
    MOOV_MONEY: { text: 'M', className: 'payment-mark-moov' },
    WAVE: { text: 'W', className: 'payment-mark-wave' },
  } as const;
  const mark = marks[code];
  return <span className={`payment-mark ${mark.className}`} aria-hidden="true">{mark.text}</span>;
}

const PROVIDERS: Array<{ code: CheckoutPaymentProvider; label: string }> = [
  { code: 'ORANGE_MONEY', label: 'Orange Money' },
  { code: 'MOOV_MONEY', label: 'Moov Money' },
  { code: 'WAVE', label: 'Wave' },
];

export default function CartSection({
  view, cart, total, shopCount, submitting, token,
  deliveryZone, deliveryRegion, deliveryCountry, deliveryAddress, deliveryNeighborhood, deliveryLatitude, deliveryLongitude, deliveryNotes,
  uncertain, uncertainShop, paymentOperators, paymentStep, paymentSubmitting,
  onQuantityChange, onRemove, onDeliveryZoneChange, onDeliveryRegionChange, onDeliveryCountryChange, onDeliveryAddressChange, onDeliveryNeighborhoodChange,
  onDeliveryNotesChange, onUseCurrentLocation, onClearLocation, onCheckout, onSubmitPayment,
  onViewOrders, onResume, onLogin,
}: CartSectionProps) {
  const [paymentChoice, setPaymentChoice] = useState<'CASH_ON_DELIVERY' | CheckoutPaymentProvider>('CASH_ON_DELIVERY');
  const [payerPhone, setPayerPhone] = useState('');
  const [transactionReference, setTransactionReference] = useState('');
  const [proof, setProof] = useState<File | null>(null);
  const [promoInput, setPromoInput] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const hasGps = deliveryLatitude !== null && deliveryLongitude !== null;
  const groupedCart = cart.reduce<Array<{ shopId: string; shopName: string; lines: CartLine[] }>>((groups, line) => {
    const existing = groups.find((group) => group.shopId === line.product.shopId);
    if (existing) existing.lines.push(line);
    else groups.push({ shopId: line.product.shopId, shopName: line.product.shop.name, lines: [line] });
    return groups;
  }, []);
  const selectedOperator = paymentChoice === 'CASH_ON_DELIVERY' ? undefined : paymentOperators.find((operator) => operator.code === paymentChoice);
  if (view !== 'cart') return null;

  return (
    <main className="cart-page">
      <div className="cart-page-heading"><div><p className="eyebrow">Accueil　›　Mon panier</p><h1>Mon Panier ({cart.reduce((sum, line) => sum + line.quantity, 0)} articles)</h1><p>Commandes auprès de vos commerçants SuguBa</p></div><button type="button" className="cart-clear-button" disabled={submitting || cart.length === 0} onClick={() => cart.forEach((line) => onRemove(line.variant.id))}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2m-7 4v7m6-7v7M6 6l1 15h10l1-15"/></svg> Vider le panier</button></div>

      {paymentStep && (
        <section className="settings-card" aria-labelledby="payment-proof-title">
          <h3 id="payment-proof-title">Terminer le paiement {paymentStep.operator.label}</h3>
          <p>Montant à transférer : <strong>{money(paymentStep.amount)}</strong></p>
          <p>Envoyez le montant au numéro : <strong>{paymentStep.operator.phone}</strong></p>
          {paymentStep.operator.holderName && <p>Nom du bénéficiaire : <strong>{paymentStep.operator.holderName}</strong></p>}
          <p>{paymentStep.instructions}</p>
          <form onSubmit={(event) => {
            event.preventDefault();
            if (!proof || payerPhone.trim().length < 8 || transactionReference.trim().length < 4) return;
            onSubmitPayment({ payerPhone, transactionReference, proof });
          }}>
            <label className="field">Numéro utilisé pour le transfert *
              <input required minLength={8} maxLength={20} value={payerPhone} onChange={(event) => setPayerPhone(event.target.value)} placeholder="Ex. : 70 00 00 00" />
            </label>
            <label className="field">Référence de la transaction *
              <input required minLength={4} maxLength={100} value={transactionReference} onChange={(event) => setTransactionReference(event.target.value)} />
            </label>
            <label className="field">Capture ou reçu du paiement * (JPG, PNG, WebP ou PDF, 5 Mo maximum)
              <input required type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => setProof(event.target.files?.[0] ?? null)} />
            </label>
            <button className="primary-button" type="submit" disabled={paymentSubmitting || !proof}>
              {paymentSubmitting ? 'Envoi en cours…' : 'Envoyer la preuve de paiement'}
            </button>
          </form>
          <p className="muted">La commande restera en attente jusqu’à la vérification de votre paiement par SuguBa.</p>
        </section>
      )}

      {cart.length === 0 ? <p>{paymentStep ? 'Votre commande est créée. Terminez le paiement ci-dessus.' : 'Votre panier est vide.'}</p> : (
        <>
          <div className="cart-list">
            {groupedCart.map((group) => (
              <section className="cart-shop-card" key={group.shopId} aria-label={`Articles de ${group.shopName}`}>
                <header className="cart-shop-heading"><strong><svg className="cart-shop-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h18l-2-6H5L3 9Zm1 0v11h16V9M9 20v-7h6v7M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/></svg>{group.shopName}</strong><span className="cart-shop-status" aria-label="Boutique sélectionnée">✓</span></header>
                {group.lines.map((line) => (
                  <article className="cart-line" key={line.variant.id}>
                    <div className="cart-product-thumb" aria-hidden="true">{line.product.images[0]?.url ? <img src={line.product.images[0].url} alt="" /> : <span>🛍</span>}</div>
                    <div className="cart-product-details"><strong>{line.product.name}</strong><p className="muted">{variantLabel(line.variant)}</p><small>{money(line.variant.price)} / unité</small></div>
                    <div className="quantity" aria-label={`Quantité de ${line.product.name}`}>
                      <button type="button" aria-label={`Diminuer ${line.product.name}`} disabled={submitting || line.quantity <= line.product.minOrderQty}
                        onClick={() => onQuantityChange(line.variant.id, -1)}>−</button>
                      <span>{line.quantity}</span>
                      <button type="button" aria-label={`Augmenter ${line.product.name}`} disabled={submitting || line.quantity >= line.variant.stockQty}
                        onClick={() => onQuantityChange(line.variant.id, 1)}>+</button>
                    </div>
                    <strong className="cart-line-total">{money(lineTotal(line.variant, line.quantity))}</strong>
                    <div className="cart-line-actions"><button type="button" className="text-button" disabled={submitting} onClick={() => onRemove(line.variant.id)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m-9 0 1 14h10l1-14M10 11v6m4-6v6"/></svg> Supprimer</button></div>
                  </article>
                ))}
              </section>
            ))}
          </div>
          <aside className="cart-summary-panel" aria-label="Récapitulatif de la commande">
            <h2 className="cart-summary-title">Récapitulatif de la commande</h2>
            <section className="cart-promo-card" aria-label="Code promo">
              <label className="field">Code promo / coupon
                <div className="cart-promo-entry">
                  <input value={promoInput} maxLength={40} onChange={(event) => { setPromoInput(event.target.value); setPromoCode(""); }} placeholder="Code promo / coupon" />
                  <button type="button" className="secondary-button" disabled={!promoInput.trim()} onClick={() => setPromoCode(promoInput.trim().toUpperCase())}>Appliquer</button>
                </div>
              </label>
              {promoCode && <p className="cart-promo-hint">Code {promoCode} saisi. La remise sera confirmée par le serveur à la commande.</p>}
            </section>
            <div className="cart-summary-breakdown">
              <p><span>Sous-total ({cart.reduce((sum, line) => sum + line.quantity, 0)} articles)</span><strong>{money(total)}</strong></p>
              {promoCode && <p className="cart-summary-promo"><span>Code promo</span><strong>À confirmer</strong></p>}
              <p className="cart-summary-shipping"><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h11v10H3zM14 10h4l3 3v4h-7zM7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm11 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z"/></svg> {deliveryZone === 'BAMAKO' ? 'Livraison à Bamako' : deliveryZone === 'MALI_REGION' ? 'Livraison en région' : 'Livraison internationale'}</span><strong>{deliveryZone === 'BAMAKO' ? 'Incluse' : 'Devis requis'}</strong></p>
              <small>{deliveryZone === 'BAMAKO' ? 'À Bamako, le coût de livraison est déjà intégré dans les prix des produits.' : 'Le transporteur et les frais seront confirmés par devis. Aucun frais de transport ne sera encaissé avant votre acceptation.'}</small>
            </div>
            <div className="cart-summary-grand-total"><span>TOTAL ESTIMÉ</span><strong>{money(total)}</strong></div>
            <section className="cart-delivery-section">
              <h3>Destination de livraison</h3>
              <label className="field">Zone de livraison *
                <select value={deliveryZone} disabled={submitting} onChange={(event) => onDeliveryZoneChange(event.target.value as 'BAMAKO' | 'MALI_REGION' | 'INTERNATIONAL')}>
                  <option value="BAMAKO">Bamako</option>
                  <option value="MALI_REGION">Autre région du Mali</option>
                  <option value="INTERNATIONAL">International</option>
                </select>
              </label>
              {deliveryZone === 'MALI_REGION' && <label className="field">Région / ville de destination *
                <input required minLength={2} maxLength={100} value={deliveryRegion} disabled={submitting} onChange={(event) => onDeliveryRegionChange(event.target.value)} placeholder="Ex. : Ségou, Kayes, Sikasso…" />
              </label>}
              {deliveryZone === 'INTERNATIONAL' && <label className="field">Pays de destination *
                <input required minLength={2} maxLength={100} value={deliveryCountry} disabled={submitting} onChange={(event) => onDeliveryCountryChange(event.target.value)} placeholder="Ex. : Sénégal, Côte d’Ivoire, France…" />
              </label>}
              <h3><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-5.2 7-12a7 7 0 1 0-14 0c0 6.8 7 12 7 12Z"/><circle cx="12" cy="9" r="2.3"/></svg> Livraison à</h3>
              <label className="field">Adresse {hasGps ? "(facultative avec GPS)" : "*"}
                <textarea required={!hasGps} minLength={hasGps ? undefined : 5} maxLength={500} value={deliveryAddress} disabled={submitting} placeholder={hasGps ? "Votre position GPS sera utilisée." : "Rue, porte, repère et indications"} onChange={(event) => onDeliveryAddressChange(event.target.value)} />
              </label>
              <label className="field">Quartier / commune
                <input maxLength={120} value={deliveryNeighborhood} disabled={submitting} placeholder="Ex. : Badalabougou, Bamako" onChange={(event) => onDeliveryNeighborhoodChange(event.target.value)} />
              </label>
              <button type="button" className="secondary-button cart-location-button" disabled={submitting} onClick={onUseCurrentLocation}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v3m0 12v3M3 12h3m12 0h3"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg> Partager ma position GPS</button>
              {hasGps && <p className="cart-gps-note">Position GPS enregistrée <button type="button" className="text-button" disabled={submitting} onClick={onClearLocation}>Retirer</button></p>}
              <label className="field">Instructions (facultatif)
                <textarea maxLength={1000} value={deliveryNotes} disabled={submitting} placeholder="Appeler à l’arrivée, couleur du portail…" onChange={(event) => onDeliveryNotesChange(event.target.value)} />
              </label>
            </section>
            <fieldset className="field payment-methods cart-payment-methods">
              <legend>Moyen de paiement</legend>
              <label className={`payment-method-option ${paymentChoice === "CASH_ON_DELIVERY" ? "selected" : ""}`}>
                <input type="radio" name="checkout-payment" checked={paymentChoice === "CASH_ON_DELIVERY"} onChange={() => setPaymentChoice("CASH_ON_DELIVERY")} />
                <PaymentMark code="CASH_ON_DELIVERY" />
                <span className="payment-method-copy"><strong>Paiement à la livraison / Cash</strong><small>Régler directement au livreur</small></span>
              </label>
              {PROVIDERS.map((provider) => {
                const configured = paymentOperators.find((operator) => operator.code === provider.code);
                const enabled = Boolean(configured?.enabled && configured.phone);
                return <label key={provider.code} className={`payment-method-option ${paymentChoice === provider.code ? "selected" : ""} ${!enabled ? "unavailable" : ""}`}>
                  <input type="radio" name="checkout-payment" checked={paymentChoice === provider.code} disabled={!enabled} onChange={() => setPaymentChoice(provider.code)} />
                  <PaymentMark code={provider.code} />
                  <span className="payment-method-copy"><strong>{provider.label}</strong><small>{enabled ? "Paiement mobile avec vérification manuelle" : "Bientôt disponible"}</small></span>
                </label>;
              })}
            </fieldset>
            {shopCount > 1 && <p className="cart-multi-shop-note">Une commande sera créée pour chaque boutique, dans un checkout unique.</p>}
            {token ? <button className="primary-button cart-checkout-button" type="button" disabled={submitting || uncertain || (!hasGps && deliveryAddress.trim().length < 5) || (deliveryZone === 'MALI_REGION' && deliveryRegion.trim().length < 2) || (deliveryZone === 'INTERNATIONAL' && deliveryCountry.trim().length < 2) || (paymentChoice !== "CASH_ON_DELIVERY" && (!selectedOperator?.enabled || !selectedOperator.phone))} onClick={() => onCheckout(paymentChoice === "CASH_ON_DELIVERY" ? "CASH_ON_DELIVERY" : "MOBILE_MONEY", paymentChoice === "CASH_ON_DELIVERY" ? undefined : paymentChoice, promoCode)}>{submitting ? "Validation en cours…" : `Encaisser & Commander (${money(total)})`}　→</button> : <button className="primary-button cart-checkout-button" type="button" onClick={onLogin}>Se connecter pour commander</button>}
            <p className="cart-secure-note"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/></svg> Paiement sécurisé • Modification possible avant livraison</p>
          </aside>
        </>
      )}
      {uncertain && (
        <div className="feedback error">
          <p>La commande pour {uncertainShop} a peut-être été enregistrée. Vérifiez « Mes commandes » et retirez ses articles du panier si elle apparaît avant de reprendre.</p>
          <button type="button" onClick={onViewOrders}>Voir mes commandes</button>
          <button type="button" onClick={onResume}>J’ai vérifié, reprendre</button>
        </div>
      )}
      {cart.length > 0 && !token && <p className="muted">Connectez-vous pour commander.</p>}
      {!token && <button type="button" onClick={onLogin}>Se connecter</button>}
    </main>
  );
}
