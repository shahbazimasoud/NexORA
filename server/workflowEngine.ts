import { addPortalAuditLog } from './db';
import { emitSystemNotification } from './commsService';
import { broadcastCommsEventToRecipients } from './commsWs';
import {
  getSharedOrgMetadata,
  getWfSlice,
  listUnifiedDirectoryUsers,
  makeWfId,
  nextRequestNumber,
  nowIso,
  persistWfStore,
  UnifiedDirectoryUser,
} from './workflowDb';
import {
  MyWorkViewKey,
  WfApprovalPolicy,
  WfApprovalSnapshot,
  WfAssignment,
  WfAttachmentRef,
  WfConditionRule,
  WfDecisionAction,
  WfDecisionRecord,
  WfDelegation,
  WfInstanceStatus,
  WfManagementScope,
  WfMyWorkSummary,
  WfPermissionKey,
  WfPriority,
  WfResolvedApproverSnapshot,
  WfSlaCalendarMode,
  WfSlaConfig,
  WfSlaStatus,
  WfStageConfig,
  WfStageInstance,
  WfStageSnapshot,
  WfTask,
  WfUserOrgAssignment,
  WfViewScope,
  WfApprovalScope,
  WfWorkflowInstance,
} from '../src/types/workflow';

export interface WfActor {
  userId: string;
  username: string;
  displayName: string;
  role: string;
  userType: 'local' | 'ad';
  isSuperAdmin: boolean;
  departmentId?: string | null;
  departmentName?: string | null;
  buildingIds: string[];
  groupIds: string[];
  wfPermissions: Partial<Record<WfPermissionKey, boolean>>;
  viewScope: WfViewScope;
  approvalScope: WfApprovalScope;
  managementScope: WfManagementScope;
  clientIp?: string;
}

export class WfError extends Error {
  statusCode: number;
  code: string;
  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

// Per-instance concurrency lock to prevent race conditions on simultaneous decisions
const instanceLocks = new Map<string, Promise<unknown>>();
async function withInstanceLock<T>(instanceId: string, fn: () => Promise<T>): Promise<T> {
  const prev = instanceLocks.get(instanceId) || Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const tail = prev.then(() => gate);
  instanceLocks.set(instanceId, tail);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (instanceLocks.get(instanceId) === tail) {
      instanceLocks.delete(instanceId);
    }
  }
}

// Module completion hook registry so modules stay decoupled from the engine
type WfCompletionHook = (instance: WfWorkflowInstance) => void | Promise<void>;
const moduleHooks = new Map<string, WfCompletionHook[]>();
export function registerWorkflowModuleHook(sourceModule: string, hook: WfCompletionHook): void {
  const list = moduleHooks.get(sourceModule) || [];
  list.push(hook);
  moduleHooks.set(sourceModule, list);
}

async function fireModuleHooks(instance: WfWorkflowInstance): Promise<void> {
  const hooks = [
    ...(moduleHooks.get(instance.sourceModule) || []),
    ...(moduleHooks.get('*') || []),
  ];
  for (const h of hooks) {
    try {
      await h(instance);
    } catch (err: any) {
      console.warn('[WF] Module hook error:', err?.message || err);
    }
  }
}

// Helper: reuse existing Audit & Log Center
async function recordWfAudit(params: {
  actor?: { username?: string; role?: string; clientIp?: string };
  action: string;
  titleFa: string;
  titleEn: string;
  detailsFa: string;
  detailsEn: string;
  sourceModule?: string;
  requestRef?: string;
  severity?: 'info' | 'warning' | 'critical';
  status?: 'success' | 'failed';
  metadata?: Record<string, any>;
}): Promise<void> {
  try {
    await addPortalAuditLog({
      category: 'workflow',
      action: params.action,
      title: params.titleFa,
      title_en: params.titleEn,
      actor: {
        username: params.actor?.username || 'system',
        role: params.actor?.role || 'System',
        ipAddress: params.actor?.clientIp || '127.0.0.1',
      },
      target: {
        type: params.sourceModule || 'workflow',
        id: params.requestRef || 'workflow',
        name: params.requestRef || params.sourceModule || 'Workflow Engine',
      },
      severity: params.severity || 'info',
      status: params.status || 'success',
      details: params.detailsFa,
      details_en: params.detailsEn,
      metadata: params.metadata,
    });
  } catch (err: any) {
    console.warn('[WF] Audit log warning:', err?.message || err);
  }
}

// Helper: reuse existing Notifications infrastructure
async function notifyWfUsers(params: {
  recipients: Array<{ userId: string; username: string }>;
  titleFa: string;
  titleEn: string;
  bodyFa: string;
  bodyEn: string;
  severity?: 'info' | 'warning' | 'critical';
  instanceId?: string;
  requestRef?: string;
  actionTab?: string;
}): Promise<void> {
  if (!params.recipients || params.recipients.length === 0) return;
  const dedup = new Map<string, { userId: string; username: string }>();
  for (const r of params.recipients) {
    if (!r?.username) continue;
    dedup.set(r.username.toLowerCase(), { userId: r.userId || r.username, username: r.username });
  }
  const unique = Array.from(dedup.values());
  if (unique.length === 0) return;
  try {
    await emitSystemNotification({
      category: 'system_alert',
      severity: params.severity || 'info',
      senderName: 'NEXORA Workflow',
      senderRole: 'Workflow Engine',
      title: params.titleFa,
      titleEn: params.titleEn,
      body: params.bodyFa,
      bodyEn: params.bodyEn,
      linkedEntityType: 'workflow_instance',
      linkedEntityId: params.instanceId || null,
      linkedEntityName: params.requestRef || null,
      actionTab: params.actionTab || 'wf-inbox',
      recipients: unique,
    });
    broadcastCommsEventToRecipients(unique, undefined, {
      type: 'workflow:updated',
      instanceId: params.instanceId,
      requestNumber: params.requestRef,
    });
  } catch (err: any) {
    console.warn('[WF] Notification warning:', err?.message || err);
  }
}

export function buildWfActorFromPolicy(opts: {
  userId: string;
  username: string;
  displayName?: string;
  role?: string;
  userType?: 'local' | 'ad';
  effectivePolicy: any;
  directoryUser?: UnifiedDirectoryUser | null;
  clientIp?: string;
}): WfActor {
  const pol = opts.effectivePolicy || {};
  const unameLow = String(opts.username || '').trim().toLowerCase();
  const roleLow = String(opts.role || '').trim().toLowerCase();
  const isSuperAdmin =
    unameLow === 'admin' ||
    roleLow.includes('super admin') ||
    roleLow.includes('super_admin') ||
    roleLow.includes('administrator') ||
    pol.id === 'policy-super-admin' ||
    Boolean(pol.isSuperAdmin);

  const wfPerms: Partial<Record<WfPermissionKey, boolean>> = isSuperAdmin
    ? {
        'wf.inbox.view': true,
        'wf.request.submit': true,
        'wf.request.view_own': true,
        'wf.request.view_department': true,
        'wf.request.view_all': true,
        'wf.request.approve': true,
        'wf.request.reject': true,
        'wf.request.return': true,
        'wf.request.delegate': true,
        'wf.request.reassign': true,
        'wf.request.cancel': true,
        'wf.request.escalate': true,
        'wf.request.reopen': true,
        'wf.request.migrate': true,
        'wf.template.view': true,
        'wf.template.manage': true,
        'wf.matrix.view': true,
        'wf.matrix.manage': true,
        'wf.delegation.manage_own': true,
        'wf.delegation.manage_all': true,
        'wf.org.manage': true,
        'wf.ad_mapping.manage': true,
        'wf.sla.manage': true,
      }
    : { ...(pol.wfPermissions || {}) };

  // Safe default: authenticated users can always view their own inbox & submit requests
  if (wfPerms['wf.inbox.view'] === undefined) wfPerms['wf.inbox.view'] = true;
  if (wfPerms['wf.request.view_own'] === undefined) wfPerms['wf.request.view_own'] = true;
  if (wfPerms['wf.request.submit'] === undefined) wfPerms['wf.request.submit'] = true;
  if (wfPerms['wf.delegation.manage_own'] === undefined && (wfPerms['wf.request.approve'] || isSuperAdmin)) {
    wfPerms['wf.delegation.manage_own'] = true;
  }

  // Independent View Scope
  const viewScope: WfViewScope = isSuperAdmin
    ? { mode: 'all' }
    : pol.wfViewScope?.mode
    ? pol.wfViewScope
    : wfPerms['wf.request.view_all']
    ? { mode: 'all' }
    : wfPerms['wf.request.view_department']
    ? { mode: 'own_department' }
    : { mode: 'own' };

  // Independent Approval Scope (View does NOT imply Approval!)
  const approvalScope: WfApprovalScope = isSuperAdmin
    ? { canApprove: true, policyAssignedOnly: false }
    : pol.wfApprovalScope
    ? {
        canApprove: Boolean(pol.wfApprovalScope.canApprove),
        allowedModules: pol.wfApprovalScope.allowedModules,
        allowedRequestTypes: pol.wfApprovalScope.allowedRequestTypes,
        allowedDepartmentIds: pol.wfApprovalScope.allowedDepartmentIds,
        allowedBuildingIds: pol.wfApprovalScope.allowedBuildingIds,
        policyAssignedOnly: pol.wfApprovalScope.policyAssignedOnly !== false,
      }
    : {
        canApprove: Boolean(wfPerms['wf.request.approve']),
        policyAssignedOnly: true,
      };

  // Independent Management Scope
  const managementScope: WfManagementScope = isSuperAdmin
    ? {
        canReassign: true,
        canEscalate: true,
        canCancel: true,
        canResolveExceptions: true,
        canReopen: true,
        canMigratePolicy: true,
        canManageAllDelegations: true,
      }
    : {
        canReassign: Boolean(pol.wfManagementScope?.canReassign ?? wfPerms['wf.request.reassign']),
        canEscalate: Boolean(pol.wfManagementScope?.canEscalate ?? wfPerms['wf.request.escalate']),
        canCancel: Boolean(pol.wfManagementScope?.canCancel ?? wfPerms['wf.request.cancel']),
        canResolveExceptions: Boolean(pol.wfManagementScope?.canResolveExceptions ?? false),
        canReopen: Boolean(pol.wfManagementScope?.canReopen ?? wfPerms['wf.request.reopen']),
        canMigratePolicy: Boolean(pol.wfManagementScope?.canMigratePolicy ?? wfPerms['wf.request.migrate']),
        canManageAllDelegations: Boolean(
          pol.wfManagementScope?.canManageAllDelegations ?? wfPerms['wf.delegation.manage_all']
        ),
        allowedDepartmentIds: pol.wfManagementScope?.allowedDepartmentIds,
        allowedBuildingIds: pol.wfManagementScope?.allowedBuildingIds,
      };

  return {
    userId: opts.userId,
    username: opts.username,
    displayName: opts.displayName || opts.directoryUser?.displayName || opts.username,
    role: opts.role || opts.directoryUser?.role || 'User',
    userType: opts.userType || opts.directoryUser?.userType || 'local',
    isSuperAdmin,
    departmentId: opts.directoryUser?.departmentId || null,
    departmentName: opts.directoryUser?.departmentName || null,
    buildingIds: opts.directoryUser?.buildingIds || [],
    groupIds: opts.directoryUser?.groupIds || [],
    wfPermissions: wfPerms,
    viewScope,
    approvalScope,
    managementScope,
    clientIp: opts.clientIp,
  };
}

export function hasWfPerm(actor: WfActor, key: WfPermissionKey): boolean {
  return actor.isSuperAdmin || Boolean(actor.wfPermissions[key]);
}

