import type { MerchantDocument } from '../../types/merchants.types';
export default function MerchantDocumentsTab({documents}:{documents?:MerchantDocument[]}) {
 if(!documents?.length) return <div className="empty-state"><strong>Documents non disponibles</strong><p>L’API actuelle ne fournit pas encore de dossier documentaire commerçant consultable et sécurisé.</p></div>;
 return <div className="list-stack">{documents.map(d=><div className="info-row" key={d.id}><strong>{d.originalName}</strong><span>{d.status}</span></div>)}</div>;
}