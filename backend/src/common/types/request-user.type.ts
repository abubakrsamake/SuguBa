export type RequestUser = {
  id: string;
  phone: string | null;
  role: string;
  status?: string;
  permissions?: string[];
  isSuperAdmin?: boolean;
  sessionId?: string;
};