function getNestedValue(obj: Record<string, any>, fieldPath: string): any {
  const parts = fieldPath.split('.');
  let cur: any = obj;
  for (const p of parts) {
    if (cur === null || cur === undefined) return undefined;
    cur = cur[p];
  }
  return cur;
}

export function evaluateConditions(
  conditions: WfConditionRule[] | undefined,
  context: Record<string, any>
): boolean {
  if (!conditions || conditions.length === 0) return true;
  for (const rule of conditions) {
    const actual = getNestedValue(context, rule.field);
    const expected = rule.value;
    switch (rule.operator) {
      case 'exists':
        if (actual === undefined || actual === null || actual === '') return false;
        break;
      case 'eq':
        if (String(actual ?? '').toLowerCase() !== String(expected ?? '').toLowerCase()) return false;
        break;
      case 'neq':
        if (String(actual ?? '').toLowerCase() === String(expected ?? '').toLowerCase()) return false;
        break;
      case 'in': {
        const arr = Array.isArray(expected) ? expected.map((x) => String(x).toLowerCase()) : [];
        if (!arr.includes(String(actual ?? '').toLowerCase())) return false;
        break;
      }
      case 'not_in': {
        const arr = Array.isArray(expected) ? expected.map((x) => String(x).toLowerCase()) : [];
        if (arr.includes(String(actual ?? '').toLowerCase())) return false;
        break;
      }
      case 'contains':
        if (!String(actual ?? '').toLowerCase().includes(String(expected ?? '').toLowerCase())) return false;
        break;
      case 'gt':
        if (!(Number(actual) > Number(expected))) return false;
        break;
      case 'gte':
        if (!(Number(actual) >= Number(expected))) return false;
        break;
      case 'lt':
        if (!(Number(actual) < Number(expected))) return false;
        break;
      case 'lte':
        if (!(Number(actual) <= Number(expected))) return false;
        break;
      default:
        break;
    }
  }
  return true;
}

// Configurable SLA calculation (never hardcodes work hours or holidays!)
export function calculateDueAt(
  startIso: string,
  slaHours: number,
  mode: WfSlaCalendarMode,
  slaConfig: WfSlaConfig
): string {
  const start = new Date(startIso);
  const hours = Math.max(0.5, Number(slaHours) || 24);
  if (mode === 'calendar') {
    return new Date(start.getTime() + hours * 3600 * 1000).toISOString();
  }
  const workDays = new Set(Array.isArray(slaConfig.workDays) ? slaConfig.workDays : [1, 2, 3, 4, 5]);
  const holidays = new Set(Array.isArray(slaConfig.holidays) ? slaConfig.holidays : []);
  const startHour = Math.min(23, Math.max(0, Number(slaConfig.workStartHour) || 8));
  const endHour = Math.min(24, Math.max(startHour + 1, Number(slaConfig.workEndHour) || 17));
  const workMinutesPerStep = 30;
  let remainingMinutes = Math.ceil(hours * 60);

  const cursor = new Date(start.getTime());
  // Safety cap: 365 days max loop to avoid infinite loop if workDays is empty
  if (workDays.size === 0) {
    return new Date(start.getTime() + hours * 3600 * 1000).toISOString();
  }
  let guard = 0;
  while (remainingMinutes > 0 && guard < 365 * 48) {
    guard += 1;
    cursor.setMinutes(cursor.getMinutes() + workMinutesPerStep);
    const isoDay = cursor.toISOString().slice(0, 10);
    const dayOfWeek = cursor.getDay();
    const hourFloat = cursor.getHours() + cursor.getMinutes() / 60;
    if (workDays.has(dayOfWeek) && !holidays.has(isoDay) && hourFloat > startHour && hourFloat <= endHour) {
      remainingMinutes -= workMinutesPerStep;
    }
  }
  return cursor.toISOString();
}

export function computeSlaStatus(instance: Pick<WfWorkflowInstance, 'workflowStatus' | 'dueAt' | 'submittedAt'>): WfSlaStatus {
  if (['approved', 'rejected', 'cancelled', 'withdrawn'].includes(instance.workflowStatus)) {
    return 'completed';
  }
  if (!instance.dueAt) return 'on_track';
  const now = Date.now();
  const dueMs = Date.parse(instance.dueAt);
  if (Number.isNaN(dueMs)) return 'on_track';
  if (now > dueMs) return 'overdue';
  const subMs = Date.parse(instance.submittedAt);
  const total = Math.max(1, dueMs - (Number.isNaN(subMs) ? now - 3600_000 : subMs));
  if (dueMs - now <= total * 0.25) return 'at_risk';
  return 'on_track';
}

function actorMatchesUser(actor: { userId: string; username: string }, userId?: string | null, username?: string | null): boolean {
  const aId = (actor.userId || '').toLowerCase();
  const aUn = (actor.username || '').toLowerCase();
  if (userId && (userId.toLowerCase() === aId || userId.toLowerCase() === aUn)) return true;
  if (username && (username.toLowerCase() === aUn || username.toLowerCase() === aId)) return true;
  return false;
}

function isDelegationActiveFor(
  d: WfDelegation,
  sourceModule: string,
  requestType: string,
  atMs = Date.now()
): boolean {
  if (d.status !== 'active') return false;
  const start = Date.parse(d.startDate);
  const end = Date.parse(d.endDate);
  if (Number.isNaN(start) || Number.isNaN(end) || atMs < start || atMs > end) return false;
  if (d.scope === 'specific_modules') {
    if (!d.sourceModules.includes(sourceModule)) return false;
  } else if (d.scope === 'specific_types') {
    if (!d.requestTypes.includes(requestType)) return false;
  }
  return true;
}

function findActiveDelegationForActor(
  actor: WfActor,
  instance: WfWorkflowInstance,
  delegations: WfDelegation[],
  pendingAssignments: WfAssignment[]
): { delegation: WfDelegation; assignment: WfAssignment } | null {
  const nowMs = Date.now();
  for (const d of delegations) {
    if (!actorMatchesUser(actor, d.delegateUserId, d.delegateUsername)) continue;
    if (!isDelegationActiveFor(d, instance.sourceModule, instance.requestType, nowMs)) continue;
    const matchAssign = pendingAssignments.find(
      (a) => a.status === 'pending' && actorMatchesUser({ userId: d.delegatorUserId, username: d.delegatorUsername }, a.assigneeUserId, a.assigneeUsername)
    );
    if (matchAssign) {
      return { delegation: d, assignment: matchAssign };
    }
  }
  return null;
}

export function canActorViewInstance(actor: WfActor, inst: WfWorkflowInstance): boolean {
  if (actor.isSuperAdmin) return true;
  // Requester can always see own requests
  if (actorMatchesUser(actor, inst.requesterUserId, inst.requesterUsername)) return true;
  // Active or past assignees can always see
  for (const st of inst.stages) {
    if (st.assignments.some((a) => actorMatchesUser(actor, a.assigneeUserId, a.assigneeUsername))) return true;
  }
  // Decisions actor
  if (inst.decisions.some((d) => actorMatchesUser(actor, d.actorUserId, d.actorUsername))) return true;
  // Watchers
  if (inst.watcherUserIds.some((w) => actorMatchesUser(actor, w, w))) return true;

  // Check active delegation granting visibility for pending stage
  const { wf } = getWfSlice();
  const activeStage = inst.stages.find((s) => s.status === 'active');
  if (activeStage && findActiveDelegationForActor(actor, inst, wf.delegations, activeStage.assignments)) {
    return true;
  }

  // Independent View Scope
  const vs = actor.viewScope;
  if (vs.mode === 'all') return true;
  if (vs.mode === 'own_department') {
    return Boolean(actor.departmentId && inst.requesterDepartmentId === actor.departmentId);
  }
  if (vs.mode === 'selected_departments') {
    return Boolean(inst.requesterDepartmentId && (vs.departmentIds || []).includes(inst.requesterDepartmentId));
  }
  if (vs.mode === 'selected_buildings') {
    return Boolean(inst.buildingId && (vs.buildingIds || []).includes(inst.buildingId));
  }
  if (vs.mode === 'assigned_team') {
    const myGroups = new Set([...(actor.groupIds || []), ...(vs.groupIds || [])]);
    return inst.snapshot.stages.some((st) =>
      st.resolvedApprovers.some((ra) => ra.sourceGroupId && myGroups.has(ra.sourceGroupId))
    );
  }
  return false;
}

function isModuleAndDeptAllowedByApprovalScope(actor: WfActor, inst: WfWorkflowInstance): boolean {
  if (actor.isSuperAdmin) return true;
  const ap = actor.approvalScope;
  if (!ap.canApprove) return false;
  if (ap.allowedModules && ap.allowedModules.length > 0 && !ap.allowedModules.includes('*')) {
    if (!ap.allowedModules.includes(inst.sourceModule)) return false;
  }
  if (ap.allowedRequestTypes && ap.allowedRequestTypes.length > 0 && !ap.allowedRequestTypes.includes('*')) {
    if (!ap.allowedRequestTypes.includes(inst.requestType)) return false;
  }
  if (ap.allowedDepartmentIds && ap.allowedDepartmentIds.length > 0) {
    if (!inst.requesterDepartmentId || !ap.allowedDepartmentIds.includes(inst.requesterDepartmentId)) return false;
  }
  if (ap.allowedBuildingIds && ap.allowedBuildingIds.length > 0) {
    if (!inst.buildingId || !ap.allowedBuildingIds.includes(inst.buildingId)) return false;
  }
  return true;
}

export function resolveActorApprovalRight(
  actor: WfActor,
  inst: WfWorkflowInstance,
  delegations: WfDelegation[]
): { allowed: boolean; assignment?: WfAssignment; delegation?: WfDelegation; reason?: string } {
  if (inst.workflowStatus !== 'pending' && inst.workflowStatus !== 'in_review') {
    return { allowed: false, reason: 'Workflow is not awaiting approval.' };
  }
  const activeStage = inst.stages.find((s) => s.status === 'active');
  if (!activeStage) return { allowed: false, reason: 'No active stage.' };

  // Strict separation: View permission NEVER implies approval permission!
  const isSelf = actorMatchesUser(actor, inst.requesterUserId, inst.requesterUsername);
  if (isSelf && !inst.snapshot.allowSelfApproval) {
    return { allowed: false, reason: 'Self-approval is prohibited by policy.' };
  }

  const pendingAssignments = activeStage.assignments.filter((a) => a.status === 'pending');

  // 1. Direct assignment to actor
  const direct = pendingAssignments.find((a) => actorMatchesUser(actor, a.assigneeUserId, a.assigneeUsername));
  if (direct) {
    if (direct.assignmentType === 'task' || activeStage.taskOnly) {
      return { allowed: true, assignment: direct };
    }
    if (!actor.isSuperAdmin && !isModuleAndDeptAllowedByApprovalScope(actor, inst)) {
      return { allowed: false, reason: 'Approval scope does not cover this module/department.' };
    }
    return { allowed: true, assignment: direct };
  }

  // 2. Time-bound & scoped delegation
  const delegMatch = findActiveDelegationForActor(actor, inst, delegations, pendingAssignments);
  if (delegMatch) {
    return { allowed: true, assignment: delegMatch.assignment, delegation: delegMatch.delegation };
  }

  // 3. Explicit non-policyAssignedOnly approvers (e.g., Super Admin override when allowed)
  if (actor.isSuperAdmin && !actor.approvalScope.policyAssignedOnly) {
    return { allowed: true, assignment: pendingAssignments[0] };
  }

  return { allowed: false, reason: 'You are not an authorized approver for the current stage.' };
}

