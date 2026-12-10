import type { Customer } from '../../types/customers.types';

export default function CustomerProfileTab({ customer }: { customer: Customer }) {
  return <div className="detail-grid customer-detail-grid">
    <strong>Nom complet</strong><span>{customer.name}</span><strong>Téléphone</strong><span>{customer.phone || 'Non renseigné'}</span>
    <strong>E-mail</strong><span>{customer.email || 'Non renseigné'}</span><strong>Identifiant</strong><span>{customer.username || customer.id}</span>
    <strong>Statut</strong><span>{customer.status}</span><strong>Inscription</strong><span>{customer.createdAt ? new Date(customer.createdAt).toLocaleString('fr-FR') : '—'}</span>
    <strong>Dernière mise à jour</strong><span>{customer.updatedAt ? new Date(customer.updatedAt).toLocaleString('fr-FR') : '—'}</span>
  </div>;
}