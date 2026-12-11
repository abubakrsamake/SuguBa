import type { Customer } from '../../types/customers.types';

export default function CustomersDashboard({ customers, total }: { customers: Customer[]; total: number }) {
  const active = customers.filter((customer) => customer.status === 'ACTIVE').length;
  const suspended = customers.filter((customer) => customer.status === 'SUSPENDED').length;
  const orders = customers.reduce((sum, customer) => sum + (customer._count?.customerOrders ?? 0), 0);
  return <div className="stats-grid customer-stats">
    <article className="stat-card"><span>Clients enregistrés</span><strong>{total}</strong></article>
    <article className="stat-card"><span>Actifs · page courante</span><strong>{active}</strong></article>
    <article className="stat-card"><span>Suspendus · page courante</span><strong>{suspended}</strong></article>
    <article className="stat-card"><span>Commandes connues · page</span><strong>{orders}</strong></article>
  </div>;
}