export function canActorManageInstance(
  actor: WfActor,
  inst: WfWorkflowInstance,
  capability: keyof WfManagementScope
): boolean {
  if (actor.isSuperAdmin) return true;
  const ms = actor.managementScope;
  if (!ms[capability]) return false;
  if (ms.allowedDepartmentIds && ms.allowedDepartmentIds.length > 0) {
    if (!inst.requesterDepartmentId || !ms.allowedDepartmentIds.includes(inst.requesterDepartmentId)) return false;
  }
  if (ms.allowedBuildingIds && ms.allowedBuildingIds.length > 0) {
    if (!inst.buildingId || !ms.allowedBuildingIds.includes(inst.buildingId)) return false;
  }
  return true;
}

export function annotateInstanceForActor(
  inst: WfWorkflowInstance,
  actor: WfActor,
  delegations: WfDelegation[]
): WfWorkflowInstance {
  const activeStage = inst.stages.find((s) => s.status === 'active') || null;
  const approveRight = resolveActorApprovalRight(actor, inst, delegations);
  const isTerminal = ['approved', 'rejected', 'cancelled', 'withdrawn'].includes(inst.workflowStatus);
  const isRequester = actorMatchesUser(actor, inst.requesterUserId, inst.requesterUsername);
  const isTaskStage = Boolean(activeStage?.taskOnly);

  const canApprove = approveRight.allowed && !isTaskStage;
  const canReject = approveRight.allowed && !isTaskStage;
  const canReturn =
    approveRight.allowed &&
    !isTaskStage &&
    Boolean(inst.snapshot.stages.find((s) => s.order === activeStage?.order)?.allowReturn !== false);
  const canDelegate =
    approveRight.allowed &&
    !approveRight.delegation &&
    Boolean(inst.snapshot.stages.find((s) => s.order === activeStage?.order)?.allowDelegation !== false) &&
    (actor.isSuperAdmin || hasWfPerm(actor, 'wf.request.delegate') || hasWfPerm(actor, 'wf.delegation.manage_own'));

  const canReassign = !isTerminal && canActorManageInstance(actor, inst, 'canReassign');
  const canCancel = !isTerminal && canActorManageInstance(actor, inst, 'canCancel');
  const canWithdraw =
    isRequester && ['pending', 'in_review', 'returned', 'draft'].includes(inst.workflowStatus);
  const canEscalate = !isTerminal && canActorManageInstance(actor, inst, 'canEscalate');
  const canReopen = isTerminal && canActorManageInstance(actor, inst, 'canReopen');
  const canMigrate =
    ['pending', 'in_review', 'returned'].includes(inst.workflowStatus) &&
    canActorManageInstance(actor, inst, 'canMigratePolicy');

  const activeLabels = activeStage
    ? activeStage.assignments.filter((a) => a.status === 'pending').map((a) => a.assigneeDisplayName || a.assigneeUsername)
    : [];

  return {
    ...inst,
    slaStatus: computeSlaStatus(inst),
    currentStageNameFa: activeStage?.nameFa || null,
    currentStageNameEn: activeStage?.nameEn || null,
    activeAssigneeLabels: activeLabels,
    canApprove,
    canReject,
    canReturn,
    canDelegate,
    canReassign,
    canCancel,
    canWithdraw,
    canEscalate,
    canReopen,
    canMigrate,
    isActionableForCurrentUser: approveRight.allowed || (isRequester && inst.workflowStatus === 'returned'),
    isWatchingOnly:
      !approveRight.allowed &&
      !(isRequester && inst.workflowStatus === 'returned') &&
      inst.watcherUserIds.some((w) => actorMatchesUser(actor, w, w)),
    requiredAction: approveRight.allowed
      ? isTaskStage
        ? 'complete_task'
        : approveRight.delegation
        ? 'approve_as_delegate'
        : 'approve_or_reject'
      : isRequester && inst.workflowStatus === 'returned'
      ? 'revise_and_resubmit'
      : null,
  };
}

/**
 * Resolves the highest-priority matching active Approval Policy.
 */
export function resolveApprovalPolicy(params: {
  sourceModule: string;
  requestType: string;
  departmentId?: string | null;
  positionTitle?: string | null;
  buildingId?: string | null;
  priority?: WfPriority;
  attributes?: Record<string, any>;
}): WfApprovalPolicy | null {
  const { wf } = getWfSlice();
  const candidates = wf.policies
    .filter((p) => p.isActive)
    .filter((p) => p.sourceModule === params.sourceModule || p.sourceModule === '*')
    .filter((p) => p.requestType === params.requestType || p.requestType === '*')
    .sort((a, b) => a.priorityOrder - b.priorityOrder);

  const ctx = {
    sourceModule: params.sourceModule,
    requestType: params.requestType,
    departmentId: params.departmentId,
    positionTitle: params.positionTitle,
    buildingId: params.buildingId,
    priority: params.priority,
    attributes: params.attributes || {},
  };

  for (const p of candidates) {
    if (p.departmentId && p.departmentId !== params.departmentId) continue;
    if (p.buildingId && p.buildingId !== params.buildingId) continue;
    if (p.positionTitle && (!params.positionTitle || p.positionTitle.toLowerCase() !== params.positionTitle.toLowerCase())) {
      continue;
    }
    if (p.priority && p.priority !== params.priority) continue;
    if (!evaluateConditions(p.conditions, ctx)) continue;
    return p;
  }
  return null;
}

/**
 * Resolves approvers for a single stage using unified Local + AD directory.
 * Note: AD manager attribute alone does NOT grant approval permission unless explicitly mapped in NEXORA!
 */
export function resolveStageApprovers(
  stage: WfStageConfig,
  requester: UnifiedDirectoryUser | null,
  directory: UnifiedDirectoryUser[],
  requesterDeptId?: string | null
): WfResolvedApproverSnapshot[] {
  const { wf } = getWfSlice();
  const resolved = new Map<string, WfResolvedApproverSnapshot>();
  const addUser = (u: UnifiedDirectoryUser, ruleType: WfResolvedApproverSnapshot['sourceRuleType'], groupId?: string | null) => {
    if (u.status === 'disabled') return;
    resolved.set(u.username.toLowerCase(), {
      userId: u.userId,
      username: u.username,
      displayName: u.displayName || u.username,
      sourceRuleType: ruleType,
      sourceGroupId: groupId || null,
    });
  };

  for (const rule of stage.approverRules || []) {
    switch (rule.type) {
      case 'specific_users':
        for (const uid of rule.userIds || []) {
          const clean = uid.toLowerCase();
          const u = directory.find((d) => d.userId.toLowerCase() === clean || d.username.toLowerCase() === clean);
          if (u) addUser(u, 'specific_users');
        }
        break;
      case 'local_group':
      case 'ad_group':
        for (const gid of rule.groupIds || []) {
          const clean = gid.toLowerCase();
          for (const u of directory) {
            if (u.groupIds.some((g) => g.toLowerCase() === clean)) {
              addUser(u, rule.type, gid);
            }
          }
        }
        break;
      case 'department_head': {
        const targetDept = requesterDeptId || requester?.departmentId || null;
        if (targetDept) {
          const cfg = wf.departmentHeads.find((h) => h.departmentId === targetDept);
          if (cfg) {
            const u = directory.find(
              (d) => d.userId.toLowerCase() === cfg.headUserId.toLowerCase() || d.username.toLowerCase() === cfg.headUsername.toLowerCase()
            );
            if (u) addUser(u, 'department_head');
          }
          // Fallback to users marked isDepartmentHead in that department
          if (resolved.size === 0) {
            for (const u of directory) {
              if (u.departmentId === targetDept && u.isDepartmentHead) {
                addUser(u, 'department_head');
              }
            }
          }
        }
        break;
      }
      case 'requester_manager':
        if (requester?.managerUserId || requester?.managerUsername) {
          const mgr = directory.find(
            (d) =>
              (requester.managerUserId && d.userId.toLowerCase() === requester.managerUserId.toLowerCase()) ||
              (requester.managerUsername && d.username.toLowerCase() === requester.managerUsername.toLowerCase())
          );
          if (mgr) addUser(mgr, 'requester_manager');
        }
        break;
      case 'role_policy': {
        const needle = (rule.roleName || '').toLowerCase();
        for (const u of directory) {
          const roleLow = (u.role || '').toLowerCase();
          const polName = String(u.effectivePolicy?.name || '').toLowerCase();
          if (
            (needle && (roleLow.includes(needle) || polName.includes(needle))) ||
            (needle === 'admin' && u.isSuperAdmin)
          ) {
            addUser(u, 'role_policy');
          }
        }
        break;
      }
    }
  }

  // Safe fallback if a stage resolves to nobody: route to active Super Admin so workflows never silently stall
  if (resolved.size === 0) {
    const admins = directory.filter((u) => u.isSuperAdmin && u.status === 'active');
    for (const a of admins.slice(0, 1)) {
      addUser(a, 'role_policy');
    }
  }

  return Array.from(resolved.values());
}

/**
 * Initiates a new Workflow Instance with immutable Policy & Approver Snapshot.
 */
