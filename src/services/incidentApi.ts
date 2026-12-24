import {
  IncActionStatus,
  IncActionType,
  IncAnalyticsReport,
  IncAssignment,
  IncCategory,
  IncConfidentiality,
  IncCorrectiveAction,
  IncDashboardSummary,
  IncEvidenceItem,
  IncImpact,
  IncIncident,
  IncInvestigationEntry,
  IncLogbookCategory,
  IncLogbookEntry,
  IncLogbookHistoryEntry,
  IncMetadata,
  IncPriority,
  IncSeverity,
  IncShift,
  IncShiftHandover,
  IncSource,
  IncStatus,
  IncStatusHistory,
  IncTimelineEvent,
} from '../types/incident';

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

async function incFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api/inc${path}`, {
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

export async function fetchIncMetadata(): Promise<IncMetadata> {
  return incFetch('/metadata');
}

export async function saveIncCategory(payload: Partial<IncCategory>): Promise<{ category: IncCategory }> {
  return incFetch('/categories', { method: 'POST', body: JSON.stringify(payload) });
}

export async function saveIncLogbookCategory(payload: Partial<IncLogbookCategory>): Promise<{ category: IncLogbookCategory }> {
  return incFetch('/logbook-categories', { method: 'POST', body: JSON.stringify(payload) });
}

export async function fetchIncDashboard(filters?: Record<string, string>): Promise<{ summary: IncDashboardSummary }> {
  const qs = new URLSearchParams();
  Object.entries(filters || {}).forEach(([k, v]) => {
    if (v && v !== 'all') qs.set(k, v);
  });
  const q = qs.toString();
  return incFetch(`/dashboard${q ? `?${q}` : ''}`);
}

export async function fetchIncAnalytics(): Promise<{ report: IncAnalyticsReport }> {
  return incFetch('/reports/analytics');
}

export async function fetchIncidents(params?: {
  scope?: 'all' | 'mine' | 'open' | 'review' | 'closed';
  search?: string;
  buildingId?: string;
  departmentId?: string;
  categoryId?: string;
  severity?: string;
  status?: string;
  source?: string;
  assignedTo?: string;
  dateFrom?: string;
  dateTo?: string;
}): Promise<{ incidents: IncIncident[] }> {
  const qs = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v && v !== 'all') qs.set(k, v);
  });
  const q = qs.toString();
  return incFetch(`/incidents${q ? `?${q}` : ''}`);
}

export async function fetchIncidentDetails(id: string): Promise<{
  incident: IncIncident;
  assignments: IncAssignment[];
  statusHistory: IncStatusHistory[];
  timeline: IncTimelineEvent[];
  investigations: IncInvestigationEntry[];
  evidence: IncEvidenceItem[];
  actions: IncCorrectiveAction[];
  linkedLogbookEntries: IncLogbookEntry[];
  allowedTransitions: IncStatus[];
}> {
  return incFetch(`/incidents/${encodeURIComponent(id)}`);
}

export async function createIncidentApi(payload: {
  title: string;
  categoryId: string;
  typeId?: string;
  description: string;
  incidentDate?: string;
  incidentTime?: string;
  buildingId: string;
  departmentId?: string;
  floorLocation?: string;
  severity?: IncSeverity;
  priority?: IncPriority;
  priorityOverrideReason?: string;
  impact?: IncImpact;
  confidentiality?: IncConfidentiality;
  source?: IncSource;
  affectedPerson?: string;
  witnesses?: string;
  suspectedIndividual?: string;
  assignedToUserId?: string;
  assignedToName?: string;
  expectedResolutionDate?: string;
  relatedAssetRef?: string;
  relatedVisitRequestId?: string;
  relatedVehicleId?: string;
  notes?: string;
  isDraft?: boolean;
}): Promise<{ incident: IncIncident }> {
  return incFetch('/incidents', { method: 'POST', body: JSON.stringify(payload) });
}

export async function updateIncidentApi(id: string, payload: Partial<IncIncident>): Promise<{ incident: IncIncident }> {
  return incFetch(`/incidents/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) });
}

export async function assignIncidentApi(
  id: string,
  payload: {
    assigneeUserId: string;
    assigneeName: string;
    departmentId?: string;
    expectedResolutionDate?: string;
    reason?: string;
    isReassign?: boolean;
  }
): Promise<{ incident: IncIncident }> {
  return incFetch(`/incidents/${encodeURIComponent(id)}/assign`, { method: 'POST', body: JSON.stringify(payload) });
}

export async function changeIncidentStatusApi(
  id: string,
  payload: { status: IncStatus; reason?: string; resolutionSummary?: string; closureNotes?: string; exceptionReason?: string }
): Promise<{ incident: IncIncident }> {
  return incFetch(`/incidents/${encodeURIComponent(id)}/status`, { method: 'POST', body: JSON.stringify(payload) });
}

export async function addInvestigationApi(
  incidentId: string,
  payload: { entryType: 'note' | 'witness_statement' | 'finding' | 'suspected_cause'; title?: string; content: string; isConfidential?: boolean }
): Promise<{ entry: IncInvestigationEntry }> {
  return incFetch(`/incidents/${encodeURIComponent(incidentId)}/investigations`, { method: 'POST', body: JSON.stringify(payload) });
}

