import { useEffect, useMemo, useState } from 'react';

const features = [
  'Catalogue public',
  'Recherche & filtres',
  'Commandes rapides',
  'Paiement à la livraison',
];

type CatalogProduct = {
  id: string;
  name: string;
  category?: { name: string } | null;
  variants: Array<{ price: number | string; stockQty: number }>;
};

const API_BASE = (import.meta as any).env?.VITE_API_BASE_URL ?? 'http://localhost:3000/api/v1';

const shops = [
  { name: 'AfroStyle', category: 'Mode & accessoires', rating: '4.9' },
  { name: 'MaliMart', category: 'Électronique', rating: '4.8' },
  { name: 'Keen Fresh', category: 'Alimentation', rating: '4.7' },
];

type StoreView = 'home' | 'catalog' | 'shops' | 'promo';

const navigationItems: Array<{ key: StoreView; label: string }> = [
  { key: 'home', label: 'Accueil' },
  { key: 'catalog', label: 'Catalogue' },
  { key: 'shops', label: 'Boutiques' },
  { key: 'promo', label: 'Promotions' },
];

export default function App() {
  const [activeView, setActiveView] = useState<StoreView>('home');
  const [catalogItems, setCatalogItems] = useState<CatalogProduct[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState('');
  const [addedProducts, setAddedProducts] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    const loadCatalog = async () => {
      setCatalogLoading(true);
      try {
        const response = await fetch(`${API_BASE}/catalog/products`);
        if (!response.ok) {
          throw new Error('Le catalogue est momentanément indisponible.');
        }
        const data = await response.json();
        setCatalogItems(data.items ?? []);
        setCatalogError('');
      } catch (error) {
        setCatalogError(error instanceof Error ? error.message : 'Impossible de charger le catalogue.');
      } finally {
        setCatalogLoading(false);
      }
    };
    void loadCatalog();
  }, []);

  const activeSection = useMemo(() => {
    if (activeView === 'catalog') {
      return 'catalog';
    }

    if (activeView === 'shops') {
      return 'boutiques';
    }

    if (activeView === 'promo') {
      return 'promo';
    }

    return 'home';
  }, [activeView]);

  const goToSection = (nextView: StoreView) => {
    setActiveView(nextView);
    const sectionId = nextView === 'home' ? 'home' : nextView === 'catalog' ? 'catalog' : nextView === 'shops' ? 'boutiques' : 'promo';
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="page-shell storefront-shell">
      <header className="topbar">
        <div className="brand-group">
          <div className="brand-mark">S</div>
          <div>
            <p className="eyebrow">Marketplace locale</p>
            <h1>SuguBa</h1>
          </div>
        </div>

        <nav aria-label="Navigation principale">
          {navigationItems.map((item) => (
            <button
              key={item.key}
              type="button"
              className={activeView === item.key ? 'nav-link active' : 'nav-link'}
              onClick={() => goToSection(item.key)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      {activeView === 'home' && (
        <main id="home" className="hero">
          <section className="hero-copy">
            <span className="pill">SuguBa client</span>
            <h2>Des produits locaux, livrés simplement.</h2>
            <p>
              Trouvez des boutiques vérifiées, profitez d’un catalogue moderne et commandez
              en quelques clics depuis votre mobile ou votre navigateur.
            </p>
            <div className="cta-row">
              <button type="button" onClick={() => goToSection('catalog')}>Explorer le catalogue</button>
              <button type="button" className="secondary" onClick={() => goToSection('shops')}>Découvrir les boutiques</button>
            </div>
            <ul className="feature-list">
              {features.map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>
          </section>

          <aside className="hero-card">
            <div className="mini-card">
              <span className="mini-label">Aujourd’hui</span>
              <strong>12 boutiques actives</strong>
            </div>
            <div className="mini-card highlight">
              <span className="mini-label">Livraison</span>
              <strong>24-48h selon la zone</strong>
            </div>
            <div className="mini-card">
              <span className="mini-label">Top catégories</span>
              <strong>Mode • Électronique • Alimentation</strong>
            </div>
          </aside>
        </main>
      )}

      {activeView === 'catalog' && (
        <section id="catalog" className="section-block">
          <div className="section-head">
            <div>
              <p className="eyebrow">Catalogue</p>
              <h3>Produits populaires</h3>
            </div>
            <button type="button" className="text-button" onClick={() => goToSection('promo')}>Voir plus</button>
          </div>

          <div className="product-grid" aria-live="polite">
            {catalogLoading && <p>Chargement du catalogue…</p>}
            {!catalogLoading && catalogError && <p>{catalogError}</p>}
            {!catalogLoading && !catalogError && catalogItems.length === 0 && (
              <p>Aucun produit disponible pour le moment.</p>
            )}
            {catalogItems.map((item) => {
              const availableVariant = item.variants
                .filter((variant) => variant.stockQty > 0)
                .sort((a, b) => Number(a.price) - Number(b.price))[0];
              const added = addedProducts.has(item.id);
              return (
              <article key={item.id} className="product-card">
                <div className="product-image" aria-hidden="true" />
                <span className="tag">{item.category?.name ?? 'Catalogue'}</span>
                <h4>{item.name}</h4>
                <div className="price-row">
                  <strong>
                    {availableVariant
                      ? `FCFA ${Number(availableVariant.price).toLocaleString('fr-FR')}`
                      : 'Indisponible'}
                  </strong>
                  <button
                    type="button"
                    disabled={!availableVariant}
                    onClick={() => {
                      setAddedProducts((current) => {
                        const next = new Set(current);
                        if (next.has(item.id)) next.delete(item.id);
                        else next.add(item.id);
                        return next;
                      });
                    }}
                  >
                    {added ? 'Ajouté' : 'Ajouter'}
                  </button>
                </div>
              </article>
            )})}
          </div>
        </section>
      )}

      {activeView === 'shops' && (
        <section id="boutiques" className="section-block">
          <div className="section-head">
            <div>
              <p className="eyebrow">Boutiques</p>
              <h3>Marchands vérifiés</h3>
            </div>
          </div>

          <div className="shop-grid">
            {shops.map((shop) => (
              <article key={shop.name} className="shop-card">
                <div className="shop-logo">{shop.name.slice(0, 2).toUpperCase()}</div>
                <div>
                  <h4>{shop.name}</h4>
                  <p>{shop.category}</p>
                </div>
                <span>★ {shop.rating}</span>
              </article>
            ))}
          </div>
        </section>
      )}

      {activeView === 'promo' && (
        <section id="promo" className="section-block promo-block">
          <div>
            <p className="eyebrow">Offre spéciale</p>
            <h3>Livraison gratuite dès 25 000 FCFA</h3>
          </div>
          <button type="button" className="secondary" onClick={() => goToSection('catalog')}>
            Voir le catalogue
          </button>
        </section>
      )}

      {activeView !== 'home' && (
        <div className="back-home-row">
          <button type="button" className="secondary" onClick={() => goToSection('home')}>Retour à l’accueil</button>
        </div>
      )}
    </div>
  );
}
