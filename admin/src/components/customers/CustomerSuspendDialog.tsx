export default function CustomerSuspendDialog({ customerName, onCancel, onConfirm, busy }: {
  customerName: string; onCancel: () => void; onConfirm: () => void; busy?: boolean;
}) {
  return <div className="crud-form"><p>Confirmer la modification du statut du compte de <strong>{customerName}</strong> ?</p><p className="helper-text">La désactivation utilise l'action utilisateur déjà disponible dans l'administration.</p><div className="form-actions"><button type="button" className="ghost-btn" onClick={onCancel}>Annuler</button><button type="button" className="primary-btn" disabled={busy} onClick={onConfirm}>{busy ? 'Traitement…' : 'Confirmer'}</button></div></div>;
}