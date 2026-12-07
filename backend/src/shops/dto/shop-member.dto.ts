import { ShopMemberRole } from '@prisma/client';

export class CreateShopMemberDto {
  phone?: string;
  userId?: string;
  name?: string;
  role: ShopMemberRole = ShopMemberRole.SALES_AGENT;
  customPermissions: string[] = [];
}

export class UpdateShopMemberDto {
  role?: ShopMemberRole;
  customPermissions?: string[];
  isActive?: boolean;
}
