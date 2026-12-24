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
import { createIncident } from './incidentDb';
import {
  PatAssignment,
  PatCheckpoint,
  PatCheckpointEvent,
  PatCheckpointResult,
  PatDashboardSummary,
  PatExecution,
  PatExecutionStatus,
  PatObservation,
  PatObservationCategory,
  PatRoute,
  PatRouteType,
  PatSchedule,
  PatTemplate,
  PatToleranceRule,
  PatVerificationMethod,
} from '../src/types/patrol';

interface PatStoreSlice {
  checkpoints: Array<PatCheckpoint & { qrTokenHash: string }>;
  routes: PatRoute[];
  templates: PatTemplate[];
  tolerance: PatToleranceRule[];
  schedules: PatSchedule[];
  assignments: PatAssignment[];
  executions: PatExecution[];
  checkpointEvents: PatCheckpointEvent[];
  observations: PatObservation[];
}

function nowIso(): string {
  return new Date().toISOString();
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
}

function makeRefCode(prefix: string): string {
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${datePart}-${rand}`;
}

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function createQrToken(): { token: string; hash: string } {
  const token = `PAT-${crypto.randomBytes(12).toString('base64url')}`;
  return { token, hash: hashToken(token) };
}

function parseMinutes(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function createEmptySlice(): PatStoreSlice {
  return {
    checkpoints: [],
    routes: [],
    templates: [],
    tolerance: [
      {
        id: 'pat-tol-default',
        organizationId: 'default',
        allowedStartDelayMinutes: 15,
        allowedCheckpointDelayMinutes: 10,
        maxPatrolDurationMinutes: 120,
        escalateMissedAfterMinutes: 30,
        updatedBy: 'system',
        updatedAt: nowIso(),
      },
    ],
    schedules: [],
    assignments: [],
    executions: [],
    checkpointEvents: [],
    observations: [],
  };
}

function getSlice(): { store: any; pat: PatStoreSlice } {
  const store = loadFallbackStore() as any;
  if (!store.pat_store || typeof store.pat_store !== 'object') {
    store.pat_store = createEmptySlice();
    saveFallbackStore(store);
  }
  const pat = store.pat_store as PatStoreSlice;
  if (!Array.isArray(pat.checkpoints)) pat.checkpoints = [];
  if (!Array.isArray(pat.routes)) pat.routes = [];
  if (!Array.isArray(pat.templates)) pat.templates = [];
  if (!Array.isArray(pat.tolerance) || pat.tolerance.length === 0) {
    pat.tolerance = createEmptySlice().tolerance;
  }
  if (!Array.isArray(pat.schedules)) pat.schedules = [];
  if (!Array.isArray(pat.assignments)) pat.assignments = [];
  if (!Array.isArray(pat.executions)) pat.executions = [];
  if (!Array.isArray(pat.checkpointEvents)) pat.checkpointEvents = [];
  if (!Array.isArray(pat.observations)) pat.observations = [];
  return { store, pat };
}

function persist(store: any) {
  saveFallbackStore(store);
}

export async function initPatrolTables(): Promise<void> {
  getSlice();
  if (!isPostgresConnected()) return;
  const pool = getPgPool();
  if (!pool) return;
  const migPath = path.resolve(process.cwd(), 'backend/migrations/005_patrol_and_key_management.sql');
  if (!fs.existsSync(migPath)) return;
  const sql = fs.readFileSync(migPath, 'utf8');
  await pool.query(sql);
}

export function recordPatAudit(params: {
  action: string;
  title: string;
  details: string;
  actorUsername: string;
  actorRole?: string;
  severity?: 'info' | 'warning' | 'critical';
  ipAddress?: string;
}) {
  try {
    addAuditLog({
      action: params.action,
      details: params.details,
      username: params.actorUsername,
      severity: params.severity || 'info',
      ipAddress: params.ipAddress,
    } as any);
  } catch {}
  try {
    addPortalAuditLog({
      category: 'patrol_management',
      action: params.action,
      title: params.title,
      title_en: params.title,
      details: params.details,
      details_en: params.details,
      severity: params.severity || 'info',
      actor: { username: params.actorUsername, role: params.actorRole || 'user' },
      ip: params.ipAddress || 'internal',
    } as any);
  } catch {}
}

function getToleranceForOrg(pat: PatStoreSlice, orgId?: string): PatToleranceRule {
  return (
    pat.tolerance.find((t) => t.organizationId === orgId) ||
    pat.tolerance.find((t) => t.organizationId === 'default') ||
    createEmptySlice().tolerance[0]
  );
}

export async function getPatMetadataData() {
  const vamMeta = await getVamMetadataData();
  const users = await getAllUsers().catch(() => []);
  const { pat } = getSlice();
  return {
    organizations: vamMeta.organizations || [],
    buildings: vamMeta.buildings || [],
    users: (users || []).map((u: any) => ({
      id: u.id,
      username: u.username,
      fullName: u.fullName || u.username,
      role: u.role || 'user',
    })),
    tolerance: getToleranceForOrg(pat),
  };
}

export function updatePatTolerance(input: Partial<PatToleranceRule>, actorName: string): PatToleranceRule {
  const { store, pat } = getSlice();
  const orgId = input.organizationId || 'default';
  let rule = pat.tolerance.find((t) => t.organizationId === orgId);
  if (!rule) {
    rule = {
      id: makeId('pat-tol'),
      organizationId: orgId,
      allowedStartDelayMinutes: 15,
      allowedCheckpointDelayMinutes: 10,
      maxPatrolDurationMinutes: 120,
      escalateMissedAfterMinutes: 30,
      updatedBy: actorName,
      updatedAt: nowIso(),
    };
    pat.tolerance.push(rule);
  }
  if (input.allowedStartDelayMinutes !== undefined) {
    rule.allowedStartDelayMinutes = Math.max(0, Number(input.allowedStartDelayMinutes));
  }
  if (input.allowedCheckpointDelayMinutes !== undefined) {
    rule.allowedCheckpointDelayMinutes = Math.max(0, Number(input.allowedCheckpointDelayMinutes));
  }
  if (input.maxPatrolDurationMinutes !== undefined) {
    rule.maxPatrolDurationMinutes = Math.max(5, Number(input.maxPatrolDurationMinutes));
  }
  if (input.escalateMissedAfterMinutes !== undefined) {
    rule.escalateMissedAfterMinutes = Math.max(0, Number(input.escalateMissedAfterMinutes));
  }
  rule.updatedBy = actorName;
  rule.updatedAt = nowIso();
  persist(store);
  return rule;
}

// ============================================================================
// CHECKPOINTS
// ============================================================================

export async function listCheckpoints(filters: {
  buildingId?: string;
  allowedBuildingIds?: string[] | null;
  includeToken?: boolean;
}): Promise<PatCheckpoint[]> {
  const { pat } = getSlice();
  const meta = await getVamMetadataData();
  const bMap = new Map(meta.buildings.map((b) => [b.id, b.nameFa || b.name]));
  return pat.checkpoints
    .filter((c) => {
      if (filters.allowedBuildingIds && !filters.allowedBuildingIds.includes(c.buildingId)) return false;
      if (filters.buildingId && filters.buildingId !== 'all' && c.buildingId !== filters.buildingId) return false;
      return true;
    })
    .map(({ qrTokenHash: _hash, qrIssuedToken, ...rest }) => ({
      ...rest,
      buildingName: bMap.get(rest.buildingId) || rest.buildingId,
      ...(filters.includeToken && qrIssuedToken ? { qrIssuedToken } : {}),
    }));
}

export function upsertCheckpoint(
  input: Partial<PatCheckpoint> & { name: string; organizationId: string; buildingId: string },
  actor: string
): PatCheckpoint {
  const { store, pat } = getSlice();
  const ts = nowIso();
  if (!input.name?.trim()) throw new Error('Checkpoint name is required');
  if (!input.buildingId?.trim()) throw new Error('Building is required');

  if (input.id) {
    const existing = pat.checkpoints.find((c) => c.id === input.id);
    if (!existing) throw new Error('Checkpoint not found');
    existing.name = input.name.trim();
    existing.organizationId = input.organizationId || existing.organizationId;
    existing.buildingId = input.buildingId;
    existing.floorZone = (input.floorZone ?? existing.floorZone).trim();
    existing.locationDescription = (input.locationDescription ?? existing.locationDescription).trim();
    existing.checkpointType = (input.checkpointType ?? existing.checkpointType).trim();
    existing.verificationMethod = (input.verificationMethod || existing.verificationMethod) as PatVerificationMethod;
    existing.gpsLat = input.gpsLat !== undefined ? input.gpsLat : existing.gpsLat;
    existing.gpsLng = input.gpsLng !== undefined ? input.gpsLng : existing.gpsLng;
    existing.gpsRadiusMeters = input.gpsRadiusMeters !== undefined ? input.gpsRadiusMeters : existing.gpsRadiusMeters;
    existing.gpsEnabled = input.gpsEnabled !== undefined ? Boolean(input.gpsEnabled) : existing.gpsEnabled;
    existing.nfcSupported = false; // Do not claim unsupported hardware NFC
    existing.guardInstructions = (input.guardInstructions ?? existing.guardInstructions).trim();
    existing.operationalStatus = (input.operationalStatus || existing.operationalStatus) as any;
    existing.updatedAt = ts;
    persist(store);
    const { qrTokenHash: _h, ...clean } = existing;
    return clean;
  }

  const qr = createQrToken();
  const cp: PatCheckpoint & { qrTokenHash: string } = {
    id: makeId('pat-cp'),
    referenceCode: makeRefCode('CP'),
    name: input.name.trim(),
    organizationId: input.organizationId || 'org-default',
    buildingId: input.buildingId,
    floorZone: (input.floorZone || '').trim(),
    locationDescription: (input.locationDescription || '').trim(),
    checkpointType: (input.checkpointType || 'door').trim(),
    verificationMethod: (input.verificationMethod || 'qr') as PatVerificationMethod,
    qrTokenHash: qr.hash,
    qrIssuedToken: qr.token,
    gpsLat: input.gpsLat ?? null,
    gpsLng: input.gpsLng ?? null,
    gpsRadiusMeters: input.gpsRadiusMeters ?? 50,
    gpsEnabled: Boolean(input.gpsEnabled),
    nfcSupported: false,
    guardInstructions: (input.guardInstructions || '').trim(),
    operationalStatus: (input.operationalStatus || 'active') as any,
    createdBy: actor,
    createdAt: ts,
    updatedAt: ts,
  };
  pat.checkpoints.unshift(cp);
  persist(store);
  const { qrTokenHash: _h, ...clean } = cp;
  return clean;
}

export function rotateCheckpointQr(id: string): { referenceCode: string; qrIssuedToken: string } {
  const { store, pat } = getSlice();
  const cp = pat.checkpoints.find((c) => c.id === id);
  if (!cp) throw new Error('Checkpoint not found');
  const qr = createQrToken();
  cp.qrTokenHash = qr.hash;
  cp.qrIssuedToken = qr.token;
  cp.updatedAt = nowIso();
  persist(store);
  return { referenceCode: cp.referenceCode, qrIssuedToken: qr.token };
}

// ============================================================================
// ROUTES & TEMPLATES
// ============================================================================

export async function listRoutes(filters: {
  buildingId?: string;
  allowedBuildingIds?: string[] | null;
}): Promise<PatRoute[]> {
  const { pat } = getSlice();
  const meta = await getVamMetadataData();
  const bMap = new Map(meta.buildings.map((b) => [b.id, b.nameFa || b.name]));
  return pat.routes
    .filter((r) => {
      if (filters.allowedBuildingIds && !filters.allowedBuildingIds.includes(r.buildingId)) return false;
      if (filters.buildingId && filters.buildingId !== 'all' && r.buildingId !== filters.buildingId) return false;
      return true;
    })
    .map((r) => ({ ...r, buildingName: bMap.get(r.buildingId) || r.buildingId }));
}

export function upsertRoute(
  input: Partial<PatRoute> & { name: string; organizationId: string; buildingId: string },
  actor: string
): PatRoute {
  const { store, pat } = getSlice();
  const ts = nowIso();
  if (!input.name?.trim()) throw new Error('Route name is required');
  if (!input.buildingId?.trim()) throw new Error('Building is required');
  const checkpointIds = Array.isArray(input.checkpointIds)
    ? input.checkpointIds.filter((id) => pat.checkpoints.some((c) => c.id === id))
    : [];

  if (input.id) {
    const existing = pat.routes.find((r) => r.id === input.id);
    if (!existing) throw new Error('Route not found');
    existing.name = input.name.trim();
    existing.organizationId = input.organizationId || existing.organizationId;
    existing.buildingId = input.buildingId;
    existing.floorZone = (input.floorZone ?? existing.floorZone).trim();
    existing.routeType = (input.routeType || existing.routeType) as PatRouteType;
    existing.description = (input.description ?? existing.description).trim();
    existing.startPoint = (input.startPoint ?? existing.startPoint).trim();
    existing.endPoint = (input.endPoint ?? existing.endPoint).trim();
    if (Array.isArray(input.checkpointIds)) existing.checkpointIds = checkpointIds;
    existing.estimatedDurationMinutes = Math.max(5, Number(input.estimatedDurationMinutes ?? existing.estimatedDurationMinutes));
    existing.operationalStatus = (input.operationalStatus || existing.operationalStatus) as any;
    existing.history = [
      { at: ts, actor, action: 'updated', details: `Updated route (${existing.checkpointIds.length} checkpoints, ${existing.operationalStatus})` },
      ...(existing.history || []),
    ].slice(0, 50);
    existing.updatedAt = ts;
    persist(store);
    return existing;
  }

  const route: PatRoute = {
    id: makeId('pat-rt'),
    referenceCode: makeRefCode('RT'),
    name: input.name.trim(),
    organizationId: input.organizationId || 'org-default',
    buildingId: input.buildingId,
    floorZone: (input.floorZone || '').trim(),
    routeType: (input.routeType || 'indoor') as PatRouteType,
    description: (input.description || '').trim(),
    startPoint: (input.startPoint || '').trim(),
    endPoint: (input.endPoint || '').trim(),
    checkpointIds,
    estimatedDurationMinutes: Math.max(5, Number(input.estimatedDurationMinutes || 30)),
    operationalStatus: (input.operationalStatus || 'active') as any,
    history: [{ at: ts, actor, action: 'created', details: `Created route with ${checkpointIds.length} checkpoints` }],
    createdBy: actor,
    createdAt: ts,
    updatedAt: ts,
  };
  pat.routes.unshift(route);
  persist(store);
  return route;
}

export async function listTemplates(allowedBuildingIds?: string[] | null): Promise<PatTemplate[]> {
  const { pat } = getSlice();
  const rMap = new Map(pat.routes.map((r) => [r.id, r.name]));
  return pat.templates
    .filter((t) => !allowedBuildingIds || allowedBuildingIds.includes(t.buildingId))
    .map((t) => ({ ...t, routeName: rMap.get(t.routeId) || t.routeId }));
}

export function upsertTemplate(
  input: Partial<PatTemplate> & { name: string; routeId: string },
  actor: string
): PatTemplate {
  const { store, pat } = getSlice();
  const route = pat.routes.find((r) => r.id === input.routeId);
  if (!route) throw new Error('Route not found');
  const ts = nowIso();
  if (input.id) {
    const existing = pat.templates.find((t) => t.id === input.id);
    if (!existing) throw new Error('Template not found');
    existing.name = input.name.trim();
    existing.routeId = route.id;
    existing.organizationId = route.organizationId;
    existing.buildingId = route.buildingId;
    existing.patrolType = (input.patrolType || route.routeType) as PatRouteType;
    existing.expectedDurationMinutes = Math.max(5, Number(input.expectedDurationMinutes ?? existing.expectedDurationMinutes));
    existing.requiredObservations = (input.requiredObservations ?? existing.requiredObservations).trim();
    existing.priority = (input.priority || existing.priority) as any;
    existing.isActive = input.isActive !== undefined ? Boolean(input.isActive) : existing.isActive;
    existing.updatedAt = ts;
    persist(store);
    return existing;
  }
  const tpl: PatTemplate = {
    id: makeId('pat-tpl'),
    name: input.name.trim(),
    organizationId: route.organizationId,
    buildingId: route.buildingId,
    routeId: route.id,
    patrolType: (input.patrolType || route.routeType) as PatRouteType,
    expectedDurationMinutes: Math.max(5, Number(input.expectedDurationMinutes || route.estimatedDurationMinutes || 30)),
    requiredObservations: (input.requiredObservations || '').trim(),
    priority: (input.priority || 'normal') as any,
    isActive: true,
    createdBy: actor,
    createdAt: ts,
    updatedAt: ts,
  };
  pat.templates.unshift(tpl);
  persist(store);
  return tpl;
}

// ============================================================================
// SCHEDULES & ASSIGNMENTS (with conflict detection)
// ============================================================================

export async function listSchedules(filters: {
  date?: string;
  status?: string;
  allowedBuildingIds?: string[] | null;
}): Promise<PatSchedule[]> {
  const { pat } = getSlice();
  const meta = await getVamMetadataData();
  const bMap = new Map(meta.buildings.map((b) => [b.id, b.nameFa || b.name]));
  const rMap = new Map(pat.routes.map((r) => [r.id, r.name]));
  return pat.schedules
    .filter((s) => {
      if (filters.allowedBuildingIds && !filters.allowedBuildingIds.includes(s.buildingId)) return false;
      if (filters.date && s.scheduledDate !== filters.date) return false;
      if (filters.status && filters.status !== 'all' && s.status !== filters.status) return false;
      return true;
    })
    .map((s) => ({
      ...s,
      buildingName: bMap.get(s.buildingId) || s.buildingId,
      routeName: rMap.get(s.routeId) || s.routeId,
    }));
}

export function createSchedule(
  input: {
    templateId?: string;
    routeId: string;
    assignedUserId?: string;
    assignedUserName?: string;
    assignedTeam?: string;
    scheduledDate: string;
    startTime: string;
    expectedCompletionTime: string;
    recurrenceRule?: 'once' | 'daily' | 'weekly' | 'custom';
    priority?: 'low' | 'normal' | 'high' | 'critical';
    overrideConflictReason?: string;
    notes?: string;
  },
  actor: string
): PatSchedule {
  const { store, pat } = getSlice();
  const route = pat.routes.find((r) => r.id === input.routeId);
  if (!route) throw new Error('Route not found');
  if (!input.scheduledDate || !input.startTime || !input.expectedCompletionTime) {
    throw new Error('Scheduled date, start time, and completion time are required');
  }

  const startMin = parseMinutes(input.startTime);
  const endMin = parseMinutes(input.expectedCompletionTime);
  if (startMin !== null && endMin !== null && endMin <= startMin) {
    throw new Error('Expected completion time must be after start time');
  }

  // Conflict check for overlapping assignment of same guard
  if (input.assignedUserId && startMin !== null && endMin !== null) {
    const conflict = pat.schedules.find((s) => {
      if (s.status === 'cancelled' || s.status === 'completed') return false;
      if (s.scheduledDate !== input.scheduledDate) return false;
      if (s.assignedUserId !== input.assignedUserId) return false;
      const oStart = parseMinutes(s.startTime);
      const oEnd = parseMinutes(s.expectedCompletionTime);
      if (oStart === null || oEnd === null) return false;
      return startMin < oEnd && endMin > oStart;
    });
    if (conflict && !input.overrideConflictReason?.trim()) {
      throw new Error(`Schedule conflict with ${conflict.referenceCode} (${conflict.startTime}-${conflict.expectedCompletionTime}). Provide an override reason to proceed.`);
    }
  }

  const ts = nowIso();
  const hasAssignee = Boolean(input.assignedUserId || input.assignedUserName || input.assignedTeam);
  const sched: PatSchedule = {
    id: makeId('pat-sch'),
    referenceCode: makeRefCode('SCH'),
    templateId: input.templateId || null,
    routeId: route.id,
    organizationId: route.organizationId,
    buildingId: route.buildingId,
    assignedUserId: input.assignedUserId || null,
    assignedUserName: (input.assignedUserName || '').trim(),
    assignedTeam: (input.assignedTeam || '').trim(),
    scheduledDate: input.scheduledDate,
    startTime: input.startTime,
    expectedCompletionTime: input.expectedCompletionTime,
    recurrenceRule: input.recurrenceRule || 'once',
    priority: input.priority || 'normal',
    status: hasAssignee ? 'assigned' : 'scheduled',
    overrideConflictReason: (input.overrideConflictReason || '').trim(),
    notes: (input.notes || '').trim(),
    createdBy: actor,
    createdAt: ts,
    updatedAt: ts,
  };
  pat.schedules.unshift(sched);

  if (hasAssignee) {
    pat.assignments.unshift({
      id: makeId('pat-asg'),
      scheduleId: sched.id,
      organizationId: sched.organizationId,
      buildingId: sched.buildingId,
      assignedUserId: sched.assignedUserId,
      assignedUserName: sched.assignedUserName,
      assignedTeam: sched.assignedTeam,
      assignmentDate: sched.scheduledDate,
      status: 'assigned',
      acknowledged: false,
      acknowledgedAt: null,
      exceptionReason: sched.overrideConflictReason,
      assignedBy: actor,
      createdAt: ts,
      updatedAt: ts,
    });
  }

  persist(store);
  return sched;
}

export async function listAssignments(allowedBuildingIds?: string[] | null): Promise<PatAssignment[]> {
  const { pat } = getSlice();
  const sMap = new Map(pat.schedules.map((s) => [s.id, s.referenceCode]));
  return pat.assignments
    .filter((a) => !allowedBuildingIds || allowedBuildingIds.includes(a.buildingId))
    .map((a) => ({ ...a, scheduleRefCode: sMap.get(a.scheduleId) || a.scheduleId }));
}

export function manageAssignment(
  scheduleId: string,
  input: {
    action: 'reassign' | 'acknowledge' | 'cancel';
    assignedUserId?: string;
    assignedUserName?: string;
    assignedTeam?: string;
    exceptionReason?: string;
  },
  actor: string
): PatSchedule {
  const { store, pat } = getSlice();
  const sched = pat.schedules.find((s) => s.id === scheduleId);
  if (!sched) throw new Error('Schedule not found');
  const ts = nowIso();

  if (input.action === 'cancel') {
    sched.status = 'cancelled';
    if (input.exceptionReason) sched.notes = `${sched.notes} | Cancelled: ${input.exceptionReason}`.trim();
    pat.assignments.filter((a) => a.scheduleId === sched.id && a.status === 'assigned').forEach((a) => {
      a.status = 'cancelled';
      a.exceptionReason = (input.exceptionReason || '').trim();
      a.updatedAt = ts;
    });
  } else if (input.action === 'acknowledge') {
    sched.status = 'acknowledged';
    pat.assignments.filter((a) => a.scheduleId === sched.id && (a.status === 'assigned' || a.status === 'reassigned')).forEach((a) => {
      a.status = 'acknowledged';
      a.acknowledged = true;
      a.acknowledgedAt = ts;
      a.updatedAt = ts;
    });
  } else if (input.action === 'reassign') {
    pat.assignments.filter((a) => a.scheduleId === sched.id && a.status === 'assigned').forEach((a) => {
      a.status = 'reassigned';
      a.updatedAt = ts;
    });
    sched.assignedUserId = input.assignedUserId || null;
    sched.assignedUserName = (input.assignedUserName || '').trim();
    sched.assignedTeam = (input.assignedTeam || '').trim();
    sched.status = 'assigned';
    pat.assignments.unshift({
      id: makeId('pat-asg'),
      scheduleId: sched.id,
      organizationId: sched.organizationId,
      buildingId: sched.buildingId,
      assignedUserId: sched.assignedUserId,
      assignedUserName: sched.assignedUserName,
      assignedTeam: sched.assignedTeam,
      assignmentDate: sched.scheduledDate,
      status: 'assigned',
      acknowledged: false,
      acknowledgedAt: null,
      exceptionReason: (input.exceptionReason || '').trim(),
      assignedBy: actor,
      createdAt: ts,
      updatedAt: ts,
    });
  }
  sched.updatedAt = ts;
  persist(store);
  return sched;
}

// ============================================================================
// PATROL EXECUTIONS & CHECKPOINT VERIFICATION
// ============================================================================

export async function listExecutions(filters: {
  status?: string;
  allowedBuildingIds?: string[] | null;
}): Promise<PatExecution[]> {
  const { pat } = getSlice();
  const meta = await getVamMetadataData();
  const bMap = new Map(meta.buildings.map((b) => [b.id, b.nameFa || b.name]));
  const rMap = new Map(pat.routes.map((r) => [r.id, r.name]));
  const sMap = new Map(pat.schedules.map((s) => [s.id, s.referenceCode]));
  return pat.executions
    .filter((e) => {
      if (filters.allowedBuildingIds && !filters.allowedBuildingIds.includes(e.buildingId)) return false;
      if (filters.status && filters.status !== 'all' && e.status !== filters.status) return false;
      return true;
    })
    .map((e) => ({
      ...e,
      buildingName: bMap.get(e.buildingId) || e.buildingId,
      routeName: rMap.get(e.routeId) || e.routeId,
      scheduleRefCode: e.scheduleId ? sMap.get(e.scheduleId) || e.scheduleId : undefined,
      missedCheckpoints: Math.max(0, e.requiredCheckpoints - e.verifiedCheckpoints),
    }));
}

export async function getExecutionDetail(id: string) {
  const { pat } = getSlice();
  const exec = pat.executions.find((e) => e.id === id);
  if (!exec) return null;
  const route = pat.routes.find((r) => r.id === exec.routeId) || null;
  const cpMap = new Map(pat.checkpoints.map((c) => [c.id, c]));
  const checkpoints = (route?.checkpointIds || [])
    .map((cid, idx) => {
      const cp = cpMap.get(cid);
      if (!cp) return null;
      const ev = pat.checkpointEvents.find((e) => e.executionId === exec.id && e.checkpointId === cid);
      return {
        order: idx + 1,
        id: cp.id,
        referenceCode: cp.referenceCode,
        name: cp.name,
        floorZone: cp.floorZone,
        verificationMethod: cp.verificationMethod,
        guardInstructions: cp.guardInstructions,
        status: ev ? ev.result : ('not_visited' as PatCheckpointResult),
        event: ev || null,
      };
    })
    .filter(Boolean);
  const events = pat.checkpointEvents
    .filter((e) => e.executionId === exec.id)
    .map((e) => ({
      ...e,
      checkpointName: cpMap.get(e.checkpointId)?.name || e.checkpointId,
      checkpointRefCode: cpMap.get(e.checkpointId)?.referenceCode || '',
    }));
  const observations = pat.observations.filter((o) => o.executionId === exec.id);
  return { execution: exec, route, checkpoints, events, observations };
}

export function startPatrolExecution(input: {
  scheduleId?: string;
  routeId: string;
  startLocation?: string;
  deviceInfo?: string;
  notes?: string;
  guardUserId: string;
  guardName: string;
}): PatExecution {
  const { store, pat } = getSlice();
  const route = pat.routes.find((r) => r.id === input.routeId);
  if (!route) throw new Error('Route not found');
  const ts = nowIso();
  const tolerance = getToleranceForOrg(pat, route.organizationId);

  let isLateStart = false;
  if (input.scheduleId) {
    const sched = pat.schedules.find((s) => s.id === input.scheduleId);
    if (sched) {
      if (sched.status === 'cancelled') throw new Error('Cannot start a cancelled patrol schedule');
      const schedStart = new Date(`${sched.scheduledDate}T${sched.startTime}:00`);
      if (!Number.isNaN(schedStart.getTime())) {
        const diffMin = (Date.now() - schedStart.getTime()) / 60000;
        isLateStart = diffMin > tolerance.allowedStartDelayMinutes;
      }
      sched.status = 'in_progress';
      sched.updatedAt = ts;
    }
  }

  const exec: PatExecution = {
    id: makeId('pat-ex'),
    referenceCode: makeRefCode('PTL'),
    scheduleId: input.scheduleId || null,
    routeId: route.id,
    organizationId: route.organizationId,
    buildingId: route.buildingId,
    guardUserId: input.guardUserId,
    guardName: input.guardName,
    status: 'in_progress',
    actualStartTime: ts,
    actualEndTime: null,
    startLocation: (input.startLocation || route.startPoint || '').trim(),
    deviceInfo: (input.deviceInfo || '').trim(),
    isLateStart,
    isLateCompletion: false,
    requiredCheckpoints: route.checkpointIds.length,
    verifiedCheckpoints: 0,
    cancellationReason: '',
    incompleteReason: '',
    notes: (input.notes || '').trim(),
    createdAt: ts,
    updatedAt: ts,
  };
  pat.executions.unshift(exec);
  persist(store);
  return exec;
}

export function verifyCheckpointVisit(input: {
  executionId: string;
  checkpointId: string;
  verificationMethod: PatVerificationMethod;
  qrToken?: string;
  gpsLat?: number;
  gpsLng?: number;
  gpsAccuracyMeters?: number;
  overrideReason?: string;
  notes?: string;
  guardUserId: string;
  guardName: string;
}): PatCheckpointEvent {
  const { store, pat } = getSlice();
  const exec = pat.executions.find((e) => e.id === input.executionId);
  if (!exec) throw new Error('Patrol execution not found');
  if (exec.status !== 'in_progress') throw new Error(`Cannot verify checkpoints in status ${exec.status}`);

  const cp = pat.checkpoints.find((c) => c.id === input.checkpointId);
  if (!cp) throw new Error('Checkpoint not found');

  const route = pat.routes.find((r) => r.id === exec.routeId);
  const orderIdx = route ? route.checkpointIds.indexOf(cp.id) : -1;
  const existingSuccess = pat.checkpointEvents.find(
    (e) => e.executionId === exec.id && e.checkpointId === cp.id && ['verified', 'verified_late', 'manual_exception'].includes(e.result)
  );
  if (existingSuccess) {
    throw new Error('This checkpoint has already been verified for this patrol execution.');
  }

  let result: PatCheckpointResult = 'verified';
  if (input.verificationMethod === 'qr') {
    if (!input.qrToken?.trim() || hashToken(input.qrToken.trim()) !== cp.qrTokenHash) {
      const failEvent: PatCheckpointEvent = {
        id: makeId('pat-ce'),
        executionId: exec.id,
        checkpointId: cp.id,
        checkpointOrder: orderIdx >= 0 ? orderIdx + 1 : 0,
        guardUserId: input.guardUserId,
        guardName: input.guardName,
        verificationMethod: 'qr',
        result: 'failed',
        isLate: false,
        overrideReason: '',
        notes: 'Invalid checkpoint QR token presented',
        eventTime: nowIso(),
      };
      pat.checkpointEvents.push(failEvent);
      persist(store);
      throw new Error('Invalid QR token for this checkpoint (verification failure logged)');
    }
  } else if (input.verificationMethod === 'manual') {
    if (!input.overrideReason?.trim()) {
      throw new Error('Authorized justification is required for manual checkpoint verification');
    }
    result = 'manual_exception';
  } else if (input.verificationMethod === 'nfc') {
    throw new Error('NFC hardware verification is not supported in this deployment. Use QR or authorized manual verification.');
  }

  const tolerance = getToleranceForOrg(pat, exec.organizationId);
  const elapsedMin = (Date.now() - new Date(exec.actualStartTime).getTime()) / 60000;
  const expectedPerStep = route ? Math.max(5, route.estimatedDurationMinutes / Math.max(1, route.checkpointIds.length)) : 15;
  const isLate = orderIdx >= 0 && elapsedMin > expectedPerStep * (orderIdx + 1) + tolerance.allowedCheckpointDelayMinutes;
  if (isLate && result === 'verified') result = 'verified_late';

  const ev: PatCheckpointEvent = {
    id: makeId('pat-ce'),
    executionId: exec.id,
    checkpointId: cp.id,
    checkpointOrder: orderIdx >= 0 ? orderIdx + 1 : 0,
    guardUserId: input.guardUserId,
    guardName: input.guardName,
    verificationMethod: input.verificationMethod,
    result,
    isLate,
    gpsLat: input.gpsLat ?? null,
    gpsLng: input.gpsLng ?? null,
    gpsAccuracyMeters: input.gpsAccuracyMeters ?? null,
    overrideReason: (input.overrideReason || '').trim(),
    notes: (input.notes || '').trim(),
    eventTime: nowIso(),
  };
  pat.checkpointEvents.push(ev);

  const verifiedSet = new Set(
    pat.checkpointEvents
      .filter((e) => e.executionId === exec.id && ['verified', 'verified_late', 'manual_exception'].includes(e.result))
      .map((e) => e.checkpointId)
  );
  exec.verifiedCheckpoints = verifiedSet.size;
  exec.updatedAt = nowIso();
  persist(store);
  return ev;
}

export function finishPatrolExecution(
  id: string,
  action: 'complete' | 'cancel' | 'mark_missed',
  reason?: string
): PatExecution {
  const { store, pat } = getSlice();
  const exec = pat.executions.find((e) => e.id === id);
  if (!exec) throw new Error('Patrol execution not found');
  const ts = nowIso();
  const tolerance = getToleranceForOrg(pat, exec.organizationId);

  if (action === 'cancel') {
    exec.status = 'cancelled';
    exec.cancellationReason = (reason || '').trim();
  } else if (action === 'mark_missed') {
    exec.status = 'missed';
    exec.incompleteReason = (reason || 'Marked missed by supervisor').trim();
  } else {
    const durationMin = (Date.now() - new Date(exec.actualStartTime).getTime()) / 60000;
    exec.isLateCompletion = durationMin > tolerance.maxPatrolDurationMinutes;
    exec.actualEndTime = ts;
    // Never silently mark missed checkpoints as completed!
    if (exec.verifiedCheckpoints < exec.requiredCheckpoints) {
      exec.status = 'incomplete';
      exec.incompleteReason = (reason || `${exec.requiredCheckpoints - exec.verifiedCheckpoints} checkpoint(s) not verified`).trim();
    } else {
      exec.status = 'completed';
    }
  }
  exec.updatedAt = ts;

  if (exec.scheduleId) {
    const sched = pat.schedules.find((s) => s.id === exec.scheduleId);
    if (sched) {
      sched.status = exec.status;
      sched.updatedAt = ts;
    }
  }
  persist(store);
  return exec;
}

// ============================================================================
// OBSERVATIONS & LINKED INCIDENT CONVERSION
// ============================================================================

export async function listObservations(allowedBuildingIds?: string[] | null): Promise<PatObservation[]> {
  const { pat } = getSlice();
  const meta = await getVamMetadataData();
  const bMap = new Map(meta.buildings.map((b) => [b.id, b.nameFa || b.name]));
  const cMap = new Map(pat.checkpoints.map((c) => [c.id, c.name]));
  const eMap = new Map(pat.executions.map((e) => [e.id, e.referenceCode]));
  return pat.observations
    .filter((o) => !allowedBuildingIds || allowedBuildingIds.includes(o.buildingId))
    .map((o) => ({
      ...o,
      buildingName: bMap.get(o.buildingId) || o.buildingId,
      checkpointName: o.checkpointId ? cMap.get(o.checkpointId) || o.checkpointId : '',
      executionRefCode: o.executionId ? eMap.get(o.executionId) || o.executionId : '',
    }));
}

export function createObservation(input: {
  executionId?: string;
  checkpointId?: string;
  organizationId: string;
  buildingId: string;
  category: PatObservationCategory;
  severity?: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  followUpRequired?: boolean;
  reportedById: string;
  reportedByName: string;
}): PatObservation {
  const { store, pat } = getSlice();
  if (!input.description?.trim()) throw new Error('Observation description is required');
  const ts = nowIso();
  const obs: PatObservation = {
    id: makeId('pat-obs'),
    referenceCode: makeRefCode('OBS'),
    executionId: input.executionId || null,
    checkpointId: input.checkpointId || null,
    organizationId: input.organizationId || 'org-default',
    buildingId: input.buildingId,
    category: input.category || 'other',
    severity: input.severity || 'low',
    description: input.description.trim(),
    followUpRequired: Boolean(input.followUpRequired),
    reportedById: input.reportedById,
    reportedByName: input.reportedByName,
    linkedIncidentId: null,
    linkedIncidentRef: null,
    convertedByName: null,
    convertedAt: null,
    observedAt: ts,
    createdAt: ts,
  };
  pat.observations.unshift(obs);
  persist(store);
  return obs;
}

export async function convertObservationToIncident(
  observationId: string,
  actor: { id: string; fullName: string }
): Promise<{ observation: PatObservation; incidentId: string; incidentRef: string }> {
  const { store, pat } = getSlice();
  const obs = pat.observations.find((o) => o.id === observationId);
  if (!obs) throw new Error('Observation not found');
  if (obs.linkedIncidentId) {
    throw new Error(`This observation is already linked to incident ${obs.linkedIncidentRef || obs.linkedIncidentId}`);
  }
  const categoryId =
    obs.category === 'fire_safety'
      ? 'inc-cat-safety'
      : obs.category === 'suspicious_activity'
        ? 'inc-cat-suspicious'
        : obs.category === 'unauthorized_presence'
          ? 'inc-cat-unauth'
          : obs.category === 'damaged_equipment' || obs.category === 'water_leakage' || obs.category === 'lighting_failure'
            ? 'inc-cat-facility'
            : 'inc-cat-security';

  const inc = await createIncident(
    {
      title: `Patrol Observation ${obs.referenceCode}: ${obs.category.replace(/_/g, ' ')}`,
      categoryId,
      description: `${obs.description}\n\n[Source Patrol Observation: ${obs.referenceCode}]`,
      organizationId: obs.organizationId,
      buildingId: obs.buildingId,
      severity: obs.severity,
      source: 'patrol' as any,
      sourceRefType: 'patrol_observation',
      sourceRefId: obs.id,
      sourceRefCode: obs.referenceCode,
    },
    actor
  );

  obs.linkedIncidentId = inc.id;
  obs.linkedIncidentRef = inc.referenceCode;
  obs.convertedByName = actor.fullName;
  obs.convertedAt = nowIso();
  persist(store);
  return { observation: obs, incidentId: inc.id, incidentRef: inc.referenceCode };
}

// ============================================================================
// DASHBOARD & REPORTS
// ============================================================================

export async function getPatrolDashboardSummary(allowedBuildingIds: string[] | null = null): Promise<PatDashboardSummary> {
  const { pat } = getSlice();
  const meta = await getVamMetadataData();
  const bMap = new Map(meta.buildings.map((b) => [b.id, b.nameFa || b.name]));
  const rMap = new Map(pat.routes.map((r) => [r.id, r.name]));
  const today = todayStr();

  const scheds = pat.schedules.filter((s) => !allowedBuildingIds || allowedBuildingIds.includes(s.buildingId));
  const execs = pat.executions.filter((e) => !allowedBuildingIds || allowedBuildingIds.includes(e.buildingId));
  const obss = pat.observations.filter((o) => !allowedBuildingIds || allowedBuildingIds.includes(o.buildingId));

  const nonCancelledScheds = scheds.filter((s) => s.status !== 'cancelled');
  const completedPatrols = execs.filter((e) => e.status === 'completed').length;
  const scheduledDenominator = Math.max(nonCancelledScheds.length, execs.filter((e) => e.status !== 'cancelled').length);

  const totalRequiredCheckpoints = execs.filter((e) => e.status !== 'cancelled').reduce((s, e) => s + e.requiredCheckpoints, 0);
  const totalVerifiedCheckpoints = execs.filter((e) => e.status !== 'cancelled').reduce((s, e) => s + e.verifiedCheckpoints, 0);

  const byBuildingMap = new Map<string, { buildingId: string; buildingName: string; count: number; completed: number }>();
  const byGuardMap = new Map<string, { guardName: string; count: number; completed: number }>();
  const byRouteMap = new Map<string, { routeId: string; routeName: string; count: number; completed: number }>();

  execs.forEach((e) => {
    const b = byBuildingMap.get(e.buildingId) || { buildingId: e.buildingId, buildingName: bMap.get(e.buildingId) || e.buildingId, count: 0, completed: 0 };
    b.count++;
    if (e.status === 'completed') b.completed++;
    byBuildingMap.set(e.buildingId, b);

    const g = byGuardMap.get(e.guardName) || { guardName: e.guardName, count: 0, completed: 0 };
    g.count++;
    if (e.status === 'completed') g.completed++;
    byGuardMap.set(e.guardName, g);

    const r = byRouteMap.get(e.routeId) || { routeId: e.routeId, routeName: rMap.get(e.routeId) || e.routeId, count: 0, completed: 0 };
    r.count++;
    if (e.status === 'completed') r.completed++;
    byRouteMap.set(e.routeId, r);
  });

  return {
    scheduledToday: scheds.filter((s) => s.scheduledDate === today && s.status !== 'cancelled').length,
    activePatrols: execs.filter((e) => e.status === 'in_progress').length,
    completedPatrols,
    missedPatrols: execs.filter((e) => e.status === 'missed').length + scheds.filter((s) => s.status === 'missed').length,
    incompletePatrols: execs.filter((e) => e.status === 'incomplete').length,
    delayedPatrols: execs.filter((e) => e.isLateStart || e.isLateCompletion).length,
    cancelledPatrols: execs.filter((e) => e.status === 'cancelled').length,
    totalRequiredCheckpoints,
    totalVerifiedCheckpoints,
    checkpointComplianceRate: totalRequiredCheckpoints > 0 ? Math.round((totalVerifiedCheckpoints / totalRequiredCheckpoints) * 100) : 0,
    patrolCompletionRate: scheduledDenominator > 0 ? Math.round((completedPatrols / scheduledDenominator) * 100) : 0,
    observationsCount: obss.length,
    linkedIncidentsCount: obss.filter((o) => Boolean(o.linkedIncidentId)).length,
    byBuilding: Array.from(byBuildingMap.values()),
    byGuard: Array.from(byGuardMap.values()),
    byRoute: Array.from(byRouteMap.values()),
  };
}

export function getPatReportData(reportType: string): any[] {
  const { pat } = getSlice();
  const rMap = new Map(pat.routes.map((r) => [r.id, r.name]));
  if (reportType === 'pat_observations') {
    return pat.observations.map((o) => ({
      ref: o.referenceCode,
      person: o.reportedByName,
      scope: `${o.category} (${o.severity})`,
      status: o.linkedIncidentRef ? `incident:${o.linkedIncidentRef}` : 'observed',
      timestamp: o.observedAt,
    }));
  }
  if (reportType === 'pat_missed') {
    return pat.executions
      .filter((e) => e.status === 'missed' || e.status === 'incomplete')
      .map((e) => ({
        ref: e.referenceCode,
        person: e.guardName,
        scope: rMap.get(e.routeId) || e.routeId,
        status: `${e.status} (${e.verifiedCheckpoints}/${e.requiredCheckpoints})`,
        timestamp: e.actualStartTime,
      }));
  }
  return pat.executions.map((e) => ({
    ref: e.referenceCode,
    person: e.guardName,
    scope: rMap.get(e.routeId) || e.routeId,
    status: `${e.status} (${e.verifiedCheckpoints}/${e.requiredCheckpoints})`,
    timestamp: e.actualStartTime,
  }));
}
