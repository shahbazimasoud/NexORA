import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  getPgPool,
  isPostgresConnected,
  loadFallbackStore,
  saveFallbackStore,
  getAllUsers,
  getUserGroups,
  getActiveDirectoryConfig,
  getEffectivePolicyForUser,
} from './db';
import { getVamMetadataData } from './visitorDb';
import {
  WfAdAttributeMapping,
  WfApprovalPolicy,
  WfDelegation,
  WfDepartmentHeadConfig,
  WfOrgUnitExt,
  WfSlaConfig,
  WfTask,
  WfUserOrgAssignment,
  WfWorkflowDefinition,
  WfWorkflowInstance,
  WfWorkflowVersion,
} from '../src/types/workflow';

export interface WfStoreSlice {
  definitions: WfWorkflowDefinition[];
  versions: WfWorkflowVersion[];
  policies: WfApprovalPolicy[];
  orgUnits: WfOrgUnitExt[];
  departmentHeads: WfDepartmentHeadConfig[];
  userOrgAssignments: WfUserOrgAssignment[];
  instances: WfWorkflowInstance[];
  tasks: WfTask[];
  delegations: WfDelegation[];
  adMapping: WfAdAttributeMapping;
  slaConfig: WfSlaConfig;
  seqCounter: number;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function makeWfId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
}

export function defaultAdMapping(): WfAdAttributeMapping {
  return {
    samAccountNameAttr: 'sAMAccountName',
    displayNameAttr: 'displayName',
    emailAttr: 'mail',
    departmentAttr: 'department',
    titleAttr: 'title',
    managerAttr: 'manager',
    distinguishedNameAttr: 'distinguishedName',
    organizationalUnitAttr: 'ou',
    authoritativeSources: {
      displayName: 'ad',
      email: 'ad',
      department: 'ad',
      title: 'ad',
      manager: 'ad',
      organizationalUnit: 'ad',
    },
    adManagerGrantsApproval: false, // Mandatory security rule: AD manager does NOT auto-grant approval
    updatedBy: 'system',
    updatedAt: nowIso(),
  };
}

export function defaultSlaConfig(): WfSlaConfig {
  return {
    timezone: 'Asia/Tehran',
    workDays: [6, 0, 1, 2, 3], // Sat-Wed (configurable, never hardcoded in engine logic)
    workStartHour: 8,
    workEndHour: 17,
    holidays: [],
    defaultCalendarMode: 'business',
    updatedBy: 'system',
    updatedAt: nowIso(),
  };
}

