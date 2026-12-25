/**
 * NEXORA — Phase 1 Foundational Extension
 * Unified Workflow Engine, Approval & Delegation Engine,
 * My Work (Unified Inbox), and Organization & Approval Matrix Types
 */

export type WfPermissionKey =
  | 'wf.inbox.view'
  | 'wf.request.submit'
  | 'wf.request.view_own'
  | 'wf.request.view_department'
  | 'wf.request.view_all'
  | 'wf.request.approve'
  | 'wf.request.reject'
  | 'wf.request.return'
  | 'wf.request.delegate'
  | 'wf.request.reassign'
  | 'wf.request.cancel'
  | 'wf.request.escalate'
  | 'wf.request.reopen'
  | 'wf.request.migrate'
  | 'wf.template.view'
  | 'wf.template.manage'
  | 'wf.matrix.view'
  | 'wf.matrix.manage'
  | 'wf.delegation.manage_own'
  | 'wf.delegation.manage_all'
  | 'wf.org.manage'
  | 'wf.ad_mapping.manage'
  | 'wf.sla.manage';

export type WfViewScopeMode =
  | 'own'
  | 'own_department'
  | 'selected_departments'
  | 'selected_buildings'
  | 'assigned_team'
  | 'all';

export interface WfViewScope {
  mode: WfViewScopeMode;
  departmentIds?: string[];
  buildingIds?: string[];
  groupIds?: string[];
}

export interface WfApprovalScope {
  canApprove: boolean;
  allowedModules?: string[]; // empty or ['*'] means policy-resolved only
  allowedRequestTypes?: string[];
  allowedDepartmentIds?: string[];
  allowedBuildingIds?: string[];
  policyAssignedOnly: boolean; // if true, can ONLY approve when assigned via snapshot/policy/delegation
}

export interface WfManagementScope {
  canReassign?: boolean;
  canEscalate?: boolean;
  canCancel?: boolean;
  canResolveExceptions?: boolean;
  canReopen?: boolean;
  canMigratePolicy?: boolean;
  canManageAllDelegations?: boolean;
  allowedDepartmentIds?: string[];
  allowedBuildingIds?: string[];
}

export type WfModuleKey =
  | 'visitor'
  | 'access_restriction'
  | 'incident'
  | 'parking'
  | 'material_movement'
  | 'patrol'
  | 'key_management'
  | 'emergency'
  | 'general'
  | string;

export type WfPriority = 'low' | 'medium' | 'high' | 'critical';

export type WfStageMode =
  | 'sequential'
  | 'parallel'
  | 'quorum'
  | 'conditional'
  | 'direct';

export type WfApproverRuleType =
  | 'specific_users'
  | 'local_group'
  | 'ad_group'
  | 'department_head'
  | 'requester_manager'
  | 'role_policy';

export type WfInstanceStatus =
  | 'draft'
  | 'pending'
  | 'in_review'
  | 'returned'
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'withdrawn'
  | 'expired';

export type WfStageStatus =
  | 'waiting'
  | 'active'
  | 'approved'
  | 'rejected'
  | 'returned'
  | 'skipped'
  | 'expired'
  | 'cancelled';

export type WfAssignmentStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'returned'
  | 'delegated'
  | 'reassigned'
  | 'completed'
  | 'cancelled'
  | 'expired';

export type WfDecisionAction =
  | 'submit'
  | 'approve'
  | 'reject'
  | 'return'
  | 'resubmit'
  | 'delegate'
  | 'reassign'
  | 'cancel'
  | 'withdraw'
  | 'escalate'
  | 'reopen'
  | 'migrate'
  | 'comment'
  | 'task_complete'
  | 'operational_update';

export type WfSlaCalendarMode = 'calendar' | 'business';

export type WfSlaStatus = 'on_track' | 'at_risk' | 'overdue' | 'completed';

export type WfResubmissionPolicy = 'restart_all' | 'resume_returned_stage' | 'resume_from_start';

export type MyWorkViewKey =
  | 'inbox'
  | 'pending'
  | 'tasks'
  | 'submitted'
  | 'completed'
  | 'watching';

