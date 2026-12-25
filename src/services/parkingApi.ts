import {
  PrkArea,
  PrkAssignment,
  PrkDashboardSummary,
  PrkEventType,
  PrkMetadata,
  PrkOccupancyEvent,
  PrkOccupancySource,
  PrkOccupancyStatus,
  PrkParkingType,
  PrkPermission,
  PrkPermissionType,
  PrkReservation,
  PrkSpace,
  PrkViolation,
  PrkViolationStatus,
  PrkViolationType,
  PrkZone,
} from '../types/parking';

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

async function prkFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api/prk${path}`, {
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

export const fetchPrkMetadata = (): Promise<PrkMetadata> => prkFetch('/metadata');

export const fetchPrkDashboard = (filters?: Record<string, string>): Promise<{ summary: PrkDashboardSummary }> => {
  const qs = new URLSearchParams();
  Object.entries(filters || {}).forEach(([k, v]) => {
    if (v && v !== 'all') qs.set(k, v);
  });
  const q = qs.toString();
  return prkFetch(`/dashboard${q ? `?${q}` : ''}`);
};

export const fetchPrkAreas = (filters?: Record<string, string>): Promise<{ areas: PrkArea[] }> => {
  const qs = new URLSearchParams();
  Object.entries(filters || {}).forEach(([k, v]) => {
    if (v && v !== 'all') qs.set(k, v);
  });
  const q = qs.toString();
  return prkFetch(`/areas${q ? `?${q}` : ''}`);
};

export const savePrkArea = (payload: Partial<PrkArea>): Promise<{ area: PrkArea }> =>
  prkFetch('/areas', { method: 'POST', body: JSON.stringify(payload) });

export const fetchPrkParkingTypes = (): Promise<{ parkingTypes: PrkParkingType[] }> =>
  prkFetch('/parking-types');

export const savePrkParkingType = (payload: Partial<PrkParkingType>): Promise<{ parkingType: PrkParkingType }> =>
  prkFetch('/parking-types', { method: 'POST', body: JSON.stringify(payload) });

export const deletePrkParkingType = (id: string): Promise<{ parkingType: PrkParkingType }> =>
  prkFetch(`/parking-types/${encodeURIComponent(id)}`, { method: 'DELETE' });

export const fetchPrkZones = (areaId?: string): Promise<{ zones: PrkZone[] }> =>
  prkFetch(`/zones${areaId ? `?areaId=${encodeURIComponent(areaId)}` : ''}`);

export const savePrkZone = (payload: Partial<PrkZone>): Promise<{ zone: PrkZone }> =>
  prkFetch('/zones', { method: 'POST', body: JSON.stringify(payload) });

export const fetchPrkSpaces = (filters?: Record<string, string>): Promise<{ spaces: PrkSpace[] }> => {
  const qs = new URLSearchParams();
  Object.entries(filters || {}).forEach(([k, v]) => {
    if (v && v !== 'all') qs.set(k, v);
  });
  const q = qs.toString();
  return prkFetch(`/spaces${q ? `?${q}` : ''}`);
};

export const savePrkSpace = (payload: Partial<PrkSpace>): Promise<{ space: PrkSpace }> =>
  prkFetch('/spaces', { method: 'POST', body: JSON.stringify(payload) });

export const fetchPrkPermissions = (filters?: Record<string, string>): Promise<{ permissions: PrkPermission[] }> => {
  const qs = new URLSearchParams();
  Object.entries(filters || {}).forEach(([k, v]) => {
    if (v && v !== 'all') qs.set(k, v);
  });
  const q = qs.toString();
  return prkFetch(`/permissions${q ? `?${q}` : ''}`);
};

export const createPrkPermission = (payload: {
  subjectType: 'employee' | 'visitor' | 'contractor';
  personId?: string;
  userId?: string;
  personName: string;
  vehicleIds?: string[];
  vehiclePlates?: string[];
  visitRequestId?: string;
  organizationId: string;
  buildingId: string;
  areaId: string;
  permissionType: PrkPermissionType;
  startDate: string;
  endDate?: string;
  allowedDays?: number[];
  allowedTimeFrom?: string;
  allowedTimeTo?: string;
  maxSimultaneousVehicles?: number;
  allowVisitExpiryException?: boolean;
  notes?: string;
  autoApprove?: boolean;
}): Promise<{ permission: PrkPermission }> =>
  prkFetch('/permissions', { method: 'POST', body: JSON.stringify(payload) });

export const decidePrkPermission = (
  id: string,
  action: 'approve' | 'reject' | 'suspend' | 'revoke' | 'reactivate',
  reason?: string
): Promise<{ permission: PrkPermission }> =>
  prkFetch(`/permissions/${encodeURIComponent(id)}/decision`, {
    method: 'POST',
    body: JSON.stringify({ action, reason }),
  });

export const fetchPrkAssignments = (filters?: Record<string, string>): Promise<{ assignments: PrkAssignment[] }> => {
  const qs = new URLSearchParams();
  Object.entries(filters || {}).forEach(([k, v]) => {
    if (v && v !== 'all') qs.set(k, v);
  });
  const q = qs.toString();
  return prkFetch(`/assignments${q ? `?${q}` : ''}`);
};

export const createPrkAssignment = (payload: {
  spaceId: string;
  personId?: string;
  personName: string;
  vehicleId?: string;
  licensePlate?: string;
  permissionId?: string;
  allocationMethod: 'admin_direct' | 'employee_request';
  startDate: string;
  endDate?: string;
  isTemporary?: boolean;
  notes?: string;
  releaseExistingOnReassign?: boolean;
}): Promise<{ assignment: PrkAssignment }> =>
  prkFetch('/assignments', { method: 'POST', body: JSON.stringify(payload) });

export const actOnPrkAssignment = (
  id: string,
  action: 'approve' | 'reject' | 'release',
  reason?: string
): Promise<{ assignment: PrkAssignment }> =>
  prkFetch(`/assignments/${encodeURIComponent(id)}/action`, {
    method: 'POST',
    body: JSON.stringify({ action, reason }),
  });

export const fetchPrkReservations = (filters?: Record<string, string>): Promise<{ reservations: PrkReservation[] }> => {
  const qs = new URLSearchParams();
  Object.entries(filters || {}).forEach(([k, v]) => {
    if (v && v !== 'all') qs.set(k, v);
  });
  const q = qs.toString();
  return prkFetch(`/reservations${q ? `?${q}` : ''}`);
};

export const createPrkReservation = (payload: {
  areaId: string;
  spaceId?: string;
  personId?: string;
  personName: string;
  vehicleId?: string;
  licensePlate?: string;
  requestedDate: string;
  startTime: string;
  endTime: string;
  parkingType: 'dedicated' | 'shared' | 'visitor' | 'ev_charging' | 'accessible';
  notes?: string;
  autoApprove?: boolean;
}): Promise<{ reservation: PrkReservation }> =>
  prkFetch('/reservations', { method: 'POST', body: JSON.stringify(payload) });

export const actOnPrkReservation = (
  id: string,
  action: 'approve' | 'reject' | 'cancel' | 'complete',
  note?: string
): Promise<{ reservation: PrkReservation }> =>
  prkFetch(`/reservations/${encodeURIComponent(id)}/action`, {
    method: 'POST',
    body: JSON.stringify({ action, note }),
  });

export const validatePrkVehicle = (params: {
  plate?: string;
  person?: string;
  areaId?: string;
}): Promise<{
  authorized: boolean;
  reason: string;
  vehicle: any;
  person: any;
  permission: PrkPermission | null;
  assignment: PrkAssignment | null;
  assignedSpace: PrkSpace | null;
}> => {
  const qs = new URLSearchParams();
  if (params.plate) qs.set('plate', params.plate);
  if (params.person) qs.set('person', params.person);
  if (params.areaId && params.areaId !== 'all') qs.set('areaId', params.areaId);
  return prkFetch(`/validate?${qs.toString()}`);
};

export const fetchPrkEvents = (filters?: Record<string, string>): Promise<{ events: PrkOccupancyEvent[] }> => {
  const qs = new URLSearchParams();
  Object.entries(filters || {}).forEach(([k, v]) => {
    if (v && v !== 'all') qs.set(k, v);
  });
  const q = qs.toString();
  return prkFetch(`/events${q ? `?${q}` : ''}`);
};

export const recordPrkEvent = (payload: {
  eventType: PrkEventType;
  areaId: string;
  spaceId?: string;
  vehicleId?: string;
  licensePlate?: string;
  personId?: string;
  personName?: string;
  permissionId?: string;
  assignmentId?: string;
  reservationId?: string;
  visitRequestId?: string;
  occupancyStatusAfter?: PrkOccupancyStatus;
  occupancySource?: PrkOccupancySource;
  validationResult?: 'allowed' | 'denied' | 'warning';
  validationReason?: string;
  notes?: string;
}): Promise<{ event: PrkOccupancyEvent }> =>
  prkFetch('/events', { method: 'POST', body: JSON.stringify(payload) });

export const fetchPrkViolations = (filters?: Record<string, string>): Promise<{ violations: PrkViolation[] }> => {
  const qs = new URLSearchParams();
  Object.entries(filters || {}).forEach(([k, v]) => {
    if (v && v !== 'all') qs.set(k, v);
  });
  const q = qs.toString();
  return prkFetch(`/violations${q ? `?${q}` : ''}`);
};

export const createPrkViolation = (payload: {
  areaId: string;
  spaceId?: string;
  vehicleId?: string;
  licensePlate: string;
  personId?: string;
  personName?: string;
  permissionId?: string;
  assignmentId?: string;
  reservationId?: string;
  violationType: PrkViolationType;
  severity?: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  evidence?: Array<{ name: string; note?: string; url?: string }>;
}): Promise<{ violation: PrkViolation }> =>
  prkFetch('/violations', { method: 'POST', body: JSON.stringify(payload) });

export const resolvePrkViolation = (
  id: string,
  payload: { status: PrkViolationStatus; followupAction?: string; resolutionDetails?: string }
): Promise<{ violation: PrkViolation }> =>
  prkFetch(`/violations/${encodeURIComponent(id)}/resolve`, { method: 'POST', body: JSON.stringify(payload) });

export const fetchPrkReports = (type: string): Promise<{
  reportType: string;
  rows: any[];
  summary: PrkDashboardSummary;
  areas: PrkArea[];
}> => prkFetch(`/reports?type=${encodeURIComponent(type)}`);
