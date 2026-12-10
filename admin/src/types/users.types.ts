export type Role = 'ADMIN' | 'MERCHANT' | 'CLIENT' | 'DRIVER';
export type UserStatus = 'ACTIVE' | 'PENDING' | 'SUSPENDED' | 'REFUSED' | 'DELETED';
export type User = {
  id: string; phone: string | null; email: string | null; isSuperAdmin: boolean; username?: string | null; name: string;
  role: Role; status: UserStatus; permissions: string[]; photoUrl?: string | null; createdAt: string; updatedAt: string;
  shops?: Array<{ id: string; name: string; isPublished: boolean; isVerified: boolean }>;
  shopMemberships?: Array<{ id: string; role: string; isActive: boolean; customPermissions: string[]; shop: { id: string; name: string } }>;
  _count?: { shops?: number; shopMemberships?: number; customerOrders?: number; processedOrders?: number };
};
export type Paginated<T> = { items: T[]; total: number; page: number; limit?: number; pageSize?: number };