export interface WfConditionRule {
  field: string; // e.g., 'priority', 'attributes.estimatedValue', 'departmentId', 'buildingId', 'previousDecision'
  operator: 'eq' | 'neq' | 'in' | 'not_in' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains' | 'exists';
  value?: any;
}

export interface WfApproverRule {
  type: WfApproverRuleType;
  userIds?: string[]; // specific_users
  groupIds?: string[]; // local_group or ad_group
  roleName?: string; // role_policy
  label?: string;
}

export interface WfStageConfig {
  id: string;
  order: number;
  nameFa: string;
  nameEn: string;
  mode: WfStageMode;
  quorumCount?: number; // for quorum mode (e.g., 2 of 3)
  approverRules: WfApproverRule[];
  conditions?: WfConditionRule[]; // for conditional mode
  slaHours?: number;
  slaCalendarMode?: WfSlaCalendarMode;
  reminderHoursBefore?: number;
  escalationTargetUserIds?: string[];
  escalationTargetRole?: string;
  allowDelegation?: boolean;
  allowReturn?: boolean;
  taskOnly?: boolean; // true for non-approval assigned tasks
}

export interface WfWorkflowDefinition {
  id: string;
  code: string;
  nameFa: string;
  nameEn: string;
  description?: string;
  sourceModule: WfModuleKey;
  requestType: string;
  isActive: boolean;
  activeVersionId: string | null;
  activeVersionNumber: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface WfWorkflowVersion {
  id: string;
  definitionId: string;
  versionNumber: number;
  isActive: boolean;
  stages: WfStageConfig[];
  defaultSlaHours: number;
  slaCalendarMode: WfSlaCalendarMode;
  reminderHoursBefore: number;
  resubmissionPolicy: WfResubmissionPolicy;
  allowSelfApproval: boolean;
  effectiveDate: string;
  changeNote?: string;
  createdBy: string;
  createdAt: string;
}

export interface WfApprovalPolicy {
  id: string;
  nameFa: string;
  nameEn: string;
  description?: string;
  sourceModule: WfModuleKey;
  requestType: string; // '*' allowed for module wildcard
  departmentId?: string | null; // null = any department
  positionTitle?: string | null;
  buildingId?: string | null;
  priority?: WfPriority | null;
  conditions: WfConditionRule[];
  workflowDefinitionId: string;
  workflowVersionId?: string | null; // null = latest active version at submit time
  priorityOrder: number; // lower = evaluated first
  version: number;
  isActive: boolean;
  allowSelfApproval: boolean;
  resubmissionPolicy: WfResubmissionPolicy;
  effectiveDate: string;
  createdBy: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WfOrgUnitExt {
  id: string;
  organizationId: string; // references existing vam_organizations
  unitType: 'company' | 'business_unit' | 'sub_department' | 'position';
  parentDepartmentId?: string | null; // references existing vam_departments
  parentBuildingId?: string | null; // references existing vam_buildings
  name: string;
  code?: string;
  headUserId?: string | null;
  headUsername?: string | null;
  headDisplayName?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WfDepartmentHeadConfig {
  departmentId: string;
  departmentName?: string;
  headUserId: string;
  headUsername: string;
  headDisplayName?: string;
  backupUserId?: string | null;
  backupUsername?: string | null;
  updatedBy?: string;
  updatedAt: string;
}

export interface WfUserOrgHistoryEntry {
  changedAt: string;
  changedBy: string;
  previousDepartmentId?: string | null;
  previousDepartmentName?: string | null;
  newDepartmentId?: string | null;
  newDepartmentName?: string | null;
  reason?: string;
  migratedInstanceIds?: string[];
}

export interface WfUserOrgAssignment {
  userId: string;
  username: string;
  displayName: string;
  email?: string;
  userType: 'local' | 'ad';
  organizationId?: string | null;
  companyName?: string | null;
  businessUnit?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
  subDepartment?: string | null;
  positionTitle?: string | null;
  managerUserId?: string | null;
  managerUsername?: string | null;
  managerDisplayName?: string | null;
  isDepartmentHead?: boolean;
  buildingIds: string[];
  allowMissingDepartmentException?: boolean;
  missingDepartmentReason?: string | null;
  missingDepartmentRoutingMode?: 'fallback_admin' | 'manual_queue' | 'block_submission';
  adDistinguishedName?: string | null;
  adOrganizationalUnit?: string | null;
  adManagerRaw?: string | null;
  locallyManagedFields?: string[]; // fields overridden locally even for AD users
  status: 'active' | 'disabled';
  history: WfUserOrgHistoryEntry[];
  updatedBy?: string;
  updatedAt: string;
}

export type WfAttributeAuthority = 'ad' | 'local';

export interface WfAdAttributeMapping {
  samAccountNameAttr: string;
  displayNameAttr: string;
  emailAttr: string;
  departmentAttr: string;
  titleAttr: string;
  managerAttr: string;
  distinguishedNameAttr: string;
  organizationalUnitAttr: string;
  authoritativeSources: {
    displayName: WfAttributeAuthority;
    email: WfAttributeAuthority;
    department: WfAttributeAuthority;
    title: WfAttributeAuthority;
    manager: WfAttributeAuthority;
    organizationalUnit: WfAttributeAuthority;
  };
  adManagerGrantsApproval: boolean; // MUST default to false per security requirement
  updatedBy?: string;
  updatedAt: string;
}

export interface WfSlaConfig {
  timezone: string;
  workDays: number[]; // 0=Sun..6=Sat (e.g., [6,0,1,2,3] for Sat-Wed Iran)
  workStartHour: number;
  workEndHour: number;
  holidays: string[]; // ISO YYYY-MM-DD
  defaultCalendarMode: WfSlaCalendarMode;
  updatedBy?: string;
  updatedAt: string;
}

export interface WfResolvedApproverSnapshot {
  userId: string;
  username: string;
  displayName: string;
  sourceRuleType: WfApproverRuleType;
  sourceGroupId?: string | null;
}

export interface WfStageSnapshot {
  stageId: string;
  order: number;
  nameFa: string;
  nameEn: string;
  mode: WfStageMode;
  quorumCount?: number;
  conditions?: WfConditionRule[];
  slaHours: number;
  slaCalendarMode: WfSlaCalendarMode;
  reminderHoursBefore: number;
  allowDelegation: boolean;
  allowReturn: boolean;
  taskOnly: boolean;
  escalationTargetUserIds?: string[];
  escalationTargetRole?: string;
  resolvedApprovers: WfResolvedApproverSnapshot[];
}

export interface WfApprovalSnapshot {
  capturedAt: string;
  policyId: string | null;
  policyName: string;
  policyVersion: number;
  workflowDefinitionId: string;
  workflowDefinitionCode: string;
  workflowVersionId: string;
  workflowVersionNumber: number;
  allowSelfApproval: boolean;
  resubmissionPolicy: WfResubmissionPolicy;
  requesterDepartmentId?: string | null;
  requesterDepartmentName?: string | null;
  requesterPosition?: string | null;
  buildingId?: string | null;
  stages: WfStageSnapshot[];
}

export interface WfAssignment {
  id: string;
  instanceId: string;
  stageInstanceId: string;
  stageOrder: number;
  assigneeUserId: string;
  assigneeUsername: string;
  assigneeDisplayName: string;
  assignmentType: 'approval' | 'task' | 'escalation' | 'delegate';
  status: WfAssignmentStatus;
  delegatedFromUserId?: string | null;
  delegatedFromUsername?: string | null;
  delegationId?: string | null;
  isEscalated?: boolean;
  assignedAt: string;
  dueAt?: string | null;
  actedAt?: string | null;
}

export interface WfStageInstance {
  id: string;
  instanceId: string;
  stageId: string;
  order: number;
  nameFa: string;
  nameEn: string;
  mode: WfStageMode;
  quorumCount?: number;
  taskOnly: boolean;
  status: WfStageStatus;
  startedAt?: string | null;
  dueAt?: string | null;
  completedAt?: string | null;
  approvalsReceived: number;
  approvalsRequired: number;
  reminderSentAt?: string | null;
  escalatedAt?: string | null;
  assignments: WfAssignment[];
}

export interface WfDecisionRecord {
  id: string;
  instanceId: string;
  stageInstanceId?: string | null;
  stageOrder?: number | null;
  actorUserId: string;
  actorUsername: string;
  actorDisplayName: string;
  onBehalfOfUserId?: string | null;
  onBehalfOfUsername?: string | null;
  delegationId?: string | null;
  action: WfDecisionAction;
  previousStatus: WfInstanceStatus;
  newStatus: WfInstanceStatus;
  reason?: string | null;
  comment?: string | null;
  idempotencyKey?: string | null;
  metadata?: Record<string, any> | null;
  createdAt: string;
}

export interface WfComment {
  id: string;
  instanceId: string;
  authorUserId: string;
  authorUsername: string;
  authorDisplayName: string;
  body: string;
  createdAt: string;
}

export interface WfTask {
  id: string;
  instanceId?: string | null;
  requestNumber?: string | null;
  sourceModule: WfModuleKey;
  title: string;
  description?: string;
  assigneeUserId: string;
  assigneeUsername: string;
  assigneeDisplayName: string;
  priority: WfPriority;
  status: 'open' | 'in_progress' | 'completed' | 'cancelled';
  dueAt?: string | null;
  completedAt?: string | null;
  completedBy?: string | null;
  createdBy: string;
  createdAt: string;
}

export interface WfAttachmentRef {
  id: string;
  name: string;
  url: string;
  mimeType?: string;
  sizeBytes?: number;
}

export interface WfWorkflowInstance {
  id: string;
  requestNumber: string;
  sourceModule: WfModuleKey;
  sourceRecordId: string;
  sourceRecordRef?: string | null;
  requestType: string;
  title: string;
  description?: string | null;
  requesterUserId: string;
  requesterUsername: string;
  requesterDisplayName: string;
  requesterUserType: 'local' | 'ad';
  requesterDepartmentId?: string | null;
  requesterDepartmentName?: string | null;
  requesterPosition?: string | null;
  buildingId?: string | null;
  buildingName?: string | null;
  priority: WfPriority;
  attributes: Record<string, any>;
  attachments: WfAttachmentRef[];
  watcherUserIds: string[];
  // Strictly separated workflow status vs module operational status!
  workflowStatus: WfInstanceStatus;
  operationalStatus: string;
  currentStageOrder: number | null;
  currentStageNameFa?: string | null;
  currentStageNameEn?: string | null;
  snapshot: WfApprovalSnapshot;
  stages: WfStageInstance[];
  decisions: WfDecisionRecord[];
  comments: WfComment[];
  submittedAt: string;
  dueAt?: string | null;
  completedAt?: string | null;
  slaStatus: WfSlaStatus;
  version: number; // optimistic concurrency lock
  updatedAt: string;
  // Computed per-request annotations returned by backend for current actor
  canApprove?: boolean;
  canReject?: boolean;
  canReturn?: boolean;
  canDelegate?: boolean;
  canReassign?: boolean;
  canCancel?: boolean;
  canWithdraw?: boolean;
  canEscalate?: boolean;
  canReopen?: boolean;
  canMigrate?: boolean;
  requiredAction?: string | null;
  activeAssigneeLabels?: string[];
  isActionableForCurrentUser?: boolean;
  isWatchingOnly?: boolean;
}

export interface WfDelegation {
  id: string;
  delegatorUserId: string;
  delegatorUsername: string;
  delegatorDisplayName: string;
  delegateUserId: string;
  delegateUsername: string;
  delegateDisplayName: string;
  startDate: string; // ISO
  endDate: string; // ISO
  scope: 'all' | 'specific_modules' | 'specific_types';
  sourceModules: string[];
  requestTypes: string[];
  reason?: string;
  status: 'active' | 'revoked' | 'expired';
  createdBy: string;
  createdAt: string;
  revokedBy?: string | null;
  revokedAt?: string | null;
  revokeReason?: string | null;
  auditTrail: Array<{ at: string; by: string; action: string; note?: string }>;
}

export interface WfMyWorkSummary {
  inboxCount: number;
  pendingApprovalsCount: number;
  assignedTasksCount: number;
  submittedCount: number;
  completedCount: number;
  watchingCount: number;
  overdueCount: number;
}
