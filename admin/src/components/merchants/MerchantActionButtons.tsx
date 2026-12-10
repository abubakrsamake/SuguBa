export default function MerchantActionButtons({onView,onEdit,onDeactivate}:{onView:()=>void;onEdit:()=>void;onDeactivate:()=>void}) {
 return <div className="row-actions">
  <button type="button" className="table-action" onClick={onView} title="Voir les détails" aria-label="Voir les détails">
   <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>
   <span>Détails</span>
  </button>
  <button type="button" className="table-action" onClick={onEdit} title="Modifier la boutique" aria-label="Modifier la boutique">
   <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m15 5 4 4M4 20l4.5-1 10.8-10.8a2.1 2.1 0 0 0-3-3L5.5 16 4 20Z"/></svg>
   <span>Modifier</span>
  </button>
  <button type="button" className="table-action danger" onClick={onDeactivate} title="Désactiver la boutique" aria-label="Désactiver la boutique">
   <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/></svg>
   <span>Désactiver</span>
  </button>
 </div>;
}