function buildSeedDefinitionsAndPolicies(): {
  definitions: WfWorkflowDefinition[];
  versions: WfWorkflowVersion[];
  policies: WfApprovalPolicy[];
} {
  const ts = nowIso();
  const defs: WfWorkflowDefinition[] = [];
  const vers: WfWorkflowVersion[] = [];
  const pols: WfApprovalPolicy[] = [];

  const registerTemplate = (opts: {
    id: string;
    code: string;
    nameFa: string;
    nameEn: string;
    description: string;
    sourceModule: string;
    requestType: string;
    stages: WfWorkflowVersion['stages'];
    policyId: string;
    policyNameFa: string;
    policyNameEn: string;
    priorityOrder: number;
    defaultSlaHours?: number;
  }) => {
    const verId = `${opts.id}-v1`;
    defs.push({
      id: opts.id,
      code: opts.code,
      nameFa: opts.nameFa,
      nameEn: opts.nameEn,
      description: opts.description,
      sourceModule: opts.sourceModule,
      requestType: opts.requestType,
      isActive: true,
      activeVersionId: verId,
      activeVersionNumber: 1,
      createdBy: 'system',
      createdAt: ts,
      updatedAt: ts,
    });
    vers.push({
      id: verId,
      definitionId: opts.id,
      versionNumber: 1,
      isActive: true,
      stages: opts.stages,
      defaultSlaHours: opts.defaultSlaHours ?? 24,
      slaCalendarMode: 'business',
      reminderHoursBefore: 4,
      resubmissionPolicy: 'resume_returned_stage',
      allowSelfApproval: false,
      effectiveDate: ts,
      changeNote: 'Initial foundational template',
      createdBy: 'system',
      createdAt: ts,
    });
    pols.push({
      id: opts.policyId,
      nameFa: opts.policyNameFa,
      nameEn: opts.policyNameEn,
      description: opts.description,
      sourceModule: opts.sourceModule,
      requestType: opts.requestType,
      departmentId: null,
      positionTitle: null,
      buildingId: null,
      priority: null,
      conditions: [],
      workflowDefinitionId: opts.id,
      workflowVersionId: null,
      priorityOrder: opts.priorityOrder,
      version: 1,
      isActive: true,
      allowSelfApproval: false,
      resubmissionPolicy: 'resume_returned_stage',
      effectiveDate: ts,
      createdBy: 'system',
      createdAt: ts,
      updatedAt: ts,
    });
  };

  registerTemplate({
    id: 'wfdef-visitor-standard',
    code: 'WF-VAM-STD',
    nameFa: 'تایید استاندارد ملاقات و ورود مراجع',
    nameEn: 'Standard Visitor Access Approval',
    description: 'Two-step sequential approval: Department Head then Security Officer',
    sourceModule: 'visitor',
    requestType: 'visit_request',
    policyId: 'wfpol-visitor-default',
    policyNameFa: 'سیاست پیش‌فرض درخواست ملاقات',
    policyNameEn: 'Default Visit Request Policy',
    priorityOrder: 100,
    defaultSlaHours: 16,
    stages: [
      {
        id: 'st-vam-dept',
        order: 1,
        nameFa: 'تایید مدیر واحد',
        nameEn: 'Department Head Approval',
        mode: 'sequential',
        approverRules: [{ type: 'department_head', label: 'Department Head' }],
        slaHours: 8,
        slaCalendarMode: 'business',
        reminderHoursBefore: 2,
        allowDelegation: true,
        allowReturn: true,
      },
      {
        id: 'st-vam-sec',
        order: 2,
        nameFa: 'تایید حراست و امنیت',
        nameEn: 'Security Approval',
        mode: 'sequential',
        approverRules: [{ type: 'role_policy', roleName: 'Security', label: 'Security Approver' }],
        slaHours: 8,
        slaCalendarMode: 'business',
        reminderHoursBefore: 2,
        allowDelegation: true,
        allowReturn: true,
      },
    ],
  });

  registerTemplate({
    id: 'wfdef-movement-standard',
    code: 'WF-MOV-STD',
    nameFa: 'فرآیند ۳ مرحله‌ای ورود و خروج کالا و تجهیزات',
    nameEn: '3-Stage Material Movement Approval',
    description: 'Department head -> Security review -> Logistics gate release approval (keeps physical release status separate)',
    sourceModule: 'material_movement',
    requestType: 'movement_request',
    policyId: 'wfpol-movement-default',
    policyNameFa: 'سیاست پیش‌فرض جابجایی کالا',
    policyNameEn: 'Default Material Movement Policy',
    priorityOrder: 100,
    defaultSlaHours: 24,
    stages: [
      {
        id: 'st-mov-dept',
        order: 1,
        nameFa: 'تایید واحد درخواست‌کننده',
        nameEn: 'Requesting Department Approval',
        mode: 'sequential',
        approverRules: [{ type: 'department_head', label: 'Department Head' }],
        slaHours: 8,
        slaCalendarMode: 'business',
        allowDelegation: true,
        allowReturn: true,
      },
      {
        id: 'st-mov-sec',
        order: 2,
        nameFa: 'بررسی و تایید حراست',
        nameEn: 'Security Review',
        mode: 'sequential',
        approverRules: [{ type: 'role_policy', roleName: 'Security', label: 'Security Reviewer' }],
        slaHours: 8,
        slaCalendarMode: 'business',
        allowDelegation: true,
        allowReturn: true,
      },
      {
        id: 'st-mov-final',
        order: 3,
        nameFa: 'تایید نهایی مدیریت',
        nameEn: 'Final Management Authorization',
        mode: 'sequential',
        approverRules: [{ type: 'role_policy', roleName: 'Admin', label: 'Authorized Manager' }],
        slaHours: 8,
        slaCalendarMode: 'business',
        allowDelegation: true,
        allowReturn: true,
      },
    ],
  });

  registerTemplate({
    id: 'wfdef-parking-standard',
    code: 'WF-PRK-STD',
    nameFa: 'تایید مجوز پارکینگ',
    nameEn: 'Parking Permit Approval',
    description: 'Department head and parking/security manager approval',
    sourceModule: 'parking',
    requestType: 'parking_permit',
    policyId: 'wfpol-parking-default',
    policyNameFa: 'سیاست پیش‌فرض مجوز پارکینگ',
    policyNameEn: 'Default Parking Permit Policy',
    priorityOrder: 100,
    defaultSlaHours: 24,
    stages: [
      {
        id: 'st-prk-dept',
        order: 1,
        nameFa: 'تایید واحد متقاضی',
        nameEn: 'Department Endorsement',
        mode: 'sequential',
        approverRules: [{ type: 'department_head', label: 'Department Head' }],
        slaHours: 12,
        slaCalendarMode: 'business',
        allowDelegation: true,
        allowReturn: true,
      },
      {
        id: 'st-prk-sec',
        order: 2,
        nameFa: 'تخصیص و تایید پارکینگ',
        nameEn: 'Parking Allocation Approval',
        mode: 'sequential',
        approverRules: [{ type: 'role_policy', roleName: 'Admin', label: 'Parking Administrator' }],
        slaHours: 12,
        slaCalendarMode: 'business',
        allowDelegation: true,
        allowReturn: true,
      },
    ],
  });

  registerTemplate({
    id: 'wfdef-restriction-standard',
    code: 'WF-RST-STD',
    nameFa: 'تایید محدودیت دسترسی / استثنای ورود',
    nameEn: 'Access Restriction & Exception Approval',
    description: 'Dual approval with security review and executive sign-off',
    sourceModule: 'access_restriction',
    requestType: 'restriction_change',
    policyId: 'wfpol-restriction-default',
    policyNameFa: 'سیاست پیش‌فرض محدودیت دسترسی',
    policyNameEn: 'Default Access Restriction Policy',
    priorityOrder: 100,
    defaultSlaHours: 12,
    stages: [
      {
        id: 'st-rst-sec',
        order: 1,
        nameFa: 'بررسی کارشناسی حراست',
        nameEn: 'Security Assessment',
        mode: 'sequential',
        approverRules: [{ type: 'role_policy', roleName: 'Security', label: 'Security Manager' }],
        slaHours: 6,
        slaCalendarMode: 'calendar',
        allowDelegation: true,
        allowReturn: true,
      },
      {
        id: 'st-rst-exec',
        order: 2,
        nameFa: 'تایید نهایی مدیریت ارشد',
        nameEn: 'Executive Authorization',
        mode: 'sequential',
        approverRules: [{ type: 'role_policy', roleName: 'Admin', label: 'Executive Approver' }],
        slaHours: 6,
        slaCalendarMode: 'calendar',
        allowDelegation: false,
        allowReturn: true,
      },
    ],
  });

  registerTemplate({
    id: 'wfdef-key-standard',
    code: 'WF-KEY-STD',
    nameFa: 'تایید تحویل کلید حساس',
    nameEn: 'Sensitive Key Checkout Approval',
    description: 'Single-stage custodian approval for restricted keys',
    sourceModule: 'key_management',
    requestType: 'key_checkout',
    policyId: 'wfpol-key-default',
    policyNameFa: 'سیاست پیش‌فرض تحویل کلید',
    policyNameEn: 'Default Key Checkout Policy',
    priorityOrder: 100,
    defaultSlaHours: 8,
    stages: [
      {
        id: 'st-key-cust',
        order: 1,
        nameFa: 'تایید مسئول کلیدها / حراست',
        nameEn: 'Key Custodian Approval',
        mode: 'direct',
        approverRules: [{ type: 'role_policy', roleName: 'Security', label: 'Key Custodian' }],
        slaHours: 8,
        slaCalendarMode: 'calendar',
        allowDelegation: true,
        allowReturn: true,
      },
    ],
  });

  registerTemplate({
    id: 'wfdef-general-4stage',
    code: 'WF-GEN-4STG',
    nameFa: 'گردش کار ۴ مرحله‌ای زنجیره‌ای (سازمانی)',
    nameEn: '4-Stage Sequential Organizational Workflow',
    description: 'Demonstrates dynamic multi-stage sequential routing beyond 2 steps',
    sourceModule: 'general',
    requestType: 'multi_stage_request',
    policyId: 'wfpol-general-default',
    policyNameFa: 'سیاست پیش‌فرض درخواست‌های عمومی',
    policyNameEn: 'Default General Request Policy',
    priorityOrder: 100,
    defaultSlaHours: 48,
    stages: [
      {
        id: 'st-gen-1',
        order: 1,
        nameFa: 'بررسی سرپرست واحد',
        nameEn: 'Stage 1 — Unit Supervisor',
        mode: 'sequential',
        approverRules: [{ type: 'requester_manager', label: 'Direct Manager' }],
        slaHours: 12,
        slaCalendarMode: 'business',
        allowDelegation: true,
        allowReturn: true,
      },
      {
        id: 'st-gen-2',
        order: 2,
        nameFa: 'تایید مدیر دپارتمان',
        nameEn: 'Stage 2 — Department Head',
        mode: 'sequential',
        approverRules: [{ type: 'department_head', label: 'Department Head' }],
        slaHours: 12,
        slaCalendarMode: 'business',
        allowDelegation: true,
        allowReturn: true,
      },
      {
        id: 'st-gen-3',
        order: 3,
        nameFa: 'بررسی انطباق و امنیت',
        nameEn: 'Stage 3 — Security & Compliance',
        mode: 'sequential',
        approverRules: [{ type: 'role_policy', roleName: 'Security', label: 'Security Compliance' }],
        slaHours: 12,
        slaCalendarMode: 'business',
        allowDelegation: true,
        allowReturn: true,
      },
      {
        id: 'st-gen-4',
        order: 4,
        nameFa: 'تصویب نهایی مدیریت',
        nameEn: 'Stage 4 — Final Executive Sign-off',
        mode: 'sequential',
        approverRules: [{ type: 'role_policy', roleName: 'Admin', label: 'Executive Approver' }],
        slaHours: 12,
        slaCalendarMode: 'business',
        allowDelegation: true,
        allowReturn: true,
      },
    ],
  });

  return { definitions: defs, versions: vers, policies: pols };
}

