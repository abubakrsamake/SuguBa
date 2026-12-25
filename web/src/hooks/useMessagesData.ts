import { useEffect, useState } from 'react';
import { request } from '../services/api/client';
import type { ApiPage, Conversation, Message, View } from '../types/marketplace';

type OrderConversationResponse = {
  id: string;
  orderId: string | null;
  customerId: string;
  driverId: string;
  updatedAt: string;
  lastMessage?: string;
  unreadCount?: number;
  order: { id: string; status: string; shop: { name: string } | null; totalAmount?: number | string; items?: Array<{ name?: string; quantity?: number; totalPrice?: number | string }> } | null;
  orders: Array<{ id: string; status: string; createdAt: string; unreadCount?: number; shop: { name: string } | null; totalAmount?: number | string; items?: Array<{ name?: string; quantity?: number; totalPrice?: number | string }> }>;
  customer: { name: string };
  driver: { id: string; name: string; phone?: string | null; photoUrl?: string | null };
};

export function useMessagesData(
  token: string,
  view: View,
  refresh: number,
  setSectionError: (message: string) => void,
) {
  const [conversations, setConversations] = useState<ApiPage<Conversation> | null>(null);
  const [conversationPage, setConversationPage] = useState(1);
  const [conversationId, setConversationId] = useState('');
  const [messages, setMessages] = useState<ApiPage<Message> | null>(null);
  const [messagePage, setMessagePage] = useState(1);
  const [pollTick, setPollTick] = useState(0);

  useEffect(() => {
    if (!token || view !== 'messages') return;
    const timer = window.setInterval(() => setPollTick((value) => value + 1), 30000);
    return () => window.clearInterval(timer);
  }, [token, view]);

  useEffect(() => {
    if (!token || view !== 'messages') return;
    const controller = new AbortController();
    setSectionError('');
    const headers = { Authorization: `Bearer ${token}` };
    const limit = 20;

    Promise.all([
      request<ApiPage<Conversation>>(`/conversations?page=${conversationPage}&limit=${limit}`, {
        headers, signal: controller.signal,
      }),
      request<ApiPage<OrderConversationResponse>>(`/conversations/orders?page=${conversationPage}&limit=${limit}`, {
        headers, signal: controller.signal,
      }).catch(() => ({ items: [], total: 0, page: conversationPage, limit })),
    ]).then(([shopPage, orderPage]) => {
      if (controller.signal.aborted) return;
      const shopItems = shopPage.items.map((item) => ({ ...item, kind: 'SHOP' as const }));
      const driverItems: Conversation[] = orderPage.items.flatMap((item) => {
        const orderId = item.orderId ?? item.orders[0]?.id;
        if (!orderId) return [];
        return [{
          id: `order:${orderId}`,
          kind: 'DRIVER' as const,
          orderId,
          customer: { id: item.customerId, name: item.customer.name },
          driver: { id: item.driverId, name: item.driver.name },
          shop: item.order?.shop ?? item.orders[0]?.shop ?? undefined,
          order: item.order ? { id: item.order.id, status: item.order.status } : undefined,
          orders: item.orders,
          updatedAt: item.updatedAt,
          lastMessage: item.lastMessage,
          unreadCount: item.unreadCount,
        }];
      });
      const combined = [...shopItems, ...driverItems].sort((a, b) =>
        new Date(b.updatedAt ?? b.lastMessageAt ?? 0).getTime()
        - new Date(a.updatedAt ?? a.lastMessageAt ?? 0).getTime()
      );
      setConversations({
        items: combined,
        total: shopPage.total + orderPage.total,
        page: conversationPage,
        limit: limit * 2,
      });
    }).catch((err: unknown) => {
      if (!controller.signal.aborted) setSectionError(err instanceof Error ? err.message : 'Discussions indisponibles.');
    });

    if (conversationId) {
      const isOrderConversation = conversationId.startsWith('order:');
      const target = isOrderConversation
        ? `/conversations/orders/${conversationId.slice(6)}/messages`
        : `/conversations/${conversationId}/messages`;
      request<ApiPage<Message>>(`${target}?page=${messagePage}&limit=20`, {
        headers, signal: controller.signal,
      }).then((result) => {
        if (!controller.signal.aborted) {
          setMessages(result);
          if (isOrderConversation) {
            const readOrderId = conversationId.slice(6);
            setConversations((current) => current ? {
              ...current,
              items: current.items.map((item) => {
                if (item.kind !== 'DRIVER' || !item.orders?.some((order) => order.id === readOrderId)) return item;
                const orders = item.orders.map((order) => order.id === readOrderId ? { ...order, unreadCount: 0 } : order);
                return { ...item, orders, unreadCount: orders.reduce((total, order) => total + Number(order.unreadCount ?? 0), 0) };
              }),
            } : current);
          }
        }
      }).catch((err: unknown) => {
        if (!controller.signal.aborted) setSectionError(err instanceof Error ? err.message : 'Messages indisponibles.');
      });
    } else {
      setMessages(null);
    }
    return () => controller.abort();
  }, [token, view, conversationPage, conversationId, messagePage, refresh, pollTick, setSectionError]);

  return {
    conversations, setConversations, conversationPage, setConversationPage,
    conversationId, setConversationId, messages, setMessages, messagePage, setMessagePage,
  };
}
