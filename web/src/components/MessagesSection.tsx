import { useEffect, useMemo, useRef, useState } from 'react';
import { request, openPrivateFile } from '../services/api/client';
import type { FormEvent } from 'react';
import type { ApiPage, Conversation, Message } from '../types/marketplace';
import { Pagination } from './shared';
import './MessagesSection.css';
import { sendRealtimeTyping, subscribeRealtimeTyping, subscribeRealtimePresence } from '../hooks/useRealtimeMessages';

type MessagesSectionProps = {
  token: string;
  conversations: ApiPage<Conversation> | null;
  conversationPage: number;
  conversationId: string;
  messages: ApiPage<Message> | null;
  messagePage: number;
  messageBody: string;
  error: string;
  onLogin: () => void;
  onConversationSelect: (id: string) => void;
  onConversationPageChange: (page: number) => void;
  onMessagePageChange: (page: number) => void;
  onMessageBodyChange: (value: string) => void;
  onSendMessage: (event: FormEvent<HTMLFormElement>) => void;
};

type ConversationMeta = Conversation & {
  type?: string;
  updatedAt?: string;
  lastMessage?: string;
  unreadCount?: number;
  order?: { id?: string; reference?: string; status?: string; totalAmount?: number | string; items?: Array<{ name?: string; quantity?: number; totalPrice?: number | string }> };
  shop?: Conversation['shop'] & { userId?: string; phone?: string | null; user?: { phone?: string | null }; logoUrl?: string | null; neighborhood?: string; region?: string; ratingAverage?: number | null; ratingCount?: number; isVerified?: boolean; responseRate?: number };
  driver?: { name?: string; phone?: string; avatarUrl?: string | null };
};

const formatTime = (value?: string) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const today = new Date();
  return date.toDateString() === today.toDateString()
    ? date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
};

const shortReference = (id?: string) => id ? id.slice(-8).toUpperCase() : '';

