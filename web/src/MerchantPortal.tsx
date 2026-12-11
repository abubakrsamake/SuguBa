import { FormEvent, useCallback, useEffect, useState } from 'react';

const API_BASE =
  (import.meta as ImportMeta & { env?: Record<string, string> }).env
    ?.VITE_API_BASE_URL ?? 'http://localhost:3000/api/v1';

type MerchantDocument = {
  id: string;
  type: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  originalName: string;
  createdAt: string;
  reviewedAt: string | null;
  reviewNote: string | null;
};
type MerchantNotification = { id: string; type: string; title: string; message: string; link: string | null; readAt: string | null; createdAt: string; };
type DossierSession = {
  access_token: string;
  shopId: string;
  shopName: string;
  accountStatus: string;
  isVerified: boolean;
  isPublished: boolean;
  externalNotificationsConsent: boolean;
  externalNotificationsConsentAt: string | null;
};

const documentTypes = [
  { value: 'BUSINESS_REGISTRATION', label: 'Registre de commerce / justificatif d’activité', required: true },
  { value: 'OWNER_IDENTITY', label: 'Pièce d’identité du responsable', required: true },
  { value: 'PROOF_OF_ADDRESS', label: 'Justificatif d’adresse', required: true },
  { value: 'TAX_CERTIFICATE', label: 'Document fiscal', required: false },
  { value: 'OTHER', label: 'Autre justificatif', required: false },
];

const statusLabels: Record<string, string> = {
  PENDING: 'En attente de vérification',
  APPROVED: 'Validé',
  REJECTED: 'À remplacer',
};

async function api<T>(path: string, token: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, ...options.headers },
  });
  const data = await response.json();
  if (!response.ok) {
    const message = Array.isArray(data.message) ? data.message.join(', ') : data.message;
    throw new Error(message || 'Une erreur est survenue.');
  }
  return data as T;
}

