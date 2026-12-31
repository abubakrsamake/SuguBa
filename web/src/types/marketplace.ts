export type Variant = {
  id: string;
  size: string | null;
  color: string | null;
  price: number | string;
  stockQty: number;
  pricingMode: 'FLAT' | 'PROGRESSIVE';
  priceTiers: Array<{ minQuantity: number; price: number }>;
};
export type ProductReview = { rating: number; comment: string | null; createdAt: string; updatedAt: string; user: { name: string } };
export type Product = {
  id: string;
  shopId: string;
  createdAt: string;
  name: string;
  description: string | null;
  attributes?: Record<string, string>;
  minOrderQty: number;
  category: { id: string; name: string } | null;
  shopCategory?: { id: string; name: string } | null;
  shop: { name: string; neighborhood?: string; region?: string; isVerified?: boolean };
  images: Array<{ url: string }>;
  variants: Variant[];
  ratingAverage: number | null;
  ratingCount: number;
  reviews?: ProductReview[];
  promotion?: { id: string; name: string; discountType: 'PERCENTAGE' | 'FIXED'; discountValue: number } | null;
};
export type Shop = {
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
  deliveryFee?: number;
  ratingAverage?: number | null;
  ratingCount?: number;
  reviews?: Array<{ id: string; rating: number; comment: string | null; updatedAt: string; user: { name: string }; product: { name: string } }>;
  bannerUrl?: string | null;
  bannerUrls?: string[];
  weeklyHours?: Record<string, { closed: boolean; intervals: Array<{ open: string; close: string }> }> | null;
  newProductsCount?: number;
  promotionProductCount?: number;
  promotions?: Array<{
    id: string;
    name: string;
    description: string | null;
    discountType: 'PERCENTAGE' | 'FIXED';
    discountValue: number | string;
    productIds: string[];
    startsAt: string;
    endsAt: string;
  }>;
  _count?: { products: number; followers: number };
  shop_categories?: Array<{ id: string; name: string; slug: string; parentId: string | null; _count: { products: number } }>;
};
export type Category = { id: string; name: string; slug: string; parentId: string | null; _count: { products: number } };
export type Page<T> = { items: T[]; total: number; page: number; pageSize: number };
export type CartLine = { product: Product; variant: Variant; quantity: number };
export type User = { id: string; name: string; role: string };
export type Order = {
  id: string;
  customerId: string;
  status: string;
  paymentMethod: 'MOBILE_MONEY' | 'CASH_ON_DELIVERY';
  paidAt?: string | null;
  cancellationReason?: string | null;
  totalAmount: number | string;
  createdAt?: string;
  items?: Array<{ id: string; variantId: string; quantity: number; totalPrice: number | string }>;
  shop: { id?: string; name: string } | null;
  orderGroup?: { id: string; deliveryZone: string; deliveryRegion?: string | null; deliveryCity?: string | null; deliveryCountry?: string | null; deliveryQuoteStatus: string; transportCompany?: string | null; transportQuoteNote?: string | null; transportQuoteAmount?: number | string | null } | null;
};
export type View = 'home' | 'catalog' | 'shops' | 'cart' | 'checkout' | 'orders' | 'product' | 'shop' | 'account' | 'favorites' | 'messages' | 'claims' | 'merchant-register' | 'merchant-space' | 'payment-orange-money' | 'payment-moov-money' | 'payment-wave';
export type ConversationOrder = { id: string; reference?: string; status: string; createdAt?: string; totalAmount?: number | string; unreadCount?: number; shop?: { name: string } | null; items?: Array<{ name?: string; quantity?: number; totalPrice?: number | string }> };
export type Conversation = { id: string; kind?: 'SHOP' | 'DRIVER'; orderId?: string; shop?: { id?: string; userId?: string; name: string; logoUrl?: string | null; neighborhood?: string; region?: string; isVerified?: boolean; ratingAverage?: number | null; ratingCount?: number }; driver?: { id?: string; name: string; phone?: string | null; photoUrl?: string | null }; customer: { id?: string; name: string }; order?: ConversationOrder & { reference?: string }; orders?: ConversationOrder[]; lastMessage?: string; lastMessageAt?: string; updatedAt?: string; unreadCount?: number };
export type MessageAttachment = { id: string; originalName: string; mimeType: string; size: number; createdAt: string };
export type Message = { id: string; senderId: string; body: string; orderId?: string | null; createdAt: string; sender: { name: string }; attachments?: MessageAttachment[] };
export type ApiPage<T> = { items: T[]; total: number; page: number; limit: number };

declare global {
  interface Window {
    google?: { accounts: { id: {
      initialize: (options: { client_id: string; callback: (result: { credential: string }) => void }) => void;
      renderButton: (element: HTMLElement, options: { theme: string; size: string }) => void;
    } } };
  }
}