export async function initiateWorkflow(
  actor: WfActor,
  input: {
    sourceModule: string;
    sourceRecordId: string;
    sourceRecordRef?: string | null;
    requestType: string;
    title: string;
    description?: string | null;
    departmentId?: string | null;
    buildingId?: string | null;
    priority?: WfPriority;
    attributes?: Record<string, any>;
    attachments?: WfAttachmentRef[];
    watcherUserIds?: string[];
    operationalStatus?: string;
    workflowDefinitionId?: string;
  }
): Promise<WfWorkflowInstance> {
  if (!input.title?.trim() || !input.sourceModule?.trim() || !input.requestType?.trim()) {
    throw new WfError(400, 'VALIDATION_ERROR', 'sourceModule, requestType, and title are required.');
  }

  const directory = await listUnifiedDirectoryUsers();
  const requesterDir =
    directory.find(
      (d) => d.userId.toLowerCase() === actor.userId.toLowerCase() || d.username.toLowerCase() === actor.username.toLowerCase()
    ) || null;

  const effectiveDeptId = input.departmentId || requesterDir?.departmentId || actor.departmentId || null;

  // Validate department requirement for local users unless explicit admin exception is set
  if (
    !effectiveDeptId &&
    requesterDir &&
    !requesterDir.isSuperAdmin &&
    !requesterDir.allowMissingDepartmentException
  ) {
    if (requesterDir.missingDepartmentRoutingMode === 'block_submission') {
      throw new WfError(
        400,
        'DEPARTMENT_REQUIRED',
        'Requester must have an assigned department or an administrative exception before submitting requests.'
      );
    }
  }

  const orgMeta = getSharedOrgMetadata();
  const deptObj = effectiveDeptId ? orgMeta.departments.find((d) => d.id === effectiveDeptId) : null;
  const bldgObj = input.buildingId ? orgMeta.buildings.find((b) => b.id === input.buildingId) : null;
  const priority: WfPriority = input.priority || 'medium';

  const { store, wf } = getWfSlice();

  // Resolve policy (or explicit definition override)
  const matchedPolicy = resolveApprovalPolicy({
    sourceModule: input.sourceModule,
    requestType: input.requestType,
    departmentId: effectiveDeptId,
    positionTitle: requesterDir?.positionTitle || null,
    buildingId: input.buildingId || null,
    priority,
    attributes: input.attributes || {},
  });

  const defId = input.workflowDefinitionId || matchedPolicy?.workflowDefinitionId || wf.definitions[0]?.id;
  const definition = wf.definitions.find((d) => d.id === defId);
  if (!definition) {
    throw new WfError(404, 'WORKFLOW_NOT_FOUND', 'No matching workflow template found.');
  }
  const version =
    (matchedPolicy?.workflowVersionId
      ? wf.versions.find((v) => v.id === matchedPolicy.workflowVersionId)
      : wf.versions.find((v) => v.id === definition.activeVersionId)) ||
    wf.versions.filter((v) => v.definitionId === definition.id).sort((a, b) => b.versionNumber - a.versionNumber)[0];
  if (!version) {
    throw new WfError(404, 'VERSION_NOT_FOUND', 'No active workflow version found.');
  }

  const submittedAt = nowIso();
  const instanceId = makeWfId('wfi');
  const requestNumber = nextRequestNumber(store, wf, input.sourceModule);

  const stageSnapshots: WfStageSnapshot[] = [...version.stages]
    .sort((a, b) => a.order - b.order)
    .map((st) => ({
      stageId: st.id,
      order: st.order,
      nameFa: st.nameFa,
      nameEn: st.nameEn,
      mode: st.mode,
      quorumCount: st.quorumCount,
      conditions: st.conditions,
      slaHours: st.slaHours ?? version.defaultSlaHours ?? 24,
      slaCalendarMode: st.slaCalendarMode || version.slaCalendarMode || wf.slaConfig.defaultCalendarMode,
      reminderHoursBefore: st.reminderHoursBefore ?? version.reminderHoursBefore ?? 4,
      allowDelegation: st.allowDelegation !== false,
      allowReturn: st.allowReturn !== false,
      taskOnly: Boolean(st.taskOnly),
      escalationTargetUserIds: st.escalationTargetUserIds,
      escalationTargetRole: st.escalationTargetRole,
      resolvedApprovers: resolveStageApprovers(st, requesterDir, directory, effectiveDeptId),
    }));

  const snapshot: WfApprovalSnapshot = {
    capturedAt: submittedAt,
    policyId: matchedPolicy?.id || null,
    policyName: matchedPolicy?.nameEn || definition.nameEn,
    policyVersion: matchedPolicy?.version || 1,
    workflowDefinitionId: definition.id,
    workflowDefinitionCode: definition.code,
    workflowVersionId: version.id,
    workflowVersionNumber: version.versionNumber,
    allowSelfApproval: Boolean(matchedPolicy?.allowSelfApproval ?? version.allowSelfApproval),
    resubmissionPolicy: matchedPolicy?.resubmissionPolicy || version.resubmissionPolicy || 'resume_returned_stage',
    requesterDepartmentId: effectiveDeptId,
    requesterDepartmentName: deptObj?.name || requesterDir?.departmentName || null,
    requesterPosition: requesterDir?.positionTitle || null,
    buildingId: input.buildingId || null,
    stages: stageSnapshots,
  };

  // Build runtime stage instances
  const evalCtx = {
    sourceModule: input.sourceModule,
    requestType: input.requestType,
    departmentId: effectiveDeptId,
    buildingId: input.buildingId || null,
    priority,
    attributes: input.attributes || {},
    previousDecision: null,
  };

  const stageInstances: WfStageInstance[] = stageSnapshots.map((ss) => {
    const reqCount =
      ss.mode === 'parallel'
        ? Math.max(1, ss.resolvedApprovers.length)
        : ss.mode === 'quorum'
        ? Math.max(1, Math.min(ss.quorumCount || 1, Math.max(1, ss.resolvedApprovers.length)))
        : 1;
    return {
      id: makeWfId('wfs'),
      instanceId,
      stageId: ss.stageId,
      order: ss.order,
      nameFa: ss.nameFa,
      nameEn: ss.nameEn,
      mode: ss.mode,
      quorumCount: ss.quorumCount,
      taskOnly: ss.taskOnly,
      status: 'waiting',
      startedAt: null,
      dueAt: null,
      completedAt: null,
      approvalsReceived: 0,
      approvalsRequired: reqCount,
      reminderSentAt: null,
      escalatedAt: null,
      assignments: [],
    };
  });

  // Calculate total SLA due date across stages
  const totalSlaHours = stageSnapshots.reduce((acc, s) => acc + (s.slaHours || 8), 0);
  const overallDueAt = calculateDueAt(
    submittedAt,
    totalSlaHours,
    version.slaCalendarMode || wf.slaConfig.defaultCalendarMode,
    wf.slaConfig
  );

  const instance: WfWorkflowInstance = {
    id: instanceId,
    requestNumber,
    sourceModule: input.sourceModule,
    sourceRecordId: input.sourceRecordId || instanceId,
    sourceRecordRef: input.sourceRecordRef || requestNumber,
    requestType: input.requestType,
    title: input.title.trim(),
    description: input.description || null,
    requesterUserId: actor.userId,
    requesterUsername: actor.username,
    requesterDisplayName: actor.displayName,
    requesterUserType: actor.userType,
    requesterDepartmentId: effectiveDeptId,
    requesterDepartmentName: deptObj?.name || requesterDir?.departmentName || null,
    requesterPosition: requesterDir?.positionTitle || null,
    buildingId: input.buildingId || null,
    buildingName: bldgObj?.name || null,
    priority,
    attributes: input.attributes || {},
    attachments: input.attachments || [],
    watcherUserIds: Array.from(new Set(input.watcherUserIds || [])),
    workflowStatus: 'pending',
    operationalStatus: input.operationalStatus || 'not_started',
    currentStageOrder: null,
    snapshot,
    stages: stageInstances,
    decisions: [
      {
        id: makeWfId('wfd'),
        instanceId,
        stageInstanceId: null,
        stageOrder: null,
        actorUserId: actor.userId,
        actorUsername: actor.username,
        actorDisplayName: actor.displayName,
        action: 'submit',
        previousStatus: 'draft',
        newStatus: 'pending',
        reason: null,
        comment: `Policy v${snapshot.policyVersion} / Workflow ${snapshot.workflowDefinitionCode} v${snapshot.workflowVersionNumber}`,
        createdAt: submittedAt,
      },
    ],
    comments: [],
    submittedAt,
    dueAt: overallDueAt,
    completedAt: null,
    slaStatus: 'on_track',
    version: 1,
    updatedAt: submittedAt,
  };

  // Activate first qualifying stage
  const notifyList = activateNextStage(instance, evalCtx, wf.slaConfig);

  wf.instances.unshift(instance);
  persistWfStore(store);

  await recordWfAudit({
    actor,
    action: 'WF_REQUEST_SUBMITTED',
    titleFa: `ثبت درخواست جدید (${requestNumber})`,
    titleEn: `Workflow Submitted (${requestNumber})`,
    detailsFa: `درخواست «${instance.title}» با سیاست نسخه ${snapshot.policyVersion} و قالب ${snapshot.workflowDefinitionCode} v${snapshot.workflowVersionNumber} ثبت شد.`,
    detailsEn: `Request "${instance.title}" submitted under policy v${snapshot.policyVersion} (${snapshot.workflowDefinitionCode} v${snapshot.workflowVersionNumber}).`,
    sourceModule: instance.sourceModule,
    requestRef: instance.requestNumber,
    metadata: { instanceId, policyId: snapshot.policyId, policyVersion: snapshot.policyVersion },
  });

  if (notifyList.length > 0) {
    await notifyWfUsers({
      recipients: notifyList,
      titleFa: `درخواست تایید جدید: ${requestNumber}`,
      titleEn: `New Approval Assignment: ${requestNumber}`,
      bodyFa: `درخواست «${instance.title}» در انتظار اقدام شما است.`,
      bodyEn: `Request "${instance.title}" is awaiting your action.`,
      instanceId,
      requestRef: requestNumber,
      actionTab: 'wf-pending',
    });
  }

  return annotateInstanceForActor(instance, actor, wf.delegations);
}

function activateNextStage(
  instance: WfWorkflowInstance,
  evalCtx: Record<string, any>,
  slaConfig: WfSlaConfig,
  startFromOrder = 1
): Array<{ userId: string; username: string }> {
  const ts = nowIso();
  const candidates = instance.stages
    .filter((s) => s.status === 'waiting' && s.order >= startFromOrder)
    .sort((a, b) => a.order - b.order);

  for (const stage of candidates) {
    const ss = instance.snapshot.stages.find((x) => x.stageId === stage.stageId);
    if (!ss) continue;

    // Evaluate conditional stages
    if (stage.mode === 'conditional' && ss.conditions && ss.conditions.length > 0) {
      if (!evaluateConditions(ss.conditions, evalCtx)) {
        stage.status = 'skipped';
        stage.completedAt = ts;
        continue;
      }
    }

    stage.status = 'active';
    stage.startedAt = ts;
    stage.dueAt = calculateDueAt(ts, ss.slaHours, ss.slaCalendarMode, slaConfig);
    stage.approvalsReceived = 0;
    stage.assignments = ss.resolvedApprovers.map((ap) => ({
      id: makeWfId('wfa'),
      instanceId: instance.id,
      stageInstanceId: stage.id,
      stageOrder: stage.order,
      assigneeUserId: ap.userId,
      assigneeUsername: ap.username,
      assigneeDisplayName: ap.displayName,
      assignmentType: stage.taskOnly ? 'task' : 'approval',
      status: 'pending',
      assignedAt: ts,
      dueAt: stage.dueAt,
      actedAt: null,
    }));

    instance.currentStageOrder = stage.order;
    instance.workflowStatus = stage.order === 1 && instance.decisions.length <= 1 ? 'pending' : 'in_review';
    return stage.assignments.map((a) => ({ userId: a.assigneeUserId, username: a.assigneeUsername }));
  }

  // All stages complete -> workflow approved! (Operational status remains strictly separate!)
  instance.currentStageOrder = null;
  instance.workflowStatus = 'approved';
  instance.completedAt = ts;
  instance.slaStatus = 'completed';
  return [];
}

/**
 * Executes an approval, rejection, return, resubmit, delegate, reassign, cancel, withdraw, escalate, or reopen action.
 * Protected by per-instance mutex + optimistic version check + idempotency key!
 */
