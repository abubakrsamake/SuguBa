import { useCallback, useState } from 'react';
import { useFavoritesData } from './useFavoritesData';
import { useMessagesData } from './useMessagesData';
import type { View } from '../types/marketplace';

type UseCustomerCommunicationDataOptions = {
  token: string;
  view: View;
};

export function useCustomerCommunicationData({ token, view }: UseCustomerCommunicationDataOptions) {
  const [messageBody, setMessageBody] = useState('');
  const [sectionError, setSectionError] = useState('');
  const [refresh, setRefresh] = useState(0);

  const {
    favorites, setFavorites, favoritesPage, setFavoritesPage,
  } = useFavoritesData(token, view, refresh, setSectionError);

  const {
    conversations, setConversations, conversationPage, setConversationPage,
    conversationId, setConversationId, messages, setMessages, messagePage, setMessagePage,
  } = useMessagesData(token, view, refresh, setSectionError);

  const clearRelatedSessionData = useCallback(() => {
    setFavorites(null);
    setConversations(null);
    setMessages(null);
    setConversationId('');
  }, [setFavorites, setConversations, setMessages, setConversationId]);

  return {
    messageBody, setMessageBody,
    sectionError,
    refresh, setRefresh,
    favorites, favoritesPage, setFavoritesPage,
    conversations, conversationPage, setConversationPage,
    conversationId, setConversationId,
    messages, setMessages, messagePage, setMessagePage,
    clearRelatedSessionData,
  };
}
