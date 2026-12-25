import { getAuthHeaders } from './settingsStorage';
import {
  SccAiInteractionLog,
  SccAiRecommendation,
  SccAiReportRecord,
  SccAiStatus,
  SccAlert,
  SccAlertPriority,
  SccAnalyticsBundle,
  SccBuildingOverview,
  SccDashboardConfig,
  SccDashboardPayload,
  SccEscalationRule,
  SccOperationsItem,
  SccPermissionKey,
  SccRiskAssessment,
  SccRiskIndicator,
  SccTimelineEvent,
  SccWidgetConfig,
} from '../types/commandCenter';

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...getAuthHeaders(),
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.success === false) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const commandCenterApi = {
  getMetadata: () =>
    apiJson<{
      success: boolean;
      buildings: Array<{ id: string; code: string; name: string; organizationId: string }>;
      assignableUsers: Array<{ id: string; username: string; fullName: string; role: string }>;
      permissions: Record<SccPermissionKey, boolean>;
      aiStatus: SccAiStatus;
    }>('/api/scc/metadata'),

  getDashboard: () =>
    apiJson<{ success: boolean; dashboard: SccDashboardPayload }>('/api/scc/dashboard'),

  saveDashboardConfig: (widgets: SccWidgetConfig[], scope: 'user' | 'org_default' = 'user') =>
    apiJson<{ success: boolean; config: SccDashboardConfig }>('/api/scc/dashboard/config', {
      method: 'POST',
      body: JSON.stringify({ widgets, scope }),
    }),

  getBuildings: () =>
    apiJson<{ success: boolean; buildings: SccBuildingOverview[] }>('/api/scc/buildings'),

  getTimeline: (params?: {
    buildingId?: string;
    module?: string;
    category?: string;
    severity?: string;
    status?: string;
    responsible?: string;
    search?: string;
    days?: number;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '' && v !== 'all') qs.set(k, String(v));
    });
    const q = qs.toString();
    return apiJson<{ success: boolean; events: SccTimelineEvent[] }>(`/api/scc/timeline${q ? `?${q}` : ''}`);
  },

  getOperations: () =>
    apiJson<{ success: boolean; items: SccOperationsItem[] }>('/api/scc/operations'),

  syncAlerts: () =>
    apiJson<{ success: boolean; created: number; updated: number; escalated: number }>('/api/scc/alerts/sync', {
      method: 'POST',
    }),

  getAlerts: (params?: {
    view?: 'all' | 'critical' | 'mine';
    status?: string;
    severity?: string;
    priority?: string;
    module?: string;
    buildingId?: string;
    search?: string;
  }) => {
    const qs = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '' && v !== 'all') qs.set(k, String(v));
    });
    const q = qs.toString();
    return apiJson<{ success: boolean; alerts: SccAlert[] }>(`/api/scc/alerts${q ? `?${q}` : ''}`);
  },

  transitionAlert: (
    id: string,
    payload: {
      action: 'acknowledge' | 'assign' | 'in_progress' | 'escalate' | 'resolve' | 'close' | 'reopen' | 'note';
      note?: string;
      assignedUserId?: string;
      assignedUserName?: string;
      priority?: SccAlertPriority;
    }
  ) =>
    apiJson<{ success: boolean; alert: SccAlert }>(`/api/scc/alerts/${encodeURIComponent(id)}/transition`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getEscalationRules: () =>
    apiJson<{ success: boolean; rules: SccEscalationRule[] }>('/api/scc/escalation-rules'),

  saveEscalationRule: (rule: Partial<SccEscalationRule> & { name: string }) =>
    apiJson<{ success: boolean; rule: SccEscalationRule }>('/api/scc/escalation-rules', {
      method: 'POST',
      body: JSON.stringify(rule),
    }),

  deleteEscalationRule: (id: string) =>
    apiJson<{ success: boolean }>(`/api/scc/escalation-rules/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getRisks: (days = 30) =>
    apiJson<{
      success: boolean;
      periodDays: number;
      overallScore: number;
      indicators: SccRiskIndicator[];
      history: SccRiskAssessment[];
    }>(`/api/scc/risks?days=${days}`),

  runRiskAssessment: (periodDays = 30) =>
    apiJson<{ success: boolean; assessment: SccRiskAssessment }>('/api/scc/risks/assess', {
      method: 'POST',
      body: JSON.stringify({ periodDays }),
    }),

  getAnalytics: (days = 30, buildingId?: string) => {
    const qs = new URLSearchParams({ days: String(days) });
    if (buildingId && buildingId !== 'all') qs.set('buildingId', buildingId);
    return apiJson<{ success: boolean; analytics: SccAnalyticsBundle }>(`/api/scc/analytics?${qs.toString()}`);
  },

  downloadAnalyticsExport: async (format: 'csv' | 'json', days = 30, buildingId?: string) => {
    const qs = new URLSearchParams({ format, days: String(days) });
    if (buildingId && buildingId !== 'all') qs.set('buildingId', buildingId);
    const res = await fetch(`/api/scc/analytics/export?${qs.toString()}`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error || `Export failed (${res.status})`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexora-scc-analytics.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  getAiStatus: () => apiJson<{ success: boolean; status: SccAiStatus }>('/api/scc/ai/status'),

  askAi: (payload: { question: string; language: 'fa' | 'en'; buildingId?: string; periodDays?: number }) =>
    apiJson<{
      success: boolean;
      answer: string;
      model: string;
      contextGeneratedAt: string;
      dataSources: string[];
    }>('/api/scc/ai/ask', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAiLogs: () => apiJson<{ success: boolean; logs: SccAiInteractionLog[] }>('/api/scc/ai/logs'),

  getAiReports: () => apiJson<{ success: boolean; reports: SccAiReportRecord[] }>('/api/scc/ai/reports'),

  generateAiReport: (payload: {
    reportType: SccAiReportRecord['reportType'];
    periodDays: number;
    buildingId?: string;
    buildingName?: string;
    customFocus?: string;
    language: 'fa' | 'en';
  }) =>
    apiJson<{ success: boolean; report: SccAiReportRecord }>('/api/scc/ai/reports/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAiRecommendations: () =>
    apiJson<{ success: boolean; recommendations: SccAiRecommendation[] }>('/api/scc/ai/recommendations'),

  generateAiRecommendations: (payload: {
    periodDays: number;
    buildingId?: string;
    buildingName?: string;
    language: 'fa' | 'en';
  }) =>
    apiJson<{ success: boolean; recommendations: SccAiRecommendation[] }>('/api/scc/ai/recommendations/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  reviewAiRecommendation: (
    id: string,
    payload: { reviewStatus: 'approved_for_followup' | 'dismissed' | 'pending_review'; reviewNote?: string }
  ) =>
    apiJson<{ success: boolean; recommendation: SccAiRecommendation }>(
      `/api/scc/ai/recommendations/${encodeURIComponent(id)}/review`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
};
