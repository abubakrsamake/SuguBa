import { useEffect, useState } from 'react';
import { useCustomerIdentity } from './hooks/useCustomerIdentity';
import MerchantRegistration from './MerchantRegistration';
import AccountSection from './components/AccountSection';
import FavoritesSection from './components/FavoritesSection';
import MessagesSection from './components/MessagesSection';
import OrdersSection from './components/OrdersSection';
import CustomerClaimsSection from './components/CustomerClaimsSection';
import CartSection from './components/CartSection';
import CheckoutSection from './components/CheckoutSection';
import ManualPaymentSection from './components/ManualPaymentSection';
import CatalogSection from './components/CatalogSection';
import ShopsSection from './components/ShopsSection';
import ProductDetailSection from './components/ProductDetailSection';
import HomeSection from './components/HomeSection';
import ShopDetailSection from './components/ShopDetailSection';
import MerchantPortal from './MerchantPortal';
import StoreHeader from './components/StoreHeader';
import { useCatalogData } from './hooks/useCatalogData';
import { useOrdersData } from './hooks/useOrdersData';
import { useShopData } from './hooks/useShopData';
import { useShopFollowData } from './hooks/useShopFollowData';
import { useGoogleSignIn } from './hooks/useGoogleSignIn';
import { useCheckout } from './hooks/useCheckout';
import { useCartData } from './hooks/useCartData';
import { useCustomerSession } from './hooks/useCustomerSession';
import type { Product, View } from './types/marketplace';
import { request } from './services/api/client';
import { useStorefrontActions } from './hooks/useStorefrontActions';
import { useDeliveryData } from './hooks/useDeliveryData';
import { useRestoreCustomerSession } from './hooks/useRestoreCustomerSession';
import { useCustomerLogout } from './hooks/useCustomerLogout';
import { useStoreNavigation } from './hooks/useStoreNavigation';
import { usePaymentStepNavigation } from './hooks/usePaymentStepNavigation';
import { useToastAutoDismiss } from './hooks/useToastAutoDismiss';
import { useCustomerAccountForm } from './hooks/useCustomerAccountForm';
import { useCustomerCommunicationData } from './hooks/useCustomerCommunicationData';
import { useRealtimeMessages } from './hooks/useRealtimeMessages';

