import { useCallback, useEffect, useRef, useState } from 'react';
import { request } from '../services/api/client';
import type { View } from '../types/marketplace';

type NotificationItem = {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
};
type NotificationResponse = { items: NotificationItem[]; unreadCount: number };

export default function CustomerNotificationsBell({ token, onNavigate }: {
  token: string;
  onNavigate: (view: View) => void;
}) {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    if (!token) { setItems([]); setUnreadCount(0); return; }
    try {
      const result = await request<NotificationResponse>('/notifications', {
        headers: { Authorization: `Bearer ${token}` },
      });
      setItems(result.items);
      setUnreadCount(result.unreadCount);
    } catch {
      // Le centre de notifications ne doit pas bloquer la navigation client.
    }
  }, [token]);

  useEffect(() => {
    void load();
    if (!token) return;
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 30000);
    const onFocus = () => void load();
    window.addEventListener('focus', onFocus);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [load, token]);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick, true);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick, true);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  const openNotification = async (item: NotificationItem) => {
    if (!item.readAt) {
      try {
        await request('/notifications/' + item.id + '/read', {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}` },
        });
        setItems((current) => current.map((entry) => entry.id === item.id
          ? { ...entry, readAt: new Date().toISOString() } : entry));
        setUnreadCount((count) => Math.max(0, count - 1));
      } catch { /* La navigation reste possible même si le marquage échoue. */ }
    }
    setOpen(false);
    const target = new URL(item.link ?? '/', window.location.origin);
    const path = target.pathname.replace(/^\/+|\/+$/g, '');
    const view = target.searchParams.get('view');
    if (path === 'claims' || view === 'my-claims' || view === 'claims') {
      onNavigate('claims');
      return;
    }
    if (path === 'messages' || view === 'messages') {
      onNavigate('messages');
      const conversationId = target.searchParams.get('conversationId');
      if (conversationId) window.setTimeout(() => window.dispatchEvent(new CustomEvent('suguba:open-conversation', { detail: { conversationId } })), 0);
      return;
    }
    if (path === 'orders' || view === 'orders') {
      onNavigate('orders');
      const orderId = target.searchParams.get('orderId');
      if (orderId) window.setTimeout(() => window.dispatchEvent(new CustomEvent('suguba:open-order', {
        detail: { orderId, focus: target.searchParams.get('focus') },
      })), 0);
      return;
    }
    if (view === 'merchant-space' || path === 'merchant-space') {
      onNavigate('merchant-space');
      return;
    }
    if (path === 'shops' || path.startsWith('shops/')) {
      onNavigate('shops');
      const shopId = target.searchParams.get('shopId') ?? path.split('/')[1];
      if (shopId) window.dispatchEvent(new CustomEvent('suguba:open-shop', { detail: { shopId } }));
      return;
    }
    if (path === 'products' || path.startsWith('products/')) {
      onNavigate('catalog');
      const productId = target.searchParams.get('productId') ?? path.split('/')[1];
      if (productId) window.dispatchEvent(new CustomEvent('suguba:open-product', { detail: { productId } }));
      return;
    }
    if (path === 'account' || path === 'customers') {
      onNavigate('account');
      return;
    }
    onNavigate('home');
  };

  return (
    <div className="customer-notifications" ref={rootRef}>
      <button type="button" className="customer-notifications-bell" aria-label={unreadCount ? `Notifications, ${unreadCount} non lues` : 'Notifications'}
        aria-expanded={open} onClick={() => { setOpen((value) => !value); void load(); }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
        {unreadCount > 0 && <span className="customer-notifications-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}
      </button>
      {open && <>
        <button type="button" className="customer-notifications-backdrop" aria-label="Fermer les notifications" onClick={() => setOpen(false)} />
        <section className="customer-notifications-panel" aria-label="Centre de notifications">
          <header><strong>Notifications</strong><span>{unreadCount} non lue(s)</span></header>
          <div className="customer-notifications-list">
            {!items.length ? <p className="customer-notifications-empty">Aucune notification pour le moment.</p> : items.map((item) => (
              <button type="button" key={item.id} className={item.readAt ? 'customer-notification' : 'customer-notification unread'} onClick={() => void openNotification(item)}>
                <span className="customer-notification-dot" />
                <span className="customer-notification-copy"><strong>{item.title}</strong><span>{item.message}</span><small>{new Date(item.createdAt).toLocaleString('fr-FR')}</small></span>
              </button>
            ))}
          </div>
        </section>
      </>}
    </div>
  );
}
