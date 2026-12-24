import {
  EmgAccountabilityRecord,
  EmgAlert,
  EmgAlertChannel,
  EmgAssemblyPoint,
  EmgAssignment,
  EmgCorrectiveAction,
  EmgDashboardSummary,
  EmgDrill,
  EmgEvacuationRoute,
  EmgEvent,
  EmgPermissionKey,
  EmgPlan,
  EmgResponseTeam,
  EmgReview,
  EmgScenario,
  EmgTimelineEntry,
} from '../types/emergency';

const OFFLINE_QUEUE_KEY = 'nexora_emg_offline_queue_v1';

export interface EmgOfflineQueueItem {
  clientEventId: string;
  eventId: string;
  kind: 'accountability' | 'note';
  payload: any;
  createdAt: string;
}

export function getOfflineQueue(): EmgOfflineQueueItem[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineItem(item: Omit<EmgOfflineQueueItem, 'clientEventId' | 'createdAt'>): EmgOfflineQueueItem {
  const full: EmgOfflineQueueItem = {
    ...item,
    clientEventId: `off-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
  };
  const q = getOfflineQueue();
  q.push(full);
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(q));
  return full;
}

export function saveOfflineQueue(items: EmgOfflineQueueItem[]) {
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items));
}

function getAuthHeaders(): HeadersInit {
  const token =
    localStorage.getItem('nettopology_auth_token_v1') ||
    sessionStorage.getItem('nettopology_auth_token_v1') ||
    localStorage.getItem('nettopology_auth_token') ||
    sessionStorage.getItem('nettopology_auth_token') ||
    localStorage.getItem('auth_token') ||
    localStorage.getItem('token') ||
    localStorage.getItem('authToken') ||
    sessionStorage.getItem('token') ||
    '';
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function req<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: { ...getAuthHeaders(), ...(options?.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.success === false) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface EmgMetadata {
  organizations: Array<{ id: string; name: string }>;
  buildings: Array<{ id: string; name: string; organizationId?: string }>;
  departments: Array<{ id: string; name: string }>;
  users: Array<{ id: string; username: string; fullName: string; role: string; email?: string | null }>;
  supportedChannels: Array<{ channel: EmgAlertChannel; enabled: boolean; reasonFa: string; reasonEn: string }>;
  safetySystemDisclaimer: { fa: string; en: string };
  permissions: Record<EmgPermissionKey, boolean>;
}

export const emergencyApi = {
  getMetadata: () => req<EmgMetadata & { success: true }>('/api/emg/metadata'),
  getDashboard: () => req<{ summary: EmgDashboardSummary }>('/api/emg/dashboard'),

  listPlans: (params?: { buildingId?: string; status?: string; category?: string }) => {
    const qs = new URLSearchParams();
    if (params?.buildingId && params.buildingId !== 'all') qs.set('buildingId', params.buildingId);
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    if (params?.category && params.category !== 'all') qs.set('category', params.category);
    return req<{ plans: EmgPlan[] }>(`/api/emg/plans${qs.toString() ? `?${qs}` : ''}`);
  },
  savePlan: (body: any) => req<{ plan: EmgPlan }>('/api/emg/plans', { method: 'POST', body: JSON.stringify(body) }),
  setPlanStatus: (id: string, status: string) =>
    req<{ plan: EmgPlan }>(`/api/emg/plans/${id}/status`, { method: 'POST', body: JSON.stringify({ status }) }),

  listScenarios: () => req<{ scenarios: EmgScenario[] }>('/api/emg/scenarios'),
  saveScenario: (body: any) =>
    req<{ scenario: EmgScenario }>('/api/emg/scenarios', { method: 'POST', body: JSON.stringify(body) }),

  listAssemblyPoints: () => req<{ assemblyPoints: EmgAssemblyPoint[] }>('/api/emg/assembly-points'),
  saveAssemblyPoint: (body: any) =>
    req<{ assemblyPoint: EmgAssemblyPoint }>('/api/emg/assembly-points', { method: 'POST', body: JSON.stringify(body) }),

  listRoutes: () => req<{ routes: EmgEvacuationRoute[] }>('/api/emg/routes'),
  saveRoute: (body: any) =>
    req<{ route: EmgEvacuationRoute }>('/api/emg/routes', { method: 'POST', body: JSON.stringify(body) }),
  updateRouteAvailability: (id: string, availabilityStatus: string, notes?: string) =>
    req<{ route: EmgEvacuationRoute }>(`/api/emg/routes/${id}/availability`, {
      method: 'POST',
      body: JSON.stringify({ availabilityStatus, notes }),
    }),

  listTeams: () => req<{ teams: EmgResponseTeam[] }>('/api/emg/teams'),
  saveTeam: (body: any) =>
    req<{ team: EmgResponseTeam }>('/api/emg/teams', { method: 'POST', body: JSON.stringify(body) }),

  listEvents: (params?: { status?: string; activeOnly?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    if (params?.activeOnly) qs.set('activeOnly', 'true');
    return req<{ events: EmgEvent[] }>(`/api/emg/events${qs.toString() ? `?${qs}` : ''}`);
  },
  getEventDetail: (id: string) =>
    req<{
      event: EmgEvent;
      scenario: EmgScenario | null;
      assignments: EmgAssignment[];
      alerts: EmgAlert[];
      accountability: EmgAccountabilityRecord[];
      timeline: EmgTimelineEntry[];
      review: EmgReview | null;
      correctiveActions: EmgCorrectiveAction[];
    }>(`/api/emg/events/${id}`),
  createEvent: (body: any) =>
    req<{ event: EmgEvent }>('/api/emg/events', { method: 'POST', body: JSON.stringify(body) }),
  transitionEvent: (id: string, body: any) =>
    req<{ event: EmgEvent }>(`/api/emg/events/${id}/status`, { method: 'POST', body: JSON.stringify(body) }),
  addTimelineNote: (id: string, body: any) =>
    req<{ entry: EmgTimelineEntry }>(`/api/emg/events/${id}/timeline`, { method: 'POST', body: JSON.stringify(body) }),
  assignTeam: (id: string, body: any) =>
    req<{ assignment: EmgAssignment }>(`/api/emg/events/${id}/assignments`, { method: 'POST', body: JSON.stringify(body) }),
  updateAssignmentStatus: (id: string, status: string, notes?: string) =>
    req<{ assignment: EmgAssignment }>(`/api/emg/assignments/${id}/status`, {
      method: 'POST',
      body: JSON.stringify({ status, notes }),
    }),
  linkIncident: (id: string, body?: { incidentId?: string; incidentCode?: string }) =>
    req<{ event: EmgEvent; alreadyLinked: boolean }>(`/api/emg/events/${id}/link-incident`, {
      method: 'POST',
      body: JSON.stringify(body || {}),
    }),

  listAlerts: (params?: { eventId?: string; drillId?: string; isDrill?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.eventId) qs.set('eventId', params.eventId);
    if (params?.drillId) qs.set('drillId', params.drillId);
    if (typeof params?.isDrill === 'boolean') qs.set('isDrill', String(params.isDrill));
    return req<{ alerts: EmgAlert[] }>(`/api/emg/alerts${qs.toString() ? `?${qs}` : ''}`);
  },
  createAlert: (body: any) =>
    req<{ alert: EmgAlert }>('/api/emg/alerts', { method: 'POST', body: JSON.stringify(body) }),
  ackAlert: (id: string, note?: string, clientEventId?: string) =>
    req<{ ack: any }>(`/api/emg/alerts/${id}/ack`, {
      method: 'POST',
      body: JSON.stringify({ note, clientEventId }),
    }),

  importVamAccountability: (eventId: string) =>
    req<{ added: number; total: number; warning: string }>(
      `/api/emg/events/${eventId}/accountability/import-vam`,
      { method: 'POST' }
    ),
  saveAccountability: (eventId: string, body: any) =>
    req<{ record: EmgAccountabilityRecord }>(`/api/emg/events/${eventId}/accountability`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  listDrills: () => req<{ drills: EmgDrill[] }>('/api/emg/drills'),
  saveDrill: (body: any) =>
    req<{ drill: EmgDrill }>('/api/emg/drills', { method: 'POST', body: JSON.stringify(body) }),
  addDrillObservation: (drillId: string, body: any) =>
    req<{ observation: any; correctiveAction?: EmgCorrectiveAction }>(
      `/api/emg/drills/${drillId}/observations`,
      { method: 'POST', body: JSON.stringify(body) }
    ),

  listReviews: () => req<{ reviews: EmgReview[] }>('/api/emg/reviews'),
  saveReview: (body: any) =>
    req<{ review: EmgReview }>('/api/emg/reviews', { method: 'POST', body: JSON.stringify(body) }),

  listCorrectiveActions: () => req<{ correctiveActions: EmgCorrectiveAction[] }>('/api/emg/corrective-actions'),
  saveCorrectiveAction: (body: any) =>
    req<{ correctiveAction: EmgCorrectiveAction }>('/api/emg/corrective-actions', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getReportRows: (type: string) => req<{ rows: any[] }>(`/api/emg/reports/${type}`),

  syncOfflineQueue: async () => {
    const queue = getOfflineQueue();
    if (queue.length === 0) return { synced: 0, remaining: 0 };
    const remaining: EmgOfflineQueueItem[] = [];
    let synced = 0;
    for (const item of queue) {
      try {
        if (item.kind === 'accountability') {
          await req(`/api/emg/events/${item.eventId}/accountability`, {
            method: 'POST',
            body: JSON.stringify({
              ...item.payload,
              confirmationSource: 'offline_sync',
              clientEventId: item.clientEventId,
            }),
          });
        } else {
          await req(`/api/emg/events/${item.eventId}/timeline`, {
            method: 'POST',
            body: JSON.stringify({
              ...item.payload,
              source: 'offline_sync',
              clientEventId: item.clientEventId,
            }),
          });
        }
        synced++;
      } catch {
        remaining.push(item);
      }
    }
    saveOfflineQueue(remaining);
    return { synced, remaining: remaining.length };
  },
};
