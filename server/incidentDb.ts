import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  getPgPool,
  isPostgresConnected,
  loadFallbackStore,
  saveFallbackStore,
  addAuditLog,
  addPortalAuditLog,
  getAllUsers,
} from './db';
import { getVamMetadataData } from './visitorDb';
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
  IncPriority,
  IncPriorityRule,
  IncSeverity,
  IncShift,
  IncShiftHandover,
  IncSource,
  IncStatus,
  IncStatusHistory,
  IncTimelineEvent,
  IncTimelineKind,
  IncType,
} from '../src/types/incident';

const DEFAULT_ORG_ID = 'org-nexora-hq';

interface IncStoreSlice {
  categories: IncCategory[];
  types: IncType[];
  priorityRules: IncPriorityRule[];
  incidents: IncIncident[];
  assignments: IncAssignment[];
  statusHistory: IncStatusHistory[];
  timelineEvents: IncTimelineEvent[];
  investigations: IncInvestigationEntry[];
  evidence: IncEvidenceItem[];
  actions: IncCorrectiveAction[];
  logbookCategories: IncLogbookCategory[];
  logbookEntries: IncLogbookEntry[];
  logbookHistory: IncLogbookHistoryEntry[];
  shiftHandovers: IncShiftHandover[];
}

export const ALLOWED_INCIDENT_TRANSITIONS: Record<IncStatus, IncStatus[]> = {
  draft: ['reported', 'rejected'],
  reported: ['pending_assessment', 'accepted', 'assigned', 'rejected'],
  pending_assessment: ['accepted', 'assigned', 'rejected'],
  accepted: ['assigned', 'under_investigation', 'rejected'],
  assigned: ['under_investigation', 'action_required', 'pending_review', 'resolved', 'rejected'],
  under_investigation: ['action_required', 'pending_review', 'resolved', 'rejected'],
  action_required: ['under_investigation', 'pending_review', 'resolved'],
  pending_review: ['under_investigation', 'action_required', 'resolved', 'closed', 'rejected'],
  resolved: ['pending_review', 'closed', 'reopened'],
  closed: ['reopened'],
  rejected: ['reopened'],
  reopened: ['pending_assessment', 'assigned', 'under_investigation', 'action_required', 'resolved'],
};

const OPEN_STATUSES: IncStatus[] = [
  'draft',
  'reported',
  'pending_assessment',
  'accepted',
  'assigned',
  'under_investigation',
  'action_required',
  'pending_review',
  'reopened',
];

function nowIso(): string {
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
}

