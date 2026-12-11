import { FormEvent, useState } from 'react';

const API_BASE =
  (import.meta as ImportMeta & { env?: Record<string, string> }).env
    ?.VITE_API_BASE_URL ?? 'http://localhost:3000/api/v1';

type Props = { onBack: () => void; onSuccess: (message: string) => void };

export default function MerchantRegistration({ onBack, onSuccess }: Props) {
  const [values, setValues] = useState({
    name: '', username: '', phone: '', password: '',
    shopName: '', description: '', sellerType: 'RETAIL_SHOP',
    region: 'Bamako', commune: '', neighborhood: '', addressLandmark: '',
    shopPhone: '', whatsappPhone: '', email: '',
    merchantCode: '', merchantCodeProvider: '',
  });
  const [externalNotificationsConsent, setExternalNotificationsConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [onboarding, setOnboarding] = useState<{ token: string; shopId: string } | null>(null);
  const [documents, setDocuments] = useState<Record<string, File | null>>({ BUSINESS_REGISTRATION: null, TAX_CERTIFICATE: null, OWNER_IDENTITY: null, PROOF_OF_ADDRESS: null });
  const [uploaded, setUploaded] = useState<string[]>([]);
  const update = (key: keyof typeof values, value: string) =>
    setValues((current) => ({ ...current, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE}/auth/register/merchant`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, externalNotificationsConsent }),
      });
      const data = await response.json();
      if (!response.ok) {
        const message = Array.isArray(data.message) ? data.message.join(', ') : data.message;
        throw new Error(message || 'Impossible d’envoyer votre demande.');
      }
      if (!data.onboardingToken || !data.shop?.id) throw new Error('Demande créée, mais la session de dépôt des justificatifs est indisponible. Contactez le support.');
      setOnboarding({ token: data.onboardingToken, shopId: data.shop.id });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="section-block">
      <div className="section-head">
        <div><p className="eyebrow">Espace professionnel</p><h3>Devenir marchand sur SuguBa</h3></div>
      </div>
      <p className="muted">Créez votre compte et soumettez les informations de votre boutique. Votre compte et votre boutique resteront en attente jusqu’à leur vérification par SuguBa.</p>
      {!onboarding && <form className="merchant-registration-form" onSubmit={(event) => void submit(event)}>
        <h4>1. Informations du responsable</h4>
        <div className="registration-grid">
          <label className="field">Nom complet<input value={values.name} onChange={e => update('name', e.target.value)} minLength={2} maxLength={100} required /></label>
          <label className="field">Nom d’utilisateur<input value={values.username} onChange={e => update('username', e.target.value)} minLength={3} maxLength={50} pattern="[A-Za-z][A-Za-z0-9._-]*" required /></label>
          <label className="field">Téléphone personnel<input type="tel" value={values.phone} onChange={e => update('phone', e.target.value)} minLength={6} maxLength={20} required /></label>
          <label className="field">Mot de passe<input type="password" value={values.password} onChange={e => update('password', e.target.value)} minLength={8} maxLength={128} autoComplete="new-password" required /></label>
        </div>
        <h4>2. Informations de la boutique</h4>
        <div className="registration-grid">
          <label className="field">Nom de la boutique<input value={values.shopName} onChange={e => update('shopName', e.target.value)} minLength={2} maxLength={100} required /></label>
          <label className="field">Type de vendeur<select value={values.sellerType} onChange={e => update('sellerType', e.target.value)}>
            <option value="INDIVIDUAL">Vendeur individuel</option><option value="RETAIL_SHOP">Boutique / commerce</option><option value="WHOLESALER">Grossiste</option><option value="MANUFACTURER">Fabricant</option>
          </select></label>
          <label className="field">Région<input value={values.region} onChange={e => update('region', e.target.value)} required /></label>
          <label className="field">Commune<input value={values.commune} onChange={e => update('commune', e.target.value)} /></label>
          <label className="field">Quartier<input value={values.neighborhood} onChange={e => update('neighborhood', e.target.value)} required /></label>
          <label className="field">Repère / adresse<input value={values.addressLandmark} onChange={e => update('addressLandmark', e.target.value)} /></label>
          <label className="field">Téléphone de la boutique<input type="tel" value={values.shopPhone} onChange={e => update('shopPhone', e.target.value)} minLength={8} required /></label>
          <label className="field">WhatsApp (facultatif)<input type="tel" value={values.whatsappPhone} onChange={e => update('whatsappPhone', e.target.value)} /></label>
          <label className="field">E-mail (facultatif)<input type="email" value={values.email} onChange={e => update('email', e.target.value)} /></label>
          <label className="field">Description (facultatif)<textarea value={values.description} onChange={e => update('description', e.target.value)} maxLength={500} /></label>
        </div>
        <label className="field consent-field"><input type="checkbox" checked={externalNotificationsConsent} onChange={event => setExternalNotificationsConsent(event.target.checked)} />\n          J’accepte de recevoir les notifications importantes concernant mon dossier par WhatsApp et/ou e-mail. Ce choix est facultatif et peut être retiré ultérieurement.\n        </label>\n        <h4>3. Code marchand (facultatif)</h4>
        <div className="registration-grid">
          <label className="field">Code marchand<input value={values.merchantCode} onChange={e => update('merchantCode', e.target.value)} maxLength={100} /></label>
          <label className="field">Fournisseur / opérateur<input value={values.merchantCodeProvider} onChange={e => update('merchantCodeProvider', e.target.value)} maxLength={50} placeholder="Orange Money, Wave, Moov…" /></label>
        </div>
        {error && <p className="feedback error" role="alert">{error}</p>}
        <div className="cta-row">
          <button type="submit" disabled={loading}>{loading ? 'Envoi en cours…' : 'Envoyer ma demande'}</button>
          <button type="button" className="secondary" onClick={onBack}>Retour à la connexion</button>
        </div>
        <p className="muted">Votre compte sera activé après validation administrative.</p>
      </form>}
      {onboarding && <section className="merchant-registration-form">
        <h4>4. Pièces justificatives</h4>
        <p className="muted">Formats acceptés : PDF, JPG ou PNG. Taille maximale : 10 Mo par fichier. Vous pouvez transmettre les pièces disponibles maintenant ; les autres pourront être ajoutées plus tard depuis ce parcours.</p>
        {([
          ['BUSINESS_REGISTRATION', 'Registre de commerce / justificatif d’activité'],
          ['TAX_CERTIFICATE', 'Document fiscal (si disponible)'],
          ['OWNER_IDENTITY', 'Pièce d’identité du responsable'],
          ['PROOF_OF_ADDRESS', 'Justificatif d’adresse'],
        ] as const).map(([type, label]) => <label className="field" key={type}>{label}
          <input type="file" accept="application/pdf,image/jpeg,image/png" onChange={event => setDocuments(current => ({ ...current, [type]: event.target.files?.[0] ?? null }))} />
          {documents[type] && <small>{documents[type]?.name}</small>}
          <button type="button" disabled={!documents[type] || loading || uploaded.includes(type)} onClick={async () => {
            const file = documents[type]; if (!file || !onboarding) return;
            setLoading(true); setError('');
            try {
              const form = new FormData(); form.append('file', file); form.append('type', type);
              const response = await fetch(`${API_BASE}/shops/${onboarding.shopId}/documents`, { method: 'POST', headers: { Authorization: `Bearer ${onboarding.token}` }, body: form });
              const result = await response.json();
              if (!response.ok) throw new Error(result.message || 'Échec du dépôt du document.');
              setUploaded(current => [...current, type]);
            } catch (err) { setError(err instanceof Error ? err.message : 'Une erreur est survenue.'); }
            finally { setLoading(false); }
          }}>{uploaded.includes(type) ? 'Document transmis' : 'Transmettre ce document'}</button>
        </label>)}
        {error && <p className="feedback error" role="alert">{error}</p>}
        <p className="muted">Les documents transmis seront examinés par l’équipe SuguBa. Le compte reste en attente pendant cette vérification.</p>
        <div className="cta-row"><button type="button" onClick={() => onSuccess('Votre demande est enregistrée. Les justificatifs transmis seront examinés par SuguBa.')}>Terminer</button></div>
      </section>}
    </main>
  );
}
