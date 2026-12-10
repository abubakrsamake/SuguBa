import type { Shop, User, Product, Order, Paginated } from './index';
export type MerchantShop = Shop & { owner?: Pick<User,'id'|'name'|'phone'|'email'|'status'>; documents?: MerchantDocument[]; activity?: MerchantActivity[] };
export type MerchantDocument = { id:string; name:string; status:'PENDING'|'APPROVED'|'REJECTED'; url?:string|null; createdAt?:string };
export type MerchantActivity = { id:string; label:string; createdAt:string; actor?:string };
export type MerchantFilters = { verification:string; publication:string; search:string };
export type MerchantPageData = { shop:MerchantShop; products?:Product[]; orders?:Order[] };
export type { Shop, Product, Order, Paginated };