export default function MessagesSection({
  token, conversations, conversationPage, conversationId, messages, messagePage,
  messageBody, error, onLogin, onConversationSelect,
  onConversationPageChange, onMessagePageChange, onMessageBodyChange, onSendMessage,
}: MessagesSectionProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [selectedShopOrderId, setSelectedShopOrderId] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const voiceChunks = useRef<BlobPart[]>([]);
  const [typingUserId, setTypingUserId] = useState<string | null>(null);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(() => new Set());
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingActive = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadVoiceMessage = async (blob: Blob) => {
    if (!selected || !messages) return;
    const form = new FormData();
    const extension = blob.type.includes('ogg') ? 'ogg' : blob.type.includes('mp4') ? 'm4a' : 'webm';
    form.append('file', blob, 'message-vocal.' + extension);
    setVoiceBusy(true); setUploadError('');
    try {
      const isOrder = selected.id.startsWith('order:');
      const messageEndpoint = isOrder
        ? '/conversations/orders/' + selected.id.slice(6) + '/messages'
        : '/conversations/' + selected.id + '/messages';
      const createdMessage = await request<{ id: string }>(messageEndpoint, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token },
        body: JSON.stringify({ body: '🎙️ Message vocal' }),
      });
      const attachmentEndpoint = isOrder
        ? '/conversations/orders/' + selected.id.slice(6) + '/messages/' + createdMessage.id + '/attachments'
        : '/conversations/' + selected.id + '/messages/' + createdMessage.id + '/attachments';
      await request(attachmentEndpoint, { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: form });
      onMessagePageChange(1);
    } catch (err) { setUploadError(err instanceof Error ? err.message : 'Envoi du vocal impossible.'); }
    finally { setVoiceBusy(false); }
  };
  const toggleVoiceRecording = async () => {
    if (recording && recorderRef.current) { recorderRef.current.stop(); setRecording(false); return; }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setUploadError('L’enregistrement vocal n’est pas pris en charge par ce navigateur.'); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      voiceChunks.current = [];
      recorder.ondataavailable = (event) => { if (event.data.size) voiceChunks.current.push(event.data); };
      recorder.onstop = () => { stream.getTracks().forEach((track) => track.stop()); const blob = new Blob(voiceChunks.current, { type: recorder.mimeType || 'audio/webm' }); if (blob.size > 8 * 1024 * 1024) { setUploadError('Vocal trop volumineux : 8 Mo maximum.'); return; } if (blob.size) void uploadVoiceMessage(blob); };
      recorderRef.current = recorder; recorder.start(); setRecording(true);
      window.setTimeout(() => { if (recorder.state === 'recording') { recorder.stop(); setRecording(false); } }, 120000);
    } catch { setUploadError('Autorise le microphone pour enregistrer un message vocal.'); }
  };
  const items = (conversations?.items ?? []) as ConversationMeta[];
  const selectedOrderId = conversationId.startsWith('order:') ? conversationId.slice(6) : '';
  const selectedBase = items.find((item) =>
    item.id === conversationId
    || (Boolean(selectedOrderId) && item.kind === 'DRIVER' && item.orders?.some((order) => order.id === selectedOrderId))
  ) ?? null;
  useEffect(() => {
    if (selectedBase?.kind === 'SHOP') {
      setSelectedShopOrderId(selectedBase.order?.id ?? selectedBase.orders?.[0]?.id ?? '');
    } else {
      setSelectedShopOrderId('');
    }
  }, [selectedBase?.id, selectedBase?.kind]);
  const activeLinkedOrderId = selectedBase?.kind === 'DRIVER' ? selectedOrderId : selectedShopOrderId;
  const selectedOrder = activeLinkedOrderId
    ? selectedBase?.orders?.find((order) => order.id === activeLinkedOrderId) ?? (selectedBase?.order?.id === activeLinkedOrderId ? selectedBase.order : undefined)
    : selectedBase?.order;
  const selected = selectedBase && ((selectedOrderId && selectedBase.kind === 'DRIVER') || (selectedBase.kind === 'SHOP' && selectedShopOrderId))
    ? {
      ...selectedBase,
      id: conversationId,
      orderId: activeLinkedOrderId,
      order: selectedOrder,
      shop: selectedOrder?.shop
        ? { ...selectedBase.shop, name: selectedOrder.shop.name }
        : selectedBase.shop,
    }
    : selectedBase;
  const filtered = useMemo(() => items.filter((item) => {
    const name = item.shop?.name ?? item.driver?.name ?? item.customer?.name ?? '';
    const matchesSearch = name.toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr'))
      || (item.lastMessage ?? '').toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr'));
    const type = (item.kind ?? item.type ?? '').toUpperCase();
    const matchesFilter = filter === 'ALL'
      || (filter === 'SHOPS' && (!type || type.includes('SHOP') || type.includes('MERCHANT')))
      || (filter === 'DRIVERS' && (type.includes('DRIVER') || Boolean(item.driver)))
      || (filter === 'SUPPORT' && type.includes('SUPPORT'));
    return matchesSearch && matchesFilter;
  }), [items, search, filter]);

  useEffect(() => {
    if (!conversationId && items.length) onConversationSelect(items[0].id);
  }, [conversationId, items, onConversationSelect]);

  const realtimeKind = selected?.id.startsWith('order:') ? 'ORDER' : 'SHOP';
  const realtimeReferenceId = selected?.id.startsWith('order:') ? selected.id.slice(6) : (selected?.id ?? '');

  useEffect(() => subscribeRealtimePresence((payload) => {
    setOnlineUserIds((current) => {
      const next = new Set(current);
      if (payload.status === 'ONLINE') next.add(payload.userId);
      else next.delete(payload.userId);
      return next;
    });
  }), []);

  useEffect(() => subscribeRealtimeTyping((payload) => {
    if (payload.kind !== realtimeKind || payload.referenceId !== realtimeReferenceId) return;
    setTypingUserId(payload.typing ? payload.userId : null);
  }), [realtimeKind, realtimeReferenceId]);

  useEffect(() => {
    if (typingTimer.current) clearTimeout(typingTimer.current);
    if (!selected || !messageBody.trim()) {
      if (typingActive.current && realtimeReferenceId) sendRealtimeTyping(realtimeKind, realtimeReferenceId, false);
      typingActive.current = false;
      return;
    }
    if (!typingActive.current) {
      sendRealtimeTyping(realtimeKind, realtimeReferenceId, true);
      typingActive.current = true;
    }
    typingTimer.current = setTimeout(() => {
      sendRealtimeTyping(realtimeKind, realtimeReferenceId, false);
      typingActive.current = false;
    }, 1200);
    return () => { if (typingTimer.current) clearTimeout(typingTimer.current); };
  }, [messageBody, selected?.id, realtimeKind, realtimeReferenceId]);

  useEffect(() => () => {
    if (typingTimer.current) clearTimeout(typingTimer.current);
    if (typingActive.current && realtimeReferenceId) sendRealtimeTyping(realtimeKind, realtimeReferenceId, false);
    typingActive.current = false;
  }, [realtimeKind, realtimeReferenceId]);

  if (!token) {
    return <main className="messages-page"><div className="messages-login"><span className="messages-eyebrow">Espace client</span><h1>Messages &amp; Support</h1><p>Connectez-vous pour retrouver vos discussions avec les boutiques, les livreurs et le support SuguBa.</p><button type="button" onClick={onLogin}>Se connecter</button></div></main>;
  }

  return (
    <main className="messages-page">
      <div className="messages-breadcrumb"><span>Accueil</span><span>›</span><strong>Messages &amp; Support</strong></div>
      {error && <p className="messages-error" role="alert">{error}</p>}
      <div className="messages-layout">
        <aside className="messages-sidebar" aria-label="Liste des conversations">
          <header className="messages-sidebar-heading"><h1>Messages</h1><button type="button" className="messages-new" disabled title="Ouvrez une boutique puis choisissez « Contacter la boutique » pour démarrer une discussion">↗ Nouvelle discussion</button></header>
          <label className="messages-search"><span aria-hidden="true">⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Rechercher une conversation…" /></label>
          <div className="messages-filters" role="tablist" aria-label="Filtrer les conversations">
            {[['ALL', 'Tout'], ['SHOPS', 'Boutiques'], ['DRIVERS', 'Livreurs'], ['SUPPORT', 'Support']].map(([key, label]) => <button type="button" role="tab" aria-selected={filter === key} className={filter === key ? 'active' : ''} key={key} onClick={() => setFilter(key)}>{label}{key === 'ALL' && conversations ? ` (${conversations.total})` : ''}</button>)}
          </div>
          <div className="messages-conversation-list">
            {!conversations && <div className="messages-list-placeholder">Chargement des discussions…</div>}
            {conversations && filtered.length === 0 && <div className="messages-list-placeholder">Aucune conversation trouvée.</div>}
            {filtered.map((item) => {
              const name = item.kind === 'DRIVER' ? (item.driver?.name ?? 'Livreur') : (item.shop?.name ?? item.customer?.name ?? 'Discussion SuguBa');
              const unread = Number(item.unreadCount ?? 0);
              return <button type="button" key={item.id} className={'messages-conversation' + (item.id === conversationId || item.id === selectedBase?.id ? ' selected' : '')} onClick={() => onConversationSelect(item.id)}>
                <span className="messages-avatar">{(item.kind === 'DRIVER' ? item.driver?.photoUrl : item.shop?.logoUrl) ? <img src={(item.kind === 'DRIVER' ? item.driver?.photoUrl : item.shop?.logoUrl) ?? undefined} alt="" /> : name.slice(0, 1).toLocaleUpperCase('fr')}</span>
                <span className="messages-conversation-copy"><span className="messages-conversation-top"><strong>{name}{item.shop?.isVerified && <span className="messages-verified" aria-label="Vérifiée">✓</span>}</strong><time>{formatTime(item.updatedAt)}</time></span><span className="messages-last-message">{item.lastMessage || (item.kind === 'DRIVER' ? 'Discussion liée à la livraison' : 'Ouvrir la conversation')}{item.kind === 'DRIVER' && item.orders?.length ? ` · ${item.orders.length} commande(s)` : ''}</span></span>
                {unread > 0 && <span className="messages-unread">{unread}</span>}
              </button>;
            })}
          </div>
          {conversations && conversations.total > conversations.limit && <Pagination page={conversationPage} total={conversations.total} pageSize={conversations.limit} onChange={onConversationPageChange} />}
        </aside>

        <section className="messages-chat" aria-label="Conversation sélectionnée">
          {!selected ? <div className="messages-chat-empty"><span>◌</span><h2>Vos discussions</h2><p>Sélectionnez une conversation pour afficher les messages.</p></div> : <>
            <header className="messages-chat-header">
              <span className="messages-avatar large">{(selected.kind === 'DRIVER' ? selected.driver?.photoUrl : selected.shop?.logoUrl) ? <img src={(selected.kind === 'DRIVER' ? selected.driver?.photoUrl : selected.shop?.logoUrl) ?? undefined} alt="" /> : ((selected.kind === 'DRIVER' ? selected.driver?.name : selected.shop?.name)?.slice(0, 1).toLocaleUpperCase('fr') ?? 'S')}</span>
              <div className="messages-chat-identity"><strong>{selected.kind === 'DRIVER' ? (selected.driver?.name ?? 'Livreur') : (selected.shop?.name ?? 'Support SuguBa')}{selected.shop?.isVerified && <span className="messages-verified">✓</span>}</strong><span className="messages-online"><i /> {(onlineUserIds.has(selected.shop?.userId ?? '') || onlineUserIds.has(selected.customer?.id ?? '') || onlineUserIds.has(selected.driver?.id ?? '')) ? 'Interlocuteur en ligne' : 'Discussion SuguBa'}</span><small>{typingUserId ? 'Votre interlocuteur écrit…' : (selected.order?.id ? `À propos de la commande #SB-${shortReference(selected.order.id)}${selected.order.totalAmount != null ? ` (${Number(selected.order.totalAmount).toLocaleString('fr-FR')} FCFA)` : ''}` : 'Échange avec votre interlocuteur')}</small></div>
              {selected.order?.id && <button type="button" className="messages-order-button" onClick={() => window.dispatchEvent(new CustomEvent('suguba:open-order', { detail: { orderId: selected.order?.id } }))}>Voir la commande ▣</button>}
              {(selected.kind === 'DRIVER' ? selected.driver?.phone : (selected.shop?.phone ?? selected.shop?.user?.phone)) && <a className="messages-call-button" href={'tel:' + (selected.kind === 'DRIVER' ? selected.driver?.phone : (selected.shop?.phone ?? selected.shop?.user?.phone))} aria-label="Appeler l’interlocuteur" title="Appeler l’interlocuteur"><span aria-hidden="true">☎</span><span>Appeler</span></a>}
            </header>
            <div className="messages-history">
              {!messages && <p className="messages-history-placeholder">Chargement des messages…</p>}
              {messages?.items.map((message) => {
                const customerId = (selected.customer as { id?: string }).id;
                const mine = Boolean(customerId && message.senderId === customerId);
                return <article key={message.id} className={'messages-bubble-row' + (mine ? ' mine' : '')}>
                  {!mine && <span className="messages-avatar mini">{(message.sender?.name ?? 'S').slice(0, 1).toLocaleUpperCase('fr')}</span>}
                  <div className="messages-bubble"><p>{message.body}</p>{message.orderId && <small className="messages-order-context">Commande #{shortReference(message.orderId)}</small>}{message.attachments?.map((attachment) => <button type="button" className="messages-attachment-link" key={attachment.id} onClick={() => void openPrivateFile(`/conversations/attachments/${attachment.id}/file`, token)}><span>▧</span> {attachment.originalName}</button>)}<time>{formatTime(message.createdAt)}</time></div>
                </article>;
              })}
              {messages && messages.items.length === 0 && <p className="messages-history-placeholder">Aucun message. Commencez la discussion.</p>}
            </div>
            {messages && messages.total > messages.limit && <div className="messages-pagination"><Pagination page={messagePage} total={messages.total} pageSize={messages.limit} onChange={onMessagePageChange} /></div>}
            <form className="messages-composer" onSubmit={onSendMessage}>
              <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={async (event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (!file || !selected || !messages) return;
                if (file.size > 8 * 1024 * 1024) { setUploadError('Image trop volumineuse : 8 Mo maximum.'); return; }
                const customerId = (selected.customer as { id?: string } | undefined)?.id;
                const ownMessages = messages.items.filter((item) => item.senderId === customerId);
                const lastOwnMessage = ownMessages[ownMessages.length - 1];
                if (!lastOwnMessage) { setUploadError('Envoyez d’abord un message avant de joindre une image.'); return; }
                const form = new FormData();
                form.append('file', file);
                setUploading(true); setUploadError('');
                try {
                  const isOrder = selected.id.startsWith('order:');
                  const endpoint = isOrder
                    ? `/conversations/orders/${selected.id.slice(6)}/messages/${lastOwnMessage.id}/attachments`
                    : `/conversations/${selected.id}/messages/${lastOwnMessage.id}/attachments`;
                  await request(endpoint, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
                  onMessagePageChange(1);
                } catch (err) { setUploadError(err instanceof Error ? err.message : 'Envoi de l’image impossible.'); }
                finally { setUploading(false); }
              }} />
              <button type="button" className="messages-attach" disabled={uploading || !messages?.items.length} title="Joindre une image (JPG, PNG ou WebP, 8 Mo max.)" onClick={() => fileInput.current?.click()}>{uploading ? '…' : '⌁'}</button>
              <div className="messages-emoji-wrap">
                <button type="button" className="messages-tool-button" title="Insérer un emoji" aria-label="Insérer un emoji" onClick={() => setEmojiOpen((value) => !value)}>😊</button>
                {emojiOpen && <div className="messages-emoji-picker" role="group" aria-label="Choisir un emoji">{'😀 😃 😄 😁 😍 🥰 😂 😊 😉 😎 😢 😮 👍 👎 👋 🙏 ❤️ 💚 🎉 🔥'.split(' ').map((emoji) => <button type="button" key={emoji} onClick={() => { onMessageBodyChange(messageBody + emoji); setEmojiOpen(false); }}>{emoji}</button>)}</div>}
              </div>
              <textarea aria-label="Votre message" value={messageBody} onChange={(event) => onMessageBodyChange(event.target.value)} maxLength={2000} placeholder={`Écrivez votre message à ${selected.shop?.name ?? selected.driver?.name ?? 'SuguBa'}…`} required rows={1} />
              <div className="messages-composer-actions">
                <button type="button" className={'messages-tool-button messages-voice-button' + (recording ? ' recording' : '')} disabled={voiceBusy} title={recording ? 'Arrêter et envoyer le vocal' : 'Enregistrer un message vocal'} aria-label={recording ? 'Arrêter le vocal' : 'Enregistrer un vocal'} onClick={() => void toggleVoiceRecording()}>{voiceBusy ? '…' : recording ? '■' : '🎙️'}</button>
                <button type="submit" className="messages-send" disabled={!messageBody.trim()} title="Envoyer le message" aria-label="Envoyer le message">➤</button>
              </div>
            </form>
            {uploadError && <p className="messages-upload-error" role="alert">{uploadError}</p>}
          </>}
        </section>

        <aside className="messages-context" aria-label="Informations sur la boutique et la commande">
          <section className="messages-context-card">
            <h2>Infos Boutique &amp; Commande</h2>
            {selected ? <div className="messages-shop-info"><span className="messages-avatar large">{(selected.kind === 'DRIVER' ? selected.driver?.photoUrl : selected.shop?.logoUrl) ? <img src={(selected.kind === 'DRIVER' ? selected.driver?.photoUrl : selected.shop?.logoUrl) ?? undefined} alt="" /> : ((selected.kind === 'DRIVER' ? selected.driver?.name : selected.shop?.name)?.slice(0, 1).toLocaleUpperCase('fr') ?? 'S')}</span><div><strong>{selected.kind === 'DRIVER' ? (selected.driver?.name ?? 'Livreur') : (selected.shop?.name ?? 'Support Client SuguBa')}</strong><p>{selected.kind === 'DRIVER' ? 'Livreur SuguBa' : ([selected.shop?.neighborhood, selected.shop?.region].filter(Boolean).join(', ') || 'SuguBa · Mali')}</p><p className="messages-shop-rating">{selected.kind === 'DRIVER' ? 'Livreur affecté à la commande' : (selected.shop?.isVerified ? '✓ Vendeur vérifié' : 'Interlocuteur SuguBa')}{selected.shop?.ratingAverage != null ? ` · ★ ${Number(selected.shop.ratingAverage).toFixed(1)} (${selected.shop.ratingCount ?? 0} avis)` : ''}</p></div></div> : <p className="messages-context-empty">Les informations apparaîtront ici après sélection d’une discussion.</p>}
            {selected?.shop && <div className="messages-context-link">Boutique : {selected.shop.name}</div>}
          </section>
          <section className="messages-context-card messages-order-linked">
            <h2>Commande liée</h2>
            {(() => {
              const linkedOrders = selected?.orders?.length
                ? selected.orders
                : selected?.order ? [selected.order] : [];
              const activeOrder = linkedOrders.find((order) => order.id === selected?.orderId)
                ?? linkedOrders.find((order) => order.id === selectedOrderId)
                ?? linkedOrders[0];
              return linkedOrders.length ? <>
                <div className="messages-order-switch-list" aria-label="Choisir la commande de cette conversation">
                  {linkedOrders.map((order) => {
                    const unread = Number(order.unreadCount ?? 0);
                    const active = order.id === activeOrder?.id;
                    return <button
                      type="button"
                      key={order.id}
                      className={'messages-order-switch' + (active ? ' active' : '')}
                      aria-pressed={active}
                      onClick={() => {
                        if (selected?.kind === 'DRIVER') {
                          onConversationSelect('order:' + order.id);
                        } else if (selected?.kind === 'SHOP') {
                          setSelectedShopOrderId(order.id);
                        }
                      }}
                    >
                      <span className="messages-order-switch-copy">
                        <strong>#{shortReference(order.id)}</strong>
                        <small>{order.status}</small>
                      </span>
                      {unread > 0 && <span className="messages-order-unread" aria-label={unread + ' message(s) non lu(s)'}>{unread}</span>}
                      <span className="messages-order-switch-arrow" aria-hidden="true">{active ? '✓' : '›'}</span>
                    </button>;
                  })}
                </div>
                {activeOrder && <div className="messages-order-detail">
                  {activeOrder.shop?.name && <p className="messages-context-empty">Boutique : {activeOrder.shop.name}</p>}
                  {activeOrder.items?.length ? <div className="messages-order-items">{activeOrder.items.map((item, index) => <div className="messages-order-item" key={index}>
                    <span>{item.name ?? 'Article'} <small>× {item.quantity ?? 1}</small></span>
                    {item.totalPrice != null && <strong>{Number(item.totalPrice).toLocaleString('fr-FR')} FCFA</strong>}
                  </div>)}</div> : null}
                  {activeOrder.totalAmount != null && <div className="messages-order-total"><span>Total commande</span><strong>{Number(activeOrder.totalAmount).toLocaleString('fr-FR')} FCFA</strong></div>}
                </div>}
              </> : <p className="messages-context-empty">Aucune commande trouvée pour cette boutique et ce client.</p>;
            })()}
          </section>
          <section className="messages-context-card">
            <h2>Médias partagés</h2>{messages?.items.flatMap((message) => message.attachments ?? []).length ? <div className="messages-shared-media">{messages?.items.flatMap((message) => message.attachments ?? []).map((attachment) => <button type="button" key={attachment.id} onClick={() => void openPrivateFile(`/conversations/attachments/${attachment.id}/file`, token)}>▧ <span>{attachment.originalName}</span></button>)}</div> : <p className="messages-context-empty">Aucun média partagé dans cette page de discussion.</p>}
          </section>
          <button type="button" className="messages-support-card" disabled title="Le parcours de signalement sera raccordé au module Support"><span>☏</span><span><strong>Signaler un problème</strong><small>Contacter le support SuguBa</small></span><b>›</b></button>
        </aside>
      </div>
    </main>
  );
}
