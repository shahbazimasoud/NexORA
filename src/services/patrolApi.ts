import {
  PatAssignment,
  PatCheckpoint,
  PatCheckpointEvent,
  PatDashboardSummary,
  PatExecution,
  PatMetadata,
  PatObservation,
  PatObservationCategory,
  PatRoute,
  PatSchedule,
  PatTemplate,
  PatToleranceRule,
  PatVerificationMethod,
} from '../types/patrol';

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

async function patFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api/pat${path}`, {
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

export const fetchPatMetadata = (): Promise<PatMetadata> => patFetch('/metadata');
export const fetchPatDashboard = (): Promise<{ summary: PatDashboardSummary }> => patFetch('/dashboard');
export const savePatTolerance = (payload: Partial<PatToleranceRule>): Promise<{ tolerance: PatToleranceRule }> =>
  patFetch('/tolerance', { method: 'PUT', body: JSON.stringify(payload) });

export const fetchPatCheckpoints = (buildingId?: string): Promise<{ checkpoints: PatCheckpoint[] }> =>
  patFetch(`/checkpoints${buildingId ? `?buildingId=${encodeURIComponent(buildingId)}` : ''}`);
export const savePatCheckpoint = (payload: Partial<PatCheckpoint>): Promise<{ checkpoint: PatCheckpoint }> =>
  patFetch('/checkpoints', { method: 'POST', body: JSON.stringify(payload) });
export const rotatePatCheckpointQr = (id: string): Promise<{ referenceCode: string; qrIssuedToken: string }> =>
  patFetch(`/checkpoints/${encodeURIComponent(id)}/rotate-qr`, { method: 'POST' });

export const fetchPatRoutes = (buildingId?: string): Promise<{ routes: PatRoute[] }> =>
  patFetch(`/routes${buildingId ? `?buildingId=${encodeURIComponent(buildingId)}` : ''}`);
export const savePatRoute = (payload: Partial<PatRoute>): Promise<{ route: PatRoute }> =>
  patFetch('/routes', { method: 'POST', body: JSON.stringify(payload) });

export const fetchPatTemplates = (): Promise<{ templates: PatTemplate[] }> => patFetch('/templates');
export const savePatTemplate = (payload: Partial<PatTemplate>): Promise<{ template: PatTemplate }> =>
  patFetch('/templates', { method: 'POST', body: JSON.stringify(payload) });

export const fetchPatSchedules = (filters?: { date?: string; status?: string }): Promise<{ schedules: PatSchedule[] }> => {
  const qs = new URLSearchParams();
  if (filters?.date) qs.set('date', filters.date);
  if (filters?.status && filters.status !== 'all') qs.set('status', filters.status);
  const q = qs.toString();
  return patFetch(`/schedules${q ? `?${q}` : ''}`);
};
export const createPatSchedule = (payload: any): Promise<{ schedule: PatSchedule }> =>
  patFetch('/schedules', { method: 'POST', body: JSON.stringify(payload) });
export const fetchPatAssignments = (): Promise<{ assignments: PatAssignment[] }> => patFetch('/assignments');
export const managePatAssignment = (scheduleId: string, payload: any): Promise<{ schedule: PatSchedule }> =>
  patFetch(`/schedules/${encodeURIComponent(scheduleId)}/assignment`, { method: 'POST', body: JSON.stringify(payload) });

export const fetchPatExecutions = (status?: string): Promise<{ executions: PatExecution[] }> =>
  patFetch(`/executions${status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : ''}`);
export const fetchPatExecutionDetail = (id: string): Promise<{
  execution: PatExecution;
  route: PatRoute | null;
  checkpoints: any[];
  events: PatCheckpointEvent[];
  observations: PatObservation[];
}> => patFetch(`/executions/${encodeURIComponent(id)}`);
export const startPatExecution = (payload: {
  scheduleId?: string;
  routeId: string;
  startLocation?: string;
  deviceInfo?: string;
  notes?: string;
}): Promise<{ execution: PatExecution }> =>
  patFetch('/executions/start', { method: 'POST', body: JSON.stringify(payload) });
export const verifyPatCheckpoint = (
  executionId: string,
  payload: {
    checkpointId: string;
    verificationMethod: PatVerificationMethod;
    qrToken?: string;
    gpsLat?: number;
    gpsLng?: number;
    gpsAccuracyMeters?: number;
    overrideReason?: string;
    notes?: string;
  }
): Promise<{ event: PatCheckpointEvent }> =>
  patFetch(`/executions/${encodeURIComponent(executionId)}/verify-checkpoint`, { method: 'POST', body: JSON.stringify(payload) });
export const finishPatExecution = (id: string, payload: { action: 'complete' | 'cancel' | 'mark_missed'; reason?: string }): Promise<{ execution: PatExecution }> =>
  patFetch(`/executions/${encodeURIComponent(id)}/finish`, { method: 'POST', body: JSON.stringify(payload) });

export const fetchPatObservations = (): Promise<{ observations: PatObservation[] }> => patFetch('/observations');
export const createPatObservation = (payload: {
  executionId?: string;
  checkpointId?: string;
  organizationId: string;
  buildingId: string;
  category: PatObservationCategory;
  severity?: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  followUpRequired?: boolean;
}): Promise<{ observation: PatObservation }> =>
  patFetch('/observations', { method: 'POST', body: JSON.stringify(payload) });
export const convertPatObservationToIncident = (id: string): Promise<{ observation: PatObservation; incidentId: string; incidentRef: string }> =>
  patFetch(`/observations/${encodeURIComponent(id)}/convert-incident`, { method: 'POST' });

export const fetchPatReports = (type: string): Promise<{ reportType: string; rows: any[]; summary: PatDashboardSummary }> =>
  patFetch(`/reports?type=${encodeURIComponent(type)}`);