function createEmptySlice(): WfStoreSlice {
  const seed = buildSeedDefinitionsAndPolicies();
  return {
    definitions: seed.definitions,
    versions: seed.versions,
    policies: seed.policies,
    orgUnits: [],
    departmentHeads: [],
    userOrgAssignments: [],
    instances: [],
    tasks: [],
    delegations: [],
    adMapping: defaultAdMapping(),
    slaConfig: defaultSlaConfig(),
    seqCounter: 0,
  };
}

export function getWfSlice(): { store: any; wf: WfStoreSlice } {
  const store = loadFallbackStore() as any;
  let dirty = false;
  if (!store.wf_store || typeof store.wf_store !== 'object') {
    store.wf_store = createEmptySlice();
    dirty = true;
  }
  const wf = store.wf_store as WfStoreSlice;
  if (!Array.isArray(wf.definitions)) { wf.definitions = []; dirty = true; }
  if (!Array.isArray(wf.versions)) { wf.versions = []; dirty = true; }
  if (!Array.isArray(wf.policies)) { wf.policies = []; dirty = true; }
  if (!Array.isArray(wf.orgUnits)) { wf.orgUnits = []; dirty = true; }
  if (!Array.isArray(wf.departmentHeads)) { wf.departmentHeads = []; dirty = true; }
  if (!Array.isArray(wf.userOrgAssignments)) { wf.userOrgAssignments = []; dirty = true; }
  if (!Array.isArray(wf.instances)) { wf.instances = []; dirty = true; }
  if (!Array.isArray(wf.tasks)) { wf.tasks = []; dirty = true; }
  if (!Array.isArray(wf.delegations)) { wf.delegations = []; dirty = true; }
  if (!wf.adMapping || typeof wf.adMapping !== 'object') { wf.adMapping = defaultAdMapping(); dirty = true; }
  if (!wf.slaConfig || typeof wf.slaConfig !== 'object') { wf.slaConfig = defaultSlaConfig(); dirty = true; }
  if (typeof wf.seqCounter !== 'number') { wf.seqCounter = wf.instances.length; dirty = true; }

  if (wf.definitions.length === 0) {
    const seed = buildSeedDefinitionsAndPolicies();
    wf.definitions = seed.definitions;
    wf.versions = seed.versions;
    if (wf.policies.length === 0) wf.policies = seed.policies;
    dirty = true;
  }

  if (dirty) {
    saveFallbackStore(store);
  }
  return { store, wf };
}

