export type SettingsAdmin={id:string;name:string;username:string|null;email:string|null;phone:string|null;role:string;status:string;isSuperAdmin:boolean;createdAt:string;permissions:string[]};
export type PermissionItem={code:string;editable:boolean};
export type PaymentSettings={orangePhone:string;moovPhone:string;orangeHolderName:string;moovHolderName:string;orangeEnabled:boolean;moovEnabled:boolean;instructions:string;updatedAt:string;updatedBy?:{id:string;name:string}};
export type SettingsTab='general'|'admins'|'roles'|'payments'|'notifications'|'security'|'audit'|'integrations'|'system';

export type RolePermissionSettings={code:string;permissions:string[]};
export type AdminAuditEvent={id:string;source:string;action:string;occurredAt:string;actor:{id:string;name:string;role:string};reference:string;details:Record<string,unknown>|null};
export type NotificationSettingsState={emailEnabled:boolean;smsEnabled:boolean;whatsappEnabled:boolean;pushEnabled:boolean;updatedAt:string;updatedBy?:{id:string;name:string}|null};
export type AdminSessionItem={id:string;userId:string;createdAt:string;expiresAt:string;revokedAt:string|null;userAgent:string|null;ipAddress:string|null;isCurrent:boolean;isActive:boolean;user:{name:string;email:string|null;role:string;isSuperAdmin:boolean}};