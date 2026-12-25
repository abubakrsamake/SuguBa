import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../../services/api';

type NotificationItem = {
  id: string; type: string; title: string; message: string;
  link: string | null; readAt: string | null; createdAt: string;
};
type NotificationResponse = { items: NotificationItem[]; unreadCount: number };

export default function NotificationsBell({ onNavigate }: { onNavigate: (section: string) => void }) {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const result = await apiRequest<NotificationResponse>('/notifications');
      setItems(result.items);
      setUnreadCount(result.unreadCount);
    } catch {
      // Notifications must not block the administration interface.
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 30000);
    return () => window.clearInterval(timer);
  }, [load]);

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

  const markRead = async (item: NotificationItem) => {
    if (!item.readAt) {
      try {
        await apiRequest('/notifications/' + item.id + '/read', { method: 'PATCH' });
        setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, readAt: new Date().toISOString() } : entry));
        setUnreadCount((count) => Math.max(0, count - 1));
      } catch {
        // Une erreur de marquage ne doit jamais empêcher l'ouverture de la destination.
      }
    }
    setOpen(false);
    if (item.link) onNavigate(item.link.replace(/^\//, ''));
  };

  const markAllRead = async () => {
    setLoading(true);
    try {
      await apiRequest('/notifications/read-all', { method: 'PATCH' });
      setItems((current) => current.map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })));
      setUnreadCount(0);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="notifications-root" ref={rootRef}>
      <button type="button" className="notifications-bell" aria-label={unreadCount ? 'Notifications, ' + unreadCount + ' non lues' : 'Notifications'} aria-expanded={open} onClick={() => { setOpen((value) => !value); void load(); }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
        {unreadCount > 0 && <span className="notifications-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}
      </button>
      {open && <>
        <button className="notifications-backdrop" aria-label="Fermer les notifications" onClick={() => setOpen(false)} />
        <section className="notifications-popover" aria-label="Centre de notifications">
          <div className="notifications-heading">
            <div><strong>Notifications</strong><small>{unreadCount} non lue(s)</small></div>
            <button type="button" disabled={!unreadCount || loading} onClick={() => void markAllRead()}>Tout marquer comme lu</button>
          </div>
          <div className="notifications-list">
            {items.length === 0 ? <p className="notifications-empty">Aucune notification pour le moment.</p> : items.map((item) => (
              <button type="button" key={item.id} className={item.readAt ? 'notification-item' : 'notification-item unread'} onClick={() => void markRead(item)}>
                <span className="notification-dot" />
                <span className="notification-copy"><strong>{item.title}</strong><span>{item.message}</span><small>{new Date(item.createdAt).toLocaleString('fr-FR')}</small></span>
              </button>
            ))}
          </div>
        </section>
      </>}
    </div>
  );
}
