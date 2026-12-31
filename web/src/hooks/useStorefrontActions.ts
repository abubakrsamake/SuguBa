import { useCallback } from 'react';
import { request } from '../services/api/client';
import type { Conversation, Message, Product, View } from '../types/marketplace';

type UseStorefrontActionsOptions = {
  token: string;
  requireSession: () => Promise<boolean>;
  followedShops: Set<string>;
  setFollowedShops: (updater: (current: Set<string>) => Set<string>) => void;
  setNotice: (message: string) => void;
  setError: (message: string) => void;
  setRefresh: (updater: (value: number) => number) => void;
  setConversationId: (id: string) => void;
  setMessagePage: (page: number) => void;
  setMessages: (messages: null) => void;
  setView: (view: View) => void;
  messageBody: string;
  conversationId: string;
  setMessageBody: (body: string) => void;
};

export function useStorefrontActions(options: UseStorefrontActionsOptions) {
  const {
    token, requireSession, followedShops, setFollowedShops, setNotice, setError,
    setRefresh, setConversationId, setMessagePage, setMessages, setView,
    messageBody, conversationId, setMessageBody,
  } = options;

  const favorite = useCallback(async (productId: string, remove = false) => {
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
  }, [requireSession, token, setNotice, setError, setRefresh]);

  const followShop = useCallback(async (shopId: string) => {
    if (!await requireSession()) return;
    const following = followedShops.has(shopId);
    setError('');
    try {
      await request(`/catalog/shops/${shopId}/follow`, {
        method: following ? 'DELETE' : 'PUT',
        headers: { Authorization: `Bearer ${token}` },
      });
      setFollowedShops((current) => {
        const next = new Set(current);
        if (following) next.delete(shopId);
        else next.add(shopId);
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Suivi de la boutique impossible.');
    }
  }, [requireSession, followedShops, token, setFollowedShops, setError]);

  const contactShop = useCallback(async (shopId: string, product?: Pick<Product, 'id' | 'name'>) => {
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
      setMessageBody(product ? `Bonjour, je souhaite avoir des informations sur ce produit : ${product.name} (référence ${product.id}).` : '');
      setView('messages');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Discussion indisponible.');
    }
  }, [requireSession, token, setConversationId, setMessagePage, setMessages, setMessageBody, setView, setError]);

  const sendMessage = useCallback(async () => {
    if (!messageBody.trim() || !await requireSession()) return;
    try {
      const isOrderConversation = conversationId.startsWith('order:');
      const endpoint = isOrderConversation
        ? `/conversations/orders/${conversationId.slice(6)}/messages`
        : `/conversations/${conversationId}/messages`;
      await request<Message>(endpoint, {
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
  }, [messageBody, requireSession, conversationId, token, setMessageBody, setMessagePage, setRefresh, setError]);

  return { favorite, followShop, contactShop, sendMessage };
}
