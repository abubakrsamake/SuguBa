export default function MerchantStatusBadge({verified,published}:{verified:boolean;published:boolean}) {
 const label=!verified?'À vérifier':!published?'Non publiée':'Active';
 const tone=!verified?'pending':!published?'inactive':'active';
 return <span className={`status-pill ${tone}`}>{label}</span>;
}