export function persistWfStore(store: any): void {
  saveFallbackStore(store);
}

export function nextRequestNumber(store: any, wf: WfStoreSlice, sourceModule: string): string {
  wf.seqCounter = (wf.seqCounter || 0) + 1;
  const prefixMap: Record<string, string> = {
    visitor: 'VAM',
    access_restriction: 'RST',
    incident: 'INC',
    parking: 'PRK',
    material_movement: 'MOV',
    patrol: 'PAT',
    key_management: 'KEY',
    emergency: 'EMG',
    general: 'REQ',
  };
  const prefix = prefixMap[sourceModule] || 'WF';
  const year = new Date().getFullYear();
  const num = String(wf.seqCounter).padStart(5, '0');
  void store;
  return `${prefix}-${year}-${num}`;
}

export async function initWorkflowTables(): Promise<void> {
  getWfSlice();
  if (!isPostgresConnected()) return;
  const pool = getPgPool();
  if (!pool) return;
  try {
    const migPath = path.resolve(process.cwd(), 'backend', 'migrations', '007_workflow_approval_engine.sql');
    if (fs.existsSync(migPath)) {
      const sql = fs.readFileSync(migPath, 'utf8');
      await pool.query(sql);
    }
  } catch (err: any) {
    console.warn('[WF] Postgres migration notice:', err?.message || err);
  }
}

