import { getAuthHeaders } from './settingsStorage';
import {
  MyWorkViewKey,
  WfAdAttributeMapping,
  WfApprovalPolicy,
  WfDecisionAction,
  WfDelegation,
  WfDepartmentHeadConfig,
  WfMyWorkSummary,
  WfOrgUnitExt,
  WfPriority,
  WfResubmissionPolicy,
  WfSlaConfig,
  WfStageConfig,
  WfTask,
  WfWorkflowDefinition,
  WfWorkflowInstance,
  WfWorkflowVersion,
} from '../types/workflow';

async function apiFetch<T = any>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      ...getAuthHeaders(),
      ...(options?.headers || {}),
    },
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.success === false) {
    const err: any = new Error(data?.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.code = data?.code;
    throw err;
  }
  return data as T;
}

export interface WfDirectoryUser {
  userId: string;
  username: string;
  displayName: string;
  email?: string;
  userType: 'local' | 'ad';
  role?: string;
  status: string;
  departmentId?: string | null;
  departmentName?: string | null;
  positionTitle?: string | null;
  managerUserId?: string | null;
  managerUsername?: string | null;
  managerDisplayName?: string | null;
  buildingIds: string[];
  isDepartmentHead?: boolean;
  allowMissingDepartmentException?: boolean;
  missingDepartmentReason?: string | null;
  adDistinguishedName?: string | null;
  adOrganizationalUnit?: string | null;
  adManagerRaw?: string | null;
  locallyManagedFields?: string[];
  isSuperAdmin?: boolean;
  pendingCount?: number;
  history?: any[];
}

export interface WfMetadataResponse {
  success: true;
  organizations: Array<{ id: string; name: string; code?: string }>;
  buildings: Array<{ id: string; name: string; organizationId?: string }>;
  departments: Array<{ id: string; name: string; organizationId?: string }>;
  orgUnits: WfOrgUnitExt[];
  departmentHeads: WfDepartmentHeadConfig[];
  adMapping: WfAdAttributeMapping;
  slaConfig: WfSlaConfig;
  users: WfDirectoryUser[];
  groups: Array<{ id: string; name: string; color?: string }>;
  definitions: WfWorkflowDefinition[];
  versions: WfWorkflowVersion[];
  policies: WfApprovalPolicy[];
  canManageTemplates: boolean;
  canManageMatrix: boolean;
  canManageOrg: boolean;
  canManageAdMapping: boolean;
  canManageSla: boolean;
}

export interface WfMyWorkResponse {
  success: true;
  items: WfWorkflowInstance[];
  tasks: WfTask[];
  total: number;
  page: number;
  pageSize: number;
  summary: WfMyWorkSummary;
}

