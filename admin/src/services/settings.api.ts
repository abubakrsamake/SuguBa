import {apiRequest,jsonOptions} from './api';
import type {SettingsAdmin,PermissionItem,PaymentSettings,RolePermissionSettings,AdminAuditEvent,NotificationSettingsState,AdminSessionItem} from '../types/settings.types';
export const settingsApi={
 adminSessions:()=>apiRequest<{items:AdminSessionItem[];total:number}>('/users/admin-sessions'),
 revokeAdminSession:(id:string)=>apiRequest<{id:string;revoked:boolean}>(`/users/admin-sessions/${id}/revoke`,jsonOptions('POST',{})),
 admins:()=>apiRequest<{items:SettingsAdmin[];total:number;page:number;limit:number}>('/users?role=ADMIN&page=1&limit=100'),
 admin:(id:string)=>apiRequest<SettingsAdmin>(`/users/${id}`),
 createAdmin:(data:{name:string;username?:string;email?:string;phone?:string;password:string;role:'ADMIN';status:'ACTIVE'})=>apiRequest<SettingsAdmin>('/users',jsonOptions('POST',data)),
 updateAdmin:(id:string,data:Record<string,unknown>)=>apiRequest<SettingsAdmin>(`/users/${id}`,jsonOptions('PATCH',data)),
 permissions:()=>apiRequest<PermissionItem[]>('/users/permission-catalog'),
 roles:()=>apiRequest<RolePermissionSettings[]>('/users/roles'),
 saveRolePermissions:(role:string,permissions:string[])=>apiRequest<RolePermissionSettings>(`/users/roles/${role}/permissions`,jsonOptions('PATCH',{permissions})),
 setPermissions:(id:string,permissions:string[])=>apiRequest<{permissions:string[]}>(`/users/${id}/permissions`,jsonOptions('POST',{permissions})),
 notificationSettings:()=>apiRequest<NotificationSettingsState>('/admin/settings/notifications'),
 saveNotificationSettings:(data:NotificationSettingsState)=>apiRequest<NotificationSettingsState>('/admin/settings/notifications',jsonOptions('PATCH',data)),
 auditLogs:()=>apiRequest<{items:AdminAuditEvent[];total:number}>('/users/admin-audit'),
 paymentSettings:()=>apiRequest<PaymentSettings>('/payment-instructions/admin'),
 savePaymentSettings:(data:PaymentSettings&{reason:string})=>apiRequest<PaymentSettings>('/payment-instructions/admin',jsonOptions('PATCH',data)),
};