export default function App() {
  const { view, setView, selectedProduct, selectedShopId, detailQuantity, setDetailQuantity, openShop: navigateToShop, openProduct } = useStoreNavigation();
  const {
    products, setProducts, shopCategories, setShopCategories,
    productPage, setProductPage, catalogRefresh, setCatalogRefresh,
    catalogError, setCatalogError, catalogLoading, setCatalogLoading,
    selectedVariants, setSelectedVariants, catalogSearch, setCatalogSearch,
    catalogCategoryId, setCatalogCategoryId, catalogMinPrice, setCatalogMinPrice,
    catalogMaxPrice, setCatalogMaxPrice, catalogInStock, setCatalogInStock,
    catalogSort, setCatalogSort,
  } = useCatalogData();
  const {
    shops, shopDetail, shopProducts, shopProductsPage, setShopProductsPage,
    shopProductSearch, setShopProductSearch, shopCategoryId, setShopCategoryId,
    shopProductSort, setShopProductSort,
    shopDetailLoading, shopDetailError, shopPage, setShopPage,
    shopsRefresh, setShopsRefresh, shopsError, shopsLoading,
  } = useShopData(view, selectedShopId);
  const {
    identifier, setIdentifier, password, setPassword,
    registering, setRegistering, name, setName,
    loginLoading, setLoginLoading,
  } = useCustomerAccountForm();
  const { token, setToken, user, setUser } = useCustomerIdentity();
  const { orders, setOrders, ordersLoading, ordersError, ordersPage, ordersTotal, setOrdersPage, loadOrders } =
    useOrdersData(view, token, user);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const {
    deliveryZone, setDeliveryZone, deliveryRegion, setDeliveryRegion,
    deliveryCity, setDeliveryCity, deliveryCountry, setDeliveryCountry,
    deliveryAddress, setDeliveryAddress, deliveryNeighborhood, setDeliveryNeighborhood,
    deliveryLatitude, deliveryLongitude, deliveryNotes, setDeliveryNotes,
    clearLocation, useCurrentLocation, resetDeliveryAddress,
  } = useDeliveryData(setError, setNotice);

  useToastAutoDismiss({ notice, error, setNotice, setError });
  const { cart, setCart, addToCart, total, shopCount, cartCount } = useCartData(setError, setNotice);
  const { followedShops, setFollowedShops } =
    useShopFollowData(view, token, selectedShopId, selectedProduct?.shopId ?? '', setError);
  const {
    messageBody, setMessageBody, sectionError, refresh, setRefresh,
    favorites, favoritesPage, setFavoritesPage,
    conversations, conversationPage, setConversationPage,
    conversationId, setConversationId, messages, setMessages, messagePage, setMessagePage,
    clearRelatedSessionData,
  } = useCustomerCommunicationData({ token, view });
  useRealtimeMessages(token, () => setRefresh((value) => value + 1));

  useEffect(() => {
    const openConversation = (event: Event) => {
      const detail = (event as CustomEvent<{ conversationId?: string }>).detail;
      if (!detail?.conversationId) return;
      setConversationId(detail.conversationId);
      setMessages(null);
      setMessagePage(1);
      setView('messages');
    };
    window.addEventListener('suguba:open-conversation', openConversation);
    return () => window.removeEventListener('suguba:open-conversation', openConversation);
  }, [setConversationId, setMessages, setMessagePage, setView]);

  useEffect(() => {
    const openShopFromNotification = (event: Event) => {
      const shopId = (event as CustomEvent<{ shopId?: string }>).detail?.shopId;
      if (!shopId) return;
      navigateToShop(shopId, setShopPage);
    };
    const openProductFromNotification = (event: Event) => {
      const productId = (event as CustomEvent<{ productId?: string }>).detail?.productId;
      if (!productId) return;
      void request<Product>(`/products/${productId}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      }).then(openProduct).catch(() => {
        setCatalogSearch(productId);
        setView('catalog');
      });
    };
    window.addEventListener('suguba:open-shop', openShopFromNotification);
    window.addEventListener('suguba:open-product', openProductFromNotification);
    return () => {
      window.removeEventListener('suguba:open-shop', openShopFromNotification);
      window.removeEventListener('suguba:open-product', openProductFromNotification);
    };
  }, [navigateToShop, setShopPage, openProduct, token, setCatalogSearch, setView]);
  const googleClientId = (import.meta as ImportMeta & { env?: Record<string, string> }).env?.VITE_GOOGLE_CLIENT_ID;

  const {
    sessionToken,
    finishLogin,
    requireSession,
    login,
  } = useCustomerSession({
    token,
    identifier,
    password,
    registering,
    name,
    setToken,
    setUser,
    setLoginLoading,
    setPassword,
    setOrdersPage,
    setNotice,
    setError,
    setView,
    clearRelatedData: clearRelatedSessionData,
  });

  useGoogleSignIn(view, token, googleClientId, finishLogin, setError);

  useRestoreCustomerSession(finishLogin, setError);




  const openShop = (id: string) => navigateToShop(id, setShopProductsPage);

  const { checkout, submitting, uncertain, uncertainShop, setUncertain, paymentOperators, paymentStep, paymentSubmitting, submitManualPayment } = useCheckout({
    token,
    cart,
    deliveryZone,
    deliveryRegion,
    deliveryCity,
    deliveryCountry,
    deliveryAddress,
    deliveryNeighborhood,
    deliveryLatitude,
    deliveryLongitude,
    deliveryNotes,
    requireSession,
    setCart,
    setError,
    setNotice,
  });

  const logout = useCustomerLogout({
    sessionToken,
    setToken,
    setUser,
    resetDeliveryAddress,
    clearOrders: () => setOrders([]),
    clearRelatedData: clearRelatedSessionData,
    setUncertain,
    setNotice,
  });

  usePaymentStepNavigation(paymentStep, setView);

  const { favorite, followShop, contactShop, sendMessage } = useStorefrontActions({
    token,
    requireSession,
    followedShops,
    setFollowedShops,
    setNotice,
    setError,
    setRefresh,
    setConversationId,
    setMessagePage,
    setMessages,
    setView,
    messageBody,
    conversationId,
    setMessageBody,
  });

  return (
    <div className="page-shell storefront-shell">
      <StoreHeader
        view={view}
        user={user}
        token={token}
        cartCount={cartCount}
        catalogSearch={catalogSearch}
        onHome={() => setView('home')}
        onSearchFocus={() => setView('catalog')}
        onSearchChange={(value) => { setCatalogSearch(value); setProductPage(1); }}
        onNavigate={(nextView) => { setView(nextView); setError(''); setNotice(''); }}
        onOpenMerchantRegistration={() => setView('merchant-register')}
        onOpenMerchantSpace={() => setView('merchant-space')}
      />

      {(notice || error) && (
        <div className="toast-viewport" aria-live="polite" aria-atomic="true">
          {error && <div className="app-toast app-toast-error" role="alert"><span className="app-toast-icon">!</span><span>{error}</span><button type="button" aria-label="Fermer" onClick={() => setError('')}>×</button></div>}
          {notice && <div className="app-toast app-toast-success" role="status"><span className="app-toast-icon">✓</span><span>{notice}</span><button type="button" aria-label="Fermer" onClick={() => setNotice('')}>×</button></div>}
        </div>
      )}

      <HomeSection
        view={view}
        shops={shops}
        onOpenCatalog={() => setView('catalog')}
        onOpenShops={() => setView('shops')}
        onOpenShop={openShop}
      />

      <CatalogSection
        view={view}
        products={products}
        categories={shopCategories}
        loading={catalogLoading}
        error={catalogError}
        categoryId={catalogCategoryId}
        minPrice={catalogMinPrice}
        maxPrice={catalogMaxPrice}
        inStockOnly={catalogInStock}
        sort={catalogSort}
        selectedVariants={selectedVariants}
        submitting={submitting}
        onCategoryChange={(id) => { setCatalogCategoryId(id); setProductPage(1); }}
        onResetFilters={() => { setCatalogCategoryId(''); setCatalogMinPrice(0); setCatalogMaxPrice(''); setCatalogInStock(false); setCatalogSearch(''); }}
        onMinPriceChange={(value) => { setCatalogMinPrice(value); setProductPage(1); }}
        onMaxPriceChange={(value) => { setCatalogMaxPrice(value); setProductPage(1); }}
        onInStockChange={(value) => { setCatalogInStock(value); setProductPage(1); }}
        onSortChange={(value) => { setCatalogSort(value); setProductPage(1); }}
        onPageChange={setProductPage}
        onOpenProduct={openProduct}
        onOpenShop={openShop}
        onAddToCart={(product, variant) => void addToCart(product, variant)}
      />

      <ShopsSection
        view={view}
        shops={shops}
        loading={shopsLoading}
        error={shopsError}
        onRefresh={() => setShopsRefresh((value) => value + 1)}
        onOpenShop={openShop}
        onPageChange={setShopPage}
      />

      <ProductDetailSection
        view={view}
        token={token}
        product={selectedProduct}
        products={products}
        selectedVariants={selectedVariants}
        followedShops={followedShops}
        submitting={submitting}
        detailQuantity={detailQuantity}
        onViewHome={() => setView('home')}
        onViewCatalog={() => setView('catalog')}
        onFollowShop={(shopId) => void followShop(shopId)}
        onContactShop={(shopId) => void contactShop(shopId, selectedProduct ? { id: selectedProduct.id, name: selectedProduct.name } : undefined)}
        onFavorite={(productId) => void favorite(productId)}
        onVariantChange={(productId, variantId) => {
          setSelectedVariants({ ...selectedVariants, [productId]: variantId });
          setDetailQuantity(selectedProduct?.minOrderQty ?? 1);
        }}
        onQuantityChange={setDetailQuantity}
        onAddToCart={(product, variant, quantity) => void addToCart(product, variant, quantity)}
        onBuyNow={(product, variant, quantity) => {
          addToCart(product, variant, quantity);
          setView('cart');
        }}
        onOpenRelatedProduct={openProduct}
      />

      <ShopDetailSection
        view={view}
        shop={shopDetail}
        products={shopProducts}
        loading={shopDetailLoading}
        error={shopDetailError}
        followed={followedShops}
        categoryId={shopCategoryId}
        search={shopProductSearch}
        productSort={shopProductSort}
        onProductSortChange={(sort) => { setShopProductSort(sort); setShopProductsPage(1); }}
        onHome={() => setView('home')}
        onShops={() => setView('shops')}
        onFollow={(shopId) => void followShop(shopId)}
        onContact={(shopId) => void contactShop(shopId)}
        onCategoryChange={(id) => { setShopCategoryId(id); setShopProductsPage(1); }}
        onSearchChange={(value) => { setShopProductSearch(value); setShopProductsPage(1); }}
        onPageChange={setShopProductsPage}
        onOpenProduct={openProduct}
        onAddToCart={(product, variant) => void addToCart(product, variant)}
      />

      <CartSection
        view={view}
        cart={cart}
        total={total}
        shopCount={shopCount}
        submitting={submitting}
        onQuantityChange={(variantId, delta) => setCart((current) => current.map((item) =>
          item.variant.id === variantId ? { ...item, quantity: item.quantity + delta } : item
        ))}
        onRemove={(variantId) => setCart((current) => current.filter((item) => item.variant.id !== variantId))}
        onContinue={() => setView('checkout')}
        onHome={() => setView('home')}
      />

      <CheckoutSection
        view={view}
        cart={cart}
        total={total}
        submitting={submitting}
        token={token}
        deliveryZone={deliveryZone}
        deliveryRegion={deliveryRegion}
        deliveryCity={deliveryCity}
        deliveryCountry={deliveryCountry}
        deliveryAddress={deliveryAddress}
        deliveryNeighborhood={deliveryNeighborhood}
        deliveryLatitude={deliveryLatitude}
        deliveryLongitude={deliveryLongitude}
        deliveryNotes={deliveryNotes}
        uncertain={uncertain}
        uncertainShop={uncertainShop}
        paymentOperators={paymentOperators}
        onDeliveryZoneChange={setDeliveryZone}
        onDeliveryRegionChange={setDeliveryRegion}
        onDeliveryCityChange={setDeliveryCity}
        onDeliveryCountryChange={setDeliveryCountry}
        onDeliveryAddressChange={setDeliveryAddress}
        onDeliveryNeighborhoodChange={setDeliveryNeighborhood}
        onDeliveryNotesChange={setDeliveryNotes}
        onUseCurrentLocation={useCurrentLocation}
        onClearLocation={clearLocation}
        onCheckout={(paymentMethod, provider, promoCode) => void checkout(paymentMethod, provider, promoCode)}
        onViewOrders={() => setView('orders')}
        onResume={() => setUncertain(false)}
        onLogin={() => setView('account')}
        onHome={() => setView('home')}
        onCart={() => setView('cart')}
      />

      {view.startsWith('payment-') && <ManualPaymentSection
        paymentStep={paymentStep}
        submitting={paymentSubmitting}
        onSubmit={(input) => void submitManualPayment(input)}
      />}

      <CustomerClaimsSection view={view} token={token} orders={orders} onLogin={() => setView('account')} onHome={() => setView('home')} />

      <OrdersSection
        view={view}
        token={token}
        orders={orders}
        loading={ordersLoading}
        error={ordersError}
        page={ordersPage}
        total={ordersTotal}
        onRefresh={() => void loadOrders()}
        onPageChange={setOrdersPage}
        onOpenShopMessages={(shopId) => void contactShop(shopId)}
        onOpenMessages={(orderId, shopId) => {
          if (shopId) {
            void request<{ id: string }>('/conversations', {
              method: 'POST',
              headers: { Authorization: `Bearer ${token}` },
              body: JSON.stringify({ shopId }),
            }).then((conversation) => {
              setConversationId(conversation.id);
              setMessages(null);
              setMessagePage(1);
              setConversationPage(1);
              setView('messages');
            }).catch((reason: unknown) => {
              setError(reason instanceof Error ? reason.message : 'Ouverture de la discussion boutique impossible.');
            });
            return;
          }
          if (orderId) {
            setConversationId(`order:${orderId}`);
            setMessages(null);
            setMessagePage(1);
            setConversationPage(1);
          }
          setView('messages');
        }}
      />
      {view === 'account' && <AccountSection
        token={token}
        user={user}
        submitting={submitting}
        registering={registering}
        onRegisteringChange={setRegistering}
        name={name}
        onNameChange={setName}
        identifier={identifier}
        onIdentifierChange={setIdentifier}
        password={password}
        onPasswordChange={setPassword}
        loginLoading={loginLoading}
        onLogin={(event) => void login(event)}
        onLogout={logout}
        googleClientId={googleClientId}
      />}
          {view === 'merchant-space' && <MerchantPortal onBack={() => setView('account')} />}
      {view === 'merchant-register' && <MerchantRegistration
        onBack={() => setView('account')}
        onSuccess={(message) => { setNotice(message); setView('account'); }}
      />}
      {view === 'favorites' && (
      <FavoritesSection
        token={token}
        favorites={favorites}
        error={sectionError}
        onLogin={() => setView('account')}
        onOpenProduct={openProduct}
        onRemove={(productId) => void favorite(productId, true)}
        onPageChange={setFavoritesPage}
      />      )}
      {view === 'messages' && (
      <MessagesSection
        token={token}
        conversations={conversations}
        conversationPage={conversationPage}
        conversationId={conversationId}
        messages={messages}
        messagePage={messagePage}
        messageBody={messageBody}
        error={sectionError}
        onLogin={() => setView('account')}
        onConversationSelect={(id) => { setConversationId(id); setMessages(null); setMessagePage(1); }}
        onConversationPageChange={setConversationPage}
        onMessagePageChange={setMessagePage}
        onMessageBodyChange={setMessageBody}
        onSendMessage={(event) => { event.preventDefault(); void sendMessage(); }}
      />      )}
    </div>
  );
}
