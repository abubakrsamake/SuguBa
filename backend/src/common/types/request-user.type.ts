export type RequestUser = {
  id: string;
  phone: string;
  role: string;
  status?: string;
  permissions?: string[];
};
