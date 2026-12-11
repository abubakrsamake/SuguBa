export default function UserActionsMenu({ onView, onEdit, onDisable, canEdit = true }: {
  onView: () => void; onEdit: () => void; onDisable: () => void; canEdit?: boolean;
}) {
  return <div className="row-actions">
    <button type="button" className="table-action" onClick={onView}>Détails</button>
    {canEdit && <button type="button" className="table-action" onClick={onEdit}>Modifier</button>}
    <button type="button" className="table-action danger" onClick={onDisable}>Désactiver</button>
  </div>;
}