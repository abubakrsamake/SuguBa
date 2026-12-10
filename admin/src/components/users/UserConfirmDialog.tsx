export default function UserConfirmDialog({ open, title = 'Confirmer la désactivation', message, onCancel, onConfirm }: {
  open: boolean; title?: string; message: string; onCancel: () => void; onConfirm: () => void;
}) {
  if (!open) return null;
  return <div className="modal-backdrop" role="presentation"><section className="modal-card" role="alertdialog" aria-modal="true">
    <div className="modal-header"><h3>{title}</h3><button type="button" aria-label="Fermer" onClick={onCancel}>×</button></div>
    <div className="modal-body"><p>{message}</p><div className="form-actions"><button type="button" className="ghost-btn" onClick={onCancel}>Annuler</button><button type="button" className="primary-btn" onClick={onConfirm}>Confirmer</button></div></div>
  </section></div>;
}