export async function performWorkflowAction(
  actor: WfActor,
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
): Promise<WfWorkflowInstance> {
  return withInstanceLock(instanceId, async () => {
    const { store, wf } = getWfSlice();
    const inst = wf.instances.find((i) => i.id === instanceId);
    if (!inst) {
      throw new WfError(404, 'NOT_FOUND', 'Workflow instance not found.');
    }

    // Duplicate / idempotency protection
    if (payload.idempotencyKey) {
      const dup = inst.decisions.find((d) => d.idempotencyKey === payload.idempotencyKey);
      if (dup) {
        throw new WfError(409, 'DUPLICATE_ACTION', 'This action has already been processed.');
      }
    }

    // Optimistic concurrency protection
    if (
      typeof payload.expectedVersion === 'number' &&
      payload.expectedVersion !== inst.version &&
      payload.action !== 'comment'
    ) {
      throw new WfError(
        409,
        'VERSION_CONFLICT',
        'Workflow state changed by another user. Please refresh before acting.'
      );
    }

    const prevStatus = inst.workflowStatus;
    const ts = nowIso();
    const activeStage = inst.stages.find((s) => s.status === 'active') || null;
    const notifications: Array<{
      recipients: Array<{ userId: string; username: string }>;
      titleFa: string;
      titleEn: string;
      bodyFa: string;
      bodyEn: string;
      severity?: 'info' | 'warning' | 'critical';
      tab?: string;
    }> = [];

    const appendDecision = (opts: Partial<WfDecisionRecord> & { action: WfDecisionAction; newStatus: WfInstanceStatus }) => {
      inst.decisions.push({
        id: makeWfId('wfd'),
        instanceId: inst.id,
        stageInstanceId: activeStage?.id || null,
        stageOrder: activeStage?.order || null,
        actorUserId: actor.userId,
        actorUsername: actor.username,
        actorDisplayName: actor.displayName,
        action: opts.action,
        previousStatus: prevStatus,
        newStatus: opts.newStatus,
        reason: opts.reason ?? payload.reason ?? null,
        comment: opts.comment ?? payload.comment ?? null,
        idempotencyKey: payload.idempotencyKey || null,
        onBehalfOfUserId: opts.onBehalfOfUserId || null,
        onBehalfOfUsername: opts.onBehalfOfUsername || null,
        delegationId: opts.delegationId || null,
        metadata: opts.metadata || null,
        createdAt: ts,
      });
    };

    switch (payload.action) {
      case 'comment': {
        if (!canActorViewInstance(actor, inst)) {
          throw new WfError(403, 'FORBIDDEN', 'You do not have permission to view or comment on this request.');
        }
        const body = String(payload.comment || payload.reason || '').trim();
        if (!body) throw new WfError(400, 'VALIDATION_ERROR', 'Comment body is required.');
        inst.comments.push({
          id: makeWfId('wfc'),
          instanceId: inst.id,
          authorUserId: actor.userId,
          authorUsername: actor.username,
          authorDisplayName: actor.displayName,
          body,
          createdAt: ts,
        });
        appendDecision({ action: 'comment', newStatus: inst.workflowStatus, comment: body });
        break;
      }

      case 'approve':
      case 'task_complete': {
        const right = resolveActorApprovalRight(actor, inst, wf.delegations);
        if (!right.allowed || !activeStage) {
          throw new WfError(403, 'APPROVAL_DENIED', right.reason || 'You are not authorized to approve this stage.');
        }

        // Prevent duplicate vote by the same user on the same stage
        const alreadyActed = activeStage.assignments.some(
          (a) =>
            actorMatchesUser(actor, a.assigneeUserId, a.assigneeUsername) &&
            (a.status === 'approved' || a.status === 'completed')
        );
        if (alreadyActed) {
          throw new WfError(409, 'ALREADY_DECIDED', 'You have already recorded your decision for this stage.');
        }

        if (right.assignment) {
          right.assignment.status = activeStage.taskOnly ? 'completed' : 'approved';
          right.assignment.actedAt = ts;
        }
        activeStage.approvalsReceived += 1;

        const stageComplete =
          activeStage.mode === 'sequential' || activeStage.mode === 'direct' || activeStage.mode === 'conditional'
            ? true
            : activeStage.approvalsReceived >= activeStage.approvalsRequired;

        if (stageComplete) {
          activeStage.status = 'approved';
          activeStage.completedAt = ts;
          // Close remaining pending assignments on sequential/direct/quorum completion
          for (const rem of activeStage.assignments) {
            if (rem.status === 'pending') {
              rem.status = 'completed';
              rem.actedAt = ts;
            }
          }
          const nextNotify = activateNextStage(
            inst,
            {
              sourceModule: inst.sourceModule,
              requestType: inst.requestType,
              departmentId: inst.requesterDepartmentId,
              buildingId: inst.buildingId,
              priority: inst.priority,
              attributes: inst.attributes,
              previousDecision: 'approved',
            },
            wf.slaConfig,
            activeStage.order + 1
          );
          if (nextNotify.length > 0) {
            notifications.push({
              recipients: nextNotify,
              titleFa: `مرحله جدید تایید: ${inst.requestNumber}`,
              titleEn: `Next Approval Stage: ${inst.requestNumber}`,
              bodyFa: `درخواست «${inst.title}» به مرحله ${inst.currentStageOrder} ارجاع شد.`,
              bodyEn: `Request "${inst.title}" moved to stage ${inst.currentStageOrder}.`,
              tab: 'wf-pending',
            });
          } else if (inst.workflowStatus === 'approved') {
            notifications.push({
              recipients: [{ userId: inst.requesterUserId, username: inst.requesterUsername }],
              titleFa: `تایید نهایی درخواست: ${inst.requestNumber}`,
              titleEn: `Request Approved: ${inst.requestNumber}`,
              bodyFa: `درخواست «${inst.title}» تایید نهایی شد (وضعیت عملیاتی مستقل از تایید باقی می‌ماند).`,
              bodyEn: `Request "${inst.title}" received final approval (operational execution proceeds separately).`,
              tab: 'wf-submitted',
            });
          }
        } else {
          inst.workflowStatus = 'in_review';
        }

        appendDecision({
          action: activeStage.taskOnly ? 'task_complete' : 'approve',
          newStatus: inst.workflowStatus,
          onBehalfOfUserId: right.delegation?.delegatorUserId || null,
          onBehalfOfUsername: right.delegation?.delegatorUsername || null,
          delegationId: right.delegation?.id || null,
        });
        break;
      }

      case 'reject': {
        const right = resolveActorApprovalRight(actor, inst, wf.delegations);
        if (!right.allowed || !activeStage) {
          throw new WfError(403, 'APPROVAL_DENIED', right.reason || 'You are not authorized to reject this stage.');
        }
        const reason = String(payload.reason || payload.comment || '').trim();
        if (!reason) {
          throw new WfError(400, 'REASON_REQUIRED', 'A rejection reason is mandatory.');
        }
        if (right.assignment) {
          right.assignment.status = 'rejected';
          right.assignment.actedAt = ts;
        }
        activeStage.status = 'rejected';
        activeStage.completedAt = ts;
        for (const rem of activeStage.assignments) {
          if (rem.status === 'pending') {
            rem.status = 'cancelled';
            rem.actedAt = ts;
          }
        }
        inst.workflowStatus = 'rejected';
        inst.currentStageOrder = null;
        inst.completedAt = ts;
        inst.slaStatus = 'completed';

        appendDecision({
          action: 'reject',
          newStatus: 'rejected',
          reason,
          onBehalfOfUserId: right.delegation?.delegatorUserId || null,
          onBehalfOfUsername: right.delegation?.delegatorUsername || null,
          delegationId: right.delegation?.id || null,
        });

        notifications.push({
          recipients: [{ userId: inst.requesterUserId, username: inst.requesterUsername }],
          titleFa: `رد درخواست: ${inst.requestNumber}`,
          titleEn: `Request Rejected: ${inst.requestNumber}`,
          bodyFa: `درخواست «${inst.title}» رد شد. علت: ${reason}`,
          bodyEn: `Request "${inst.title}" was rejected. Reason: ${reason}`,
          severity: 'warning',
          tab: 'wf-submitted',
        });
        break;
      }

      case 'return': {
        const right = resolveActorApprovalRight(actor, inst, wf.delegations);
        if (!right.allowed || !activeStage) {
          throw new WfError(403, 'APPROVAL_DENIED', right.reason || 'You are not authorized to return this request.');
        }
        const reason = String(payload.reason || payload.comment || '').trim();
        if (!reason) {
          throw new WfError(400, 'REASON_REQUIRED', 'A reason is required when returning a request for correction.');
        }
        if (right.assignment) {
          right.assignment.status = 'returned';
          right.assignment.actedAt = ts;
        }
        activeStage.status = 'returned';
        // Preserve full approval history; requester will revise & resubmit
        inst.workflowStatus = 'returned';
        appendDecision({
          action: 'return',
          newStatus: 'returned',
          reason,
          onBehalfOfUserId: right.delegation?.delegatorUserId || null,
          onBehalfOfUsername: right.delegation?.delegatorUsername || null,
          delegationId: right.delegation?.id || null,
        });

        notifications.push({
          recipients: [{ userId: inst.requesterUserId, username: inst.requesterUsername }],
          titleFa: `بازگشت جهت اصلاح: ${inst.requestNumber}`,
          titleEn: `Returned for Correction: ${inst.requestNumber}`,
          bodyFa: `درخواست «${inst.title}» جهت اصلاح بازگردانده شد: ${reason}`,
          bodyEn: `Request "${inst.title}" returned for correction: ${reason}`,
          severity: 'warning',
          tab: 'wf-submitted',
        });
        break;
      }

      case 'resubmit': {
        if (!actorMatchesUser(actor, inst.requesterUserId, inst.requesterUsername) && !actor.isSuperAdmin) {
          throw new WfError(403, 'FORBIDDEN', 'Only the requester can resubmit a returned request.');
        }
        if (inst.workflowStatus !== 'returned') {
          throw new WfError(400, 'INVALID_STATE', 'Only returned requests can be resubmitted.');
        }
        const policy = inst.snapshot.resubmissionPolicy || 'resume_returned_stage';
        let startOrder = 1;
        if (policy === 'resume_returned_stage' && activeStage) {
          startOrder = activeStage.order;
          activeStage.status = 'waiting';
          activeStage.approvalsReceived = 0;
        } else {
          for (const st of inst.stages) {
            if (st.status !== 'skipped') {
              st.status = 'waiting';
              st.approvalsReceived = 0;
              st.completedAt = null;
            }
          }
          startOrder = 1;
        }
        const notifyNext = activateNextStage(
          inst,
          {
            sourceModule: inst.sourceModule,
            requestType: inst.requestType,
            departmentId: inst.requesterDepartmentId,
            buildingId: inst.buildingId,
            priority: inst.priority,
            attributes: inst.attributes,
            previousDecision: 'resubmit',
          },
          wf.slaConfig,
          startOrder
        );
        appendDecision({ action: 'resubmit', newStatus: inst.workflowStatus, comment: payload.comment });
        if (notifyNext.length > 0) {
          notifications.push({
            recipients: notifyNext,
            titleFa: `ارسال مجدد درخواست: ${inst.requestNumber}`,
            titleEn: `Request Resubmitted: ${inst.requestNumber}`,
            bodyFa: `درخواست «${inst.title}» اصلاح و مجدداً ارسال شد.`,
            bodyEn: `Request "${inst.title}" has been revised and resubmitted.`,
            tab: 'wf-pending',
          });
        }
        break;
      }

      case 'delegate': {
        const right = resolveActorApprovalRight(actor, inst, wf.delegations);
        if (!right.allowed || !activeStage || !right.assignment) {
          throw new WfError(403, 'FORBIDDEN', 'You are not authorized to delegate this stage.');
        }
        const target = String(payload.targetUserId || payload.targetUsername || '').trim();
        if (!target) throw new WfError(400, 'VALIDATION_ERROR', 'Target delegate user is required.');
        const directory = await listUnifiedDirectoryUsers();
        const targetUser = directory.find(
          (d) => d.userId.toLowerCase() === target.toLowerCase() || d.username.toLowerCase() === target.toLowerCase()
        );
        if (!targetUser || targetUser.status === 'disabled') {
          throw new WfError(404, 'USER_NOT_FOUND', 'Delegate user not found or disabled.');
        }
        if (actorMatchesUser(actor, targetUser.userId, targetUser.username)) {
          throw new WfError(400, 'VALIDATION_ERROR', 'Cannot delegate to yourself.');
        }

        const prevAssign = right.assignment;
        prevAssign.status = 'delegated';
        prevAssign.actedAt = ts;
        const newAssign: WfAssignment = {
          id: makeWfId('wfa'),
          instanceId: inst.id,
          stageInstanceId: activeStage.id,
          stageOrder: activeStage.order,
          assigneeUserId: targetUser.userId,
          assigneeUsername: targetUser.username,
          assigneeDisplayName: targetUser.displayName,
          assignmentType: 'delegate',
          status: 'pending',
          delegatedFromUserId: actor.userId,
          delegatedFromUsername: actor.username,
          assignedAt: ts,
          dueAt: activeStage.dueAt,
          actedAt: null,
        };
        activeStage.assignments.push(newAssign);
        appendDecision({
          action: 'delegate',
          newStatus: inst.workflowStatus,
          reason: payload.reason,
          metadata: { delegatedTo: targetUser.username },
        });
        notifications.push({
          recipients: [{ userId: targetUser.userId, username: targetUser.username }],
          titleFa: `تفویض اختیار تایید: ${inst.requestNumber}`,
          titleEn: `Approval Delegated: ${inst.requestNumber}`,
          bodyFa: `${actor.displayName} بررسی درخواست «${inst.title}» را به شما تفویض کرد.`,
          bodyEn: `${actor.displayName} delegated approval of "${inst.title}" to you.`,
          tab: 'wf-pending',
        });
        break;
      }

      case 'reassign': {
        if (!canActorManageInstance(actor, inst, 'canReassign')) {
          throw new WfError(403, 'FORBIDDEN', 'You lack management permission to reassign workflows.');
        }
        if (!activeStage) throw new WfError(400, 'INVALID_STATE', 'No active stage to reassign.');
        const target = String(payload.targetUserId || payload.targetUsername || '').trim();
        const directory = await listUnifiedDirectoryUsers();
        const targetUser = directory.find(
          (d) => d.userId.toLowerCase() === target.toLowerCase() || d.username.toLowerCase() === target.toLowerCase()
        );
        if (!targetUser || targetUser.status === 'disabled') {
          throw new WfError(404, 'USER_NOT_FOUND', 'Target user not found or disabled.');
        }
        for (const a of activeStage.assignments) {
          if (a.status === 'pending') {
            a.status = 'reassigned';
            a.actedAt = ts;
          }
        }
        activeStage.assignments.push({
          id: makeWfId('wfa'),
          instanceId: inst.id,
          stageInstanceId: activeStage.id,
          stageOrder: activeStage.order,
          assigneeUserId: targetUser.userId,
          assigneeUsername: targetUser.username,
          assigneeDisplayName: targetUser.displayName,
          assignmentType: 'approval',
          status: 'pending',
          assignedAt: ts,
          dueAt: activeStage.dueAt,
          actedAt: null,
        });
        appendDecision({
          action: 'reassign',
          newStatus: inst.workflowStatus,
          reason: payload.reason,
          metadata: { reassignedTo: targetUser.username },
        });
        notifications.push({
          recipients: [{ userId: targetUser.userId, username: targetUser.username }],
          titleFa: `ارجاع مجدد درخواست: ${inst.requestNumber}`,
          titleEn: `Workflow Reassigned: ${inst.requestNumber}`,
          bodyFa: `درخواست «${inst.title}» توسط ${actor.displayName} به شما ارجاع شد.`,
          bodyEn: `Request "${inst.title}" was reassigned to you by ${actor.displayName}.`,
          tab: 'wf-pending',
        });
        break;
      }

      case 'escalate': {
        if (!canActorManageInstance(actor, inst, 'canEscalate')) {
          throw new WfError(403, 'FORBIDDEN', 'You lack permission to escalate workflows.');
        }
        if (!activeStage) throw new WfError(400, 'INVALID_STATE', 'No active stage to escalate.');
        activeStage.escalatedAt = ts;
        for (const a of activeStage.assignments) {
          if (a.status === 'pending') a.isEscalated = true;
        }
        appendDecision({ action: 'escalate', newStatus: inst.workflowStatus, reason: payload.reason });
        notifications.push({
          recipients: activeStage.assignments
            .filter((a) => a.status === 'pending')
            .map((a) => ({ userId: a.assigneeUserId, username: a.assigneeUsername })),
          titleFa: `ارجاع اضطراری (Escalation): ${inst.requestNumber}`,
          titleEn: `Workflow Escalated: ${inst.requestNumber}`,
          bodyFa: `درخواست «${inst.title}» نیازمند رسیدگی فوری است.`,
          bodyEn: `Request "${inst.title}" has been escalated for urgent attention.`,
          severity: 'critical',
          tab: 'wf-pending',
        });
        break;
      }

      case 'cancel': {
        if (!canActorManageInstance(actor, inst, 'canCancel')) {
          throw new WfError(403, 'FORBIDDEN', 'You lack management permission to cancel workflows.');
        }
        if (['approved', 'rejected', 'cancelled', 'withdrawn'].includes(inst.workflowStatus)) {
          throw new WfError(400, 'INVALID_STATE', 'Workflow is already closed.');
        }
        inst.workflowStatus = 'cancelled';
        inst.currentStageOrder = null;
        inst.completedAt = ts;
        inst.slaStatus = 'completed';
        for (const st of inst.stages) {
          if (st.status === 'active' || st.status === 'waiting') {
            st.status = 'cancelled';
            st.completedAt = ts;
            for (const a of st.assignments) {
              if (a.status === 'pending') a.status = 'cancelled';
            }
          }
        }
        appendDecision({ action: 'cancel', newStatus: 'cancelled', reason: payload.reason });
        break;
      }

      case 'withdraw': {
        if (!actorMatchesUser(actor, inst.requesterUserId, inst.requesterUsername) && !actor.isSuperAdmin) {
          throw new WfError(403, 'FORBIDDEN', 'Only the requester can withdraw this request.');
        }
        if (!['pending', 'in_review', 'returned', 'draft'].includes(inst.workflowStatus)) {
          throw new WfError(400, 'INVALID_STATE', 'Workflow cannot be withdrawn in its current status.');
        }
        inst.workflowStatus = 'withdrawn';
        inst.currentStageOrder = null;
        inst.completedAt = ts;
        inst.slaStatus = 'completed';
        for (const st of inst.stages) {
          if (st.status === 'active' || st.status === 'waiting') {
            st.status = 'cancelled';
            for (const a of st.assignments) {
              if (a.status === 'pending') a.status = 'cancelled';
            }
          }
        }
        appendDecision({ action: 'withdraw', newStatus: 'withdrawn', reason: payload.reason });
        break;
      }

      case 'reopen': {
        if (!canActorManageInstance(actor, inst, 'canReopen')) {
          throw new WfError(403, 'FORBIDDEN', 'You lack management permission to reopen workflows.');
        }
        if (!['rejected', 'cancelled', 'withdrawn'].includes(inst.workflowStatus)) {
          throw new WfError(400, 'INVALID_STATE', 'Only closed (rejected/cancelled/withdrawn) requests can be reopened.');
        }
        for (const st of inst.stages) {
          st.status = 'waiting';
          st.approvalsReceived = 0;
          st.completedAt = null;
        }
        inst.completedAt = null;
        const notifyNext = activateNextStage(inst, { ...inst.attributes, priority: inst.priority }, wf.slaConfig, 1);
        appendDecision({ action: 'reopen', newStatus: inst.workflowStatus, reason: payload.reason });
        if (notifyNext.length > 0) {
          notifications.push({
            recipients: notifyNext,
            titleFa: `بازگشایی درخواست: ${inst.requestNumber}`,
            titleEn: `Workflow Reopened: ${inst.requestNumber}`,
            bodyFa: `درخواست «${inst.title}» مجدداً بازگشایی شد.`,
            bodyEn: `Request "${inst.title}" has been reopened.`,
            tab: 'wf-pending',
          });
        }
        break;
      }

      default:
        throw new WfError(400, 'UNSUPPORTED_ACTION', `Unsupported action: ${payload.action}`);
    }

    inst.version += 1;
    inst.updatedAt = ts;
    inst.slaStatus = computeSlaStatus(inst);
    persistWfStore(store);

    await recordWfAudit({
      actor,
      action: `WF_${payload.action.toUpperCase()}`,
      titleFa: `اقدام ${payload.action} روی ${inst.requestNumber}`,
      titleEn: `Workflow ${payload.action} on ${inst.requestNumber}`,
      detailsFa: `${actor.displayName} اقدام ${payload.action} را ثبت کرد (${prevStatus} ← ${inst.workflowStatus}).`,
      detailsEn: `${actor.displayName} executed ${payload.action} (${prevStatus} -> ${inst.workflowStatus}).`,
      sourceModule: inst.sourceModule,
      requestRef: inst.requestNumber,
      severity: payload.action === 'reject' || payload.action === 'escalate' ? 'warning' : 'info',
      metadata: { instanceId: inst.id, reason: payload.reason || null, operationalStatus: inst.operationalStatus },
    });

    for (const n of notifications) {
      await notifyWfUsers({
        recipients: n.recipients,
        titleFa: n.titleFa,
        titleEn: n.titleEn,
        bodyFa: n.bodyFa,
        bodyEn: n.bodyEn,
        severity: n.severity,
        instanceId: inst.id,
        requestRef: inst.requestNumber,
        actionTab: n.tab,
      });
    }

    if (inst.workflowStatus === 'approved' || inst.workflowStatus === 'rejected' || inst.workflowStatus === 'cancelled') {
      await fireModuleHooks(inst);
    }

    return annotateInstanceForActor(inst, actor, wf.delegations);
  });
}