/**
 * Reuses existing VAM organizations, buildings, and departments so NO duplicate tables exist.
 */
export function getSharedOrgMetadata() {
  const store = loadFallbackStore() as any;
  return {
    organizations: (Array.isArray(store?.vam_organizations) ? store.vam_organizations : []) as Array<{ id: string; name: string; code?: string }>,
    buildings: (Array.isArray(store?.vam_buildings) ? store.vam_buildings : []) as Array<{ id: string; name: string; code?: string; organizationId?: string }>,
    departments: (Array.isArray(store?.vam_departments) ? store.vam_departments : []) as Array<{ id: string; name: string; code?: string; organizationId?: string }>,
  };
}

export interface UnifiedDirectoryUser {
  userId: string;
  username: string;
  displayName: string;
  email: string;
  userType: 'local' | 'ad';
  role: string;
  status: 'active' | 'disabled';
  groupIds: string[];
  departmentId: string | null;
  departmentName: string | null;
  subDepartment: string | null;
  companyName: string | null;
  businessUnit: string | null;
  positionTitle: string | null;
  managerUserId: string | null;
  managerUsername: string | null;
  managerDisplayName: string | null;
  isDepartmentHead: boolean;
  buildingIds: string[];
  allowMissingDepartmentException: boolean;
  missingDepartmentReason: string | null;
  missingDepartmentRoutingMode: 'fallback_admin' | 'manual_queue' | 'block_submission';
  adDistinguishedName: string | null;
  adOrganizationalUnit: string | null;
  adManagerRaw: string | null;
  locallyManagedFields: string[];
  isSuperAdmin: boolean;
  effectivePolicy: any;
  assignmentHistory: WfUserOrgAssignment['history'];
}

/**
 * Resolves Local + Active Directory users through ONE centralized directory model.
 * Respects configured AD attribute authoritative sources (AD vs Local override).
 */
