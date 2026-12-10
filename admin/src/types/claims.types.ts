export type ClaimStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'REJECTED';

export type Claim = {
  id: string;
  customerId: string;
  orderId?: string | null;
  subject: string;
  description: string;
  status: ClaimStatus;
  createdAt: string;
  updatedAt?: string;
  resolution?: string | null;
};

export type ClaimFilters = {
  search: string;
  status: ClaimStatus | '';
};

export type ClaimResolution = {
  status: Extract<ClaimStatus, 'RESOLVED' | 'REJECTED'>;
  resolution: string;
};
