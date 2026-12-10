export default function MerchantStatusBadge({verified,published}:{verified:boolean;published:boolean}) {
 return <span className="merchant-status-pair">
  <span className={`status-pill ${verified ? 'active' : 'pending'}`}>{verified ? 'Vérifiée' : 'À vérifier'}</span>
  <span className={`status-pill ${published ? 'active' : 'inactive'}`}>{published ? 'Publiée' : 'Non publiée'}</span>
 </span>;
}