/**
 * Updates module operational status independently of workflowStatus!
 * E.g. Material Movement can be workflowStatus='approved' while operationalStatus='pending_physical_release' -> 'dispatched' -> 'received'.
 */
export async function updateOperationalStatus(
  actor: WfActor,
  instanceId: string,
  operationalStatus: string,
  note?: string
): Promise<WfWorkflowInstance> {
  return withInstanceLock(instanceId, async () => {
    const { store, wf } = getWfSlice();
    const inst = wf.instances.find((i) => i.id === instanceId);
    if (!inst) throw new WfError(404, 'NOT_FOUND', 'Workflow instance not found.');
    const prevOp = inst.operationalStatus;
    inst.operationalStatus = operationalStatus;
    inst.updatedAt = nowIso();
    inst.decisions.push({
      id: makeWfId('wfd'),
      instanceId: inst.id,
      actorUserId: actor.userId,
      actorUsername: actor.username,
      actorDisplayName: actor.displayName,
      action: 'operational_update',
      previousStatus: inst.workflowStatus,
      newStatus: inst.workflowStatus,
      comment: note || `Operational status: ${prevOp} -> ${operationalStatus}`,
      metadata: { previousOperationalStatus: prevOp, operationalStatus },
      createdAt: inst.updatedAt,
    });
    persistWfStore(store);
    await recordWfAudit({
      actor,
      action: 'WF_OPERATIONAL_STATUS_UPDATED',
      titleFa: `بروزرسانی وضعیت عملیاتی ${inst.requestNumber}`,
      titleEn: `Operational Status Updated (${inst.requestNumber})`,
      detailsFa: `وضعیت عملیاتی از ${prevOp} به ${operationalStatus} تغییر یافت (وضعیت گردش کار: ${inst.workflowStatus}).`,
      detailsEn: `Operational status changed ${prevOp} -> ${operationalStatus} (workflow status remains ${inst.workflowStatus}).`,
      sourceModule: inst.sourceModule,
      requestRef: inst.requestNumber,
    });
    return annotateInstanceForActor(inst, actor, wf.delegations);
  });
}

/**
 * Explicit, audited migration of a pending workflow instance to the latest policy version.
 * (Normal policy edits NEVER silently alter pending instances!)
 */
