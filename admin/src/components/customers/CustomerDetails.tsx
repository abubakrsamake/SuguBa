import { useEffect, useState } from 'react';
import type { Customer } from '../../types/customers.types';
import type { Order } from '../../types';
import { apiRequest } from '../../services/api';
import CustomerProfileTab from './CustomerProfileTab';
import CustomerOrdersTab from './CustomerOrdersTab';
import CustomerPaymentsTab from './CustomerPaymentsTab';
import CustomerClaimsTab from './CustomerClaimsTab';
import CustomerActivityTab from './CustomerActivityTab';

type Tab = 'profile' | 'orders' | 'payments' | 'claims' | 'activity';
export default function CustomerDetails({ customer }: { customer: Customer }) {
  const [tab, setTab] = useState<Tab>('profile');
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  useEffect(() => {
    if (tab !== 'orders') return;
    let active = true;
    setLoadingOrders(true);
    apiRequest<{items: Order[]}>('/orders?limit=100').then((result) => {
      if (active) setOrders(result.items.filter((order) => order.customerId === customer.id));
    }).catch(() => { if (active) setOrders([]); }).finally(() => { if (active) setLoadingOrders(false); });
    return () => { active = false; };
  }, [customer.id, tab]);
  const tabs: Array<{id:Tab;label:string}> = [{id:'profile',label:'Profil'},{id:'orders',label:'Commandes'},{id:'payments',label:'Paiements'},{id:'claims',label:'Réclamations'},{id:'activity',label:'Activité'}];
  return <div className="customer-details">
    <div className="customer-detail-heading"><div className="customer-avatar">{customer.name.trim().charAt(0).toUpperCase()}</div><div><h3>{customer.name}</h3><p>{customer.phone || customer.email || customer.id}</p></div><span className={`status-pill ${customer.status === 'ACTIVE' ? 'active' : 'pending'}`}>{customer.status}</span></div>
    <div className="customer-tabs" role="tablist">{tabs.map((item) => <button type="button" role="tab" aria-selected={tab === item.id} className={tab === item.id ? 'active' : ''} key={item.id} onClick={() => setTab(item.id)}>{item.label}</button>)}</div>
    <div className="customer-tab-content">
      {tab === 'profile' && <CustomerProfileTab customer={customer}/>}
      {tab === 'orders' && <CustomerOrdersTab orders={orders} loading={loadingOrders}/>}
      {tab === 'payments' && <CustomerPaymentsTab/>}
      {tab === 'claims' && <CustomerClaimsTab customerId={customer.id}/>}
      {tab === 'activity' && <CustomerActivityTab customerId={customer.id}/>}
    </div>
  </div>;
}