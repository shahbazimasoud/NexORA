import {
  VamAccessPass,
  VamAccessRestriction,
  VamBuilding,
  VamDashboardSummary,
  VamExceptionalAuthorization,
  VamMetadata,
  VamPerson,
  VamRestrictionHistoryEntry,
  VamVehicle,
  VamVisitEvent,
  VamVisitRequest,
  VamWorkflowConfig,
} from '../types/visitor';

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

async function vamFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api/vam${path}`, {
    ...options,
    headers: {
      ...getAuthHeaders(),
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.success === false) {
    const err: any = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.payload = data;
    throw err;
  }
  return data as T;
}

export async function fetchVamMetadata(): Promise<VamMetadata> {
  return vamFetch<VamMetadata & { success: boolean }>('/metadata');
}

export async function saveVamWorkflowConfig(config: Partial<VamWorkflowConfig>): Promise<{ config: VamWorkflowConfig }> {
  return vamFetch('/workflow-config', { method: 'PUT', body: JSON.stringify(config) });
}

export async function saveVamBuilding(building: Partial<VamBuilding>): Promise<{ building: VamBuilding }> {
  return vamFetch('/buildings', { method: 'POST', body: JSON.stringify(building) });
}

export async function deleteVamBuilding(id: string): Promise<{ building: VamBuilding }> {
  return vamFetch(`/buildings/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function fetchVamDashboard(filters?: {
  dateFrom?: string;
  dateTo?: string;
  localToday?: string;
  buildingId?: string;
  departmentId?: string;
  host?: string;
  status?: string;
}): Promise<{ summary: VamDashboardSummary }> {
  const qs = new URLSearchParams();
  Object.entries(filters || {}).forEach(([k, v]) => {
    if (v) qs.set(k, v);
  });
  const q = qs.toString();
  return vamFetch(`/dashboard${q ? `?${q}` : ''}`);
}

export async function fetchVamPersons(params?: { search?: string; category?: string }): Promise<{ persons: VamPerson[] }> {
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.category && params.category !== 'all') qs.set('category', params.category);
  const q = qs.toString();
  return vamFetch(`/persons${q ? `?${q}` : ''}`);
}

export async function searchDuplicatePersons(input: {
  fullName?: string;
  nationalId?: string;
  phone?: string;
}): Promise<{ matches: VamPerson[] }> {
  return vamFetch('/persons/search-duplicates', { method: 'POST', body: JSON.stringify(input) });
}

export async function fetchVamPersonDetails(id: string): Promise<{
  person: VamPerson;
  visits: VamVisitRequest[];
  vehicles: VamVehicle[];
  restrictions: VamAccessRestriction[];
  events: VamVisitEvent[];
}> {
  return vamFetch(`/persons/${encodeURIComponent(id)}`);
}

export async function createVamPerson(payload: Partial<VamPerson>): Promise<{ person: VamPerson }> {
  return vamFetch('/persons', { method: 'POST', body: JSON.stringify(payload) });
}

