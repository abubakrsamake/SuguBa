import { useEffect, useMemo, useRef, useState } from 'react';
import { request } from '../services/api/client';
import type { Order, View } from '../types/marketplace';
import './CustomerClaimsSection.css';

type Claim = {
  id: string; orderId?: string | null; category: string; priority: string; status: string;
  subject: string; description: string; resolution?: string | null; createdAt: string;
  order?: { id: string; status: string; totalAmount: string | number; createdAt?: string } | null;
};
type Props = { view: View; token: string; orders: Order[]; onLogin: () => void; onHome: () => void };

const reasons = [
  { value: 'PRODUCT', label: 'Produit non conforme / défectueux' },
  { value: 'DELIVERY', label: 'Retard ou problème de livraison' },
  { value: 'PAYMENT', label: 'Paiement / remboursement' },
  { value: 'ORDER', label: 'Problème de commande' },
  { value: 'OTHER', label: 'Autre motif' },
];
const statusLabel: Record<string, string> = {
  OPEN: 'En attente de traitement', IN_PROGRESS: 'En cours de traitement',
  WAITING_CUSTOMER: 'Votre réponse est attendue', RESOLVED: 'Résolue',
  REJECTED: 'Clôturée – réponse apportée', CLOSED: 'Clôturée',
};
const dateLabel = (value: string) => new Date(value).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
const ref = (id: string) => id.length > 12 ? id.slice(0, 8).toUpperCase() : id.toUpperCase();

