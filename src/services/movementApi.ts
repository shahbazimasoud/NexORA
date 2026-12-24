import {
  MovApproval,
  MovCustodyTransfer,
  MovDashboardSummary,
  MovDiscrepancy,
  MovDiscrepancyStatus,
  MovDiscrepancyType,
  MovEvent,
  MovItem,
  MovMetadata,
  MovReceipt,
  MovRequest,
  MovReturn,
  MovType,
} from '../types/movement';

function getAuthHeaders(): Record<string, string> {
  const token =
    localStorage.getItem('nettopology_auth_token_v1') ||
    sessionStorage.getItem('nettopology_auth_token_v1') ||
    localStorage.getItem('nettopology_auth_token') ||
    sessionStorage.getItem('nettopology_auth_token') ||
    localStorage.getItem('auth_token') ||
    localStorage.getItem('token') ||
    '';
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

async function movFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api/mov${path}`, {
    ...options,
    headers: { ...getAuthHeaders(), ...(options.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.success === false) {
    const err: any = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export const fetchMovMetadata = (): Promise<MovMetadata> => movFetch('/metadata');

export const fetchMovDashboard = (): Promise<{ summary: MovDashboardSummary }> => movFetch('/dashboard');

export const fetchMovRequests = (filters?: Record<string, string>): Promise<{ requests: MovRequest[] }> => {
  const qs = new URLSearchParams();
  Object.entries(filters || {}).forEach(([k, v]) => {
    if (v && v !== 'all') qs.set(k, v);
  });
  const q = qs.toString();
  return movFetch(`/requests${q ? `?${q}` : ''}`);
};

export const fetchMovDetails = (idOrRef: string): Promise<{
  request: MovRequest;
  items: MovItem[];
  approvals: MovApproval[];
  custodyTransfers: MovCustodyTransfer[];
  events: MovEvent[];
  receipts: MovReceipt[];
  returns: MovReturn[];
  discrepancies: MovDiscrepancy[];
}> => movFetch(`/requests/${encodeURIComponent(idOrRef)}`);

export const createMovRequest = (payload: {
  movementType: MovType;
  organizationId: string;
  departmentId?: string;
  departmentName?: string;
  requesterPersonId?: string;
  requesterName: string;
  sourceBuildingId: string;
  sourceLocation?: string;
  destinationBuildingId?: string;
  destinationLocation?: string;
  externalRecipient?: string;
  carrierName?: string;
  carrierContact?: string;
  plannedMovementDate: string;
  expectedArrivalTime?: string;
  expectedReturnDate?: string;
  returnConditions?: string;
  reason: string;
  notes?: string;
  submitNow?: boolean;
  items: Array<{
    itemName: string;
    category?: string;
    description?: string;
    quantity: number;
    unit?: string;
    assetRecordId?: string;
    assetTag?: string;
    serialNumber?: string;
    conditionBefore?: string;
    estimatedValue?: number;
    currency?: string;
    returnRequired?: boolean;
    expectedReturnDate?: string;
  }>;
}): Promise<{ request: MovRequest; issuedQrToken: string }> =>
  movFetch('/requests', { method: 'POST', body: JSON.stringify(payload) });

export const issueMovQrToken = (id: string): Promise<{ token: string; expiresAt: string }> =>
  movFetch(`/requests/${encodeURIComponent(id)}/qr`, { method: 'POST' });

export const validateMovQrToken = (payload: { referenceNo: string; token: string; stage?: string }) =>
  movFetch('/qr/validate', { method: 'POST', body: JSON.stringify(payload) });

export const decideMovApproval = (
  id: string,
  payload: { approvalId?: string; decision: 'approved' | 'rejected'; comments?: string; rejectionReason?: string }
): Promise<{ request: MovRequest }> =>
  movFetch(`/requests/${encodeURIComponent(id)}/approval`, { method: 'POST', body: JSON.stringify(payload) });

export const runMovAction = (
  id: string,
  payload: {
    action: 'submit' | 'authorize_dispatch' | 'confirm_release' | 'mark_in_transit' | 'confirm_arrival' | 'cancel' | 'close';
    location?: string;
    carrierName?: string;
    carrierContact?: string;
    notes?: string;
    overrideReason?: string;
  }
): Promise<{ request: MovRequest }> =>
  movFetch(`/requests/${encodeURIComponent(id)}/action`, { method: 'POST', body: JSON.stringify(payload) });

export const recordMovCustody = (
  id: string,
  payload: {
    itemId?: string;
    itemScopeLabel?: string;
    stageLabel: string;
    newCustodianName: string;
    handoverLocation?: string;
    quantity?: number;
    itemCondition?: string;
    verificationMethod?: 'digital_ack' | 'otp' | 'qr_plus_ack' | 'exception_override';
    otpVerified?: boolean;
    qrVerified?: boolean;
    acknowledged?: boolean;
    notes?: string;
  }
): Promise<{ transfer: MovCustodyTransfer }> =>
  movFetch(`/requests/${encodeURIComponent(id)}/custody`, { method: 'POST', body: JSON.stringify(payload) });

export const acknowledgeMovCustody = (transferId: string, notes?: string): Promise<{ transfer: MovCustodyTransfer }> =>
  movFetch(`/custody/${encodeURIComponent(transferId)}/acknowledge`, { method: 'POST', body: JSON.stringify({ notes }) });

export const recordMovReceipt = (
  id: string,
  payload: {
    receivedLocation?: string;
    items: Array<{ itemId: string; receivedQty: number; condition?: string; notes?: string }>;
    notes?: string;
  }
): Promise<{ receipt: MovReceipt }> =>
  movFetch(`/requests/${encodeURIComponent(id)}/receipt`, { method: 'POST', body: JSON.stringify(payload) });

export const fetchMovReturns = (overdueOnly = false): Promise<{ returnableItems: any[]; history: MovReturn[] }> =>
  movFetch(`/returns${overdueOnly ? '?overdueOnly=true' : ''}`);

export const recordMovReturn = (payload: {
  movementId: string;
  itemId: string;
  returnedQuantity: number;
  conditionOnReturn: string;
  returnedByName?: string;
  verificationStatus?: 'pending_verification' | 'verified' | 'damaged' | 'missing' | 'exception';
  exceptionReason?: string;
  notes?: string;
}): Promise<{ returnRecord: MovReturn }> =>
  movFetch('/returns', { method: 'POST', body: JSON.stringify(payload) });

export const fetchMovDiscrepancies = (filters?: Record<string, string>): Promise<{ discrepancies: MovDiscrepancy[] }> => {
  const qs = new URLSearchParams();
  Object.entries(filters || {}).forEach(([k, v]) => {
    if (v && v !== 'all') qs.set(k, v);
  });
  const q = qs.toString();
  return movFetch(`/discrepancies${q ? `?${q}` : ''}`);
};

export const createMovDiscrepancy = (payload: {
  movementId: string;
  itemId?: string;
  discrepancyType: MovDiscrepancyType;
  severity?: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  assignedInvestigatorName?: string;
}): Promise<{ discrepancy: MovDiscrepancy }> =>
  movFetch('/discrepancies', { method: 'POST', body: JSON.stringify(payload) });

export const resolveMovDiscrepancy = (
  id: string,
  payload: { status: MovDiscrepancyStatus; assignedInvestigatorName?: string; resolution?: string }
): Promise<{ discrepancy: MovDiscrepancy }> =>
  movFetch(`/discrepancies/${encodeURIComponent(id)}/resolve`, { method: 'POST', body: JSON.stringify(payload) });

export const fetchMovReports = (type: string): Promise<{
  reportType: string;
  rows: any[];
  summary: MovDashboardSummary;
}> => movFetch(`/reports?type=${encodeURIComponent(type)}`);