export async function updateVamPerson(id: string, payload: Partial<VamPerson>): Promise<{ person: VamPerson }> {
  return vamFetch(`/persons/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) });
}

export async function archiveVamPerson(id: string): Promise<{ person: VamPerson }> {
  return vamFetch(`/persons/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

function escapeCsvCellClient(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function buildPersonsExportBlob(
  persons: VamPerson[],
  format: 'csv' | 'json',
  includeArchived: boolean
): Blob {
  const normalized = persons.map((p) => ({
    fullName: p.fullName,
    idType: p.idType,
    nationalId: p.nationalId || '',
    phone: p.phone || '',
    company: p.company || '',
    category: p.category,
    notes: p.notes || '',
    totalVisits: p.totalVisits ?? 0,
    lastVisitDate: p.lastVisitDate || null,
    hasActiveRestriction: Boolean(p.hasActiveRestriction),
    isArchived: Boolean(p.isArchived),
  }));

  if (format === 'json') {
    return new Blob(
      [
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            count: normalized.length,
            includeArchived,
            persons: normalized,
          },
          null,
          2
        ),
      ],
      { type: 'application/json;charset=utf-8' }
    );
  }

  const headers = [
    'fullName',
    'idType',
    'nationalId',
    'phone',
    'company',
    'category',
    'notes',
    'totalVisits',
    'lastVisitDate',
    'hasActiveRestriction',
    'isArchived',
  ];
  const lines = [headers.join(',')];
  for (const p of normalized) {
    lines.push(
      [
        p.fullName,
        p.idType,
        p.nationalId,
        p.phone,
        p.company,
        p.category,
        p.notes,
        p.totalVisits,
        p.lastVisitDate || '',
        p.hasActiveRestriction ? 'true' : 'false',
        p.isArchived ? 'true' : 'false',
      ]
        .map(escapeCsvCellClient)
        .join(',')
    );
  }
  return new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
}

export async function exportVamPersonsFile(params: {
  format: 'csv' | 'json';
  search?: string;
  category?: string;
  includeArchived?: boolean;
}): Promise<{ blob: Blob; filename: string }> {
  const qs = new URLSearchParams();
  qs.set('format', params.format);
  if (params.search) qs.set('search', params.search);
  if (params.category && params.category !== 'all') qs.set('category', params.category);
  if (params.includeArchived) qs.set('includeArchived', 'true');

  const dateStamp = new Date().toISOString().slice(0, 10);
  const fallbackFilename = `nexora-persons-${dateStamp}.${params.format}`;

  const res = await fetch(`/api/vam/persons/export?${qs.toString()}`, {
    method: 'GET',
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    const errMsg = String(errData?.error || '');
    // Fallback if a backend instance has not yet restarted to register /persons/export
    // and routed /persons/export into /persons/:id ("Person not found").
    // Uses GET /api/vam/persons which enforces the exact same RBAC and masking.
    if (res.status === 404 && /person not found/i.test(errMsg)) {
      const listQs = new URLSearchParams();
      if (params.search) listQs.set('search', params.search);
      if (params.category && params.category !== 'all') listQs.set('category', params.category);
      if (params.includeArchived) listQs.set('includeArchived', 'true');
      const q = listQs.toString();
      const listData = await vamFetch<{ persons: VamPerson[] }>(`/persons${q ? `?${q}` : ''}`);
      return {
        blob: buildPersonsExportBlob(listData.persons || [], params.format, Boolean(params.includeArchived)),
        filename: fallbackFilename,
      };
    }
    throw new Error(errMsg || `Export failed (${res.status})`);
  }
  const cd = res.headers.get('Content-Disposition') || '';
  const match = /filename="?([^";]+)"?/i.exec(cd);
  const filename = match?.[1] || fallbackFilename;
  const blob = await res.blob();
  return { blob, filename };
}

export interface VamPersonImportRow {
  fullName: string;
  idType?: string;
  nationalId?: string;
  phone?: string;
  company?: string;
  category?: string;
  notes?: string;
}

export interface VamPersonImportResult {
  total: number;
  created: number;
  updated: number;
  skipped: number;
  errors: Array<{ row: number; reason: string }>;
}

export async function importVamPersons(payload: {
  persons: VamPersonImportRow[];
  updateExisting?: boolean;
}): Promise<{ result: VamPersonImportResult }> {
  return vamFetch('/persons/import', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchVamRequests(params?: {
  status?: string;
  buildingId?: string;
  departmentId?: string;
  date?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
}): Promise<{ requests: VamVisitRequest[] }> {
  const qs = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v && v !== 'all') qs.set(k, v);
  });
  const q = qs.toString();
  return vamFetch(`/requests${q ? `?${q}` : ''}`);
}

export async function createVamRequest(payload: {
  personId: string;
  hostUserId?: string;
  hostName: string;
  departmentId?: string;
  departmentName?: string;
  buildingId: string;
  entranceId?: string;
  visitDate: string;
  expectedArrival: string;
  expectedDeparture: string;
  purpose: string;
  notes?: string;
  hasVehicle?: boolean;
  vehiclePlate?: string;
  isDraft?: boolean;
  isUnscheduled?: boolean;
}): Promise<{ request: VamVisitRequest; pass?: VamAccessPass }> {
  return vamFetch('/requests', { method: 'POST', body: JSON.stringify(payload) });
}