export const workflowApi = {
  getMe: () => apiFetch<{ success: true; actor: any; summary: WfMyWorkSummary }>('/api/wf/me'),
  getMetadata: () => apiFetch<WfMetadataResponse>('/api/wf/metadata'),

  queryMyWork: (params: {
    view?: MyWorkViewKey;
    search?: string;
    sourceModule?: string;
    requestType?: string;
    departmentId?: string;
    buildingId?: string;
    priority?: string;
    status?: string;
    overdueOnly?: boolean;
    assignee?: string;
    dateFrom?: string;
    dateTo?: string;
    sortBy?: 'submittedAt' | 'dueAt' | 'priority' | 'requestNumber';
    sortDir?: 'asc' | 'desc';
    page?: number;
    pageSize?: number;
  }) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        sp.set(k, String(v));
      }
    });
    return apiFetch<WfMyWorkResponse>(`/api/wf/my-work?${sp.toString()}`);
  },

  getInstance: (id: string) =>
    apiFetch<{ success: true; instance: WfWorkflowInstance }>(`/api/wf/instances/${encodeURIComponent(id)}`),

  initiateWorkflow: (payload: {
    sourceModule: string;
    sourceRecordId?: string;
    sourceRecordRef?: string;
    requestType: string;
    title: string;
    description?: string;
    departmentId?: string | null;
    buildingId?: string | null;
    priority?: WfPriority;
    attributes?: Record<string, any>;
    watcherUserIds?: string[];
    operationalStatus?: string;
    workflowDefinitionId?: string;
  }) =>
    apiFetch<{ success: true; instance: WfWorkflowInstance }>('/api/wf/instances', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  performAction: (
    instanceId: string,
    payload: {
      action: WfDecisionAction;
      reason?: string;
      comment?: string;
      expectedVersion?: number;
      idempotencyKey?: string;
      targetUserId?: string;
      targetUsername?: string;
      delegateStartDate?: string;
      delegateEndDate?: string;
    }
  ) =>
    apiFetch<{ success: true; instance: WfWorkflowInstance }>(
      `/api/wf/instances/${encodeURIComponent(instanceId)}/action`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  updateOperationalStatus: (instanceId: string, operationalStatus: string, note?: string) =>
    apiFetch<{ success: true; instance: WfWorkflowInstance }>(
      `/api/wf/instances/${encodeURIComponent(instanceId)}/operational-status`,
      {
        method: 'POST',
        body: JSON.stringify({ operationalStatus, note }),
      }
    ),

  migrateInstance: (instanceId: string, reason: string) =>
    apiFetch<{ success: true; instance: WfWorkflowInstance }>(
      `/api/wf/instances/${encodeURIComponent(instanceId)}/migrate`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }
    ),

  createTask: (payload: {
    title: string;
    description?: string;
    sourceModule?: string;
    assigneeUserId: string;
    priority?: WfPriority;
    dueAt?: string;
  }) =>
    apiFetch<{ success: true; task: WfTask }>('/api/wf/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  completeTask: (taskId: string, note?: string) =>
    apiFetch<{ success: true; task: WfTask }>(`/api/wf/tasks/${encodeURIComponent(taskId)}/complete`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    }),

  createDefinition: (payload: {
    code: string;
    nameFa: string;
    nameEn: string;
    description?: string;
    sourceModule: string;
    requestType: string;
    defaultSlaHours?: number;
    slaCalendarMode?: 'business' | 'calendar';
    reminderHoursBefore?: number;
    resubmissionPolicy?: WfResubmissionPolicy;
    allowSelfApproval?: boolean;
    stages: WfStageConfig[];
  }) =>
    apiFetch<{ success: true; definition: WfWorkflowDefinition; version: WfWorkflowVersion }>('/api/wf/definitions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  publishDefinitionVersion: (
    definitionId: string,
    payload: {
      stages: WfStageConfig[];
      defaultSlaHours?: number;
      slaCalendarMode?: 'business' | 'calendar';
      reminderHoursBefore?: number;
      resubmissionPolicy?: WfResubmissionPolicy;
      allowSelfApproval?: boolean;
      changeNote?: string;
    }
  ) =>
    apiFetch<{ success: true; definition: WfWorkflowDefinition; version: WfWorkflowVersion }>(
      `/api/wf/definitions/${encodeURIComponent(definitionId)}/versions`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  createPolicy: (payload: Partial<WfApprovalPolicy>) =>
    apiFetch<{ success: true; policy: WfApprovalPolicy }>('/api/wf/policies', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updatePolicy: (id: string, payload: Partial<WfApprovalPolicy>) =>
    apiFetch<{ success: true; policy: WfApprovalPolicy }>(`/api/wf/policies/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deletePolicy: (id: string) =>
    apiFetch<{ success: true }>(`/api/wf/policies/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  createOrgUnit: (payload: Partial<WfOrgUnitExt>) =>
    apiFetch<{ success: true; unit: WfOrgUnitExt }>('/api/wf/org/units', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteOrgUnit: (id: string) =>
    apiFetch<{ success: true }>(`/api/wf/org/units/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  updateDepartmentHead: (deptId: string, payload: { headUserId?: string | null; backupApproverUserIds?: string[]; approvalGroupId?: string | null }) =>
    apiFetch<{ success: true; config: WfDepartmentHeadConfig }>(
      `/api/wf/org/department-heads/${encodeURIComponent(deptId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  getOrgUsers: () => apiFetch<{ success: true; users: WfDirectoryUser[] }>('/api/wf/org/users'),

  updateUserOrg: (userId: string, payload: any) =>
    apiFetch<{ success: true; assignment: any; pendingAffectedCount: number }>(
      `/api/wf/org/users/${encodeURIComponent(userId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  updateAdMapping: (payload: Partial<WfAdAttributeMapping>) =>
    apiFetch<{ success: true; adMapping: WfAdAttributeMapping }>('/api/wf/settings/ad-mapping', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  updateSlaConfig: (payload: Partial<WfSlaConfig>) =>
    apiFetch<{ success: true; slaConfig: WfSlaConfig }>('/api/wf/settings/sla', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  listDelegations: () => apiFetch<{ success: true; delegations: WfDelegation[] }>('/api/wf/delegations'),

  createDelegation: (payload: {
    delegatorUserId?: string;
    delegateUserId: string;
    startDate: string;
    endDate: string;
    scope: 'all' | 'specific_modules' | 'specific_types';
    sourceModules?: string[];
    requestTypes?: string[];
    reason?: string;
  }) =>
    apiFetch<{ success: true; delegation: WfDelegation }>('/api/wf/delegations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  revokeDelegation: (id: string, reason?: string) =>
    apiFetch<{ success: true; delegation: WfDelegation }>(`/api/wf/delegations/${encodeURIComponent(id)}/revoke`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
};