function makeRefCode(prefix: string): string {
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${datePart}-${rand}`;
}

function createInitialSlice(): IncStoreSlice {
  const ts = nowIso();
  const categories: IncCategory[] = [
    { id: 'inc-cat-security', organizationId: DEFAULT_ORG_ID, name: 'Security Incident', nameFa: 'حادثه امنیتی', code: 'SEC', defaultSeverity: 'high', defaultPriority: 'high', isActive: true, createdAt: ts, updatedAt: ts },
    { id: 'inc-cat-safety', organizationId: DEFAULT_ORG_ID, name: 'Safety Incident', nameFa: 'حادثه ایمنی', code: 'SAF', defaultSeverity: 'high', defaultPriority: 'urgent', isActive: true, createdAt: ts, updatedAt: ts },
    { id: 'inc-cat-operational', organizationId: DEFAULT_ORG_ID, name: 'Operational Incident', nameFa: 'حادثه عملیاتی', code: 'OPS', defaultSeverity: 'medium', defaultPriority: 'normal', isActive: true, createdAt: ts, updatedAt: ts },
    { id: 'inc-cat-facility', organizationId: DEFAULT_ORG_ID, name: 'Facility & Infrastructure', nameFa: 'تاسیسات و زیرساخت', code: 'FAC', defaultSeverity: 'medium', defaultPriority: 'normal', isActive: true, createdAt: ts, updatedAt: ts },
    { id: 'inc-cat-property', organizationId: DEFAULT_ORG_ID, name: 'Property Loss / Damage', nameFa: 'سرقت یا خسارت اموال', code: 'PROP', defaultSeverity: 'high', defaultPriority: 'high', isActive: true, createdAt: ts, updatedAt: ts },
    { id: 'inc-cat-unauth', organizationId: DEFAULT_ORG_ID, name: 'Unauthorized Access Attempt', nameFa: 'تلاش برای ورود غیرمجاز', code: 'UNAUTH', defaultSeverity: 'high', defaultPriority: 'urgent', isActive: true, createdAt: ts, updatedAt: ts },
    { id: 'inc-cat-suspicious', organizationId: DEFAULT_ORG_ID, name: 'Suspicious Activity', nameFa: 'فعالیت مشکوک', code: 'SUSP', defaultSeverity: 'medium', defaultPriority: 'high', isActive: true, createdAt: ts, updatedAt: ts },
    { id: 'inc-cat-dispute', organizationId: DEFAULT_ORG_ID, name: 'Workplace Dispute / Disturbance', nameFa: 'تنش یا درگیری محیط کار', code: 'DISP', defaultSeverity: 'medium', defaultPriority: 'normal', isActive: true, createdAt: ts, updatedAt: ts },
  ];

  const types: IncType[] = [
    { id: 'inc-type-theft', categoryId: 'inc-cat-property', name: 'Theft / Missing Asset', nameFa: 'سرقت / مفقودی تجهیز', code: 'THEFT', requiresAssetField: true, requiresWitnessField: true, isActive: true, createdAt: ts },
    { id: 'inc-type-damage', categoryId: 'inc-cat-property', name: 'Equipment / Property Damage', nameFa: 'خسارت به اموال و تجهیزات', code: 'DMG', requiresAssetField: true, isActive: true, createdAt: ts },
    { id: 'inc-type-tailgate', categoryId: 'inc-cat-unauth', name: 'Tailgating / Forced Entry', nameFa: 'ورود غیرمجاز / دنباله‌روی', code: 'TAIL', requiresWitnessField: true, isActive: true, createdAt: ts },
    { id: 'inc-type-fire', categoryId: 'inc-cat-safety', name: 'Fire / Smoke Hazard', nameFa: 'حریق / دود', code: 'FIRE', isActive: true, createdAt: ts },
    { id: 'inc-type-medical', categoryId: 'inc-cat-safety', name: 'Medical / Injury', nameFa: 'آسیب‌دیدگی / فوریت پزشکی', code: 'MED', requiresWitnessField: true, isActive: true, createdAt: ts },
    { id: 'inc-type-hvac', categoryId: 'inc-cat-facility', name: 'Power / HVAC Outage', nameFa: 'قطعی برق / تاسیسات', code: 'UTIL', isActive: true, createdAt: ts },
  ];

  const priorityRules: IncPriorityRule[] = [
    { id: 'pr-1', organizationId: DEFAULT_ORG_ID, severity: 'critical', impact: 'any', suggestedPriority: 'urgent', responseGuidance: 'Immediate escalation to Security Manager & incident team.' },
    { id: 'pr-2', organizationId: DEFAULT_ORG_ID, severity: 'high', impact: 'severe', suggestedPriority: 'urgent', responseGuidance: 'Escalate immediately and assign investigator.' },
    { id: 'pr-3', organizationId: DEFAULT_ORG_ID, severity: 'high', impact: 'any', suggestedPriority: 'high', responseGuidance: 'Assign responsible owner within 1 hour.' },
    { id: 'pr-4', organizationId: DEFAULT_ORG_ID, severity: 'medium', impact: 'major', suggestedPriority: 'high', responseGuidance: 'Prioritize operational review same shift.' },
    { id: 'pr-5', organizationId: DEFAULT_ORG_ID, severity: 'medium', impact: 'any', suggestedPriority: 'normal', responseGuidance: 'Standard assessment and tracking.' },
    { id: 'pr-6', organizationId: DEFAULT_ORG_ID, severity: 'low', impact: 'any', suggestedPriority: 'low', responseGuidance: 'Routine review within business window.' },
  ];

  const logbookCategories: IncLogbookCategory[] = [
    { id: 'lb-cat-handover', organizationId: DEFAULT_ORG_ID, name: 'Shift Handover', nameFa: 'تحویل شیفت', code: 'HANDOVER', isActive: true, createdAt: ts },
    { id: 'lb-cat-routine', organizationId: DEFAULT_ORG_ID, name: 'Routine Observation', nameFa: 'مشاهده عادی', code: 'ROUTINE', isActive: true, createdAt: ts },
    { id: 'lb-cat-patrol', organizationId: DEFAULT_ORG_ID, name: 'Security Patrol Observation', nameFa: 'گزارش گشت نگهبانی', code: 'PATROL', isActive: true, createdAt: ts },
    { id: 'lb-cat-visitor', organizationId: DEFAULT_ORG_ID, name: 'Visitor-Related Event', nameFa: 'رویداد مرتبط با مراجعان', code: 'VISITOR', isActive: true, createdAt: ts },
    { id: 'lb-cat-contractor', organizationId: DEFAULT_ORG_ID, name: 'Contractor Activity', nameFa: 'فعالیت پیمانکار', code: 'CONTRACTOR', isActive: true, createdAt: ts },
    { id: 'lb-cat-equipment', organizationId: DEFAULT_ORG_ID, name: 'Equipment / Material Movement', nameFa: 'ورود و خروج تجهیزات و اقلام', code: 'EQUIP', isActive: true, createdAt: ts },
    { id: 'lb-cat-instruction', organizationId: DEFAULT_ORG_ID, name: 'Operational Instruction', nameFa: 'دستورالعمل عملیاتی', code: 'INSTR', isActive: true, createdAt: ts },
    { id: 'lb-cat-facility', organizationId: DEFAULT_ORG_ID, name: 'Facility Observation', nameFa: 'مشاهده تاسیساتی', code: 'FACIL', isActive: true, createdAt: ts },
    { id: 'lb-cat-irregularity', organizationId: DEFAULT_ORG_ID, name: 'Minor Irregularity', nameFa: 'بی‌نظمی جزئی', code: 'MINOR', isActive: true, createdAt: ts },
    { id: 'lb-cat-other', organizationId: DEFAULT_ORG_ID, name: 'Other', nameFa: 'سایر', code: 'OTHER', isActive: true, createdAt: ts },
  ];

  return {
    categories,
    types,
    priorityRules,
    incidents: [],
    assignments: [],
    statusHistory: [],
    timelineEvents: [],
    investigations: [],
    evidence: [],
    actions: [],
    logbookCategories,
    logbookEntries: [],
    logbookHistory: [],
    shiftHandovers: [],
  };
}

function getSlice(): { store: any; inc: IncStoreSlice } {
  const store: any = loadFallbackStore();
  if (!store.incident_management) {
    store.incident_management = createInitialSlice();
    saveFallbackStore(store);
  }
  const inc: IncStoreSlice = store.incident_management;
  // Defensive defaults if older store exists
  const seed = createInitialSlice();
  inc.categories = Array.isArray(inc.categories) && inc.categories.length ? inc.categories : seed.categories;
  inc.types = Array.isArray(inc.types) && inc.types.length ? inc.types : seed.types;
  inc.priorityRules = Array.isArray(inc.priorityRules) && inc.priorityRules.length ? inc.priorityRules : seed.priorityRules;
  inc.logbookCategories = Array.isArray(inc.logbookCategories) && inc.logbookCategories.length ? inc.logbookCategories : seed.logbookCategories;
  inc.incidents = Array.isArray(inc.incidents) ? inc.incidents : [];
  inc.assignments = Array.isArray(inc.assignments) ? inc.assignments : [];
  inc.statusHistory = Array.isArray(inc.statusHistory) ? inc.statusHistory : [];
  inc.timelineEvents = Array.isArray(inc.timelineEvents) ? inc.timelineEvents : [];
  inc.investigations = Array.isArray(inc.investigations) ? inc.investigations : [];
  inc.evidence = Array.isArray(inc.evidence) ? inc.evidence : [];
  inc.actions = Array.isArray(inc.actions) ? inc.actions : [];
  inc.logbookEntries = Array.isArray(inc.logbookEntries) ? inc.logbookEntries : [];
  inc.logbookHistory = Array.isArray(inc.logbookHistory) ? inc.logbookHistory : [];
  inc.shiftHandovers = Array.isArray(inc.shiftHandovers) ? inc.shiftHandovers : [];
  return { store, inc };
}

function commitSlice(store: any, inc: IncStoreSlice): void {
  store.incident_management = inc;
  saveFallbackStore(store);
}

export async function initIncidentTables(): Promise<void> {
  // Ensure JSON fallback slice initialized cleanly
  getSlice();
  if (!isPostgresConnected()) return;
  const pool = getPgPool();
  if (!pool) return;
  try {
    const migPath = path.resolve(process.cwd(), 'backend', 'migrations', '003_incident_management.sql');
    if (fs.existsSync(migPath)) {
      const sql = fs.readFileSync(migPath, 'utf8');
      await pool.query(sql);
    }
  } catch (err: any) {
    console.warn('[INC] Postgres migration notice:', err?.message || err);
  }
}

export async function recordIncAudit(params: {
  action: string;
  actorId?: string;
  actorUsername?: string;
  actorName?: string;
  actorRole?: string;
  target: string;
  targetId?: string;
  buildingName?: string;
  status: 'success' | 'warning' | 'failed' | 'denied';
  severity?: 'info' | 'notice' | 'warning' | 'critical';
  details: string;
  ipAddress?: string;
  before?: Record<string, any>;
  after?: Record<string, any>;
}): Promise<void> {
  const safeStatus = params.status === 'warning' ? 'success' : params.status;
  try {
    await addAuditLog({
      action: params.action,
      userName: params.actorName || params.actorUsername || 'system',
      target: params.target,
      status: safeStatus,
      details: `${params.details}${params.buildingName ? ` [Building: ${params.buildingName}]` : ''}`,
      ipAddress: params.ipAddress || 'internal',
    });
  } catch {}
  try {
    await addPortalAuditLog({
      category: 'incident_management',
      action: params.action,
      title: params.action,
      titleEn: params.action,
      actor: {
        username: params.actorUsername || 'system',
        role: params.actorRole || 'user',
        ipAddress: params.ipAddress || 'internal',
      },
      target: {
        type: 'incident_management',
        id: params.targetId || params.target,
        name: params.target,
      },
      severity: params.severity || (params.status === 'denied' || params.status === 'failed' ? 'warning' : 'info'),
      status: params.status === 'denied' ? 'denied' : params.status === 'failed' ? 'failed' : 'success',
      details: params.details,
      detailsEn: params.details,
      metadata: {
        buildingName: params.buildingName,
        before: params.before,
        after: params.after,
      },
    } as any);
  } catch {}
}

export function suggestPriorityForIncident(
  inc: IncStoreSlice,
  severity: IncSeverity,
  impact: IncImpact
): IncPriority {
  const exact = inc.priorityRules.find((r) => r.severity === severity && r.impact === impact);
  if (exact) return exact.suggestedPriority;
  const fallback = inc.priorityRules.find((r) => r.severity === severity && r.impact === 'any');
  if (fallback) return fallback.suggestedPriority;
  if (severity === 'critical') return 'urgent';
  if (severity === 'high') return 'high';
  if (severity === 'medium') return 'normal';
  return 'low';
}

function addTimeline(
  inc: IncStoreSlice,
  incidentId: string,
  eventKind: IncTimelineKind,
  eventType: string,
  summary: string,
  actor: { id?: string; fullName: string },
  details?: string
): void {
  inc.timelineEvents.push({
    id: makeId('itl'),
    incidentId,
    eventKind,
    eventType,
    summary,
    details: details || null,
    actorUserId: actor.id || null,
    actorName: actor.fullName,
    createdAt: nowIso(),
  });
}

function isIncidentOverdue(item: IncIncident): boolean {
  if (!item.expectedResolutionDate) return false;
  if (['resolved', 'closed', 'rejected'].includes(item.status)) return false;
  return new Date(item.expectedResolutionDate).getTime() < Date.now();
}

function isActionOverdue(act: IncCorrectiveAction): boolean {
  if (!act.dueDate) return false;
  if (['completed', 'cancelled', 'rejected'].includes(act.status)) return false;
  return new Date(act.dueDate).getTime() < Date.now();
}

function enrichIncident(
  inc: IncStoreSlice,
  raw: IncIncident,
  vamMeta: { buildings: any[]; departments: any[] },
  canViewConfidential: boolean
): IncIncident {
  const cat = inc.categories.find((c) => c.id === raw.categoryId);
  const typ = raw.typeId ? inc.types.find((t) => t.id === raw.typeId) : undefined;
  const bldg = vamMeta.buildings.find((b) => b.id === raw.buildingId);
  const dept = raw.departmentId ? vamMeta.departments.find((d) => d.id === raw.departmentId) : undefined;
  const respDept = raw.responsibleDepartmentId
    ? vamMeta.departments.find((d) => d.id === raw.responsibleDepartmentId)
    : undefined;
  const actionsFor = inc.actions.filter((a) => a.incidentId === raw.id);
  const openActions = actionsFor.filter((a) => !['completed', 'cancelled', 'rejected'].includes(a.status));
  const mandatoryOpen = openActions.filter((a) => a.isMandatory);
  const evCount = inc.evidence.filter((e) => e.incidentId === raw.id && !e.isArchived).length;

  const redacted = raw.confidentiality === 'confidential' && !canViewConfidential;

  return {
    ...raw,
    categoryName: cat?.name || raw.categoryId,
    categoryNameFa: cat?.nameFa || cat?.name || raw.categoryId,
    typeName: typ?.name || null,
    buildingName: bldg?.name || raw.buildingId,
    departmentName: dept?.name || null,
    responsibleDepartmentName: respDept?.name || null,
    isOverdue: isIncidentOverdue(raw),
    openActionsCount: openActions.length,
    mandatoryOpenActionsCount: mandatoryOpen.length,
    evidenceCount: evCount,
    isRedacted: redacted,
    description: redacted ? '[Confidential incident details restricted]' : raw.description,
    suspectedIndividual: redacted ? null : raw.suspectedIndividual,
    witnesses: redacted ? null : raw.witnesses,
    notes: redacted ? null : raw.notes,
    resolutionSummary: redacted ? null : raw.resolutionSummary,
    closureNotes: redacted ? null : raw.closureNotes,
  };
}

export async function getIncMetadataData() {
  const { inc } = getSlice();
  const vamMeta = await getVamMetadataData();
  let users: Array<{ id: string; username: string; fullName: string; role?: string }> = [];
  try {
    const all = await getAllUsers();
    users = (all || []).map((u: any) => ({
      id: u.id,
      username: u.username,
      fullName: u.fullName || u.username,
      role: u.role,
    }));
  } catch {
    users = (vamMeta.hosts || []).map((h) => ({ id: h.id, username: h.username, fullName: h.fullName, role: h.role }));
  }

  return {
    organizations: vamMeta.organizations.map((o) => ({ id: o.id, name: o.name, code: o.code })),
    buildings: vamMeta.buildings.map((b) => ({ id: b.id, name: b.name, code: b.code, organizationId: b.organizationId })),
    departments: vamMeta.departments.map((d) => ({ id: d.id, name: d.name, buildingId: d.buildingId })),
    users,
    categories: inc.categories,
    types: inc.types,
    priorityRules: inc.priorityRules,
    logbookCategories: inc.logbookCategories,
  };
}

export function upsertIncidentCategory(input: Partial<IncCategory>): IncCategory {
  const { store, inc } = getSlice();
  const ts = nowIso();
  if (!input.name?.trim()) throw new Error('Category name is required');
  if (input.id) {
    const existing = inc.categories.find((c) => c.id === input.id);
    if (!existing) throw new Error('Category not found');
    Object.assign(existing, {
      name: input.name.trim(),
      nameFa: input.nameFa?.trim() || existing.nameFa,
      defaultSeverity: input.defaultSeverity || existing.defaultSeverity,
      defaultPriority: input.defaultPriority || existing.defaultPriority,
      description: input.description ?? existing.description,
      isActive: input.isActive !== undefined ? Boolean(input.isActive) : existing.isActive,
      updatedAt: ts,
    });
    commitSlice(store, inc);
    return existing;
  }
  const code = String(input.code || input.name).trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 20);
  const created: IncCategory = {
    id: makeId('inc-cat'),
    organizationId: input.organizationId || DEFAULT_ORG_ID,
    name: input.name.trim(),
    nameFa: input.nameFa?.trim() || input.name.trim(),
    code: code || makeId('CAT').slice(0, 12),
    defaultSeverity: input.defaultSeverity || 'medium',
    defaultPriority: input.defaultPriority || 'normal',
    description: input.description || '',
    isActive: true,
    createdAt: ts,
    updatedAt: ts,
  };
  inc.categories.push(created);
  commitSlice(store, inc);
  return created;
}

export function upsertLogbookCategory(input: Partial<IncLogbookCategory>): IncLogbookCategory {
  const { store, inc } = getSlice();
  const ts = nowIso();
  if (!input.name?.trim()) throw new Error('Logbook category name is required');
  if (input.id) {
    const existing = inc.logbookCategories.find((c) => c.id === input.id);
    if (!existing) throw new Error('Logbook category not found');
    Object.assign(existing, {
      name: input.name.trim(),
      nameFa: input.nameFa?.trim() || existing.nameFa,
      isActive: input.isActive !== undefined ? Boolean(input.isActive) : existing.isActive,
    });
    commitSlice(store, inc);
    return existing;
  }
  const created: IncLogbookCategory = {
    id: makeId('lb-cat'),
    organizationId: input.organizationId || DEFAULT_ORG_ID,
    name: input.name.trim(),
    nameFa: input.nameFa?.trim() || input.name.trim(),
    code: String(input.code || input.name).trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 20),
    isActive: true,
    createdAt: ts,
  };
  inc.logbookCategories.push(created);
  commitSlice(store, inc);
  return created;
}

export async function listIncidents(options: {
  scope?: 'all' | 'mine' | 'open' | 'review' | 'closed';
  userId?: string;
  buildingIds?: string[] | null;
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
  canViewConfidential: boolean;
}): Promise<IncIncident[]> {
  const { inc } = getSlice();
  const vamMeta = await getVamMetadataData();
  const q = String(options.search || '').trim().toLowerCase();

  return inc.incidents
    .filter((item) => {
      if (item.confidentiality === 'confidential' && !options.canViewConfidential) return false;
      if (options.buildingIds && !options.buildingIds.includes(item.buildingId)) return false;
      if (options.buildingId && options.buildingId !== 'all' && item.buildingId !== options.buildingId) return false;
      if (options.departmentId && options.departmentId !== 'all' && item.departmentId !== options.departmentId) return false;
      if (options.categoryId && options.categoryId !== 'all' && item.categoryId !== options.categoryId) return false;
      if (options.severity && options.severity !== 'all' && item.severity !== options.severity) return false;
      if (options.status && options.status !== 'all' && item.status !== options.status) return false;
      if (options.source && options.source !== 'all' && item.source !== options.source) return false;
      if (options.assignedTo && options.assignedTo !== 'all' && item.assignedToUserId !== options.assignedTo) return false;
      if (options.dateFrom && item.incidentDate < options.dateFrom) return false;
      if (options.dateTo && item.incidentDate > options.dateTo) return false;
      if (options.scope === 'mine' && item.assignedToUserId !== options.userId) return false;
      if (options.scope === 'open' && !OPEN_STATUSES.includes(item.status)) return false;
      if (options.scope === 'review' && item.status !== 'pending_review') return false;
      if (options.scope === 'closed' && item.status !== 'closed') return false;
      if (q) {
        const hay = `${item.referenceCode} ${item.title} ${item.description} ${item.assignedToName || ''} ${item.reporterName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((item) => enrichIncident(inc, item, vamMeta, options.canViewConfidential));
}

export async function getIncidentDetails(
  id: string,
  canViewConfidential: boolean,
  canViewInvestigation: boolean,
  canViewEvidence: boolean
) {
  const { inc } = getSlice();
  const raw = inc.incidents.find((i) => i.id === id);
  if (!raw) throw new Error('Incident not found');
  if (raw.confidentiality === 'confidential' && !canViewConfidential) {
    throw new Error('FORBIDDEN_CONFIDENTIAL');
  }
  const vamMeta = await getVamMetadataData();
  const incident = enrichIncident(inc, raw, vamMeta, canViewConfidential);
  const assignments = inc.assignments
    .filter((a) => a.incidentId === id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const statusHistory = inc.statusHistory
    .filter((s) => s.incidentId === id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const timeline = inc.timelineEvents
    .filter((t) => t.incidentId === id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const investigations = canViewInvestigation
    ? inc.investigations
        .filter((inv) => inv.incidentId === id && (!inv.isConfidential || canViewConfidential))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    : [];
  const evidence = canViewEvidence
    ? inc.evidence
        .filter((ev) => ev.incidentId === id && !ev.isArchived && (!ev.isConfidential || canViewConfidential))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    : [];
  const actions = inc.actions
    .filter((a) => a.incidentId === id)
    .map((a) => ({
      ...a,
      isOverdue: isActionOverdue(a),
      responsibleDepartmentName: a.responsibleDepartmentId
        ? vamMeta.departments.find((d) => d.id === a.responsibleDepartmentId)?.name || null
        : null,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const linkedLogbookEntries = inc.logbookEntries.filter(
    (e) => e.linkedIncidentId === id || e.convertedIncidentId === id
  );

  return {
    incident,
    assignments,
    statusHistory,
    timeline,
    investigations,
    evidence,
    actions,
    linkedLogbookEntries,
    allowedTransitions: ALLOWED_INCIDENT_TRANSITIONS[incident.status] || [],
  };
}

export async function createIncident(
  input: {
    title: string;
    categoryId: string;
    typeId?: string;
    description: string;
    incidentDate?: string;
    incidentTime?: string;
    organizationId?: string;
    buildingId: string;
    departmentId?: string;
    floorLocation?: string;
    severity?: IncSeverity;
    priority?: IncPriority;
    priorityOverrideReason?: string;
    impact?: IncImpact;
    confidentiality?: IncConfidentiality;
    source?: IncSource;
    sourceRefType?: string;
    sourceRefId?: string;
    sourceRefCode?: string;
    affectedPerson?: string;
    witnesses?: string;
    suspectedIndividual?: string;
    responsibleDepartmentId?: string;
    assignedToUserId?: string;
    assignedToName?: string;
    expectedResolutionDate?: string;
    relatedPersonId?: string;
    relatedVisitRequestId?: string;
    relatedVehicleId?: string;
    relatedAssetRef?: string;
    notes?: string;
    isDraft?: boolean;
  },
  actor: { id: string; fullName: string }
): Promise<IncIncident> {
  const { store, inc } = getSlice();
  const vamMeta = await getVamMetadataData();
  if (!input.title?.trim()) throw new Error('Incident title is required');
  if (!input.description?.trim()) throw new Error('Incident description is required');
  const category = inc.categories.find((c) => c.id === input.categoryId);
  if (!category) throw new Error('Invalid incident category');
  const building = vamMeta.buildings.find((b) => b.id === input.buildingId);
  if (!building) throw new Error('Invalid building');

  const ts = nowIso();
  const severity: IncSeverity = input.severity || category.defaultSeverity || 'medium';
  const impact: IncImpact = input.impact || 'moderate';
  const suggestedPriority = suggestPriorityForIncident(inc, severity, impact);
  const priority: IncPriority = input.priority || suggestedPriority;
  if (input.priority && input.priority !== suggestedPriority && !input.priorityOverrideReason?.trim()) {
    throw new Error('A reason is required when overriding the suggested priority.');
  }

  const initialStatus: IncStatus = input.isDraft
    ? 'draft'
    : input.assignedToUserId
    ? 'assigned'
    : 'reported';

  const incident: IncIncident = {
    id: makeId('inc'),
    referenceCode: makeRefCode('INC'),
    organizationId: input.organizationId || building.organizationId || DEFAULT_ORG_ID,
    buildingId: building.id,
    buildingName: building.name,
    departmentId: input.departmentId || null,
    floorLocation: input.floorLocation || '',
    title: input.title.trim(),
    categoryId: category.id,
    categoryName: category.name,
    categoryNameFa: category.nameFa,
    typeId: input.typeId || null,
    description: input.description.trim(),
    incidentDate: input.incidentDate || ts.slice(0, 10),
    incidentTime: input.incidentTime || ts.slice(11, 16),
    severity,
    priority,
    suggestedPriority,
    priorityOverrideReason: input.priorityOverrideReason?.trim() || null,
    impact,
    confidentiality: input.confidentiality || 'internal',
    status: initialStatus,
    source: input.source || 'manual_security',
    sourceRefType: input.sourceRefType || null,
    sourceRefId: input.sourceRefId || null,
    sourceRefCode: input.sourceRefCode || null,
    reporterUserId: actor.id,
    reporterName: actor.fullName,
    affectedPerson: input.affectedPerson || null,
    witnesses: input.witnesses || null,
    suspectedIndividual: input.suspectedIndividual || null,
    responsibleDepartmentId: input.responsibleDepartmentId || input.departmentId || null,
    assignedToUserId: input.assignedToUserId || null,
    assignedToName: input.assignedToName || null,
    expectedResolutionDate: input.expectedResolutionDate || null,
    relatedPersonId: input.relatedPersonId || null,
    relatedVisitRequestId: input.relatedVisitRequestId || null,
    relatedVehicleId: input.relatedVehicleId || null,
    relatedAssetRef: input.relatedAssetRef || null,
    notes: input.notes || null,
    reopenedCount: 0,
    firstAssignedAt: input.assignedToUserId ? ts : null,
    createdBy: actor.id,
    createdByName: actor.fullName,
    createdAt: ts,
    updatedAt: ts,
  };

  inc.incidents.push(incident);
  inc.statusHistory.push({
    id: makeId('ish'),
    incidentId: incident.id,
    previousStatus: null,
    newStatus: initialStatus,
    reason: 'Initial registration',
    actorUserId: actor.id,
    actorName: actor.fullName,
    createdAt: ts,
  });
  addTimeline(
    inc,
    incident.id,
    'system',
    'incident_created',
    `Incident ${incident.referenceCode} registered (${severity} / ${priority})`,
    actor,
    input.priorityOverrideReason ? `Priority override reason: ${input.priorityOverrideReason}` : undefined
  );

  if (incident.assignedToUserId) {
    inc.assignments.push({
      id: makeId('ias'),
      incidentId: incident.id,
      previousAssigneeId: null,
      previousAssigneeName: null,
      newAssigneeId: incident.assignedToUserId,
      newAssigneeName: incident.assignedToName || incident.assignedToUserId,
      departmentId: incident.responsibleDepartmentId || null,
      expectedResolutionDate: incident.expectedResolutionDate || null,
      reason: 'Assigned during registration',
      assignedByUserId: actor.id,
      assignedByName: actor.fullName,
      createdAt: ts,
    });
  }

  commitSlice(store, inc);
  return enrichIncident(inc, incident, vamMeta, true);
}

export function updateIncidentDetails(
  id: string,
  patch: Partial<IncIncident>,
  actor: { id: string; fullName: string }
): IncIncident {
  const { store, inc } = getSlice();
  const item = inc.incidents.find((i) => i.id === id);
  if (!item) throw new Error('Incident not found');
  const changes: string[] = [];

  if (patch.title && patch.title.trim() !== item.title) {
    item.title = patch.title.trim();
    changes.push('title');
  }
  if (patch.description && patch.description.trim() !== item.description) {
    item.description = patch.description.trim();
    changes.push('description');
  }
  if (patch.floorLocation !== undefined) item.floorLocation = patch.floorLocation;
  if (patch.affectedPerson !== undefined) item.affectedPerson = patch.affectedPerson;
  if (patch.witnesses !== undefined) item.witnesses = patch.witnesses;
  if (patch.suspectedIndividual !== undefined) item.suspectedIndividual = patch.suspectedIndividual;
  if (patch.relatedAssetRef !== undefined) item.relatedAssetRef = patch.relatedAssetRef;
  if (patch.notes !== undefined) item.notes = patch.notes;
  if (patch.confidentiality && patch.confidentiality !== item.confidentiality) {
    item.confidentiality = patch.confidentiality;
    changes.push('confidentiality');
  }
  if (patch.severity && patch.severity !== item.severity) {
    const prev = item.severity;
    item.severity = patch.severity;
    changes.push(`severity:${prev}->${patch.severity}`);
    item.suggestedPriority = suggestPriorityForIncident(inc, item.severity, item.impact);
  }
  if (patch.impact && patch.impact !== item.impact) {
    item.impact = patch.impact;
    item.suggestedPriority = suggestPriorityForIncident(inc, item.severity, item.impact);
  }
  if (patch.priority && patch.priority !== item.priority) {
    if (!patch.priorityOverrideReason?.trim()) {
      throw new Error('Reason is required when changing priority.');
    }
    const prev = item.priority;
    item.priority = patch.priority;
    item.priorityOverrideReason = patch.priorityOverrideReason.trim();
    changes.push(`priority:${prev}->${patch.priority}`);
  }
  item.updatedAt = nowIso();
  if (changes.length > 0) {
    addTimeline(inc, item.id, 'administrative', 'incident_updated', `Updated: ${changes.join(', ')}`, actor, patch.priorityOverrideReason || undefined);
  }
  commitSlice(store, inc);
  return item;
}

export function assignIncident(
  id: string,
  payload: {
    assigneeUserId: string;
    assigneeName: string;
    departmentId?: string;
    expectedResolutionDate?: string;
    reason?: string;
  },
  actor: { id: string; fullName: string }
): IncIncident {
  const { store, inc } = getSlice();
  const item = inc.incidents.find((i) => i.id === id);
  if (!item) throw new Error('Incident not found');
  const isReassign = Boolean(item.assignedToUserId);
  if (isReassign && !payload.reason?.trim()) {
    throw new Error('Reassignment reason is required.');
  }
  const ts = nowIso();
  inc.assignments.push({
    id: makeId('ias'),
    incidentId: item.id,
    previousAssigneeId: item.assignedToUserId || null,
    previousAssigneeName: item.assignedToName || null,
    newAssigneeId: payload.assigneeUserId,
    newAssigneeName: payload.assigneeName,
    departmentId: payload.departmentId || item.responsibleDepartmentId || null,
    expectedResolutionDate: payload.expectedResolutionDate || item.expectedResolutionDate || null,
    reason: payload.reason?.trim() || (isReassign ? 'Reassigned' : 'Initial assignment'),
    assignedByUserId: actor.id,
    assignedByName: actor.fullName,
    createdAt: ts,
  });
  const prevName = item.assignedToName || 'Unassigned';
  item.assignedToUserId = payload.assigneeUserId;
  item.assignedToName = payload.assigneeName;
  if (payload.departmentId) item.responsibleDepartmentId = payload.departmentId;
  if (payload.expectedResolutionDate) item.expectedResolutionDate = payload.expectedResolutionDate;
  if (!item.firstAssignedAt) item.firstAssignedAt = ts;
  if (!item.acknowledgedAt) item.acknowledgedAt = ts;

  if (['draft', 'reported', 'pending_assessment', 'accepted', 'reopened'].includes(item.status)) {
    const prevSt = item.status;
    item.status = 'assigned';
    inc.statusHistory.push({
      id: makeId('ish'),
      incidentId: item.id,
      previousStatus: prevSt,
      newStatus: 'assigned',
      reason: payload.reason || 'Assigned',
      actorUserId: actor.id,
      actorName: actor.fullName,
      createdAt: ts,
    });
  }
  item.updatedAt = ts;
  addTimeline(
    inc,
    item.id,
    'administrative',
    isReassign ? 'incident_reassigned' : 'incident_assigned',
    `${isReassign ? 'Reassigned' : 'Assigned'}: ${prevName} → ${payload.assigneeName}`,
    actor,
    payload.reason || undefined
  );
  commitSlice(store, inc);
  return item;
}

export function transitionIncidentStatus(
  id: string,
  newStatus: IncStatus,
  payload: { reason?: string; resolutionSummary?: string; closureNotes?: string; exceptionReason?: string },
  actor: { id: string; fullName: string }
): IncIncident {
  const { store, inc } = getSlice();
  const item = inc.incidents.find((i) => i.id === id);
  if (!item) throw new Error('Incident not found');
  const allowed = ALLOWED_INCIDENT_TRANSITIONS[item.status] || [];
  if (!allowed.includes(newStatus)) {
    throw new Error(`Invalid status transition from '${item.status}' to '${newStatus}'.`);
  }
  if (['rejected', 'reopened'].includes(newStatus) && !payload.reason?.trim()) {
    throw new Error(`A reason is required to transition to '${newStatus}'.`);
  }
  if (newStatus === 'resolved' && !payload.resolutionSummary?.trim() && !payload.reason?.trim()) {
    throw new Error('Resolution summary is required when resolving an incident.');
  }
  if (newStatus === 'closed') {
    const openMandatory = inc.actions.filter(
      (a) => a.incidentId === id && a.isMandatory && !['completed', 'cancelled', 'rejected'].includes(a.status)
    );
    if (openMandatory.length > 0 && !payload.exceptionReason?.trim()) {
      throw new Error(
        `Cannot close incident while ${openMandatory.length} mandatory corrective action(s) remain incomplete. Provide an explicit exception reason to override.`
      );
    }
  }

  const ts = nowIso();
  const prev = item.status;
  item.status = newStatus;
  if (newStatus === 'accepted' && !item.acknowledgedAt) item.acknowledgedAt = ts;
  if (newStatus === 'rejected') item.rejectionReason = payload.reason || null;
  if (newStatus === 'resolved') {
    item.resolvedAt = ts;
    item.resolutionSummary = payload.resolutionSummary || payload.reason || item.resolutionSummary;
  }
  if (newStatus === 'closed') {
    item.closedAt = ts;
    item.closureNotes = payload.closureNotes || payload.reason || null;
    if (payload.exceptionReason) item.closureExceptionReason = payload.exceptionReason.trim();
  }
  if (newStatus === 'reopened') {
    item.reopenedCount = (item.reopenedCount || 0) + 1;
    item.closedAt = null;
  }
  item.updatedAt = ts;

  inc.statusHistory.push({
    id: makeId('ish'),
    incidentId: item.id,
    previousStatus: prev,
    newStatus,
    reason: payload.reason || payload.resolutionSummary || payload.closureNotes || null,
    actorUserId: actor.id,
    actorName: actor.fullName,
    createdAt: ts,
  });
  addTimeline(
    inc,
    item.id,
    'status_change',
    `status_${newStatus}`,
    `Status changed: ${prev} → ${newStatus}`,
    actor,
    payload.exceptionReason
      ? `Closure Exception: ${payload.exceptionReason}`
      : payload.reason || payload.resolutionSummary || payload.closureNotes || undefined
  );
  commitSlice(store, inc);
  return item;
}

export function addInvestigationEntry(
  incidentId: string,
  input: { entryType: 'note' | 'witness_statement' | 'finding' | 'suspected_cause'; title?: string; content: string; isConfidential?: boolean },
  actor: { id: string; fullName: string }
): IncInvestigationEntry {
  const { store, inc } = getSlice();
  const item = inc.incidents.find((i) => i.id === incidentId);
  if (!item) throw new Error('Incident not found');
  if (!input.content?.trim()) throw new Error('Investigation content is required');
  const ts = nowIso();
  const entry: IncInvestigationEntry = {
    id: makeId('inv'),
    incidentId,
    entryType: input.entryType || 'note',
    title: input.title?.trim() || '',
    content: input.content.trim(),
    isConfidential: Boolean(input.isConfidential),
    authorUserId: actor.id,
    authorName: actor.fullName,
    createdAt: ts,
    updatedAt: ts,
  };
  inc.investigations.push(entry);
  addTimeline(inc, incidentId, 'operational', 'investigation_added', `Investigation ${entry.entryType} added`, actor, entry.title || undefined);
  item.updatedAt = ts;
  commitSlice(store, inc);
  return entry;
}

export function addEvidenceItem(
  incidentId: string,
  input: {
    title: string;
    evidenceType: 'document' | 'image' | 'video_ref' | 'other';
    description?: string;
    fileName?: string;
    fileRef?: string;
    isConfidential?: boolean;
  },
  actor: { id: string; fullName: string }
): IncEvidenceItem {
  const { store, inc } = getSlice();
  const item = inc.incidents.find((i) => i.id === incidentId);
  if (!item) throw new Error('Incident not found');
  if (!input.title?.trim()) throw new Error('Evidence title is required');
  const ts = nowIso();
  const checksumSource = `${input.fileName || ''}|${input.fileRef || ''}|${input.title}|${ts}`;
  const checksumSha256 = crypto.createHash('sha256').update(checksumSource).digest('hex');

  const ev: IncEvidenceItem = {
    id: makeId('evi'),
    incidentId,
    title: input.title.trim(),
    evidenceType: input.evidenceType || 'document',
    description: input.description || null,
    fileName: input.fileName || null,
    fileRef: input.fileRef || null,
    checksumSha256,
    collectedAt: ts,
    collectorUserId: actor.id,
    collectorName: actor.fullName,
    isConfidential: Boolean(input.isConfidential),
    isArchived: false,
    accessHistory: [{ action: 'uploaded', actorName: actor.fullName, at: ts }],
    createdAt: ts,
  };
  inc.evidence.push(ev);
  addTimeline(inc, incidentId, 'operational', 'evidence_added', `Evidence attached: ${ev.title} (${ev.evidenceType})`, actor);
  item.updatedAt = ts;
  commitSlice(store, inc);
  return ev;
}

export function archiveEvidenceItem(evidenceId: string, actor: { id: string; fullName: string }): IncEvidenceItem {
  const { store, inc } = getSlice();
  const ev = inc.evidence.find((e) => e.id === evidenceId);
  if (!ev) throw new Error('Evidence item not found');
  ev.isArchived = true;
  ev.accessHistory = ev.accessHistory || [];
  ev.accessHistory.push({ action: 'archived', actorName: actor.fullName, at: nowIso() });
  addTimeline(inc, ev.incidentId, 'administrative', 'evidence_archived', `Evidence archived: ${ev.title}`, actor);
  commitSlice(store, inc);
  return ev;
}

export async function listActions(options: {
  incidentId?: string;
  status?: string;
  mineOnlyUserId?: string;
}): Promise<IncCorrectiveAction[]> {
  const { inc } = getSlice();
  const vamMeta = await getVamMetadataData();
  return inc.actions
    .filter((a) => {
      if (options.incidentId && a.incidentId !== options.incidentId) return false;
      if (options.status && options.status !== 'all') {
        if (options.status === 'overdue') return isActionOverdue(a);
        if (a.status !== options.status) return false;
      }
      if (options.mineOnlyUserId && a.responsibleUserId !== options.mineOnlyUserId) return false;
      return true;
    })
    .map((a) => {
      const parent = inc.incidents.find((i) => i.id === a.incidentId);
      return {
        ...a,
        isOverdue: isActionOverdue(a),
        status: isActionOverdue(a) && ['pending', 'assigned', 'in_progress'].includes(a.status) ? 'overdue' : a.status,
        incidentRefCode: parent?.referenceCode,
        incidentTitle: parent?.title,
        responsibleDepartmentName: a.responsibleDepartmentId
          ? vamMeta.departments.find((d) => d.id === a.responsibleDepartmentId)?.name || null
          : null,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function createCorrectiveAction(
  input: {
    incidentId: string;
    actionType: IncActionType;
    title: string;
    description?: string;
    responsibleUserId?: string;
    responsibleName?: string;
    responsibleDepartmentId?: string;
    dueDate?: string;
    priority?: IncPriority;
    isMandatory?: boolean;
  },
  actor: { id: string; fullName: string }
): IncCorrectiveAction {
  const { store, inc } = getSlice();
  const parent = inc.incidents.find((i) => i.id === input.incidentId);
  if (!parent) throw new Error('Incident not found');
  if (!input.title?.trim()) throw new Error('Action title is required');
  const ts = nowIso();
  const action: IncCorrectiveAction = {
    id: makeId('act'),
    incidentId: input.incidentId,
    actionType: input.actionType || 'corrective',
    title: input.title.trim(),
    description: input.description || null,
    responsibleUserId: input.responsibleUserId || null,
    responsibleName: input.responsibleName || null,
    responsibleDepartmentId: input.responsibleDepartmentId || parent.responsibleDepartmentId || null,
    dueDate: input.dueDate || null,
    priority: input.priority || parent.priority || 'normal',
    isMandatory: input.isMandatory !== false,
    status: input.responsibleUserId ? 'assigned' : 'pending',
    createdBy: actor.id,
    createdAt: ts,
    updatedAt: ts,
  };
  inc.actions.push(action);
  addTimeline(inc, parent.id, 'operational', 'action_created', `${action.actionType} action created: ${action.title}`, actor);
  parent.updatedAt = ts;
  commitSlice(store, inc);
  return action;
}

export function updateCorrectiveAction(
  actionId: string,
  patch: {
    status?: IncActionStatus;
    completionEvidence?: string;
    reviewResult?: string;
    responsibleUserId?: string;
    responsibleName?: string;
    dueDate?: string;
  },
  actor: { id: string; fullName: string }
): IncCorrectiveAction {
  const { store, inc } = getSlice();
  const act = inc.actions.find((a) => a.id === actionId);
  if (!act) throw new Error('Corrective action not found');
  const ts = nowIso();
  if (patch.responsibleUserId !== undefined) act.responsibleUserId = patch.responsibleUserId;
  if (patch.responsibleName !== undefined) act.responsibleName = patch.responsibleName;
  if (patch.dueDate !== undefined) act.dueDate = patch.dueDate;
  if (patch.status) {
    act.status = patch.status;
    if (patch.status === 'completed') {
      act.completedAt = ts;
      act.completionEvidence = patch.completionEvidence || act.completionEvidence || null;
    }
  }
  if (patch.reviewResult) {
    act.reviewerUserId = actor.id;
    act.reviewerName = actor.fullName;
    act.reviewResult = patch.reviewResult;
    act.reviewedAt = ts;
  }
  act.updatedAt = ts;
  addTimeline(inc, act.incidentId, 'operational', 'action_updated', `Action '${act.title}' updated → ${act.status}`, actor, patch.reviewResult || patch.completionEvidence || undefined);
  commitSlice(store, inc);
  return act;
}

// ------------------------------------------------------------------------------
// Occurrence Logbook (with immutable history & safe Incident conversion)
// ------------------------------------------------------------------------------
export async function listLogbookEntries(options: {
  date?: string;
  buildingId?: string;
  buildingIds?: string[] | null;
  shift?: string;
  categoryId?: string;
  search?: string;
}): Promise<IncLogbookEntry[]> {
  const { inc } = getSlice();
  const vamMeta = await getVamMetadataData();
  const q = String(options.search || '').trim().toLowerCase();

  return inc.logbookEntries
    .filter((e) => {
      if (e.status === 'archived') return false;
      if (options.buildingIds && !options.buildingIds.includes(e.buildingId)) return false;
      if (options.date && e.entryDate !== options.date) return false;
      if (options.buildingId && options.buildingId !== 'all' && e.buildingId !== options.buildingId) return false;
      if (options.shift && options.shift !== 'all' && e.shift !== options.shift) return false;
      if (options.categoryId && options.categoryId !== 'all' && e.categoryId !== options.categoryId) return false;
      if (q) {
        const hay = `${e.referenceCode} ${e.title} ${e.description} ${e.location || ''} ${e.registeredByName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .map((e) => {
      const cat = inc.logbookCategories.find((c) => c.id === e.categoryId);
      const bldg = vamMeta.buildings.find((b) => b.id === e.buildingId);
      const linked = e.linkedIncidentId ? inc.incidents.find((i) => i.id === e.linkedIncidentId) : null;
      const converted = e.convertedIncidentId ? inc.incidents.find((i) => i.id === e.convertedIncidentId) : null;
      return {
        ...e,
        categoryName: cat?.name || e.categoryId,
        categoryNameFa: cat?.nameFa || cat?.name || e.categoryId,
        buildingName: bldg?.name || e.buildingId,
        linkedIncidentRef: linked?.referenceCode || null,
        convertedIncidentRef: converted?.referenceCode || null,
      };
    })
    .sort((a, b) => `${b.entryDate} ${b.entryTime}`.localeCompare(`${a.entryDate} ${a.entryTime}`));
}

export function getLogbookEntryHistory(entryId: string): IncLogbookHistoryEntry[] {
  const { inc } = getSlice();
  return inc.logbookHistory
    .filter((h) => h.entryId === entryId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function createLogbookEntry(
  input: {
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
  },
  actor: { id: string; fullName: string }
): IncLogbookEntry {
  const { store, inc } = getSlice();
  if (!input.title?.trim() || !input.description?.trim()) throw new Error('Title and description are required.');
  const ts = nowIso();
  const entry: IncLogbookEntry = {
    id: makeId('lb'),
    referenceCode: makeRefCode('LOG'),
    organizationId: DEFAULT_ORG_ID,
    buildingId: input.buildingId,
    location: input.location || '',
    shift: input.shift || 'morning',
    categoryId: input.categoryId,
    entryDate: input.entryDate || ts.slice(0, 10),
    entryTime: input.entryTime || ts.slice(11, 16),
    title: input.title.trim(),
    description: input.description.trim(),
    relatedPeople: input.relatedPeople || null,
    requiresFollowup: Boolean(input.requiresFollowup),
    status: input.requiresFollowup ? 'followup_required' : 'recorded',
    registeredByUserId: actor.id,
    registeredByName: actor.fullName,
    followupNotes: [],
    createdAt: ts,
    updatedAt: ts,
  };
  inc.logbookEntries.push(entry);
  inc.logbookHistory.push({
    id: makeId('lbh'),
    entryId: entry.id,
    changeType: 'created',
    previousSnapshot: null,
    note: 'Initial logbook record',
    actorUserId: actor.id,
    actorName: actor.fullName,
    createdAt: ts,
  });
  commitSlice(store, inc);
  return entry;
}

export function editLogbookEntry(
  id: string,
  patch: { title?: string; description?: string; location?: string; relatedPeople?: string; requiresFollowup?: boolean },
  actor: { id: string; fullName: string }
): IncLogbookEntry {
  const { store, inc } = getSlice();
  const entry = inc.logbookEntries.find((e) => e.id === id);
  if (!entry) throw new Error('Logbook entry not found');
  const snapshot = {
    title: entry.title,
    description: entry.description,
    location: entry.location,
    relatedPeople: entry.relatedPeople,
    requiresFollowup: entry.requiresFollowup,
  };
  if (patch.title?.trim()) entry.title = patch.title.trim();
  if (patch.description?.trim()) entry.description = patch.description.trim();
  if (patch.location !== undefined) entry.location = patch.location;
  if (patch.relatedPeople !== undefined) entry.relatedPeople = patch.relatedPeople;
  if (patch.requiresFollowup !== undefined) {
    entry.requiresFollowup = patch.requiresFollowup;
    if (entry.status !== 'converted') {
      entry.status = patch.requiresFollowup ? 'followup_required' : 'recorded';
    }
  }
  const ts = nowIso();
  entry.updatedAt = ts;
  inc.logbookHistory.push({
    id: makeId('lbh'),
    entryId: entry.id,
    changeType: 'edited',
    previousSnapshot: snapshot,
    note: 'Edited with preserved snapshot',
    actorUserId: actor.id,
    actorName: actor.fullName,
    createdAt: ts,
  });
  commitSlice(store, inc);
  return entry;
}

export function addLogbookFollowup(
  id: string,
  note: string,
  markCompleted: boolean,
  actor: { id: string; fullName: string }
): IncLogbookEntry {
  const { store, inc } = getSlice();
  const entry = inc.logbookEntries.find((e) => e.id === id);
  if (!entry) throw new Error('Logbook entry not found');
  if (!note.trim()) throw new Error('Follow-up note is required');
  const ts = nowIso();
  entry.followupNotes = entry.followupNotes || [];
  entry.followupNotes.push({ text: note.trim(), actorName: actor.fullName, createdAt: ts });
  if (markCompleted && entry.status !== 'converted') {
    entry.status = 'followup_completed';
    entry.requiresFollowup = false;
  }
  entry.updatedAt = ts;
  inc.logbookHistory.push({
    id: makeId('lbh'),
    entryId: entry.id,
    changeType: 'followup_added',
    note: note.trim(),
    actorUserId: actor.id,
    actorName: actor.fullName,
    createdAt: ts,
  });
  commitSlice(store, inc);
  return entry;
}

export async function convertLogbookToIncident(
  entryId: string,
  input: {
    categoryId: string;
    severity?: IncSeverity;
    priority?: IncPriority;
    impact?: IncImpact;
    allowDuplicate?: boolean;
  },
  actor: { id: string; fullName: string }
): Promise<{ entry: IncLogbookEntry; incident: IncIncident }> {
  const { store, inc } = getSlice();
  const entry = inc.logbookEntries.find((e) => e.id === entryId);
  if (!entry) throw new Error('Logbook entry not found');
  if (entry.convertedIncidentId && !input.allowDuplicate) {
    throw new Error('This logbook entry has already been converted into an incident.');
  }

  const incident = await createIncident(
    {
      title: entry.title,
      categoryId: input.categoryId,
      description: entry.description,
      incidentDate: entry.entryDate,
      incidentTime: entry.entryTime,
      organizationId: entry.organizationId,
      buildingId: entry.buildingId,
      floorLocation: entry.location,
      severity: input.severity,
      priority: input.priority,
      impact: input.impact,
      source: 'logbook_conversion',
      sourceRefType: 'logbook_entry',
      sourceRefId: entry.id,
      sourceRefCode: entry.referenceCode,
      witnesses: entry.relatedPeople || undefined,
    },
    actor
  );

  // Re-load slice after createIncident committed
  const refreshed = getSlice();
  const refEntry = refreshed.inc.logbookEntries.find((e) => e.id === entryId)!;
  const ts = nowIso();
  refEntry.convertedIncidentId = incident.id;
  refEntry.linkedIncidentId = refEntry.linkedIncidentId || incident.id;
  refEntry.convertedBy = actor.fullName;
  refEntry.convertedAt = ts;
  refEntry.status = 'converted';
  refEntry.updatedAt = ts;
  refreshed.inc.logbookHistory.push({
    id: makeId('lbh'),
    entryId: refEntry.id,
    changeType: 'converted_to_incident',
    note: `Converted to ${incident.referenceCode}`,
    actorUserId: actor.id,
    actorName: actor.fullName,
    createdAt: ts,
  });
  commitSlice(refreshed.store, refreshed.inc);
  return { entry: refEntry, incident };
}

export function archiveLogbookEntry(id: string, actor: { id: string; fullName: string }): IncLogbookEntry {
  const { store, inc } = getSlice();
  const entry = inc.logbookEntries.find((e) => e.id === id);
  if (!entry) throw new Error('Logbook entry not found');
  entry.status = 'archived';
  entry.updatedAt = nowIso();
  inc.logbookHistory.push({
    id: makeId('lbh'),
    entryId: entry.id,
    changeType: 'archived',
    note: 'Archived (historical record preserved)',
    actorUserId: actor.id,
    actorName: actor.fullName,
    createdAt: entry.updatedAt,
  });
  commitSlice(store, inc);
  return entry;
}

// ------------------------------------------------------------------------------
// Shift Handovers (referencing active open incidents without auto-closing)
// ------------------------------------------------------------------------------
export async function listShiftHandovers(buildingIds?: string[] | null): Promise<IncShiftHandover[]> {
  const { inc } = getSlice();
  const vamMeta = await getVamMetadataData();
  return inc.shiftHandovers
    .filter((h) => !buildingIds || buildingIds.includes(h.buildingId))
    .map((h) => ({
      ...h,
      buildingName: vamMeta.buildings.find((b) => b.id === h.buildingId)?.name || h.buildingId,
      openIncidentsSummary: (h.openIncidentIds || [])
        .map((id) => inc.incidents.find((i) => i.id === id))
        .filter((x): x is IncIncident => Boolean(x))
        .map((x) => ({ id: x.id, referenceCode: x.referenceCode, title: x.title, severity: x.severity, status: x.status })),
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function createShiftHandover(
  input: {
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
  },
  actor: { id: string; fullName: string }
): IncShiftHandover {
  const { store, inc } = getSlice();
  const ts = nowIso();
  const openIds = Array.isArray(input.openIncidentIds) && input.openIncidentIds.length > 0
    ? input.openIncidentIds
    : inc.incidents
        .filter((i) => i.buildingId === input.buildingId && OPEN_STATUSES.includes(i.status))
        .map((i) => i.id);

  const handover: IncShiftHandover = {
    id: makeId('sh'),
    referenceCode: makeRefCode('SHF'),
    organizationId: DEFAULT_ORG_ID,
    buildingId: input.buildingId,
    outgoingShift: input.outgoingShift,
    incomingShift: input.incomingShift,
    handoverAt: ts,
    outgoingUserId: actor.id,
    outgoingUserName: actor.fullName,
    incomingUserId: input.incomingUserId || null,
    incomingUserName: input.incomingUserName || null,
    ongoingIssues: input.ongoingIssues || null,
    openIncidentIds: openIds,
    outstandingTasks: input.outstandingTasks || null,
    facilityObservations: input.facilityObservations || null,
    notesForNextShift: input.notesForNextShift || null,
    status: 'pending_ack',
    acks: [],
    createdAt: ts,
  };
  inc.shiftHandovers.push(handover);
  commitSlice(store, inc);
  return handover;
}

export function acknowledgeShiftHandover(
  handoverId: string,
  notes: string,
  actor: { id: string; fullName: string }
): IncShiftHandover {
  const { store, inc } = getSlice();
  const h = inc.shiftHandovers.find((x) => x.id === handoverId);
  if (!h) throw new Error('Shift handover not found');
  const ts = nowIso();
  h.acks.push({
    id: makeId('sha'),
    acknowledgedByUserId: actor.id,
    acknowledgedByName: actor.fullName,
    notes: notes?.trim() || null,
    acknowledgedAt: ts,
  });
  h.status = 'acknowledged';
  h.incomingUserId = h.incomingUserId || actor.id;
  h.incomingUserName = h.incomingUserName || actor.fullName;
  commitSlice(store, inc);
  return h;
}

// ------------------------------------------------------------------------------
// Dashboard & Management Analytics Reports
// ------------------------------------------------------------------------------
export async function getIncidentDashboardSummary(filters: {
  buildingIds?: string[] | null;
  buildingId?: string;
  departmentId?: string;
  categoryId?: string;
  severity?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  canViewConfidential: boolean;
}): Promise<IncDashboardSummary> {
  const incidents = await listIncidents({
    buildingIds: filters.buildingIds,
    buildingId: filters.buildingId,
    departmentId: filters.departmentId,
    categoryId: filters.categoryId,
    severity: filters.severity,
    status: filters.status,
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
    canViewConfidential: filters.canViewConfidential,
  });
  const { inc } = getSlice();
  const today = nowIso().slice(0, 10);

  const byBuildingMap = new Map<string, { buildingId: string; buildingName: string; count: number }>();
  const byCategoryMap = new Map<string, { categoryId: string; categoryName: string; count: number }>();
  const bySeverityMap = new Map<IncSeverity, number>([['low', 0], ['medium', 0], ['high', 0], ['critical', 0]]);
  const byTrendMap = new Map<string, number>();

  for (const item of incidents) {
    const bKey = item.buildingId;
    const prevB = byBuildingMap.get(bKey) || { buildingId: bKey, buildingName: item.buildingName || bKey, count: 0 };
    prevB.count += 1;
    byBuildingMap.set(bKey, prevB);

    const cKey = item.categoryId;
    const prevC = byCategoryMap.get(cKey) || { categoryId: cKey, categoryName: item.categoryName || cKey, count: 0 };
    prevC.count += 1;
    byCategoryMap.set(cKey, prevC);

    bySeverityMap.set(item.severity, (bySeverityMap.get(item.severity) || 0) + 1);
    byTrendMap.set(item.incidentDate, (byTrendMap.get(item.incidentDate) || 0) + 1);
  }

  const openActions = inc.actions.filter((a) => !['completed', 'cancelled', 'rejected'].includes(a.status));

  return {
    totalIncidents: incidents.length,
    newIncidents: incidents.filter((i) => i.status === 'reported' || i.status === 'draft').length,
    openIncidents: incidents.filter((i) => OPEN_STATUSES.includes(i.status)).length,
    underInvestigation: incidents.filter((i) => i.status === 'under_investigation').length,
    highAndCritical: incidents.filter((i) => i.severity === 'high' || i.severity === 'critical').length,
    awaitingAssignment: incidents.filter((i) => !i.assignedToUserId && OPEN_STATUSES.includes(i.status)).length,
    awaitingReview: incidents.filter((i) => i.status === 'pending_review').length,
    overdueIncidents: incidents.filter((i) => i.isOverdue).length,
    resolvedIncidents: incidents.filter((i) => i.status === 'resolved').length,
    closedIncidents: incidents.filter((i) => i.status === 'closed').length,
    byBuilding: Array.from(byBuildingMap.values()),
    byCategory: Array.from(byCategoryMap.values()),
    bySeverity: Array.from(bySeverityMap.entries()).map(([severity, count]) => ({ severity, count })),
    byTrend: Array.from(byTrendMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([date, count]) => ({ date, count })),
    openActionsCount: openActions.length,
    overdueActionsCount: openActions.filter(isActionOverdue).length,
    todayLogbookEntries: inc.logbookEntries.filter((e) => e.entryDate === today && e.status !== 'archived').length,
    pendingHandovers: inc.shiftHandovers.filter((h) => h.status === 'pending_ack').length,
  };
}

export async function getIncidentAnalyticsReport(canViewConfidential: boolean, buildingIds?: string[] | null): Promise<IncAnalyticsReport> {
  const incidents = await listIncidents({ canViewConfidential, buildingIds });
  const { inc } = getSlice();

  const avgMs = (vals: number[]) => (vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null);

  const ackMins = incidents
    .filter((i) => i.acknowledgedAt)
    .map((i) => (new Date(i.acknowledgedAt!).getTime() - new Date(i.createdAt).getTime()) / 60000)
    .filter((n) => n >= 0);
  const assignMins = incidents
    .filter((i) => i.firstAssignedAt)
    .map((i) => (new Date(i.firstAssignedAt!).getTime() - new Date(i.createdAt).getTime()) / 60000)
    .filter((n) => n >= 0);
  const resolveHrs = incidents
    .filter((i) => i.resolvedAt)
    .map((i) => (new Date(i.resolvedAt!).getTime() - new Date(i.createdAt).getTime()) / 3600000)
    .filter((n) => n >= 0);
  const closeHrs = incidents
    .filter((i) => i.closedAt)
    .map((i) => (new Date(i.closedAt!).getTime() - new Date(i.createdAt).getTime()) / 3600000)
    .filter((n) => n >= 0);

  const catMap = new Map<string, number>();
  const bldgMap = new Map<string, number>();
  const sevMap = new Map<string, number>();
  const trendMap = new Map<string, number>();
  for (const i of incidents) {
    catMap.set(i.categoryName || i.categoryId, (catMap.get(i.categoryName || i.categoryId) || 0) + 1);
    bldgMap.set(i.buildingName || i.buildingId, (bldgMap.get(i.buildingName || i.buildingId) || 0) + 1);
    sevMap.set(i.severity, (sevMap.get(i.severity) || 0) + 1);
    trendMap.set(i.incidentDate, (trendMap.get(i.incidentDate) || 0) + 1);
  }

  const total = incidents.length || 1;
  const totalActions = inc.actions.length;
  const completedActions = inc.actions.filter((a) => a.status === 'completed').length;

  const shiftMap = new Map<string, number>();
  for (const e of inc.logbookEntries.filter((x) => x.status !== 'archived')) {
    shiftMap.set(e.shift, (shiftMap.get(e.shift) || 0) + 1);
  }

  const aAck = avgMs(ackMins);
  const aAssign = avgMs(assignMins);
  const aRes = avgMs(resolveHrs);
  const aClose = avgMs(closeHrs);

  return {
    totalIncidents: incidents.length,
    byCategory: Array.from(catMap.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    byBuilding: Array.from(bldgMap.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    bySeverity: Array.from(sevMap.entries()).map(([severity, count]) => ({ severity, count })),
    byTrend: Array.from(trendMap.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([date, count]) => ({ date, count })),
    avgAckMinutes: aAck !== null ? Math.round(aAck) : null,
    avgAssignMinutes: aAssign !== null ? Math.round(aAssign) : null,
    avgResolveHours: aRes !== null ? Number(aRes.toFixed(1)) : null,
    avgCloseHours: aClose !== null ? Number(aClose.toFixed(1)) : null,
    overduePercentage: incidents.length ? Math.round((incidents.filter((i) => i.isOverdue).length / total) * 100) : 0,
    reopenedPercentage: incidents.length ? Math.round((incidents.filter((i) => i.reopenedCount > 0).length / total) * 100) : 0,
    actionCompletionRate: totalActions ? Math.round((completedActions / totalActions) * 100) : 0,
    logbookByShift: Array.from(shiftMap.entries()).map(([shift, count]) => ({ shift, count })),
    incidentsFromLogbook: incidents.filter((i) => i.source === 'logbook_conversion').length,
    recurringCategories: Array.from(catMap.entries())
      .map(([name, count]) => ({ name, count }))
      .filter((x) => x.count > 1)
      .sort((a, b) => b.count - a.count),
    metricDefinitions: [
      { key: 'ack_time', en: 'Acknowledgment Time: registration → first formal acceptance/assignment.', fa: 'زمان پذیرش: فاصله بین ثبت حادثه تا اولین پذیرش یا ارجاع رسمی.' },
      { key: 'assign_time', en: 'Assignment Time: registration → first assignee recorded.', fa: 'زمان ارجاع: فاصله بین ثبت حادثه تا تخصیص اولین مسئول.' },
      { key: 'resolve_time', en: 'Resolution Time: registration → resolution (distinct from formal closure).', fa: 'زمان حل: فاصله بین ثبت تا حل شدن حادثه (متمایز از بستن رسمی).' },
      { key: 'close_time', en: 'Closure Time: registration → formal closure.', fa: 'زمان بستن رسمی: فاصله بین ثبت تا بستن نهایی حادثه.' },
    ],
  };
}

/**
 * Scheduled email report dataset (STRICTLY excludes confidential incidents so restricted details are never emailed).
 */
export function getIncReportData(reportType: string): any[] {
  const { inc } = getSlice();
  const nonConfidential = inc.incidents.filter((i) => i.confidentiality !== 'confidential');
  const today = nowIso().slice(0, 10);

  switch (reportType) {
    case 'inc_daily_summary':
      return nonConfidential.filter((i) => i.incidentDate === today).map((i) => ({
        referenceCode: i.referenceCode,
        title: i.title,
        buildingName: i.buildingId,
        status: i.status,
        severity: i.severity,
        createdAt: i.incidentDate,
      }));
    case 'inc_critical_high':
      return nonConfidential.filter((i) => i.severity === 'critical' || i.severity === 'high').map((i) => ({
        referenceCode: i.referenceCode,
        title: i.title,
        buildingName: i.buildingId,
        status: `${i.severity} / ${i.status}`,
        createdAt: i.incidentDate,
      }));
    case 'inc_open_overdue':
      return nonConfidential.filter((i) => OPEN_STATUSES.includes(i.status) || isIncidentOverdue(i)).map((i) => ({
        referenceCode: i.referenceCode,
        title: i.title,
        buildingName: i.buildingId,
        status: isIncidentOverdue(i) ? 'OVERDUE' : i.status,
        createdAt: i.expectedResolutionDate || i.incidentDate,
      }));
    case 'inc_by_building': {
      const m = new Map<string, number>();
      nonConfidential.forEach((i) => m.set(i.buildingId, (m.get(i.buildingId) || 0) + 1));
      return Array.from(m.entries()).map(([building, count]) => ({ referenceCode: building, title: `${count} incident(s)`, buildingName: building, status: 'summary', createdAt: today }));
    }
    case 'inc_by_category': {
      const m = new Map<string, number>();
      nonConfidential.forEach((i) => {
        const c = inc.categories.find((x) => x.id === i.categoryId)?.name || i.categoryId;
        m.set(c, (m.get(c) || 0) + 1);
      });
      return Array.from(m.entries()).map(([cat, count]) => ({ referenceCode: cat, title: `${count} incident(s)`, buildingName: cat, status: 'summary', createdAt: today }));
    }
    case 'inc_resolution_perf':
      return nonConfidential.filter((i) => i.resolvedAt || i.closedAt).map((i) => ({
        referenceCode: i.referenceCode,
        title: i.title,
        buildingName: i.buildingId,
        status: i.status,
        createdAt: i.resolvedAt || i.closedAt || i.updatedAt,
      }));
    case 'inc_actions_status':
      return inc.actions.map((a) => ({
        referenceCode: a.id,
        title: a.title,
        buildingName: a.actionType,
        status: isActionOverdue(a) ? 'OVERDUE' : a.status,
        createdAt: a.dueDate || a.createdAt,
      }));
    case 'inc_daily_logbook':
      return inc.logbookEntries.filter((e) => e.entryDate === today && e.status !== 'archived').map((e) => ({
        referenceCode: e.referenceCode,
        title: e.title,
        buildingName: e.shift,
        status: e.status,
        createdAt: `${e.entryDate} ${e.entryTime}`,
      }));
    case 'inc_shift_handover':
      return inc.shiftHandovers.map((h) => ({
        referenceCode: h.referenceCode,
        title: `${h.outgoingShift} → ${h.incomingShift}`,
        buildingName: h.buildingId,
        status: h.status,
        createdAt: h.handoverAt,
      }));
    default:
      return nonConfidential;
  }
}