export async function updateVamRequest(
  id: string,
  payload: {
    hostName?: string;
    departmentId?: string | null;
    departmentName?: string | null;
    buildingId?: string;
    entranceId?: string | null;
    visitDate?: string;
    expectedArrival?: string;
    expectedDeparture?: string;
    purpose?: string;
    notes?: string | null;
    hasVehicle?: boolean;
    vehiclePlate?: string | null;
  }
): Promise<{ request: VamVisitRequest }> {
  return vamFetch(`/requests/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) });
}

export async function decideVamRequest(
  id: string,
  decision: 'approved' | 'rejected' | 'cancelled',
  comment?: string
): Promise<{ request: VamVisitRequest; pass?: VamAccessPass }> {
  return vamFetch(`/requests/${encodeURIComponent(id)}/decide`, {
    method: 'POST',
    body: JSON.stringify({ decision, comment }),
  });
}

export async function reissueVamPass(requestId: string): Promise<{ pass: VamAccessPass }> {
  return vamFetch(`/requests/${encodeURIComponent(requestId)}/pass/reissue`, { method: 'POST' });
}

export async function verifyVamPass(token: string, buildingId?: string): Promise<{
  valid: boolean;
  reason: string;
  message: string;
  operationalAction?: string | null;
  restrictionType?: string | null;
  request?: VamVisitRequest;
}> {
  return vamFetch('/verify-pass', { method: 'POST', body: JSON.stringify({ token, buildingId }) });
}

export async function registerVamEntry(payload: {
  visitRequestId: string;
  entranceId?: string;
  observedPlate?: string;
  qrToken?: string;
  isManualCorrection?: boolean;
  correctionNote?: string;
}): Promise<{ request: VamVisitRequest; event: VamVisitEvent; plateMismatch: boolean }> {
  return vamFetch('/entry', { method: 'POST', body: JSON.stringify(payload) });
}

export async function registerVamExit(payload: {
  visitRequestId: string;
  entranceId?: string;
  observedPlate?: string;
  isManualCorrection?: boolean;
  correctionNote?: string;
}): Promise<{ request: VamVisitRequest; event: VamVisitEvent }> {
  return vamFetch('/exit', { method: 'POST', body: JSON.stringify(payload) });
}

export async function fetchVamEvents(params?: {
  eventType?: string;
  buildingId?: string;
  vehicleOnly?: boolean;
  search?: string;
  limit?: number;
}): Promise<{ events: VamVisitEvent[] }> {
  const qs = new URLSearchParams();
  if (params?.eventType && params.eventType !== 'all') qs.set('eventType', params.eventType);
  if (params?.buildingId && params.buildingId !== 'all') qs.set('buildingId', params.buildingId);
  if (params?.vehicleOnly) qs.set('vehicleOnly', 'true');
  if (params?.search) qs.set('search', params.search);
  if (params?.limit) qs.set('limit', String(params.limit));
  const q = qs.toString();
  return vamFetch(`/events${q ? `?${q}` : ''}`);
}

export async function fetchVamRestrictions(params?: {
  status?: string;
  search?: string;
}): Promise<{ restrictions: VamAccessRestriction[]; canViewReason: boolean }> {
  const qs = new URLSearchParams();
  if (params?.status && params.status !== 'all') qs.set('status', params.status);
  if (params?.search) qs.set('search', params.search);
  const q = qs.toString();
  return vamFetch(`/restrictions${q ? `?${q}` : ''}`);
}

export async function fetchVamRestrictionHistory(): Promise<{
  history: VamRestrictionHistoryEntry[];
  exceptions: VamExceptionalAuthorization[];
}> {
  return vamFetch('/restrictions/history');
}

export async function createVamRestriction(payload: {
  personId: string;
  restrictionType: 'temporary' | 'permanent';
  scope: 'building' | 'organization';
  buildingIds?: string[];
  startDate: string;
  endDate?: string;
  reasonCategory: string;
  confidentialReason?: string;
  operationalAction: string;
  autoApprove?: boolean;
}): Promise<{ restriction: VamAccessRestriction }> {
  return vamFetch('/restrictions', { method: 'POST', body: JSON.stringify(payload) });
}

export async function transitionVamRestriction(
  id: string,
  action: 'approve' | 'suspend' | 'resume' | 'cancel' | 'extend',
  payload?: { endDate?: string; notes?: string }
): Promise<{ restriction: VamAccessRestriction }> {
  return vamFetch(`/restrictions/${encodeURIComponent(id)}/transition`, {
    method: 'POST',
    body: JSON.stringify({ action, ...(payload || {}) }),
  });
}

export async function createVamException(
  restrictionId: string,
  payload: {
    buildingId: string;
    validFrom: string;
    validUntil: string;
    purpose: string;
    conditions?: string;
  }
): Promise<{ authorization: VamExceptionalAuthorization }> {
  return vamFetch(`/restrictions/${encodeURIComponent(restrictionId)}/exception`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchVamVehicles(search?: string): Promise<{ vehicles: VamVehicle[] }> {
  const q = search ? `?search=${encodeURIComponent(search)}` : '';
  return vamFetch(`/vehicles${q}`);
}

export async function saveVamVehicle(payload: Partial<VamVehicle>): Promise<{ vehicle: VamVehicle }> {
  if (payload.id) {
    return vamFetch(`/vehicles/${encodeURIComponent(payload.id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }
  return vamFetch('/vehicles', { method: 'POST', body: JSON.stringify(payload) });
}

export async function recordVamVehicleAccess(
  vehicleId: string,
  payload: {
    direction: 'entry' | 'exit';
    buildingId: string;
    entranceId?: string;
    observedPlate?: string;
    visitRequestId?: string;
  }
): Promise<{ event: VamVisitEvent; plateMismatch: boolean }> {
  return vamFetch(`/vehicles/${encodeURIComponent(vehicleId)}/access`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