export async function migrateInstancePolicy(
  actor: WfActor,
  instanceId: string,
  reason: string
): Promise<WfWorkflowInstance> {
  return withInstanceLock(instanceId, async () => {
    const { store, wf } = getWfSlice();
    const inst = wf.instances.find((i) => i.id === instanceId);
    if (!inst) throw new WfError(404, 'NOT_FOUND', 'Workflow instance not found.');
    if (!canActorManageInstance(actor, inst, 'canMigratePolicy')) {
      throw new WfError(403, 'FORBIDDEN', 'You lack management permission to migrate workflow policies.');
    }
    if (!['pending', 'in_review', 'returned'].includes(inst.workflowStatus)) {
      throw new WfError(400, 'INVALID_STATE', 'Only pending/active workflows can be migrated.');
    }

    const directory = await listUnifiedDirectoryUsers();
    const reqDir = directory.find(
      (d) => d.userId.toLowerCase() === inst.requesterUserId.toLowerCase() || d.username.toLowerCase() === inst.requesterUsername.toLowerCase()
    ) || null;
    const newDeptId = reqDir?.departmentId || inst.requesterDepartmentId;
    const matchedPolicy = resolveApprovalPolicy({
      sourceModule: inst.sourceModule,
      requestType: inst.requestType,
      departmentId: newDeptId,
      positionTitle: reqDir?.positionTitle || null,
      buildingId: inst.buildingId,
      priority: inst.priority,
      attributes: inst.attributes,
    });
    const defId = matchedPolicy?.workflowDefinitionId || inst.snapshot.workflowDefinitionId;
    const definition = wf.definitions.find((d) => d.id === defId);
    const version = definition ? wf.versions.find((v) => v.id === definition.activeVersionId) : null;
    if (!definition || !version) {
      throw new WfError(404, 'POLICY_NOT_FOUND', 'Target policy/workflow version not found.');
    }

    const oldPolicyVer = inst.snapshot.policyVersion;
    const oldWfVer = inst.snapshot.workflowVersionNumber;
    const ts = nowIso();
    const orgMeta = getSharedOrgMetadata();
    const deptObj = newDeptId ? orgMeta.departments.find((d) => d.id === newDeptId) : null;

    const newStagesSnapshot: WfStageSnapshot[] = [...version.stages]
      .sort((a, b) => a.order - b.order)
      .map((st) => ({
        stageId: st.id,
        order: st.order,
        nameFa: st.nameFa,
        nameEn: st.nameEn,
        mode: st.mode,
        quorumCount: st.quorumCount,
        conditions: st.conditions,
        slaHours: st.slaHours ?? version.defaultSlaHours ?? 24,
        slaCalendarMode: st.slaCalendarMode || version.slaCalendarMode || wf.slaConfig.defaultCalendarMode,
        reminderHoursBefore: st.reminderHoursBefore ?? version.reminderHoursBefore ?? 4,
        allowDelegation: st.allowDelegation !== false,
        allowReturn: st.allowReturn !== false,
        taskOnly: Boolean(st.taskOnly),
        resolvedApprovers: resolveStageApprovers(st, reqDir, directory, newDeptId),
      }));

    inst.requesterDepartmentId = newDeptId;
    inst.requesterDepartmentName = deptObj?.name || reqDir?.departmentName || inst.requesterDepartmentName;
    inst.snapshot = {
      capturedAt: ts,
      policyId: matchedPolicy?.id || null,
      policyName: matchedPolicy?.nameEn || definition.nameEn,
      policyVersion: matchedPolicy?.version || 1,
      workflowDefinitionId: definition.id,
      workflowDefinitionCode: definition.code,
      workflowVersionId: version.id,
      workflowVersionNumber: version.versionNumber,
      allowSelfApproval: Boolean(matchedPolicy?.allowSelfApproval ?? version.allowSelfApproval),
      resubmissionPolicy: matchedPolicy?.resubmissionPolicy || version.resubmissionPolicy,
      requesterDepartmentId: newDeptId,
      requesterDepartmentName: inst.requesterDepartmentName,
      requesterPosition: reqDir?.positionTitle || inst.requesterPosition,
      buildingId: inst.buildingId,
      stages: newStagesSnapshot,
    };

    // Rebuild waiting stage instances while preserving immutable decision history
    inst.stages = newStagesSnapshot.map((ss) => ({
      id: makeWfId('wfs'),
      instanceId: inst.id,
      stageId: ss.stageId,
      order: ss.order,
      nameFa: ss.nameFa,
      nameEn: ss.nameEn,
      mode: ss.mode,
      quorumCount: ss.quorumCount,
      taskOnly: ss.taskOnly,
      status: 'waiting',
      approvalsReceived: 0,
      approvalsRequired:
        ss.mode === 'parallel'
          ? Math.max(1, ss.resolvedApprovers.length)
          : ss.mode === 'quorum'
          ? Math.max(1, Math.min(ss.quorumCount || 1, Math.max(1, ss.resolvedApprovers.length)))
          : 1,
      assignments: [],
    }));
    activateNextStage(inst, { ...inst.attributes, departmentId: newDeptId, priority: inst.priority }, wf.slaConfig, 1);

    inst.decisions.push({
      id: makeWfId('wfd'),
      instanceId: inst.id,
      actorUserId: actor.userId,
      actorUsername: actor.username,
      actorDisplayName: actor.displayName,
      action: 'migrate',
      previousStatus: inst.workflowStatus,
      newStatus: inst.workflowStatus,
      reason: reason || 'Explicit policy migration by authorized administrator',
      metadata: { oldPolicyVer, newPolicyVer: inst.snapshot.policyVersion, oldWfVer, newWfVer: inst.snapshot.workflowVersionNumber },
      createdAt: ts,
    });
    inst.version += 1;
    inst.updatedAt = ts;
    persistWfStore(store);

    await recordWfAudit({
      actor,
      action: 'WF_POLICY_MIGRATED',
      titleFa: `انتقال صریح سیاست گردش کار (${inst.requestNumber})`,
      titleEn: `Policy Migrated (${inst.requestNumber})`,
      detailsFa: `سیاست از v${oldPolicyVer} به v${inst.snapshot.policyVersion} منتقل شد. علت: ${reason}`,
      detailsEn: `Migrated from policy v${oldPolicyVer} to v${inst.snapshot.policyVersion}. Reason: ${reason}`,
      sourceModule: inst.sourceModule,
      requestRef: inst.requestNumber,
      severity: 'warning',
    });

    return annotateInstanceForActor(inst, actor, wf.delegations);
  });
}

/**
 * Updates a user's organizational assignment (Local or AD) WITHOUT silently rerouting pending workflows.
 * Records full department change history.
 */
export async function updateUserOrgAssignment(
  actor: WfActor,
  payload: Partial<WfUserOrgAssignment> & {
    userId: string;
    username: string;
    reason?: string;
    migratePendingIds?: string[];
  }
): Promise<{ assignment: WfUserOrgAssignment; pendingAffectedCount: number }> {
  if (!actor.isSuperAdmin && !hasWfPerm(actor, 'wf.org.manage') && !hasWfPerm(actor, 'wf.matrix.manage')) {
    throw new WfError(403, 'FORBIDDEN', 'You do not have permission to manage organizational assignments.');
  }

  const { store, wf } = getWfSlice();
  const orgMeta = getSharedOrgMetadata();
  const existingIdx = wf.userOrgAssignments.findIndex(
    (a) => a.userId.toLowerCase() === payload.userId.toLowerCase() || a.username.toLowerCase() === payload.username.toLowerCase()
  );
  const existing = existingIdx >= 0 ? wf.userOrgAssignments[existingIdx] : null;
  const prevDeptId = existing?.departmentId || null;
  const prevDeptName = existing?.departmentName || null;
  const newDeptId = payload.departmentId !== undefined ? payload.departmentId : prevDeptId;
  const newDeptObj = newDeptId ? orgMeta.departments.find((d) => d.id === newDeptId) : null;
  const newDeptName = newDeptObj?.name || payload.departmentName || (newDeptId === null ? null : prevDeptName);
  const ts = nowIso();

  const history = existing ? [...existing.history] : [];
  if (prevDeptId !== newDeptId) {
    history.unshift({
      changedAt: ts,
      changedBy: actor.username,
      previousDepartmentId: prevDeptId,
      previousDepartmentName: prevDeptName,
      newDepartmentId: newDeptId,
      newDepartmentName: newDeptName,
      reason: payload.reason || 'Department updated',
      migratedInstanceIds: payload.migratePendingIds || [],
    });
  }

  const updated: WfUserOrgAssignment = {
    userId: payload.userId,
    username: payload.username,
    displayName: payload.displayName || existing?.displayName || payload.username,
    email: payload.email ?? existing?.email,
    userType: payload.userType || existing?.userType || 'local',
    organizationId: payload.organizationId ?? existing?.organizationId ?? orgMeta.organizations[0]?.id ?? null,
    companyName: payload.companyName ?? existing?.companyName ?? null,
    businessUnit: payload.businessUnit ?? existing?.businessUnit ?? null,
    departmentId: newDeptId,
    departmentName: newDeptName,
    subDepartment: payload.subDepartment ?? existing?.subDepartment ?? null,
    positionTitle: payload.positionTitle ?? existing?.positionTitle ?? null,
    managerUserId: payload.managerUserId ?? existing?.managerUserId ?? null,
    managerUsername: payload.managerUsername ?? existing?.managerUsername ?? null,
    managerDisplayName: payload.managerDisplayName ?? existing?.managerDisplayName ?? null,
    isDepartmentHead: payload.isDepartmentHead ?? existing?.isDepartmentHead ?? false,
    buildingIds: Array.isArray(payload.buildingIds) ? payload.buildingIds : existing?.buildingIds || [],
    allowMissingDepartmentException:
      payload.allowMissingDepartmentException ?? existing?.allowMissingDepartmentException ?? false,
    missingDepartmentReason: payload.missingDepartmentReason ?? existing?.missingDepartmentReason ?? null,
    missingDepartmentRoutingMode:
      payload.missingDepartmentRoutingMode || existing?.missingDepartmentRoutingMode || 'manual_queue',
    adDistinguishedName: payload.adDistinguishedName ?? existing?.adDistinguishedName ?? null,
    adOrganizationalUnit: payload.adOrganizationalUnit ?? existing?.adOrganizationalUnit ?? null,
    adManagerRaw: payload.adManagerRaw ?? existing?.adManagerRaw ?? null,
    locallyManagedFields: Array.isArray(payload.locallyManagedFields)
      ? payload.locallyManagedFields
      : existing?.locallyManagedFields || [],
    status: payload.status || existing?.status || 'active',
    history,
    updatedBy: actor.username,
    updatedAt: ts,
  };

  if (existingIdx >= 0) {
    wf.userOrgAssignments[existingIdx] = updated;
  } else {
    wf.userOrgAssignments.push(updated);
  }
  persistWfStore(store);

  // Count pending workflows for this user (do NOT silently reroute them!)
  const pendingAffectedCount = wf.instances.filter(
    (i) =>
      actorMatchesUser({ userId: updated.userId, username: updated.username }, i.requesterUserId, i.requesterUsername) &&
      ['pending', 'in_review', 'returned'].includes(i.workflowStatus)
  ).length;

  await recordWfAudit({
    actor,
    action: 'WF_USER_ORG_UPDATED',
    titleFa: `بروزرسانی اطلاعات سازمانی کاربر ${updated.username}`,
    titleEn: `User Org Assignment Updated (${updated.username})`,
    detailsFa: `دپارتمان کاربر از «${prevDeptName || '—'}» به «${newDeptName || '—'}» تغییر یافت. ${pendingAffectedCount} درخواست باز با اسنپ‌شات قبلی حفظ شدند.`,
    detailsEn: `Department changed from "${prevDeptName || 'none'}" to "${newDeptName || 'none'}". ${pendingAffectedCount} pending request(s) retained original snapshot.`,
    sourceModule: 'workflow',
    requestRef: updated.username,
  });

  // Only migrate if explicitly requested & authorized
  if (Array.isArray(payload.migratePendingIds) && payload.migratePendingIds.length > 0) {
    for (const iid of payload.migratePendingIds) {
      await migrateInstancePolicy(actor, iid, payload.reason || 'Department transfer migration');
    }
  }

  return { assignment: updated, pendingAffectedCount };
}

/**
 * Time-bound, scoped Delegation creation with strict authority check.
 * A delegator cannot grant approval permissions they do not possess.
 */
