import type { CustomerActivity } from '../../types/customers.types';

export default function CustomerActivityTab({ activity }: { activity: CustomerActivity[] }) {
  return <div className="empty-state customer-integration-notice"><h4>Activité du compte</h4><p>{activity.length ? 'Aucune activité exploitable à afficher.' : "L'historique d'activité n'est pas encore exposé par le backend."}</p></div>;
}