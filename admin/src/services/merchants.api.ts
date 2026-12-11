import { apiRequest, jsonOptions } from './api';
import type { MerchantShop, Paginated, Shop } from '../types/merchants.types';
export type MerchantsQuery = { page?:number; limit?:number; q?:string; verification?:string; publication?:string };
export function getMerchants(query:MerchantsQuery={}) {
  const params=new URLSearchParams({onlyPublished:'false',limit:String(query.limit??100)});
  if(query.q?.trim()) params.set('q',query.q.trim());
  if(query.verification) params.set('verification',query.verification);
  if(query.publication) params.set('publication',query.publication);
  return apiRequest<Paginated<MerchantShop>>(`/shops?${params.toString()}`);
}
export const getMerchant=(id:string)=>apiRequest<MerchantShop>(`/shops/${id}`);
export const updateMerchant=(id:string,payload:Partial<Shop>)=>apiRequest<MerchantShop>(`/shops/${id}`,jsonOptions('PATCH',payload));
export const deactivateMerchant=(id:string)=>apiRequest(`/shops/${id}`,jsonOptions('DELETE'));