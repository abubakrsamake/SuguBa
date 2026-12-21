import { useCallback, useEffect, useState } from 'react';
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
    const target = (item.link ?? '/orders').replace(/^\//, '');
    onNavigate(target === 'messages' ? 'messages' : 'orders');
  };

  return (
    <div className="customer-notifications">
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
