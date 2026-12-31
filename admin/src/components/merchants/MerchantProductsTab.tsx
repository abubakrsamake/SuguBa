import type { Product } from '../../types/merchants.types';

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Oui' : 'Non';
  if (Array.isArray(value)) return value.map(formatValue).join(', ');
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export default function MerchantProductsTab({ products }: { products: Product[] }) {
  if (!products.length) {
    return <div className="empty-state">Aucun produit associé dans les données chargées.</div>;
  }

  return (
    <div className="list-stack">
      {products.map((product) => {
        const attributes = Object.entries(product.attributes ?? {}).filter(
          ([key, value]) => key.trim() && value !== null && value !== undefined && value !== '',
        );
        const stock = product.variants.reduce((total, variant) => total + variant.stockQty, 0);

        return (
          <details className="info-row" key={product.id}>
            <summary style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, cursor: 'pointer' }}>
              <span>
                <strong>{product.name}</strong>
                <small className="cell-subtitle" style={{ display: 'block' }}>
                  {product.category?.name ?? 'Sans catégorie'} · {product.slug}
                </small>
              </span>
              <span>{product.isPublished ? 'Publié' : 'Brouillon'} · {stock} en stock</span>
            </summary>

            {product.description && <p>{product.description}</p>}

            <section aria-label={`Caractéristiques de ${product.name}`} style={{ marginTop: 12 }}>
              <h5>Caractéristiques renseignées</h5>
              {attributes.length ? (
                <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                  {attributes.map(([key, value]) => (
                    <div key={key}>
                      <dt style={{ fontSize: 12, opacity: 0.7 }}>{key}</dt>
                      <dd style={{ margin: 0, fontWeight: 600 }}>{formatValue(value)}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="cell-subtitle">Aucune caractéristique renseignée.</p>
              )}
            </section>

            <section aria-label={`Variantes de ${product.name}`} style={{ marginTop: 12 }}>
              <h5>Variantes, prix et stocks</h5>
              {product.variants.length ? (
                <div className="table-container">
                  <table>
                    <thead>
                      <tr><th>Option</th><th>SKU</th><th>Prix</th><th>Stock</th></tr>
                    </thead>
                    <tbody>
                      {product.variants.map((variant) => (
                        <tr key={variant.id}>
                          <td>{[variant.size, variant.color].filter(Boolean).join(' / ') || 'Standard'}</td>
                          <td>{variant.sku || '—'}</td>
                          <td>{formatValue(variant.price)} FCFA</td>
                          <td>{variant.stockQty}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="cell-subtitle">Aucune variante enregistrée.</p>
              )}
            </section>
          </details>
        );
      })}
    </div>
  );
}
