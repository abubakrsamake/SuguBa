import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import MerchantRegistration from './MerchantRegistration';
import MerchantPortal from './MerchantPortal';
import { OrderReviewForm, ProductReviews } from './ReviewsSection';

const API_BASE =
  (import.meta as ImportMeta & { env?: Record<string, string> }).env
    ?.VITE_API_BASE_URL ?? 'http://localhost:3000/api/v1';

type Variant = {
  id: string;
  size: string | null;
  color: string | null;
  price: number | string;
  stockQty: number;
  pricingMode: 'FLAT' | 'PROGRESSIVE';
  priceTiers: Array<{ minQuantity: number; price: number }>;
};
type Product = {
  id: string;
  shopId: string;
  name: string;
  description: string | null;
  minOrderQty: number;
  category: { name: string } | null;
  shop: { name: string };
  images: Array<{ url: string }>;
  variants: Variant[];
};
type Shop = {
  id: string;
  name: string;
  neighborhood: string;
  region: string;
  isVerified: boolean;
  description?: string | null;
  logoUrl?: string | null;
  shopPhone?: string;
  whatsappPhone?: string | null;
  openingHours?: string | null;
  returnPolicy?: string | null;
};
type Page<T> = { items: T[]; total: number; page: number; pageSize: number };
type CartLine = { product: Product; variant: Variant; quantity: number };
type User = { id: string; name: string; role: string };
type Order = {
  id: string;
  customerId: string;
  status: string;
  totalAmount: number | string;
  shop: { name: string } | null;
};
type View = 'home' | 'catalog' | 'shops' | 'cart' | 'orders' | 'product' | 'shop' | 'account' | 'favorites' | 'messages' | 'merchant-register' | 'merchant-space';
type Conversation = { id: string; shop: { name: string }; customer: { name: string } };
type Message = { id: string; senderId: string; body: string; createdAt: string; sender: { name: string } };
type ApiPage<T> = { items: T[]; total: number; page: number; limit: number };

declare global {
  interface Window {
    google?: { accounts: { id: {
      initialize: (options: { client_id: string; callback: (result: { credential: string }) => void }) => void;
      renderButton: (element: HTMLElement, options: { theme: string; size: string }) => void;
    } } };
  }
}

class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });
  const data = await response.json();
  if (!response.ok) {
    const message = Array.isArray(data.message) ? data.message.join(', ') : data.message;
    throw new ApiError(message || 'La requête a échoué.', response.status);
  }
  return data as T;
}

const money = (value: number | string) =>
  `${Number(value).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} FCFA`;

const variantLabel = (variant: Variant) =>
  [variant.size, variant.color].filter(Boolean).join(' · ') || 'Standard';

function lineTotal(variant: Variant, quantity: number): number {
  const tiers = [...variant.priceTiers].sort((a, b) => a.minQuantity - b.minQuantity);
  let unitCents = Math.round(Number(variant.price) * 100);
  if (variant.pricingMode === 'FLAT') {
    for (const tier of tiers) {
      if (tier.minQuantity <= quantity) unitCents = Math.round(Number(tier.price) * 100);
    }
    return unitCents * quantity / 100;
  }
  let totalCents = 0;
  let start = 1;
  for (const tier of tiers) {
    if (tier.minQuantity > quantity) break;
    totalCents += (tier.minQuantity - start) * unitCents;
    start = tier.minQuantity;
    unitCents = Math.round(Number(tier.price) * 100);
  }
  return (totalCents + (quantity - start + 1) * unitCents) / 100;
}

const orderStatus: Record<string, string> = {
  PENDING: 'En attente',
  CONFIRMED: 'Confirmée',
  DELIVERING: 'En livraison',
  DELIVERED: 'Livrée',
  CANCELLED: 'Annulée',
};

function Pagination({ page, total, pageSize, onChange }: {
  page: number; total: number; pageSize: number; onChange: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="pagination">
      <button type="button" disabled={page <= 1} onClick={() => onChange(page - 1)}>Précédent</button>
      <span>Page {page} / {pages}</span>
      <button type="button" disabled={page >= pages} onClick={() => onChange(page + 1)}>Suivant</button>
    </div>
  );
}

