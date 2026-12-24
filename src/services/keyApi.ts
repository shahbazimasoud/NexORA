import {
  KeyAccessPolicy,
  KeyCategory,
  KeyCheckout,
  KeyDashboardSummary,
  KeyEvent,
  KeyEventType,
  KeyItem,
  KeyMetadata,
  KeyRequest,
  KeyStatus,
  KeyStorageLocation,
} from '../types/keys';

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

async function keyFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api/key${path}`, {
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

export const fetchKeyMetadata = (): Promise<KeyMetadata> => keyFetch('/metadata');
export const fetchKeyDashboard = (): Promise<{ summary: KeyDashboardSummary }> => keyFetch('/dashboard');

export const saveKeyCategory = (payload: Partial<KeyCategory>): Promise<{ category: KeyCategory }> =>
  keyFetch('/categories', { method: 'POST', body: JSON.stringify(payload) });

export const fetchKeyStorage = (): Promise<{ storageLocations: KeyStorageLocation[] }> => keyFetch('/storage');
export const saveKeyStorage = (payload: Partial<KeyStorageLocation>): Promise<{ storageLocation: KeyStorageLocation }> =>
  keyFetch('/storage', { method: 'POST', body: JSON.stringify(payload) });

export const fetchKeyPolicies = (): Promise<{ policies: KeyAccessPolicy[] }> => keyFetch('/policies');
export const saveKeyPolicy = (payload: Partial<KeyAccessPolicy>): Promise<{ policy: KeyAccessPolicy }> =>
  keyFetch('/policies', { method: 'POST', body: JSON.stringify(payload) });

export const fetchKeyItems = (filters?: Record<string, string>): Promise<{ keys: KeyItem[] }> => {
  const qs = new URLSearchParams();
  Object.entries(filters || {}).forEach(([k, v]) => {
    if (v && v !== 'all') qs.set(k, v);
  });
  const q = qs.toString();
  return keyFetch(`/items${q ? `?${q}` : ''}`);
};
export const saveKeyItem = (payload: Partial<KeyItem>): Promise<{ key: KeyItem }> =>
  keyFetch('/items', { method: 'POST', body: JSON.stringify(payload) });
export const updateKeyStatus = (id: string, status: KeyStatus, note?: string): Promise<{ key: KeyItem }> =>
  keyFetch(`/items/${encodeURIComponent(id)}/status`, { method: 'POST', body: JSON.stringify({ status, note }) });

export const fetchKeyRequests = (): Promise<{ requests: KeyRequest[] }> => keyFetch('/requests');
export const createKeyRequest = (payload: {
  keyId: string;
  receivingPersonName: string;
  purpose: string;
  expectedReturnAt: string;
  isEmergency?: boolean;
  emergencyJustification?: string;
}): Promise<{ request: KeyRequest }> =>
  keyFetch('/requests', { method: 'POST', body: JSON.stringify(payload) });
export const decideKeyRequest = (id: string, payload: { decision: 'approved' | 'rejected'; comments?: string }): Promise<{ request: KeyRequest }> =>
  keyFetch(`/requests/${encodeURIComponent(id)}/decision`, { method: 'POST', body: JSON.stringify(payload) });

export const fetchKeyCheckouts = (filters?: { status?: string; overdueOnly?: boolean }): Promise<{ checkouts: KeyCheckout[] }> => {
  const qs = new URLSearchParams();
  if (filters?.status && filters.status !== 'all') qs.set('status', filters.status);
  if (filters?.overdueOnly) qs.set('overdueOnly', 'true');
  const q = qs.toString();
  return keyFetch(`/checkouts${q ? `?${q}` : ''}`);
};
export const checkoutKeyItem = (payload: {
  keyId: string;
  requestId?: string;
  receivingPersonName: string;
  requestingPersonName?: string;
  purpose: string;
  expectedReturnAt: string;
  conditionAtCheckout?: string;
  dualAcknowledged?: boolean;
  isEmergency?: boolean;
  emergencyJustification?: string;
}): Promise<{ checkout: KeyCheckout }> =>
  keyFetch('/checkouts', { method: 'POST', body: JSON.stringify(payload) });
export const returnKeyItem = (
  checkoutId: string,
  payload: { returnCondition: 'good' | 'damaged' | 'not_returned' | 'partially_returned'; returnNotes?: string }
): Promise<{ checkout: KeyCheckout }> =>
  keyFetch(`/checkouts/${encodeURIComponent(checkoutId)}/return`, { method: 'POST', body: JSON.stringify(payload) });

export const fetchKeyEvents = (): Promise<{ events: KeyEvent[] }> => keyFetch('/events');
export const createKeyEvent = (payload: {
  keyId: string;
  eventType: KeyEventType;
  description: string;
  lastKnownCustodian?: string;
  location?: string;
  lockChangeRequired?: boolean;
  newKeyStatus?: KeyStatus;
}): Promise<{ event: KeyEvent }> =>
  keyFetch('/events', { method: 'POST', body: JSON.stringify(payload) });
export const convertKeyEventToIncident = (id: string): Promise<{ event: KeyEvent; incidentId: string; incidentRef: string }> =>
  keyFetch(`/events/${encodeURIComponent(id)}/convert-incident`, { method: 'POST' });

export const fetchKeyReports = (type: string): Promise<{ reportType: string; rows: any[]; summary: KeyDashboardSummary }> =>
  keyFetch(`/reports?type=${encodeURIComponent(type)}`);
