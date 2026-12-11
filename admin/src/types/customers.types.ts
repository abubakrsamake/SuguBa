import type { Order, User } from './index';

export type Customer = User & {
  _count?: User['_count'] & { customerOrders?: number };
};

export type CustomerFilters = {
  search: string;
  status: string;
};

export type CustomerActivity = {
  id: string;
  label: string;
  createdAt: string;
  actor?: string | null;
};

export type CustomerPayment = {
  id: string;
  amount: number | string;
  status: string;
  method?: string | null;
  createdAt: string;
  orderId?: string | null;
};

export type CustomerDetailsData = {
  customer: Customer;
  orders: Order[];
  payments: CustomerPayment[];
  activity: CustomerActivity[];
};
