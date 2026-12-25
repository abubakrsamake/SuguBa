import type { CartLine, View } from '../types/marketplace';
import { lineTotal, money, variantLabel } from '../utils/marketplace';

type Props = {
  view: View; cart: CartLine[]; total: number; shopCount: number; submitting: boolean;
  onQuantityChange: (variantId: string, delta: number) => void; onRemove: (variantId: string) => void; onContinue: () => void; onHome: () => void;
};

export default function CartSection({ view, cart, total, shopCount, submitting, onQuantityChange, onRemove, onContinue, onHome }: Props) {
  if (view !== 'cart') return null;
  const count = cart.reduce((sum, line) => sum + line.quantity, 0);
  const groups = cart.reduce<Array<{ id: string; name: string; lines: CartLine[] }>>((acc, line) => {
    const group = acc.find((item) => item.id === line.product.shopId);
    if (group) group.lines.push(line);
    else acc.push({ id: line.product.shopId, name: line.product.shop.name, lines: [line] });
    return acc;
  }, []);
  return <main className="cart-page cart-page-refined">
    <nav className="store-page-breadcrumb" aria-label="Fil d’Ariane"><button type="button" onClick={onHome}>Accueil</button><span>›</span><strong>Panier</strong></nav>
    <div className="cart-page-heading"><div><h1>Mon panier ({count} articles)</h1><p>Vérifiez vos articles avant de finaliser votre commande.</p></div>
      <button type="button" className="cart-clear-button" disabled={submitting || !cart.length} onClick={() => cart.forEach((line) => onRemove(line.variant.id))}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2m3 0-.9 14H5.9L5 6m4 4v6m6-6v6" /></svg>
        <span>Vider le panier</span>
      </button>
    </div>
    {!cart.length ? <p className="cart-empty-state">Votre panier est vide.</p> : <div className="cart-checkout-layout">
      <div className="cart-list">{groups.map((group) => <section className="cart-shop-card" key={group.id}>
        <header className="cart-shop-heading"><strong>{group.name}</strong><span className="cart-shop-status">✓</span></header>
        {group.lines.map((line) => <article className="cart-line" key={line.variant.id}>
          <div className="cart-product-thumb" aria-hidden="true">{line.product.images[0]?.url ? <img src={line.product.images[0].url} alt="" /> : <span>🛍</span>}</div>
          <div className="cart-product-details"><strong>{line.product.name}</strong><p className="muted">{variantLabel(line.variant)}</p><small>{money(line.variant.price)} / unité</small></div>
          <div className="quantity"><button type="button" aria-label={`Diminuer ${line.product.name}`} disabled={submitting || line.quantity <= line.product.minOrderQty} onClick={() => onQuantityChange(line.variant.id, -1)}>−</button><span>{line.quantity}</span><button type="button" aria-label={`Augmenter ${line.product.name}`} disabled={submitting || line.quantity >= line.variant.stockQty} onClick={() => onQuantityChange(line.variant.id, 1)}>+</button></div>
          <strong className="cart-line-total">{money(lineTotal(line.variant, line.quantity))}</strong>
          <div className="cart-line-actions"><button type="button" className="text-button" disabled={submitting} onClick={() => onRemove(line.variant.id)}>Supprimer</button></div>
        </article>)}
      </section>)}</div>
      <aside className="cart-summary-panel cart-summary-panel-compact"><h2 className="cart-summary-title">Résumé du panier</h2>
        <div className="cart-summary-breakdown"><p><span>Articles ({count})</span><strong>{money(total)}</strong></p><p><span>Boutiques</span><strong>{shopCount}</strong></p><p className="cart-summary-shipping"><span>Livraison à Bamako</span><strong>Incluse</strong></p><small>À Bamako, les frais sont déjà intégrés dans les prix. Pour les autres destinations, un devis sera proposé avant validation.</small></div>
        <div className="cart-summary-grand-total"><span>Sous-total</span><strong>{money(total)}</strong></div>
        <button type="button" className="primary-button cart-checkout-button" disabled={submitting} onClick={onContinue}>Continuer vers la finalisation　→</button>
        <p className="cart-secure-note">L’adresse et le paiement seront confirmés à l’étape suivante.</p>
      </aside>
    </div>}
  </main>;
}