export async function createDelegation(
  actor: WfActor,
  input: {
    delegatorUserId?: string;
    delegatorUsername?: string;
    delegateUserId: string;
    delegateUsername?: string;
    startDate: string;
    endDate: string;
    scope: 'all' | 'specific_modules' | 'specific_types';
    sourceModules?: string[];
    requestTypes?: string[];
    reason?: string;
  }
): Promise<WfDelegation> {
  const canManageAll = actor.isSuperAdmin || canActorManageInstance(actor, {} as any, 'canManageAllDelegations') || hasWfPerm(actor, 'wf.delegation.manage_all');
  const delegatorKey = input.delegatorUserId || input.delegatorUsername || actor.userId;
  const isSelfDelegator = actorMatchesUser(actor, input.delegatorUserId || actor.userId, input.delegatorUsername || actor.username);

  if (!isSelfDelegator && !canManageAll) {
    throw new WfError(403, 'FORBIDDEN', 'You can only create delegations for your own account.');
  }

  const directory = await listUnifiedDirectoryUsers();
  const delegator = directory.find(
    (d) => d.userId.toLowerCase() === delegatorKey.toLowerCase() || d.username.toLowerCase() === delegatorKey.toLowerCase()
  );
  const delegate = directory.find(
    (d) =>
      d.userId.toLowerCase() === (input.delegateUserId || '').toLowerCase() ||
      (input.delegateUsername && d.username.toLowerCase() === input.delegateUsername.toLowerCase())
  );
  if (!delegator || !delegate) {
    throw new WfError(404, 'USER_NOT_FOUND', 'Delegator or delegate user not found.');
  }
  if (delegator.username.toLowerCase() === delegate.username.toLowerCase()) {
    throw new WfError(400, 'VALIDATION_ERROR', 'Delegator and delegate must be different users.');
  }
  if (delegate.status === 'disabled') {
    throw new WfError(400, 'USER_DISABLED', 'Cannot delegate authority to a disabled user.');
  }

  // Enforce: delegator must possess approval authority!
  const delegatorWfActor = buildWfActorFromPolicy({
    userId: delegator.userId,
    username: delegator.username,
    displayName: delegator.displayName,
    role: delegator.role,
    userType: delegator.userType,
    effectivePolicy: delegator.effectivePolicy,
    directoryUser: delegator,
  });
  if (!delegatorWfActor.isSuperAdmin && !delegatorWfActor.approvalScope.canApprove && !hasWfPerm(delegatorWfActor, 'wf.request.approve')) {
    throw new WfError(
      403,
      'DELEGATOR_LACKS_AUTHORITY',
      'Delegator does not hold approval permissions to delegate.'
    );
  }

  const startMs = Date.parse(input.startDate);
  const endMs = Date.parse(input.endDate);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    throw new WfError(400, 'INVALID_DATES', 'End date must be after start date.');
  }

  const { store, wf } = getWfSlice();
  const ts = nowIso();
  const delegation: WfDelegation = {
    id: makeWfId('wfdg'),
    delegatorUserId: delegator.userId,
    delegatorUsername: delegator.username,
    delegatorDisplayName: delegator.displayName,
    delegateUserId: delegate.userId,
    delegateUsername: delegate.username,
    delegateDisplayName: delegate.displayName,
    startDate: new Date(startMs).toISOString(),
    endDate: new Date(endMs).toISOString(),
    scope: input.scope || 'all',
    sourceModules: Array.isArray(input.sourceModules) ? input.sourceModules : [],
    requestTypes: Array.isArray(input.requestTypes) ? input.requestTypes : [],
    reason: input.reason || '',
    status: 'active',
    createdBy: actor.username,
    createdAt: ts,
    auditTrail: [{ at: ts, by: actor.username, action: 'created', note: input.reason }],
  };

  wf.delegations.unshift(delegation);
  persistWfStore(store);

  await recordWfAudit({
    actor,
    action: 'WF_DELEGATION_CREATED',
    titleFa: `ثبت تفویض اختیار (${delegator.displayName} ← ${delegate.displayName})`,
    titleEn: `Delegation Created (${delegator.username} -> ${delegate.username})`,
    detailsFa: `از ${delegation.startDate.slice(0, 10)} تا ${delegation.endDate.slice(0, 10)} (دامنه: ${delegation.scope}).`,
    detailsEn: `Valid ${delegation.startDate.slice(0, 10)} to ${delegation.endDate.slice(0, 10)} (scope: ${delegation.scope}).`,
    sourceModule: 'workflow',
    requestRef: delegation.id,
  });

  await notifyWfUsers({
    recipients: [{ userId: delegate.userId, username: delegate.username }],
    titleFa: 'تفویض اختیار جدید به شما',
    titleEn: 'New Approval Delegation',
    bodyFa: `${delegator.displayName} اختیار تایید خود را از ${delegation.startDate.slice(0, 10)} تا ${delegation.endDate.slice(0, 10)} به شما تفویض کرد.`,
    bodyEn: `${delegator.displayName} delegated approval authority to you from ${delegation.startDate.slice(0, 10)} to ${delegation.endDate.slice(0, 10)}.`,
    actionTab: 'wf-delegations',
  });

  return delegation;
}

export async function revokeDelegation(actor: WfActor, id: string, reason?: string): Promise<WfDelegation> {
  const { store, wf } = getWfSlice();
  const d = wf.delegations.find((x) => x.id === id);
  if (!d) throw new WfError(404, 'NOT_FOUND', 'Delegation not found.');
  const canManageAll = actor.isSuperAdmin || hasWfPerm(actor, 'wf.delegation.manage_all');
  if (!canManageAll && !actorMatchesUser(actor, d.delegatorUserId, d.delegatorUsername)) {
    throw new WfError(403, 'FORBIDDEN', 'You can only revoke your own delegations.');
  }
  const ts = nowIso();
  d.status = 'revoked';
  d.revokedBy = actor.username;
  d.revokedAt = ts;
  d.revokeReason = reason || null;
  d.auditTrail.push({ at: ts, by: actor.username, action: 'revoked', note: reason });
  persistWfStore(store);

  await recordWfAudit({
    actor,
    action: 'WF_DELEGATION_REVOKED',
    titleFa: `لغو تفویض اختیار (${d.delegatorDisplayName})`,
    titleEn: `Delegation Revoked (${d.delegatorUsername})`,
    detailsFa: `تفویض به ${d.delegateDisplayName} لغو شد. علت: ${reason || '—'}`,
    detailsEn: `Delegation to ${d.delegateUsername} revoked. Reason: ${reason || '—'}`,
    sourceModule: 'workflow',
    requestRef: d.id,
  });

  return d;
}

/**
 * Queries My Work — Unified Inbox with strict separation between actionable items & read-only watching items.
 */
export function queryMyWork(
  actor: WfActor,
  params: {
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
  }
): {
  items: WfWorkflowInstance[];
  tasks: WfTask[];
  total: number;
  page: number;
  pageSize: number;
  summary: WfMyWorkSummary;
} {
  const { wf } = getWfSlice();

  // Auto-expire past delegations cleanly during read
  const nowMs = Date.now();
  for (const d of wf.delegations) {
    if (d.status === 'active' && Date.parse(d.endDate) < nowMs) {
      d.status = 'expired';
    }
  }

  const viewable = wf.instances
    .filter((i) => canActorViewInstance(actor, i))
    .map((i) => annotateInstanceForActor(i, actor, wf.delegations));

  const myTasks = wf.tasks.filter(
    (t) =>
      actor.isSuperAdmin ||
      actorMatchesUser(actor, t.assigneeUserId, t.assigneeUsername) ||
      actorMatchesUser(actor, t.createdBy, t.createdBy)
  );
  const openAssignedTasks = myTasks.filter(
    (t) =>
      (t.status === 'open' || t.status === 'in_progress') &&
      actorMatchesUser(actor, t.assigneeUserId, t.assigneeUsername)
  );

  // Classify each item into exact separated buckets
  const pendingApprovals = viewable.filter(
    (i) => i.isActionableForCurrentUser && (i.workflowStatus === 'pending' || i.workflowStatus === 'in_review') && i.requiredAction !== 'complete_task'
  );
  const workflowTaskItems = viewable.filter(
    (i) => i.isActionableForCurrentUser && i.requiredAction === 'complete_task'
  );
  const submitted = viewable.filter((i) => actorMatchesUser(actor, i.requesterUserId, i.requesterUsername));
  const completed = viewable.filter((i) =>
    i.decisions.some(
      (d) =>
        actorMatchesUser(actor, d.actorUserId, d.actorUsername) &&
        ['approve', 'reject', 'return', 'task_complete', 'delegate', 'reassign'].includes(d.action)
    )
  );
  const watching = viewable.filter((i) => !i.isActionableForCurrentUser && !actorMatchesUser(actor, i.requesterUserId, i.requesterUsername));
  const inbox = viewable.filter((i) => i.isActionableForCurrentUser);

  const summary: WfMyWorkSummary = {
    inboxCount: inbox.length + openAssignedTasks.length,
    pendingApprovalsCount: pendingApprovals.length,
    assignedTasksCount: workflowTaskItems.length + openAssignedTasks.length,
    submittedCount: submitted.length,
    completedCount: completed.length,
    watchingCount: watching.length,
    overdueCount: inbox.filter((i) => i.slaStatus === 'overdue').length,
  };

  let bucket: WfWorkflowInstance[] = inbox;
  switch (params.view) {
    case 'pending':
      bucket = pendingApprovals;
      break;
    case 'tasks':
      bucket = workflowTaskItems;
      break;
    case 'submitted':
      bucket = submitted;
      break;
    case 'completed':
      bucket = completed;
      break;
    case 'watching':
      bucket = watching;
      break;
    case 'inbox':
    default:
      bucket = inbox;
      break;
  }

  // Filters
  const q = (params.search || '').trim().toLowerCase();
  bucket = bucket.filter((i) => {
    if (q) {
      const hay = `${i.requestNumber} ${i.title} ${i.requesterDisplayName} ${i.requesterUsername} ${i.sourceModule} ${i.requestType}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (params.sourceModule && params.sourceModule !== 'all' && i.sourceModule !== params.sourceModule) return false;
    if (params.requestType && params.requestType !== 'all' && i.requestType !== params.requestType) return false;
    if (params.departmentId && params.departmentId !== 'all' && i.requesterDepartmentId !== params.departmentId) return false;
    if (params.buildingId && params.buildingId !== 'all' && i.buildingId !== params.buildingId) return false;
    if (params.priority && params.priority !== 'all' && i.priority !== params.priority) return false;
    if (params.status && params.status !== 'all' && i.workflowStatus !== params.status) return false;
    if (params.overdueOnly && i.slaStatus !== 'overdue') return false;
    if (params.assignee && params.assignee.trim()) {
      const needle = params.assignee.trim().toLowerCase();
      if (!(i.activeAssigneeLabels || []).some((l) => l.toLowerCase().includes(needle))) return false;
    }
    if (params.dateFrom && i.submittedAt.slice(0, 10) < params.dateFrom) return false;
    if (params.dateTo && i.submittedAt.slice(0, 10) > params.dateTo) return false;
    return true;
  });

  // Sort
  const prioRank: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 };
  const dir = params.sortDir === 'asc' ? 1 : -1;
  bucket.sort((a, b) => {
    switch (params.sortBy) {
      case 'dueAt':
        return ((Date.parse(a.dueAt || '') || 0) - (Date.parse(b.dueAt || '') || 0)) * dir;
      case 'priority':
        return ((prioRank[a.priority] || 0) - (prioRank[b.priority] || 0)) * dir;
      case 'requestNumber':
        return a.requestNumber.localeCompare(b.requestNumber) * dir;
      case 'submittedAt':
      default:
        return (Date.parse(a.submittedAt) - Date.parse(b.submittedAt)) * dir;
    }
  });

  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = Math.min(100, Math.max(5, Number(params.pageSize) || 20));
  const total = bucket.length;
  const paged = bucket.slice((page - 1) * pageSize, page * pageSize);

  return {
    items: paged,
    tasks: params.view === 'tasks' || params.view === 'inbox' ? openAssignedTasks : [],
    total,
    page,
    pageSize,
    summary,
  };
}