export default function App() {
  const [view, setView] = useState<View>('home');
  const [products, setProducts] = useState<Page<Product> | null>(null);
  const [shops, setShops] = useState<Page<Shop> | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedShopId, setSelectedShopId] = useState('');
  const [shopDetail, setShopDetail] = useState<Shop | null>(null);
  const [shopProducts, setShopProducts] = useState<Page<Product> | null>(null);
  const [shopProductsPage, setShopProductsPage] = useState(1);
  const [shopDetailLoading, setShopDetailLoading] = useState(false);
  const [shopDetailError, setShopDetailError] = useState('');
  const [productPage, setProductPage] = useState(1);
  const [shopPage, setShopPage] = useState(1);
  const [catalogRefresh, setCatalogRefresh] = useState(0);
  const [shopsRefresh, setShopsRefresh] = useState(0);
  const [catalogError, setCatalogError] = useState('');
  const [shopsError, setShopsError] = useState('');
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [shopsLoading, setShopsLoading] = useState(true);
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});
  const [cart, setCart] = useState<CartLine[]>([]);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [registering, setRegistering] = useState(false);
  const [name, setName] = useState('');
  const [detailQuantity, setDetailQuantity] = useState(1);
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [token, setToken] = useState('');
  const sessionToken = useRef('');
  const [user, setUser] = useState<User | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const [uncertainShop, setUncertainShop] = useState('');
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState('');
  const [ordersPage, setOrdersPage] = useState(1);
  const [ordersTotal, setOrdersTotal] = useState(0);
  const [favorites, setFavorites] = useState<ApiPage<Product> | null>(null);
  const [favoritesPage, setFavoritesPage] = useState(1);
  const [conversations, setConversations] = useState<ApiPage<Conversation> | null>(null);
  const [conversationPage, setConversationPage] = useState(1);
  const [conversationId, setConversationId] = useState('');
  const [messages, setMessages] = useState<ApiPage<Message> | null>(null);
  const [messagePage, setMessagePage] = useState(1);
  const [messageBody, setMessageBody] = useState('');
  const [sectionError, setSectionError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const googleClientId = (import.meta as ImportMeta & { env?: Record<string, string> }).env?.VITE_GOOGLE_CLIENT_ID;

  const finishLogin = useCallback((result: { access_token: string; user: User }) => {
    if (result.user.role !== 'CLIENT' && result.user.role !== 'MERCHANT') {
      throw new Error('Utilisez un compte client ou marchand.');
    }
    setFavorites(null);
    setConversations(null);
    setMessages(null);
    setConversationId('');
    sessionToken.current = result.access_token;
    setToken(result.access_token);
    setUser(result.user);
    setOrdersPage(1);
    setPassword('');
    setNotice(`Connecté : ${result.user.name}.`);
  }, []);

  useEffect(() => {
    if (view !== 'account' || token || !googleClientId) return;
    let active = true;
    const render = () => {
      const element = document.getElementById('google-signin');
      if (!active || !element || !window.google) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: (result) => {
          setError('');
          request<{ access_token: string; user: User }>('/auth/google', {
            method: 'POST', body: JSON.stringify({ idToken: result.credential }),
          }).then(finishLogin).catch((err: unknown) => setError(err instanceof Error ? err.message : 'Connexion Google impossible.'));
        },
      });
      element.replaceChildren();
      window.google.accounts.id.renderButton(element, { theme: 'outline', size: 'large' });
    };
    if (window.google) render();
    else {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.onload = render;
      script.onerror = () => { if (active) setError('Impossible de charger la connexion Google.'); };
      document.head.appendChild(script);
    }
    return () => { active = false; };
  }, [view, token, googleClientId, finishLogin]);

  useEffect(() => {
    if (!token || view !== 'favorites') return;
    const controller = new AbortController();
    setFavorites(null);
    setSectionError('');
    request<ApiPage<Product>>(`/favorites?page=${favoritesPage}&limit=20`, {
      headers: { Authorization: `Bearer ${token}` }, signal: controller.signal,
    }).then(setFavorites).catch((err: unknown) => {
      if (!controller.signal.aborted) setSectionError(err instanceof Error ? err.message : 'Favoris indisponibles.');
    });
    return () => controller.abort();
  }, [token, view, favoritesPage, refresh]);

  useEffect(() => {
    if (!token || view !== 'messages') return;
    const controller = new AbortController();
    setSectionError('');
    request<ApiPage<Conversation>>(`/conversations?page=${conversationPage}&limit=20`, {
      headers: { Authorization: `Bearer ${token}` }, signal: controller.signal,
    }).then(setConversations).catch((err: unknown) => {
      if (!controller.signal.aborted) setSectionError(err instanceof Error ? err.message : 'Discussions indisponibles.');
    });
    if (conversationId) {
      request<ApiPage<Message>>(`/conversations/${conversationId}/messages?page=${messagePage}&limit=20`, {
        headers: { Authorization: `Bearer ${token}` }, signal: controller.signal,
      }).then(setMessages).catch((err: unknown) => {
        if (!controller.signal.aborted) setSectionError(err instanceof Error ? err.message : 'Messages indisponibles.');
      });
    }
    return () => controller.abort();
  }, [token, view, conversationPage, conversationId, messagePage, refresh]);

  useEffect(() => {
    const controller = new AbortController();
    setCatalogLoading(true);
    setCatalogError('');
    request<Page<Product>>(`/catalog/products?page=${productPage}&pageSize=20`, { signal: controller.signal })
      .then(setProducts)
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setCatalogError(err instanceof Error ? err.message : 'Catalogue indisponible.');
      })
      .finally(() => { if (!controller.signal.aborted) setCatalogLoading(false); });
    return () => controller.abort();
  }, [productPage, catalogRefresh]);

  useEffect(() => {
    const controller = new AbortController();
    setShopsLoading(true);
    setShopsError('');
    request<Page<Shop>>(`/catalog/shops?page=${shopPage}&pageSize=20`, { signal: controller.signal })
      .then(setShops)
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setShopsError(err instanceof Error ? err.message : 'Boutiques indisponibles.');
      })
      .finally(() => { if (!controller.signal.aborted) setShopsLoading(false); });
    return () => controller.abort();
  }, [shopPage, shopsRefresh]);

  useEffect(() => {
    if (view !== 'shop' || !selectedShopId) return;
    const controller = new AbortController();
    setShopDetailLoading(true);
    setShopDetailError('');
    Promise.all([
      request<Shop>(`/catalog/shops/${selectedShopId}`, { signal: controller.signal }),
      request<Page<Product>>(`/catalog/products?shopId=${encodeURIComponent(selectedShopId)}&page=${shopProductsPage}&pageSize=20`, { signal: controller.signal }),
    ]).then(([shop, page]) => {
      setShopDetail(shop);
      setShopProducts(page);
    }).catch((err: unknown) => {
      if (!controller.signal.aborted) setShopDetailError(err instanceof Error ? err.message : 'Boutique indisponible.');
    }).finally(() => { if (!controller.signal.aborted) setShopDetailLoading(false); });
    return () => controller.abort();
  }, [view, selectedShopId, shopProductsPage]);

  const openShop = (id: string) => {
    setSelectedShopId(id);
    setShopProductsPage(1);
    setView('shop');
  };

  const loadOrders = useCallback(async () => {
    if (!token || !user) return;
    setOrdersLoading(true);
    setOrdersError('');
    try {
      const data = await request<{ items: Order[]; total: number }>(`/orders?page=${ordersPage}&limit=20&customerOnly=true`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setOrders(data.items.filter((order) => order.customerId === user.id));
      setOrdersTotal(data.total);
    } catch (err) {
      setOrdersError(err instanceof Error ? err.message : 'Impossible de charger les commandes.');
    } finally {
      setOrdersLoading(false);
    }
  }, [ordersPage, token, user]);

  useEffect(() => {
    if (view === 'orders') void loadOrders();
  }, [view, loadOrders]);

  const requireSession = async () => {
    if (!token) {
      setError('Connectez-vous ou créez un compte pour continuer.');
      setView('account');
      return false;
    }
    try {
      await request('/auth/me', { headers: { Authorization: `Bearer ${token}` } });
      return sessionToken.current === token;
    } catch (err) {
      if (sessionToken.current !== token) return false;
      if (err instanceof ApiError && err.status === 401) {
        sessionToken.current = '';
        setToken(''); setUser(null); setFavorites(null); setConversations(null); setMessages(null); setConversationId(''); setView('account');
      }
      setError(err instanceof Error ? err.message : 'Impossible de vérifier la session.');
      return false;
    }
  };

  const addToCart = (product: Product, variant: Variant, amount = product.minOrderQty) => {
    setError('');
    const existing = cart.find((line) => line.variant.id === variant.id);
    const quantity = (existing?.quantity ?? 0) + amount;
    if (!Number.isInteger(amount) || amount < product.minOrderQty || quantity > variant.stockQty) {
      setError('La quantité demandée dépasse le stock disponible.');
      return;
    }
    setCart(existing
      ? cart.map((line) => line.variant.id === variant.id ? { ...line, quantity } : line)
      : [...cart, { product, variant, quantity }]);
    setNotice(`${product.name} a été ajouté au panier.`);
  };

  const login = async (event: FormEvent) => {
    event.preventDefault();
    setLoginLoading(true);
    setError('');
    try {
      const value = identifier.trim();
      const result = await request<{ access_token: string; user: User }>(registering ? '/auth/register' : '/auth/login', {
        method: 'POST',
        body: JSON.stringify(registering ? { name: name.trim(), username: value, password } : {
          ...(/^[+0-9()\s-]+$/.test(value) ? { phone: value } : { username: value }),
          password,
        }),
      });
      finishLogin(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connexion impossible.');
    } finally {
      setLoginLoading(false);
    }
  };

  const favorite = async (productId: string, remove = false) => {
    if (!await requireSession()) return;
    try {
      await request(`/favorites/${productId}`, {
        method: remove ? 'DELETE' : 'PUT',
        headers: { Authorization: `Bearer ${token}` },
      });
      setNotice(remove ? 'Produit retiré des favoris.' : 'Produit ajouté aux favoris.');
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action impossible.');
    }
  };

  const contactShop = async (shopId: string) => {
    if (!await requireSession()) return;
    try {
      const conversation = await request<Conversation>('/conversations', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ shopId }),
      });
      setConversationId(conversation.id);
      setMessagePage(1);
      setMessages(null);
      setView('messages');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Discussion indisponible.');
    }
  };

  const sendMessage = async (event: FormEvent) => {
    event.preventDefault();
    if (!messageBody.trim() || !await requireSession()) return;
    try {
      await request(`/conversations/${conversationId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ body: messageBody }),
      });
      setMessageBody('');
      setMessagePage(1);
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Envoi impossible.');
    }
  };

  const checkout = async () => {
    if (!token || submitting || uncertain || !cart.length) return;
    if (!await requireSession()) return;
    setSubmitting(true);
    setError('');
    setNotice('');
    const groups = new Map<string, CartLine[]>();
    cart.forEach((line) => groups.set(line.product.shopId, [...(groups.get(line.product.shopId) ?? []), line]));
    let completed = 0;
    try {
      for (const [shopId, lines] of groups) {
        try {
          await request('/orders', {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: JSON.stringify({
              shopId,
              paymentMethod: 'CASH_ON_DELIVERY',
              ...(deliveryNotes.trim() ? { notes: deliveryNotes.trim() } : {}),
              items: lines.map((line) => ({
                variantId: line.variant.id,
                quantity: line.quantity,
                expectedTotalPrice: lineTotal(line.variant, line.quantity),
              })),
            }),
          });
        } catch (err) {
          if (!(err instanceof ApiError) || err.status >= 500) {
            setUncertain(true);
            setUncertainShop(lines[0].product.shop.name);
            throw new Error(`Le résultat pour ${lines[0].product.shop.name} est incertain. Consultez vos commandes avant de réessayer pour éviter un doublon.`);
          }
          throw err;
        }
        completed += 1;
        setCart((current) => current.filter((line) => line.product.shopId !== shopId));
        setNotice(`${completed} commande(s) enregistrée(s).`);
      }
      setNotice(`${completed} commande(s) enregistrée(s). Consultez « Mes commandes » pour le suivi.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de valider la commande.');
    } finally {
      setSubmitting(false);
    }
  };

  const total = cart.reduce((sum, line) => sum + lineTotal(line.variant, line.quantity), 0);
  const shopCount = new Set(cart.map((line) => line.product.shopId)).size;
  const navigation: Array<{ key: View; label: string }> = [
    { key: 'home', label: 'Accueil' },
    { key: 'catalog', label: 'Catalogue' },
    { key: 'shops', label: 'Boutiques' },
    { key: 'cart', label: `Panier (${cart.reduce((sum, line) => sum + line.quantity, 0)})` },
    { key: 'orders', label: 'Mes commandes' },
    { key: 'favorites', label: 'Favoris' },
    { key: 'messages', label: 'Messages' },
    { key: 'account', label: 'Compte' },
    { key: 'merchant-register', label: 'Devenir marchand' },
    { key: 'merchant-space', label: 'Suivi marchand' },
  ];

  return (
    <div className="page-shell storefront-shell">
      <header className="topbar">
        <div className="brand-group">
          <div className="brand-mark">S</div>
          <div><p className="eyebrow">Marketplace locale</p><h1>SuguBa</h1></div>
        </div>
        <nav aria-label="Navigation principale">
          {navigation.map((item) => (
            <button key={item.key} type="button" className={`nav-link ${view === item.key ? 'active' : ''}`}
              onClick={() => { setView(item.key); setError(''); setNotice(''); }}>
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      {notice && <p className="feedback success" role="status">{notice}</p>}
      {error && <p className="feedback error" role="alert">{error}</p>}

      {view === 'home' && (
        <main className="hero home-hero">
          <section className="hero-copy">
            <span className="pill">SuguBa client</span>
            <h2>Des produits locaux, à portée de clic.</h2>
            <p>Découvrez les boutiques et produits disponibles, puis commandez auprès des marchands.</p>
            <div className="cta-row">
              <button type="button" onClick={() => setView('catalog')}>Explorer le catalogue</button>
              <button type="button" className="secondary" onClick={() => setView('shops')}>Découvrir les boutiques</button>
            </div>
            <ul className="feature-list">
              <li>Catalogue public</li><li>Commande par boutique</li><li>Paiement à la livraison</li>
            </ul>
          </section>
          <aside className="hero-visual" aria-label="Les avantages de SuguBa">
            <div className="visual-orbit orbit-one" />
            <div className="visual-orbit orbit-two" />
            <div className="visual-stamp">Le commerce<br />près de vous</div>
            <div className="visual-market-card">
              <span className="visual-kicker">SUGUBA · MARCHÉ LOCAL</span>
              <strong>Le meilleur<br />de nos boutiques.</strong>
              <span className="visual-market-icon" aria-hidden="true">✦</span>
              <span className="visual-caption">Découvrez · Échangez · Commandez</span>
            </div>
            <div className="visual-float visual-float-top"><span>01</span> Boutiques locales</div>
            <div className="visual-float visual-float-bottom"><span>02</span> Commande simple</div>
          </aside>
        </main>
      )}

      {view === 'catalog' && (
        <main className="section-block">
          <div className="section-head">
            <div><p className="eyebrow">Catalogue</p><h3>Produits disponibles</h3></div>
            <button type="button" disabled={catalogLoading} onClick={() => setCatalogRefresh((value) => value + 1)}>Actualiser</button>
          </div>
          {catalogLoading && <p>Chargement du catalogue…</p>}
          {catalogError && <p className="error" role="alert">{catalogError}</p>}
          {!catalogLoading && !catalogError && products && (
            <>
              {products.items.length === 0 && <p>Aucun produit disponible pour le moment.</p>}
              <div className="product-grid">
                {products.items.map((product) => {
                  const available = product.variants.filter((variant) => variant.stockQty >= product.minOrderQty);
                  const selected = available.find((variant) => variant.id === selectedVariants[product.id]) ?? available[0];
                  return (
                    <article key={product.id} className="product-card">
                      {product.images[0]
                        ? <img className="product-image" src={product.images[0].url} alt={product.name} loading="lazy" decoding="async" />
                        : <div className="product-image" aria-hidden="true" />}
                      <span className="tag">{product.category?.name ?? 'Catalogue'}</span>
                      <h4><button type="button" className="text-button" onClick={() => { setSelectedProduct(product); setDetailQuantity(product.minOrderQty); setView('product'); }}>{product.name}</button></h4>
                      <button type="button" className="text-button" onClick={() => openShop(product.shopId)}>{product.shop.name}</button>
                      {available.length > 0 && (
                        <label className="field">
                          Variante
                          <select value={selected.id} onChange={(event) => setSelectedVariants({ ...selectedVariants, [product.id]: event.target.value })}>
                            {available.map((variant) => <option key={variant.id} value={variant.id}>{variantLabel(variant)} — {money(variant.price)}</option>)}
                          </select>
                        </label>
                      )}
                      {product.minOrderQty > 1 && <p className="muted">Minimum : {product.minOrderQty}</p>}
                      <div className="price-row">
                        <strong>{selected ? money(selected.price) : 'Indisponible'}</strong>
                        <button type="button" disabled={!selected || submitting} onClick={() => selected && void addToCart(product, selected)}>Ajouter</button>
                      </div>
                    </article>
                  );
                })}
              </div>
              <Pagination page={products.page} total={products.total} pageSize={products.pageSize} onChange={setProductPage} />
            </>
          )}
        </main>
      )}

      {view === 'shops' && (
        <main className="section-block">
          <div className="section-head">
            <div><p className="eyebrow">Boutiques</p><h3>Marchands disponibles</h3></div>
            <button type="button" disabled={shopsLoading} onClick={() => setShopsRefresh((value) => value + 1)}>Actualiser</button>
          </div>
          {shopsLoading && <p>Chargement des boutiques…</p>}
          {shopsError && <p className="error" role="alert">{shopsError}</p>}
          {!shopsLoading && !shopsError && shops && (
            <>
              {shops.items.length === 0 && <p>Aucune boutique disponible pour le moment.</p>}
              <div className="shop-grid">
                {shops.items.map((shop) => (
                  <article key={shop.id} className="shop-card">
                    {shop.logoUrl ? <img className="shop-logo shop-logo-image" src={shop.logoUrl} alt={`Logo ${shop.name}`} loading="lazy" decoding="async" /> : <div className="shop-logo" aria-hidden="true">{shop.name.slice(0, 2).toUpperCase()}</div>}
                    <div><h4>{shop.name}</h4><p>{shop.neighborhood}, {shop.region}</p>
                      {shop.isVerified && <p>Vérifiée</p>}
                      <button type="button" className="text-button" onClick={() => openShop(shop.id)}>Voir la boutique</button></div>
                  </article>
                ))}
              </div>
              <Pagination page={shops.page} total={shops.total} pageSize={shops.pageSize} onChange={setShopPage} />
            </>
          )}
        </main>
      )}

      {view === 'product' && selectedProduct && (() => {
        const available = selectedProduct.variants.filter((variant) => variant.stockQty >= selectedProduct.minOrderQty);
        const variant = available.find((entry) => entry.id === selectedVariants[selectedProduct.id]) ?? available[0];
        return (
          <main className="section-block">
            <button type="button" className="text-button" onClick={() => setView('catalog')}>Retour au catalogue</button>
            <div className="section-head"><div><p className="eyebrow">{selectedProduct.category?.name ?? 'Produit'}</p><h3>{selectedProduct.name}</h3></div></div>
            {selectedProduct.images.length > 0 && <div className="product-gallery">{selectedProduct.images.map((image, index) => <img key={`${image.url}-${index}`} src={image.url} alt={`${selectedProduct.name} — photo ${index + 1}`} loading="lazy" decoding="async" />)}</div>}
            <p>{selectedProduct.description || 'Aucune description.'}</p>
            <button type="button" className="text-button" onClick={() => openShop(selectedProduct.shopId)}>Boutique : {selectedProduct.shop.name}</button>
            <div className="cta-row">
              <button type="button" onClick={() => void favorite(selectedProduct.id)}>Ajouter aux favoris</button>
              <button type="button" onClick={() => void contactShop(selectedProduct.shopId)}>Contacter la boutique</button>
            </div>
            <p>Quantité minimale : {selectedProduct.minOrderQty}</p>
            {variant ? (
              <>
                <label className="field">Variante
                  <select value={variant.id} onChange={(event) => { setSelectedVariants({ ...selectedVariants, [selectedProduct.id]: event.target.value }); setDetailQuantity(selectedProduct.minOrderQty); }}>
                    {available.map((entry) => <option key={entry.id} value={entry.id}>{variantLabel(entry)} — {money(entry.price)}</option>)}
                  </select>
                </label>
                <p>Prix de base : {money(variant.price)} / unité · Stock : {variant.stockQty}</p>
                <label className="field">Quantité
                  <input type="number" min={selectedProduct.minOrderQty} max={variant.stockQty} step={1} value={detailQuantity}
                    onChange={(event) => setDetailQuantity(Number(event.target.value))} />
                </label>
                {Number.isInteger(detailQuantity) && detailQuantity >= selectedProduct.minOrderQty && detailQuantity <= variant.stockQty && <p>Total indicatif : {money(lineTotal(variant, detailQuantity))}</p>}
                {variant.priceTiers.length > 0 && <>
                  <h4>Prix de gros</h4>
                  <p>{variant.pricingMode === 'PROGRESSIVE' ? 'Prix par tranches progressives.' : 'Le prix du palier s’applique à toutes les unités.'}</p>
                  <ul>{variant.priceTiers.map((tier) => <li key={tier.minQuantity}>Dès {tier.minQuantity} unités : {money(tier.price)} / unité</li>)}</ul>
                </>}
                <button className="primary-button" type="button" disabled={submitting} onClick={() => void addToCart(selectedProduct, variant, detailQuantity)}>Ajouter au panier</button>
              </>
            ) : <p>Indisponible.</p>}
            <ProductReviews productId={selectedProduct.id} apiBase={API_BASE} />
          </main>
        );
      })()}

      {view === 'shop' && (
        <main className="section-block">
          <button type="button" className="text-button" onClick={() => setView('shops')}>Retour aux boutiques</button>
          {shopDetailLoading && <p>Chargement de la boutique…</p>}
          {shopDetailError && <p className="error" role="alert">{shopDetailError}</p>}
          {!shopDetailLoading && !shopDetailError && shopDetail && shopProducts && (
            <>
              <div className="section-head"><div><p className="eyebrow">Boutique {shopDetail.isVerified ? 'vérifiée' : 'locale'}</p><h3>{shopDetail.name}</h3></div></div>
              {shopDetail.logoUrl && <img className="shop-detail-logo" src={shopDetail.logoUrl} alt={`Logo ${shopDetail.name}`} loading="lazy" decoding="async" />}
              <p>{shopDetail.neighborhood}, {shopDetail.region}</p>
              {shopDetail.description && <p>{shopDetail.description}</p>}
              {shopDetail.shopPhone && <p>Téléphone : <a href={`tel:${shopDetail.shopPhone}`}>{shopDetail.shopPhone}</a></p>}
              {shopDetail.openingHours && <p>Horaires : {shopDetail.openingHours}</p>}
              {shopDetail.returnPolicy && <p>Retours : {shopDetail.returnPolicy}</p>}
              <button type="button" onClick={() => void contactShop(shopDetail.id)}>Contacter la boutique</button>
              <h4>Produits</h4>
              {shopProducts.items.length === 0 && <p>Aucun produit disponible.</p>}
              <div className="product-grid">
                {shopProducts.items.map((product) => (
                  <article className="product-card" key={product.id}>
                    {product.images[0] && <img className="product-image" src={product.images[0].url} alt={product.name} loading="lazy" decoding="async" />}
                    <h4>{product.name}</h4>
                    <button type="button" className="text-button" onClick={() => { setSelectedProduct(product); setDetailQuantity(product.minOrderQty); setView('product'); }}>Voir le produit</button>
                  </article>
                ))}
              </div>
              <Pagination page={shopProducts.page} total={shopProducts.total} pageSize={shopProducts.pageSize} onChange={setShopProductsPage} />
            </>
          )}
        </main>
      )}

      {view === 'cart' && (
        <main className="section-block">
          <div className="section-head"><div><p className="eyebrow">Votre sélection</p><h3>Panier</h3></div></div>
          {cart.length === 0 ? <p>Votre panier est vide.</p> : (
            <>
              <div className="cart-list">
                {cart.map((line) => (
                  <div className="cart-line" key={line.variant.id}>
                    <div><strong>{line.product.name}</strong><p className="muted">{line.product.shop.name} · {variantLabel(line.variant)} · Prix de base : {money(line.variant.price)} / unité</p></div>
                    <div className="quantity" aria-label={`Quantité de ${line.product.name}`}>
                      <button type="button" aria-label={`Diminuer ${line.product.name}`} disabled={submitting || line.quantity <= line.product.minOrderQty}
                        onClick={() => setCart(cart.map((item) => item.variant.id === line.variant.id ? { ...item, quantity: item.quantity - 1 } : item))}>−</button>
                      <span>{line.quantity}</span>
                      <button type="button" aria-label={`Augmenter ${line.product.name}`} disabled={submitting || line.quantity >= line.variant.stockQty}
                        onClick={() => setCart(cart.map((item) => item.variant.id === line.variant.id ? { ...item, quantity: item.quantity + 1 } : item))}>+</button>
                    </div>
                    <strong>{money(lineTotal(line.variant, line.quantity))}</strong>
                    <button type="button" className="text-button" disabled={submitting} onClick={() => setCart(cart.filter((item) => item.variant.id !== line.variant.id))}>Retirer</button>
                  </div>
                ))}
              </div>
              <p className="cart-total">Total indicatif : <strong>{money(total)}</strong></p>
              <p className="muted">Les prix et stocks seront vérifiés lors de la commande. En cas de changement, retirez les articles concernés et ajoutez-les à nouveau après actualisation du catalogue. Paiement à la livraison.</p>
              <label className="field">Adresse ou instructions de livraison (facultatif)
                <textarea maxLength={1000} value={deliveryNotes} disabled={submitting} onChange={(event) => setDeliveryNotes(event.target.value)} />
              </label>
              {shopCount > 1 && <p className="muted">Une commande distincte sera créée pour chaque boutique.</p>}
              {token && <button className="primary-button" type="button" disabled={submitting || uncertain} onClick={() => void checkout()}>
                {submitting ? 'Validation en cours…' : 'Valider la commande'}
              </button>}
            </>
          )}
          {uncertain && (
            <div className="feedback error">
              <p>La commande pour {uncertainShop} a peut-être été enregistrée. Vérifiez « Mes commandes » et retirez ses articles du panier si elle apparaît avant de reprendre.</p>
              <button type="button" onClick={() => setView('orders')}>Voir mes commandes</button>
              <button type="button" onClick={() => setUncertain(false)}>J’ai vérifié, reprendre</button>
            </div>
          )}
          {cart.length > 0 && !token && <p className="muted">Connectez-vous pour commander.</p>}
          {!token && <button type="button" onClick={() => setView('account')}>Se connecter</button>}
        </main>
      )}

      {view === 'orders' && (
        <main className="section-block">
          <div className="section-head"><div><p className="eyebrow">Suivi</p><h3>Mes commandes</h3></div></div>
          {!token ? <p>Connectez-vous dans votre compte pour consulter vos commandes.</p> : (
            <>
              <button type="button" onClick={() => void loadOrders()} disabled={ordersLoading}>Actualiser</button>
              {ordersLoading && <p>Chargement des commandes…</p>}
              {ordersError && <p className="error" role="alert">{ordersError}</p>}
              {!ordersLoading && !ordersError && orders.length === 0 && <p>Aucune commande sur cette page.</p>}
              {!ordersLoading && !ordersError && orders.map((order) => (
                <article className="order-line" key={order.id} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                    <div><strong>{order.shop?.name ?? 'Boutique'}</strong><p className="muted">Commande {order.id}</p></div>
                    <span>{orderStatus[order.status] ?? order.status}</span><strong>{money(order.totalAmount)}</strong>
                  </div>
                  {order.status === 'DELIVERED' && token && (
                    <OrderReviewForm orderId={order.id} apiBase={API_BASE} token={token} />
                  )}
                </article>
              ))}
              {!ordersLoading && !ordersError && <Pagination page={ordersPage} total={ordersTotal} pageSize={20} onChange={setOrdersPage} />}
            </>
          )}
        </main>
      )}
          {view === 'account' && (
            <main className="section-block">
              <h3>Mon compte</h3>
              {token ? <p className="session">Connecté : {user?.name} <button type="button" disabled={submitting} onClick={() => {
                sessionToken.current = ''; setToken(''); setUser(null); setCart([]); setOrders([]); setFavorites(null); setConversations(null); setMessages(null); setConversationId(''); setUncertain(false); setNotice('Déconnecté.');
              }}>Déconnexion</button></p> : <>
                <form className="login-form" onSubmit={(event) => void login(event)}>
                  <h4>{registering ? 'Créer un compte' : 'Connexion'}</h4>
                  {registering && <label className="field">Nom<input value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={100} required /></label>}
                  <label className="field">{registering ? 'Nom d’utilisateur' : 'Téléphone ou nom d’utilisateur'}<input value={identifier} onChange={(event) => setIdentifier(event.target.value)} autoComplete="username" required /></label>
                  <label className="field">Mot de passe<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={registering ? 'new-password' : 'current-password'} minLength={8} required /></label>
                  <button type="submit" disabled={loginLoading}>{loginLoading ? 'Veuillez patienter…' : registering ? 'Créer mon compte' : 'Se connecter'}</button>
                  <button type="button" className="text-button" onClick={() => setRegistering(!registering)}>{registering ? 'J’ai déjà un compte' : 'Créer un compte'}</button>
                </form>
                {googleClientId ? <div id="google-signin" /> : <p className="muted">La connexion Google n’est pas encore configurée.</p>}
              </>}
            </main>
          )}
          {view === 'merchant-space' && <MerchantPortal onBack={() => setView('account')} />}
      {view === 'merchant-register' && <MerchantRegistration
        onBack={() => setView('account')}
        onSuccess={(message) => { setNotice(message); setView('account'); }}
      />}
      {view === 'favorites' && <main className="section-block">
            <h3>Mes favoris</h3>
            {!token ? <button type="button" onClick={() => setView('account')}>Se connecter</button> : <>
              {sectionError && <p role="alert">{sectionError}</p>}
              {!favorites && !sectionError && <p>Chargement…</p>}
              {favorites && <>
                {favorites.items.length === 0 && <p>Aucun favori sur cette page.</p>}
                <div className="product-grid">{favorites.items.map((product) => <article className="product-card" key={product.id}>
                  {product.images[0] && <img className="product-image" src={product.images[0].url} alt={product.name} />}
                  <h4>{product.name}</h4>
                  <button type="button" onClick={() => { setSelectedProduct(product); setDetailQuantity(product.minOrderQty); setView('product'); }}>Voir le produit</button>
                  <button type="button" onClick={() => void favorite(product.id, true)}>Retirer</button>
                </article>)}</div>
                <Pagination page={favorites.page} total={favorites.total} pageSize={favorites.limit} onChange={setFavoritesPage} />
              </>}
            </>}
          </main>}
          {view === 'messages' && <main className="section-block">
            <h3>Mes discussions</h3>
            {!token ? <button type="button" onClick={() => setView('account')}>Se connecter</button> : <>
              <button type="button" onClick={() => setRefresh((value) => value + 1)}>Actualiser</button>
              {sectionError && <p role="alert">{sectionError}</p>}
              {conversations && <>
                {conversations.items.length === 0 && <p>Aucune discussion sur cette page.</p>}
                {conversations.items.map((conversation) => <button type="button" key={conversation.id} onClick={() => { setConversationId(conversation.id); setMessages(null); setMessagePage(1); }}>{conversation.shop.name}</button>)}
                <Pagination page={conversations.page} total={conversations.total} pageSize={conversations.limit} onChange={setConversationPage} />
              </>}
              {conversationId && <>
                <h4>Messages</h4>
                {messages && <>
                  {messages.items.map((message) => <p key={message.id}><strong>{message.sender.name}</strong> : {message.body}</p>)}
                  <Pagination page={messages.page} total={messages.total} pageSize={messages.limit} onChange={setMessagePage} />
                </>}
                <form onSubmit={(event) => void sendMessage(event)}>
                  <label className="field">Votre message<textarea value={messageBody} onChange={(event) => setMessageBody(event.target.value)} maxLength={2000} required /></label>
                  <button type="submit">Envoyer</button>
                </form>
              </>}
            </>}
          </main>}
    </div>
  );
}