export async function listUnifiedDirectoryUsers(): Promise<UnifiedDirectoryUser[]> {
  const { wf } = getWfSlice();
  const orgMeta = getSharedOrgMetadata();
  const [localUsers, localGroups, adConfig] = await Promise.all([
    getAllUsers().catch(() => []),
    getUserGroups().catch(() => []),
    getActiveDirectoryConfig().catch(() => null),
  ]);

  const assignmentByKey = new Map<string, WfUserOrgAssignment>();
  for (const a of wf.userOrgAssignments) {
    assignmentByKey.set(a.userId.toLowerCase(), a);
    assignmentByKey.set(a.username.toLowerCase(), a);
  }

  const deptHeadSet = new Set<string>(
    wf.departmentHeads.flatMap((h) => [h.headUserId.toLowerCase(), h.headUsername.toLowerCase()])
  );

  const findDeptByNameOrId = (raw?: string | null) => {
    if (!raw) return null;
    const clean = raw.trim().toLowerCase();
    return (
      orgMeta.departments.find((d) => d.id.toLowerCase() === clean) ||
      orgMeta.departments.find((d) => d.name.trim().toLowerCase() === clean) ||
      orgMeta.departments.find((d) => (d.code || '').trim().toLowerCase() === clean) ||
      null
    );
  };

  const results: UnifiedDirectoryUser[] = [];
  const seenUsernames = new Set<string>();
  const authSources = wf.adMapping.authoritativeSources;

  const extractOuFromDn = (dn?: string | null): string | null => {
    if (!dn) return null;
    const parts = dn.split(',').map((p) => p.trim()).filter((p) => /^ou=/i.test(p));
    return parts.length > 0 ? parts.map((p) => p.slice(3)).join(' / ') : null;
  };

  // 1. Local users (and AD users who have already signed in & have a users row)
  for (const u of localUsers) {
    if (!u || !u.username) continue;
    const uname = String(u.username).trim();
    const uId = String(u.id || uname).trim();
    seenUsernames.add(uname.toLowerCase());

    const assign =
      assignmentByKey.get(uId.toLowerCase()) || assignmentByKey.get(uname.toLowerCase()) || null;
    const adMatch = Array.isArray(adConfig?.syncedUsers)
      ? adConfig.syncedUsers.find(
          (au: any) => String(au.samAccountName || '').trim().toLowerCase() === uname.toLowerCase()
        )
      : null;

    const userType: 'local' | 'ad' = u.userType === 'ad' || Boolean(adMatch) ? 'ad' : 'local';
    const localFields = new Set(assign?.locallyManagedFields || []);

    const rawDeptId = assign?.departmentId ?? u.departmentId ?? null;
    const adDeptName = adMatch?.department ? String(adMatch.department).trim() : null;
    const useAdDept =
      userType === 'ad' &&
      authSources.department === 'ad' &&
      !localFields.has('department') &&
      Boolean(adDeptName);
    const matchedDept = useAdDept
      ? findDeptByNameOrId(adDeptName)
      : findDeptByNameOrId(rawDeptId || assign?.departmentName || u.departmentName);

    const groupIds = new Set<string>(Array.isArray(u.groupIds) ? u.groupIds.map(String) : []);
    for (const lg of localGroups || []) {
      const members = Array.isArray(lg.memberUserIds) ? lg.memberUserIds.map((m: any) => String(m).toLowerCase()) : [];
      if (members.includes(uId.toLowerCase()) || members.includes(uname.toLowerCase())) {
        groupIds.add(String(lg.id));
      }
    }
    if (Array.isArray(adMatch?.groups)) {
      for (const ag of adMatch.groups) groupIds.add(String(ag));
    }

    const effPolicy = await getEffectivePolicyForUser(u).catch(() => null);
    const roleLow = String(u.role || '').toLowerCase();
    const isSuperAdmin =
      uname.toLowerCase() === 'admin' ||
      roleLow.includes('super admin') ||
      roleLow.includes('administrator') ||
      effPolicy?.id === 'policy-super-admin';

    const displayName =
      userType === 'ad' && authSources.displayName === 'ad' && !localFields.has('displayName') && adMatch?.displayName
        ? String(adMatch.displayName)
        : assign?.displayName || u.fullName || uname;

    const email =
      userType === 'ad' && authSources.email === 'ad' && !localFields.has('email') && (adMatch?.email || adMatch?.mail)
        ? String(adMatch.email || adMatch.mail)
        : assign?.email || u.email || '';

    const positionTitle =
      userType === 'ad' && authSources.title === 'ad' && !localFields.has('title') && adMatch?.title
        ? String(adMatch.title)
        : assign?.positionTitle || u.jobTitle || u.role || null;

    results.push({
      userId: uId,
      username: uname,
      displayName,
      email,
      userType,
      role: u.role || 'User',
      status: u.status === 'disabled' ? 'disabled' : 'active',
      groupIds: Array.from(groupIds),
      departmentId: matchedDept?.id || rawDeptId || null,
      departmentName: matchedDept?.name || (useAdDept ? adDeptName : assign?.departmentName || u.departmentName || null),
      subDepartment: assign?.subDepartment || null,
      companyName: assign?.companyName || null,
      businessUnit: assign?.businessUnit || null,
      positionTitle,
      managerUserId: assign?.managerUserId || u.managerUserId || null,
      managerUsername: assign?.managerUsername || null,
      managerDisplayName: assign?.managerDisplayName || null,
      isDepartmentHead: Boolean(
        assign?.isDepartmentHead || deptHeadSet.has(uId.toLowerCase()) || deptHeadSet.has(uname.toLowerCase())
      ),
      buildingIds: Array.isArray(assign?.buildingIds)
        ? assign.buildingIds
        : Array.isArray(u.buildingIds)
        ? u.buildingIds
        : [],
      allowMissingDepartmentException: Boolean(
        assign?.allowMissingDepartmentException ?? u.allowMissingDepartmentException
      ),
      missingDepartmentReason: assign?.missingDepartmentReason || u.missingDepartmentReason || null,
      missingDepartmentRoutingMode: assign?.missingDepartmentRoutingMode || 'manual_queue',
      adDistinguishedName: adMatch?.dn || assign?.adDistinguishedName || null,
      adOrganizationalUnit: extractOuFromDn(adMatch?.dn) || assign?.adOrganizationalUnit || null,
      adManagerRaw: (adMatch as any)?.manager || assign?.adManagerRaw || null,
      locallyManagedFields: assign?.locallyManagedFields || [],
      isSuperAdmin,
      effectivePolicy: effPolicy,
      assignmentHistory: assign?.history || [],
    });
  }

  // 2. Synced Active Directory users not yet in local users table
  if (Array.isArray(adConfig?.syncedUsers)) {
    for (const au of adConfig.syncedUsers) {
      const sam = String(au?.samAccountName || '').trim();
      if (!sam || seenUsernames.has(sam.toLowerCase())) continue;
      seenUsernames.add(sam.toLowerCase());

      const assign = assignmentByKey.get(sam.toLowerCase()) || (au.dn ? assignmentByKey.get(String(au.dn).toLowerCase()) : null) || null;
      const localFields = new Set(assign?.locallyManagedFields || []);
      const adDeptName = au.department ? String(au.department).trim() : null;
      const useAdDept = authSources.department === 'ad' && !localFields.has('department') && Boolean(adDeptName);
      const matchedDept = useAdDept
        ? findDeptByNameOrId(adDeptName)
        : findDeptByNameOrId(assign?.departmentId || assign?.departmentName || adDeptName);

      const adUserStub = {
        id: `ad:${sam}`,
        username: sam,
        fullName: au.displayName || sam,
        role: au.title || 'Active Directory User',
        userType: 'ad',
        groups: Array.isArray(au.groups) ? au.groups : [],
      };
      const effPolicy = await getEffectivePolicyForUser(adUserStub).catch(() => null);

      results.push({
        userId: `ad:${sam}`,
        username: sam,
        displayName:
          authSources.displayName === 'ad' && !localFields.has('displayName') && au.displayName
            ? String(au.displayName)
            : assign?.displayName || au.displayName || sam,
        email:
          authSources.email === 'ad' && !localFields.has('email') && (au.email || au.mail)
            ? String(au.email || au.mail)
            : assign?.email || au.email || '',
        userType: 'ad',
        role: au.title || 'Active Directory User',
        status: au.enabled === false ? 'disabled' : 'active',
        groupIds: Array.isArray(au.groups) ? au.groups.map(String) : [],
        departmentId: matchedDept?.id || assign?.departmentId || null,
        departmentName: matchedDept?.name || (useAdDept ? adDeptName : assign?.departmentName || adDeptName || null),
        subDepartment: assign?.subDepartment || null,
        companyName: assign?.companyName || null,
        businessUnit: assign?.businessUnit || null,
        positionTitle:
          authSources.title === 'ad' && !localFields.has('title') && au.title
            ? String(au.title)
            : assign?.positionTitle || au.title || null,
        managerUserId: assign?.managerUserId || null,
        managerUsername: assign?.managerUsername || null,
        managerDisplayName: assign?.managerDisplayName || null,
        isDepartmentHead: Boolean(
          assign?.isDepartmentHead || deptHeadSet.has(`ad:${sam}`.toLowerCase()) || deptHeadSet.has(sam.toLowerCase())
        ),
        buildingIds: Array.isArray(assign?.buildingIds) ? assign.buildingIds : [],
        allowMissingDepartmentException: Boolean(assign?.allowMissingDepartmentException),
        missingDepartmentReason: assign?.missingDepartmentReason || null,
        missingDepartmentRoutingMode: assign?.missingDepartmentRoutingMode || 'manual_queue',
        adDistinguishedName: au.dn || null,
        adOrganizationalUnit: extractOuFromDn(au.dn) || assign?.adOrganizationalUnit || null,
        adManagerRaw: (au as any)?.manager || assign?.adManagerRaw || null,
        locallyManagedFields: assign?.locallyManagedFields || [],
        isSuperAdmin: effPolicy?.id === 'policy-super-admin',
        effectivePolicy: effPolicy,
        assignmentHistory: assign?.history || [],
      });
    }
  }

  return results;
}
