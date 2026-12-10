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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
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
        body: JSON.stringify(values),
      });
      const data = await response.json();
      if (!response.ok) {
        const message = Array.isArray(data.message) ? data.message.join(', ') : data.message;
        throw new Error(message || 'Impossible d’envoyer votre demande.');
      }
      onSuccess(data.message || 'Votre demande marchand a été envoyée.');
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
      <form className="merchant-registration-form" onSubmit={(event) => void submit(event)}>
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
        <h4>3. Code marchand (facultatif)</h4>
        <div className="registration-grid">
          <label className="field">Code marchand<input value={values.merchantCode} onChange={e => update('merchantCode', e.target.value)} maxLength={100} /></label>
          <label className="field">Fournisseur / opérateur<input value={values.merchantCodeProvider} onChange={e => update('merchantCodeProvider', e.target.value)} maxLength={50} placeholder="Orange Money, Wave, Moov…" /></label>
        </div>
        {error && <p className="feedback error" role="alert">{error}</p>}
        <div className="cta-row">
          <button type="submit" disabled={loading}>{loading ? 'Envoi en cours…' : 'Envoyer ma demande'}</button>
          <button type="button" className="secondary" onClick={onBack}>Retour à la connexion</button>
        </div>
        <p className="muted">Votre compte sera activé après validation administrative. Le dépôt des pièces justificatives et leur suivi dans l’espace marchand seront ajoutés à l’étape suivante de l’onboarding.</p>
      </form>
    </main>
  );
}