export default function MerchantPortal({ onBack }: { onBack: () => void }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [session, setSession] = useState<DossierSession | null>(null);
  const [documents, setDocuments] = useState<MerchantDocument[]>([]);
  const [notifications, setNotifications] = useState<MerchantNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadDocuments = useCallback(async (current: DossierSession) => {
    const result = await api<MerchantDocument[]>(`/shops/${current.shopId}/documents`, current.access_token);
    setDocuments(result);
  }, []);

  const loadNotifications = useCallback(async (current: DossierSession) => {
    const result = await api<{ items: MerchantNotification[]; unreadCount: number }>('/notifications', current.access_token);
    setNotifications(result.items);
    setUnreadCount(result.unreadCount);
  }, []);

  useEffect(() => {
    if (!session) return;
    void Promise.all([loadDocuments(session), loadNotifications(session)]).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : 'Impossible de charger le dossier.');
    });
  }, [session, loadDocuments, loadNotifications]);

  const login = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true); setError(''); setNotice('');
    try {
      const value = identifier.trim();
      const response = await fetch(`${API_BASE}/auth/merchant/dossier-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(/^[+0-9()\s-]+$/.test(value) ? { phone: value } : { username: value }),
          password,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Connexion impossible.');
      setSession(data as DossierSession);
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connexion impossible.');
    } finally { setLoading(false); }
  };

  const upload = async (type: string) => {
    if (!session || !files[type]) return;
    setLoading(true); setError(''); setNotice('');
    try {
      const body = new FormData();
      body.append('file', files[type] as File);
      body.append('type', type);
      await api(`/shops/${session.shopId}/documents`, session.access_token, { method: 'POST', body });
      setFiles(current => ({ ...current, [type]: null }));
      await loadDocuments(session);
      setNotice('Document transmis. La nouvelle version sera examinée par SuguBa.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Échec du dépôt.');
    } finally { setLoading(false); }
  };

  const updateNotificationConsent = async (enabled: boolean) => {
    if (!session) return;
    setLoading(true); setError(''); setNotice('');
    try {
      await api(`/shops/${session.shopId}/notification-preferences`, session.access_token, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ externalNotificationsConsent: enabled }),
      });
      const result = await api<{ externalNotificationsConsent: boolean; externalNotificationsConsentAt: string | null }>(
        `/shops/${session.shopId}/notification-preferences`, session.access_token,
      );
      setSession(current => current ? { ...current, ...result } : current);
      setNotice(enabled ? 'Notifications WhatsApp / e-mail autorisées.' : 'Notifications externes désactivées. Les notifications dans le portail restent actives.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de modifier vos préférences.');
    } finally { setLoading(false); }
  };

  const markNotificationRead = async (id: string) => {
    if (!session) return;
    try {
      await api('/notifications/' + id + '/read', session.access_token, { method: 'PATCH' });
      setNotifications(current => current.map(item => item.id === id ? { ...item, readAt: new Date().toISOString() } : item));
      setUnreadCount(count => Math.max(0, count - 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de mettre à jour la notification.');
    }
  };

  const latestByType = new Map<string, MerchantDocument>();
  [...documents].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .forEach(document => { if (!latestByType.has(document.type)) latestByType.set(document.type, document); });

  return (
    <main className="section-block merchant-portal">
      <div className="section-head">
        <div><p className="eyebrow">Espace marchand</p><h3>Suivi de mon dossier</h3></div>
        <button type="button" className="secondary" onClick={onBack}>Retour</button>
      </div>
      {!session ? (
        <form className="login-form" onSubmit={login}>
          <p className="muted">Connectez-vous avec le téléphone ou le nom d’utilisateur utilisé lors de votre inscription marchand.</p>
          <label className="field">Téléphone ou nom d’utilisateur
            <input value={identifier} onChange={event => setIdentifier(event.target.value)} autoComplete="username" required />
          </label>
          <label className="field">Mot de passe
            <input type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" required />
          </label>
          <button type="submit" disabled={loading}>{loading ? 'Connexion…' : 'Consulter mon dossier'}</button>
        </form>
      ) : (
        <>
          <div className="dossier-summary">
            <h4>{session.shopName}</h4>
            <p>Compte : <strong>{session.accountStatus === 'ACTIVE' ? 'Actif' : 'En attente de validation'}</strong></p>
            <p>Vérification : <strong>{session.isVerified ? 'Boutique vérifiée' : 'Dossier en cours d’examen'}</strong></p>
            <p>Publication : <strong>{session.isPublished ? 'Boutique publiée' : 'Boutique non publiée'}</strong></p>
            {session.isVerified && <p className="muted">Votre dossier est vérifié. La publication de votre boutique est une étape distincte.</p>}
            <button type="button" className="text-button" onClick={() => { setSession(null); setDocuments([]); }}>Se déconnecter du dossier</button>
          </div>
          <section className="merchant-notifications merchant-notification-preferences">
            <div>
              <h4>Notifications WhatsApp et e-mail</h4>
              <p className="muted">Les notifications dans votre espace marchand restent toujours disponibles.</p>
            </div>
            <label className="field consent-field">
              <input type="checkbox" checked={session.externalNotificationsConsent} disabled={loading} onChange={event => void updateNotificationConsent(event.target.checked)} />
              Autoriser l’envoi des alertes importantes par WhatsApp et/ou e-mail.
            </label>
            <p className="muted">Dernier consentement accordé : {session.externalNotificationsConsentAt ? new Date(session.externalNotificationsConsentAt).toLocaleString('fr-FR') : 'Aucun consentement enregistré'}.</p>
          </section>
          <section className="merchant-notifications">
            <div className="section-head">
              <h4>Notifications {unreadCount > 0 && <span className="notification-count">{unreadCount} non lue(s)</span>}</h4>
              <button type="button" className="text-button" onClick={() => void loadNotifications(session)}>Actualiser</button>
            </div>
            {notifications.length === 0 ? <p className="muted">Aucune notification pour le moment.</p> : notifications.map(item => (
              <article className={'merchant-notification ' + (item.readAt ? 'read' : 'unread')} key={item.id}>
                <div><strong>{item.title}</strong><p>{item.message}</p><small>{new Date(item.createdAt).toLocaleString('fr-FR')}</small></div>
                {!item.readAt && <button type="button" className="text-button" onClick={() => void markNotificationRead(item.id)}>Marquer comme lue</button>}
              </article>
            ))}
          </section>
          <h4>Mes justificatifs</h4>
          <p className="muted">Formats acceptés : PDF, JPG et PNG. Taille maximale : 10 Mo. Une nouvelle transmission crée une nouvelle version qui sera examinée à son tour.</p>
          <div className="dossier-documents">
            {documentTypes.map(type => {
              const document = latestByType.get(type.value);
              const canReplace = !document || document.status === 'REJECTED';
              return (
                <article className="dossier-document" key={type.value}>
                  <div>
                    <strong>{type.label} {type.required && <span className="required-label">Obligatoire</span>}</strong>
                    {document ? <>
                      <p className="muted">{document.originalName} · {new Date(document.createdAt).toLocaleDateString('fr-FR')}</p>
                      <span className={`document-status ${document.status.toLowerCase()}`}>{statusLabels[document.status] ?? document.status}</span>
                      {document.reviewNote && <p className="review-note">Motif / commentaire : {document.reviewNote}</p>}
                    </> : <p className="muted">Aucun document transmis.</p>}
                  </div>
                  {canReplace && <div className="document-upload">
                    <input type="file" accept="application/pdf,image/jpeg,image/png" onChange={event => setFiles(current => ({ ...current, [type.value]: event.target.files?.[0] ?? null }))} />
                    <button type="button" disabled={loading || !files[type.value]} onClick={() => void upload(type.value)}>
                      {document?.status === 'REJECTED' ? 'Remplacer le document' : 'Transmettre'}
                    </button>
                  </div>}
                </article>
              );
            })}
          </div>
          <button type="button" className="secondary" disabled={loading} onClick={() => void loadDocuments(session)}>Actualiser le dossier</button>
        </>
      )}
      {error && <p className="feedback error" role="alert">{error}</p>}
      {notice && <p className="feedback success" role="status">{notice}</p>}
    </main>
  );
}
