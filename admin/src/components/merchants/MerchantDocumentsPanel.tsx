import { useEffect, useState } from 'react';
import { apiRequest, uploadShopDocument, downloadShopDocument, jsonOptions } from '../../services/api';
import type { ShopDocument } from '../../types';

const DOCUMENT_TYPES = [
  ['BUSINESS_REGISTRATION', 'Registre de commerce (RCCM)'],
  ['TAX_CERTIFICATE', 'Attestation fiscale / NIF'],
  ['OWNER_IDENTITY', 'Pièce d’identité du propriétaire'],
  ['PROOF_OF_ADDRESS', 'Justificatif d’adresse'],
  ['OTHER', 'Autre document'],
] as const;

export default function MerchantDocumentsPanel({ shopId, canReview }: { shopId: string; canReview: boolean }) {
  const [documents, setDocuments] = useState<ShopDocument[]>([]);
  const [type, setType] = useState<string>('BUSINESS_REGISTRATION');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const load = async () => setDocuments(await apiRequest<ShopDocument[]>('/shops/' + shopId + '/documents'));
  useEffect(() => { void load().catch((error) => setMessage(error.message)); }, [shopId]);
  const upload = async () => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { setMessage('Le fichier dépasse 10 Mo.'); return; }
    setBusy(true); setMessage('');
    try { await uploadShopDocument(shopId, file, type); setFile(null); await load(); setMessage('Document envoyé.'); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Envoi impossible.'); }
    finally { setBusy(false); }
  };
  const review = async (documentId: string, status: 'APPROVED' | 'REJECTED') => {
    const note = status === 'REJECTED' ? window.prompt('Indiquez le motif du refus :')?.trim() : undefined;
    if (status === 'REJECTED' && !note) { setMessage('Le motif est obligatoire pour refuser un document.'); return; }
    setBusy(true); setMessage('');
    try {
      const result = await apiRequest<{ accountActivated?: boolean; allRequiredApproved?: boolean }>(
        '/shops/' + shopId + '/documents/' + documentId + '/review',
        jsonOptions('PATCH', { status, note }),
      );
      await load();
      setMessage(result.accountActivated
        ? 'Document accepté. Tous les justificatifs requis sont validés : le compte marchand est maintenant activé. La boutique reste non publiée.'
        : status === 'REJECTED' ? 'Document refusé. Le motif a été enregistré.' : 'Document accepté.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Action impossible.'); }
    finally { setBusy(false); }
  };
  return <section className="form-wide merchant-documents">
    <h4>Documents justificatifs du commerçant</h4>
    <p>PDF, JPG ou PNG · 10 Mo maximum par fichier. Les fichiers sont conservés dans un espace privé et leur téléchargement nécessite une autorisation.</p>
    <label>Type de document<select value={type} onChange={(event) => setType(event.target.value)}>{DOCUMENT_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <label>Fichier<input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></label>
    <button type="button" className="primary-btn" disabled={!file || busy} onClick={() => void upload()}>{busy ? 'Traitement…' : 'Envoyer le document'}</button>
    {message && <p>{message}</p>}
    <h4>Documents envoyés</h4>
    {documents.length === 0 ? <p>Aucun document envoyé.</p> : <ul>{documents.map((document) => <li key={document.id}>
      <strong>{document.originalName}</strong> — {document.type} — <span>{document.status === 'PENDING' ? 'En attente' : document.status === 'APPROVED' ? 'Accepté' : 'Refusé'}</span>
      {document.reviewNote ? <small> Motif : {document.reviewNote}</small> : null}
      <button type="button" className="ghost-btn" onClick={() => void downloadShopDocument(shopId, document.id, document.originalName)}>Télécharger</button>
      {canReview && document.status === 'PENDING' && <><button type="button" className="ghost-btn" disabled={busy} onClick={() => void review(document.id, 'APPROVED')}>Accepter</button><button type="button" className="ghost-btn" disabled={busy} onClick={() => void review(document.id, 'REJECTED')}>Refuser</button></>}
    </li>)}</ul>}
  </section>;
}
