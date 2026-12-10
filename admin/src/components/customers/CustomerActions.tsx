export default function CustomerActions({ onView, onEdit, onSuspend, suspended }: {
  onView: () => void; onEdit: () => void; onSuspend: () => void; suspended: boolean;
}) {
  return <div className="row-actions">
    <button className="table-action" type="button" onClick={onView}>Détails</button>
    <button className="table-action" type="button" onClick={onEdit}>Modifier</button>
    <button className="table-action danger" type="button" onClick={onSuspend}>{suspended ? 'Réactiver' : 'Suspendre'}</button>
  </div>;
}