export default function CustomerClaimsSection({ view, token, orders, onLogin, onHome }: Props) {
  const [claims, setClaims] = useState<Claim[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [category, setCategory] = useState('PRODUCT');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [resolution, setResolution] = useState('EXCHANGE');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  const selectedOrder = useMemo(() => orders.find((order) => order.id === selectedOrderId), [orders, selectedOrderId]);

  const loadClaims = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const result = await request<{ items: Claim[] }>('/customer/claims', { headers: { Authorization: 'Bearer ' + token } });
      setClaims(result.items ?? []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Impossible de charger vos réclamations.');
    } finally { setLoading(false); }
  };

  useEffect(() => { if (view === 'claims' && token) void loadClaims(); }, [view, token]);

  const addFiles = (incoming: FileList | null) => {
    if (!incoming) return;
    const accepted = Array.from(incoming);
    if (accepted.some((file) => !['image/jpeg', 'image/png', 'application/pdf'].includes(file.type))) {
      setError('Formats acceptés : JPG, PNG ou PDF.');
      return;
    }
    if ([...files, ...accepted].length > 5 || [...files, ...accepted].some((file) => file.size > 5 * 1024 * 1024)) {
      setError('Maximum 5 pièces jointes, de 5 Mo chacune.');
      return;
    }
    setFiles((current) => [...current, ...accepted]);
    setError('');
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token) { onLogin(); return; }
      if (!selectedOrderId || subject.trim().length < 4 || description.trim().length < 10) {
      setError('Sélectionnez une commande et complétez tous les champs obligatoires.');
      return;
    }
    setSubmitting(true); setError(''); setNotice('');
    try {
      const created = await request<Claim>('/customer/claims', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token },
        body: JSON.stringify({ orderId: selectedOrderId, category, subject: subject.trim(), description: description.trim(), preferredResolution: resolution }),
      });
      if (files.length > 0) {
        const formData = new FormData();
        files.forEach((file) => formData.append('files', file));
        try {
          await request(`/customer/claims/${created.id}/attachments`, {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + token },
            body: formData,
          });
        } catch (uploadError) {
          setNotice(`Réclamation créée, mais les pièces jointes n'ont pas pu être envoyées : ${uploadError instanceof Error ? uploadError.message : 'erreur inconnue'}. Vous pouvez les ajouter depuis le dossier dans le service client.`);
          await loadClaims();
          return;
        }
      }
      setSubject(''); setDescription(''); setFiles([]); setResolution('EXCHANGE');
      setNotice('Votre réclamation a été transmise au service client.');
      await loadClaims();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Le dépôt de la réclamation a échoué.');
    } finally { setSubmitting(false); }
  };

  if (view !== 'claims') return null;

  return (
    <main className="customer-claims-page">
      <div className="claims-breadcrumb"><button type="button" onClick={onHome}>Accueil</button><span>›</span><span>Centre de Support</span><span>›</span><strong>Déposer une réclamation</strong></div>
      {!token ? <section className="claims-login"><h1>Centre de Support & Litiges</h1><p>Connectez-vous pour déposer et suivre vos réclamations.</p><button type="button" onClick={onLogin}>Se connecter</button></section> : (
        <div className="customer-claims-layout">
          <section className="claims-form-card">
            <span className="claims-kicker">Centre de Support & Litiges</span>
            <h1>Déposer une réclamation</h1>
            <p className="claims-intro">Un problème avec une commande, une livraison ou un produit ? Notre équipe s’engage à vous répondre sous 24h.</p>
            {error && <div className="claims-alert error" role="alert">{error}</div>}
            {notice && <div className="claims-alert success" role="status">{notice}</div>}
            <form onSubmit={submit}>
              <label className="claims-field"><span>Sélectionner la commande concernée <b>*</b></span>
                <select required value={selectedOrderId} onChange={(event) => setSelectedOrderId(event.target.value)}>
                  <option value="">Choisir une commande</option>
                  {orders.map((order) => <option key={order.id} value={order.id}>Commande #SB-{ref(order.id)} — {order.shop?.name ?? 'Boutique'} ({Number(order.totalAmount).toLocaleString('fr-FR')} FCFA, {order.createdAt ? dateLabel(order.createdAt) : 'date inconnue'})</option>)}
                </select>
              </label>
              {selectedOrder && <div className="claims-order-status"><span>Commande sélectionnée</span><strong>{selectedOrder.status}</strong></div>}
              <label className="claims-field"><span>Motif de la réclamation <b>*</b></span>
                <select value={category} onChange={(event) => setCategory(event.target.value)}>{reasons.map((reason) => <option key={reason.value} value={reason.value}>{reason.label}</option>)}</select>
              </label>
              <label className="claims-field"><span>Objet de la réclamation <b>*</b></span>
                <input required minLength={4} maxLength={160} value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="Résumez votre problème en quelques mots" />
              </label>
              <label className="claims-field"><span>Description détaillée du problème <b>*</b></span>
                <textarea required minLength={10} maxLength={5000} rows={4} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Expliquez précisément le problème rencontré…" />
              </label>
              <div className="claims-field"><span>Photos ou pièces jointes (preuve du problème) · JPG, PNG, PDF · max 5 Mo</span>
                <input ref={fileInput} className="claims-file-input" type="file" accept=".jpg,.jpeg,.png,.pdf" multiple onChange={(event) => addFiles(event.target.files)} />
                <button className="claims-upload-zone" type="button" onClick={() => fileInput.current?.click()}><span>⇧</span><strong>Cliquez pour télécharger ou glissez-déposez vos fichiers</strong><small>Jusqu’à 5 fichiers, 5 Mo chacun · PDF, JPG ou PNG</small></button>
                {files.length > 0 && <div className="claims-file-list">{files.map((file, index) => <span key={file.name + index}>{file.name}<button type="button" aria-label={'Retirer ' + file.name} onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}>×</button></span>)}</div>}
              </div>
              <fieldset className="claims-resolution"><legend>Résolution souhaitée</legend>
                <label><input type="radio" name="resolution" value="EXCHANGE" checked={resolution === 'EXCHANGE'} onChange={(event) => setResolution(event.target.value)} /> Échange du produit</label>
                <label><input type="radio" name="resolution" value="REFUND" checked={resolution === 'REFUND'} onChange={(event) => setResolution(event.target.value)} /> Remboursement sur SuguBa Wallet / Orange Money</label>
                <label><input type="radio" name="resolution" value="VOUCHER" checked={resolution === 'VOUCHER'} onChange={(event) => setResolution(event.target.value)} /> Avoir ou bon d’achat</label>
              </fieldset>
              <button className="claims-submit" type="submit" disabled={submitting}>{submitting ? 'Transmission…' : 'Soumettre la réclamation  →'}</button>
              <p className="claims-privacy">♙ Votre réclamation est protégée par la Garantie SuguBa. Notification envoyée au service client et au marchand.</p>
            </form>
          </section>
          <aside className="claims-sidebar">
            <section className="claims-side-card">
              <h2>Garantie SuguBa Client</h2>
              <ol><li>Soumission de votre dossier</li><li>Médiation SuguBa (sous 12h)</li><li>Résolution (échange ou remboursement sous 24–48h)</li></ol>
              <p>Assistance téléphonique SuguBa :<br /><strong>+223 20 22 22 22</strong> (7j/7, 8h–20h)</p>
            </section>
            <section className="claims-side-card claims-previous">
              <h2>Mes réclamations précédentes ({claims.length})</h2>
              {loading && <p className="claims-muted">Chargement…</p>}
              {!loading && claims.length === 0 && <p className="claims-muted">Vous n’avez pas encore déposé de réclamation.</p>}
              {claims.map((claim) => <article key={claim.id} className="claims-history-item">
                <small>#REC-{ref(claim.id)} · Commande #{ref(claim.orderId ?? '')}</small>
                <strong>{claim.subject}</strong>
                <span className={'claims-status status-' + claim.status.toLowerCase()}>{statusLabel[claim.status] ?? claim.status}</span>
                <time>{dateLabel(claim.createdAt)}</time>
                {claim.resolution && <p>{claim.resolution}</p>}
              </article>)}
            </section>
          </aside>
        </div>
      )}
    </main>
  );
}
