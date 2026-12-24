export type ClaimStatus = 'OPEN' | 'IN_PROGRESS' | 'WAITING_CUSTOMER' | 'RESOLVED' | 'REJECTED' | 'CLOSED';
export type ClaimPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
export type ClaimCategory = 'ORDER' | 'PAYMENT' | 'DELIVERY' | 'PRODUCT' | 'OTHER';

export type ClaimActor = { id: string; name: string; role: string };
export type ClaimMessage = {
  id: string; body: string; isInternal: boolean; createdAt: string; sender: ClaimActor;
};
export type ClaimAudit = {
  id: string; action: string; fromStatus?: ClaimStatus | null; toStatus?: ClaimStatus | null;
  note?: string | null; createdAt: string; actor: ClaimActor;
};
export type ClaimAttachment = { id: string; originalName: string; mimeType: string; size: number; createdAt: string };
export type Claim = {
  id: string; customerId: string; orderId?: string | null; assignedToId?: string | null;
  category: ClaimCategory; priority: ClaimPriority; status: ClaimStatus;
  subject: string; description: string; resolution?: string | null;
  resolvedAt?: string | null; closedAt?: string | null; createdAt: string; updatedAt: string;
  customer?: { id: string; name: string; phone?: string | null; email?: string | null; photoUrl?: string | null };
  assignedTo?: { id: string; name: string; email?: string | null } | null;
  order?: { id: string; status: string; totalAmount: string; createdAt?: string } | null;
  messages?: ClaimMessage[]; audits?: ClaimAudit[]; attachments?: ClaimAttachment[];
  _count?: { messages: number };
};
export type ClaimFilters = {
  search: string; status: ClaimStatus | ''; priority?: ClaimPriority | ''; category?: ClaimCategory | '';
};
export type ClaimResolution = {
  status: Extract<ClaimStatus, 'RESOLVED' | 'REJECTED'>; resolution: string;
};
export type ClaimListResponse = {
  items: Claim[]; total: number; page: number; limit: number; totalPages: number;
};