export async function addEvidenceApi(
  incidentId: string,
  payload: { title: string; evidenceType: 'document' | 'image' | 'video_ref' | 'other'; description?: string; fileName?: string; fileRef?: string; isConfidential?: boolean }
): Promise<{ evidence: IncEvidenceItem }> {
  return incFetch(`/incidents/${encodeURIComponent(incidentId)}/evidence`, { method: 'POST', body: JSON.stringify(payload) });
}

export async function archiveEvidenceApi(evidenceId: string): Promise<{ evidence: IncEvidenceItem }> {
  return incFetch(`/evidence/${encodeURIComponent(evidenceId)}`, { method: 'DELETE' });
}

export async function fetchIncActions(params?: { incidentId?: string; status?: string; mine?: boolean }): Promise<{ actions: IncCorrectiveAction[] }> {
  const qs = new URLSearchParams();
  if (params?.incidentId) qs.set('incidentId', params.incidentId);
  if (params?.status && params.status !== 'all') qs.set('status', params.status);
  if (params?.mine) qs.set('mine', 'true');
  const q = qs.toString();
  return incFetch(`/actions${q ? `?${q}` : ''}`);
}

export async function createIncActionApi(payload: {
  incidentId: string;
  actionType: IncActionType;
  title: string;
  description?: string;
  responsibleUserId?: string;
  responsibleName?: string;
  dueDate?: string;
  priority?: IncPriority;
  isMandatory?: boolean;
}): Promise<{ action: IncCorrectiveAction }> {
  return incFetch('/actions', { method: 'POST', body: JSON.stringify(payload) });
}

export async function updateIncActionApi(
  id: string,
  payload: { status?: IncActionStatus; completionEvidence?: string; reviewResult?: string; responsibleUserId?: string; responsibleName?: string; dueDate?: string }
): Promise<{ action: IncCorrectiveAction }> {
  return incFetch(`/actions/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) });
}

export async function fetchLogbookEntries(params?: { date?: string; buildingId?: string; shift?: string; categoryId?: string; search?: string }): Promise<{ entries: IncLogbookEntry[] }> {
  const qs = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v && v !== 'all') qs.set(k, v);
  });
  const q = qs.toString();
  return incFetch(`/logbook${q ? `?${q}` : ''}`);
}

export async function fetchLogbookHistory(id: string): Promise<{ history: IncLogbookHistoryEntry[] }> {
  return incFetch(`/logbook/${encodeURIComponent(id)}/history`);
}

export async function createLogbookEntryApi(payload: {
  buildingId: string;
  location?: string;
  shift: IncShift;
  categoryId: string;
  entryDate?: string;
  entryTime?: string;
  title: string;
  description: string;
  relatedPeople?: string;
  requiresFollowup?: boolean;
}): Promise<{ entry: IncLogbookEntry }> {
  return incFetch('/logbook', { method: 'POST', body: JSON.stringify(payload) });
}

export async function editLogbookEntryApi(
  id: string,
  payload: { title?: string; description?: string; location?: string; relatedPeople?: string; requiresFollowup?: boolean }
): Promise<{ entry: IncLogbookEntry }> {
  return incFetch(`/logbook/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) });
}

export async function addLogbookFollowupApi(id: string, note: string, markCompleted: boolean): Promise<{ entry: IncLogbookEntry }> {
  return incFetch(`/logbook/${encodeURIComponent(id)}/followup`, { method: 'POST', body: JSON.stringify({ note, markCompleted }) });
}

export async function convertLogbookToIncidentApi(
  id: string,
  payload: { categoryId: string; severity?: IncSeverity; priority?: IncPriority; impact?: IncImpact; allowDuplicate?: boolean }
): Promise<{ entry: IncLogbookEntry; incident: IncIncident }> {
  return incFetch(`/logbook/${encodeURIComponent(id)}/convert`, { method: 'POST', body: JSON.stringify(payload) });
}

export async function archiveLogbookEntryApi(id: string): Promise<{ entry: IncLogbookEntry }> {
  return incFetch(`/logbook/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function fetchShiftHandovers(): Promise<{ handovers: IncShiftHandover[] }> {
  return incFetch('/handovers');
}

export async function createShiftHandoverApi(payload: {
  buildingId: string;
  outgoingShift: IncShift;
  incomingShift: IncShift;
  incomingUserId?: string;
  incomingUserName?: string;
  ongoingIssues?: string;
  openIncidentIds?: string[];
  outstandingTasks?: string;
  facilityObservations?: string;
  notesForNextShift?: string;
}): Promise<{ handover: IncShiftHandover }> {
  return incFetch('/handovers', { method: 'POST', body: JSON.stringify(payload) });
}

export async function acknowledgeShiftHandoverApi(id: string, notes: string): Promise<{ handover: IncShiftHandover }> {
  return incFetch(`/handovers/${encodeURIComponent(id)}/ack`, { method: 'POST', body: JSON.stringify({ notes }) });
}
