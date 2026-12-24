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
  getEmailConfig,
} from './db';
import { getVamMetadataData, listEvents, listPersons } from './visitorDb';
import { createIncident } from './incidentDb';
import {
  EmgAccountabilityRecord,
  EmgAccountabilityStatus,
  EmgAlert,
  EmgAlertAck,
  EmgAlertAudience,
  EmgAlertChannel,
  EmgAssemblyPoint,
  EmgAssignment,
  EmgAssignmentStatus,
  EmgCategory,
  EmgConfirmationSource,
  EmgCorrectiveAction,
  EmgCorrectiveActionStatus,
  EmgDashboardSummary,
  EmgDrill,
  EmgDrillFindingType,
  EmgDrillObservation,
  EmgDrillStatus,
  EmgEvacuationRoute,
  EmgEvacuationStatus,
  EmgEvent,
  EmgEventStatus,
  EmgPersonSource,
  EmgPlan,
  EmgPlanStatus,
  EmgPlanVersion,
  EmgResponseMode,
  EmgResponseTeam,
  EmgReview,
  EmgRouteAvailability,
  EmgRouteType,
  EmgScenario,
  EmgSeverity,
  EmgTeamMember,
  EmgTeamType,
  EmgTimelineEntry,
} from '../src/types/emergency';

interface EmgStoreSlice {
  plans: EmgPlan[];
  planVersions: EmgPlanVersion[];
  scenarios: EmgScenario[];
  assemblyPoints: EmgAssemblyPoint[];
  routes: EmgEvacuationRoute[];
  teams: EmgResponseTeam[];
  events: EmgEvent[];
  assignments: EmgAssignment[];
  alerts: Omit<EmgAlert, 'acks' | 'stats'>[];
  alertAcks: EmgAlertAck[];
  accountability: EmgAccountabilityRecord[];
  timeline: EmgTimelineEntry[];
  drills: Omit<EmgDrill, 'observations'>[];
  drillObservations: EmgDrillObservation[];
  reviews: EmgReview[];
  correctiveActions: EmgCorrectiveAction[];
}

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

const ACTIVE_EVENT_STATUSES: EmgEventStatus[] = [
  'reported',
  'under_validation',
  'active',
  'response_in_progress',
  'contained',
];

function createEmptySlice(): EmgStoreSlice {
  return {
    plans: [],
    planVersions: [],
    scenarios: [],
    assemblyPoints: [],
    routes: [],
    teams: [],
    events: [],
    assignments: [],
    alerts: [],
    alertAcks: [],
    accountability: [],
    timeline: [],
    drills: [],
    drillObservations: [],
    reviews: [],
    correctiveActions: [],
  };
}

function getSlice(): { store: any; emg: EmgStoreSlice } {
  const store = loadFallbackStore() as any;
  if (!store.emg_store || typeof store.emg_store !== 'object') {
    store.emg_store = createEmptySlice();
    saveFallbackStore(store);
  }
  const emg = store.emg_store as EmgStoreSlice;
  for (const key of Object.keys(createEmptySlice()) as Array<keyof EmgStoreSlice>) {
    if (!Array.isArray(emg[key])) (emg as any)[key] = [];
  }
  return { store, emg };
}

function persist(store: any) {
  saveFallbackStore(store);
}

export async function initEmergencyTables(): Promise<void> {
  getSlice();
  if (!isPostgresConnected()) return;
  const pool = getPgPool();
  if (!pool) return;
  const migPath = path.resolve(process.cwd(), 'backend/migrations/006_emergency_management.sql');
  if (!fs.existsSync(migPath)) return;
  const sql = fs.readFileSync(migPath, 'utf8');
  await pool.query(sql);
}

export function recordEmgAudit(params: {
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
      category: 'emergency_management',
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

export async function getSupportedAlertChannels(): Promise<
  Array<{ channel: EmgAlertChannel; enabled: boolean; reasonFa: string; reasonEn: string }>
> {
  let emailConfigured = false;
  try {
    const emailCfg = await getEmailConfig();
    emailConfigured = Boolean(emailCfg && emailCfg.smtp_host);
  } catch {}

  return [
    {
      channel: 'in_app',
      enabled: true,
      reasonFa: 'فعال از طریق مرکز اعلان‌های داخلی NEXORA',
      reasonEn: 'Enabled via internal NEXORA notification center',
    },
    {
      channel: 'email',
      enabled: emailConfigured,
      reasonFa: emailConfigured
        ? 'پیکربندی SMTP یافت شد؛ وضعیت تحویل واقعی توسط سرور ایمیل تضمین نمی‌شود'
        : 'SMTP پیکربندی نشده است',
      reasonEn: emailConfigured
        ? 'SMTP configured; actual inbox delivery is not guaranteed by NEXORA'
        : 'SMTP is not configured',
    },
    {
      channel: 'sms',
      enabled: false,
      reasonFa: 'درگاه پیامک تاییدشده متصل نیست',
      reasonEn: 'No certified SMS gateway integration configured',
    },
    {
      channel: 'mobile_push',
      enabled: false,
      reasonFa: 'سرویس Push موبایل متصل نیست',
      reasonEn: 'No mobile push integration configured',
    },
  ];
}

export async function getEmgMetadataData() {
  const meta = await getVamMetadataData();
  const users = await getAllUsers().catch(() => []);
  const supportedChannels = await getSupportedAlertChannels();
  return {
    organizations: meta.organizations,
    buildings: meta.buildings,
    departments: meta.departments,
    users: users.map((u: any) => ({
      id: u.id,
      username: u.username,
      fullName: u.fullName || u.username,
      role: u.role || 'user',
      email: u.email || null,
    })),
    supportedChannels,
    safetySystemDisclaimer: {
      fa: 'NEXORA جایگزین سیستم‌های اعلام حریق دارای گواهی، سیستم صوتی پیجینگ (PA)، تلفن اضطراری یا مراکز امداد نیست و صرفاً هماهنگی و ثبت عملیات را پشتیبانی می‌کند.',
      en: 'NEXORA does not replace certified fire alarm systems, PA systems, or emergency dispatch services; it supports operational coordination and record-keeping only.',
    },
  };
}

function appendTimeline(
  emg: EmgStoreSlice,
  params: {
    eventId: string;
    entryType: EmgTimelineEntry['entryType'];
    message: string;
    actorName: string;
    actorUserId?: string;
    source?: EmgTimelineEntry['source'];
    clientEventId?: string | null;
  }
): EmgTimelineEntry {
  if (params.clientEventId) {
    const dup = emg.timeline.find((t) => t.clientEventId === params.clientEventId);
    if (dup) return dup;
  }
  const entry: EmgTimelineEntry = {
    id: makeId('emgtl'),
    eventId: params.eventId,
    entryType: params.entryType,
    message: params.message,
    actorName: params.actorName,
    actorUserId: params.actorUserId || null,
    source: params.source || 'panel',
    clientEventId: params.clientEventId || null,
    createdAt: nowIso(),
  };
  emg.timeline.unshift(entry);
  return entry;
}

// =========================================================================
// 1. Emergency Plans & Version History
// =========================================================================

export async function listPlans(filters: {
  buildingId?: string;
  status?: string;
  category?: string;
  allowedBuildingIds?: string[] | null;
}): Promise<EmgPlan[]> {
  const { emg } = getSlice();
  const meta = await getVamMetadataData();
  const bMap = new Map(meta.buildings.map((b) => [b.id, b.name]));

  return emg.plans
    .filter((p) => {
      if (filters.allowedBuildingIds && !filters.allowedBuildingIds.includes(p.buildingId)) return false;
      if (filters.buildingId && p.buildingId !== filters.buildingId) return false;
      if (filters.status && filters.status !== 'all' && p.status !== filters.status) return false;
      if (filters.category && p.category !== filters.category) return false;
      return true;
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((p) => ({
      ...p,
      buildingName: bMap.get(p.buildingId) || p.buildingId,
      versions: emg.planVersions
        .filter((v) => v.planId === p.id)
        .sort((a, b) => b.versionNumber - a.versionNumber),
    }));
}

export function upsertPlan(
  input: {
    id?: string;
    title: string;
    category: EmgCategory;
    organizationId: string;
    buildingId: string;
    floors?: string[];
    zones?: string[];
    ownerUserId?: string;
    ownerName?: string;
    departmentId?: string;
    approvalAuthority?: string;
    status?: EmgPlanStatus;
    effectiveDate?: string;
    reviewDate?: string;
    instructions: string;
    documents?: string[];
    evacuationMapRef?: string;
    changeSummary?: string;
  },
  actorName: string
): EmgPlan {
  const { store, emg } = getSlice();
  const ts = nowIso();

  if (input.id) {
    const existing = emg.plans.find((p) => p.id === input.id);
    if (!existing) throw new Error('Emergency plan not found');

    const wasApprovedOrActive =
      existing.status === 'approved' || existing.status === 'active';
    const contentChanged =
      existing.instructions !== input.instructions ||
      existing.title !== input.title.trim() ||
      JSON.stringify(existing.documents) !== JSON.stringify(input.documents || existing.documents) ||
      (existing.evacuationMapRef || '') !== (input.evacuationMapRef ?? existing.evacuationMapRef ?? '');

    // Updating an approved/active plan MUST preserve its prior version as superseded and create a new version.
    if (wasApprovedOrActive && contentChanged) {
      const prevVer = emg.planVersions.find(
        (v) => v.planId === existing.id && v.versionNumber === existing.currentVersionNumber
      );
      if (prevVer && (prevVer.status === 'active' || prevVer.status === 'approved')) {
        prevVer.status = 'superseded';
      }
      const nextVerNum = existing.currentVersionNumber + 1;
      const newVerStatus: EmgPlanStatus =
        input.status === 'approved' || input.status === 'active' ? 'under_review' : input.status || 'draft';

      existing.currentVersionNumber = nextVerNum;
      existing.title = input.title.trim();
      existing.category = input.category;
      existing.organizationId = input.organizationId;
      existing.buildingId = input.buildingId;
      existing.floors = Array.isArray(input.floors) ? input.floors : existing.floors;
      existing.zones = Array.isArray(input.zones) ? input.zones : existing.zones;
      existing.ownerUserId = input.ownerUserId ?? existing.ownerUserId;
      existing.ownerName = input.ownerName ?? existing.ownerName;
      existing.departmentId = input.departmentId ?? existing.departmentId;
      existing.approvalAuthority = input.approvalAuthority ?? existing.approvalAuthority;
      existing.status = newVerStatus;
      existing.effectiveDate = input.effectiveDate ?? existing.effectiveDate;
      existing.reviewDate = input.reviewDate ?? existing.reviewDate;
      existing.instructions = input.instructions;
      existing.documents = Array.isArray(input.documents) ? input.documents : existing.documents;
      existing.evacuationMapRef = input.evacuationMapRef ?? existing.evacuationMapRef;
      existing.updatedAt = ts;

      emg.planVersions.push({
        id: makeId('emgpv'),
        planId: existing.id,
        versionNumber: nextVerNum,
        title: existing.title,
        status: newVerStatus,
        instructions: existing.instructions,
        changeSummary: input.changeSummary?.trim() || 'Updated approved plan (created new version)',
        approvedBy: null,
        approvedAt: null,
        effectiveDate: existing.effectiveDate || null,
        reviewDate: existing.reviewDate || null,
        documents: [...existing.documents],
        evacuationMapRef: existing.evacuationMapRef || null,
        createdBy: actorName,
        createdAt: ts,
      });

      persist(store);
      return {
        ...existing,
        versions: emg.planVersions
          .filter((v) => v.planId === existing.id)
          .sort((a, b) => b.versionNumber - a.versionNumber),
      };
    }

    // Lifecycle transition or draft update
    existing.title = input.title.trim();
    existing.category = input.category;
    existing.organizationId = input.organizationId;
    existing.buildingId = input.buildingId;
    existing.floors = Array.isArray(input.floors) ? input.floors : existing.floors;
    existing.zones = Array.isArray(input.zones) ? input.zones : existing.zones;
    existing.ownerUserId = input.ownerUserId ?? existing.ownerUserId;
    existing.ownerName = input.ownerName ?? existing.ownerName;
    existing.departmentId = input.departmentId ?? existing.departmentId;
    existing.approvalAuthority = input.approvalAuthority ?? existing.approvalAuthority;
    existing.status = input.status || existing.status;
    existing.effectiveDate = input.effectiveDate ?? existing.effectiveDate;
    existing.reviewDate = input.reviewDate ?? existing.reviewDate;
    existing.instructions = input.instructions;
    existing.documents = Array.isArray(input.documents) ? input.documents : existing.documents;
    existing.evacuationMapRef = input.evacuationMapRef ?? existing.evacuationMapRef;
    existing.updatedAt = ts;

    const curVer = emg.planVersions.find(
      (v) => v.planId === existing.id && v.versionNumber === existing.currentVersionNumber
    );
    if (curVer) {
      curVer.title = existing.title;
      curVer.status = existing.status;
      curVer.instructions = existing.instructions;
      curVer.documents = [...existing.documents];
      curVer.evacuationMapRef = existing.evacuationMapRef || null;
      curVer.effectiveDate = existing.effectiveDate || null;
      curVer.reviewDate = existing.reviewDate || null;
      if (existing.status === 'approved' || existing.status === 'active') {
        curVer.approvedBy = curVer.approvedBy || actorName;
        curVer.approvedAt = curVer.approvedAt || ts;
      }
    }

    persist(store);
    return {
      ...existing,
      versions: emg.planVersions
        .filter((v) => v.planId === existing.id)
        .sort((a, b) => b.versionNumber - a.versionNumber),
    };
  }

  const plan: EmgPlan = {
    id: makeId('emgp'),
    referenceCode: makeRefCode('EPL'),
    title: input.title.trim(),
    category: input.category,
    organizationId: input.organizationId,
    buildingId: input.buildingId,
    floors: Array.isArray(input.floors) ? input.floors : [],
    zones: Array.isArray(input.zones) ? input.zones : [],
    ownerUserId: input.ownerUserId || null,
    ownerName: input.ownerName || actorName,
    departmentId: input.departmentId || null,
    approvalAuthority: input.approvalAuthority || null,
    currentVersionNumber: 1,
    status: input.status || 'draft',
    effectiveDate: input.effectiveDate || null,
    reviewDate: input.reviewDate || null,
    instructions: input.instructions,
    documents: Array.isArray(input.documents) ? input.documents : [],
    evacuationMapRef: input.evacuationMapRef || null,
    createdBy: actorName,
    createdAt: ts,
    updatedAt: ts,
  };

  emg.plans.push(plan);
  emg.planVersions.push({
    id: makeId('emgpv'),
    planId: plan.id,
    versionNumber: 1,
    title: plan.title,
    status: plan.status,
    instructions: plan.instructions,
    changeSummary: input.changeSummary?.trim() || 'Initial version',
    approvedBy: plan.status === 'approved' || plan.status === 'active' ? actorName : null,
    approvedAt: plan.status === 'approved' || plan.status === 'active' ? ts : null,
    effectiveDate: plan.effectiveDate || null,
    reviewDate: plan.reviewDate || null,
    documents: [...plan.documents],
    evacuationMapRef: plan.evacuationMapRef || null,
    createdBy: actorName,
    createdAt: ts,
  });

  persist(store);
  return {
    ...plan,
    versions: emg.planVersions.filter((v) => v.planId === plan.id),
  };
}

export function transitionPlanStatus(
  planId: string,
  newStatus: EmgPlanStatus,
  actorName: string
): EmgPlan {
  const { store, emg } = getSlice();
  const plan = emg.plans.find((p) => p.id === planId);
  if (!plan) throw new Error('Emergency plan not found');
  const ts = nowIso();
  plan.status = newStatus;
  plan.updatedAt = ts;
  const curVer = emg.planVersions.find(
    (v) => v.planId === plan.id && v.versionNumber === plan.currentVersionNumber
  );
  if (curVer) {
    curVer.status = newStatus;
    if (newStatus === 'approved' || newStatus === 'active') {
      curVer.approvedBy = actorName;
      curVer.approvedAt = ts;
    }
  }
  persist(store);
  return {
    ...plan,
    versions: emg.planVersions
      .filter((v) => v.planId === plan.id)
      .sort((a, b) => b.versionNumber - a.versionNumber),
  };
}

// =========================================================================
// 2. Scenarios & Response Procedures
// =========================================================================

export function listScenarios(): EmgScenario[] {
  const { emg } = getSlice();
  return [...emg.scenarios].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function upsertScenario(
  input: {
    id?: string;
    name: string;
    category: EmgCategory;
    responseMode: EmgResponseMode;
    buildingIds?: string[];
    locationsNote?: string;
    checklist?: string[];
    responsibleRoles?: string[];
    requiredTeamTypes?: EmgTeamType[];
    alertTemplate?: string;
    instructions?: string;
    assemblyPointIds?: string[];
    escalationConditions?: string;
    closureRequirements?: string;
    safetyReviewed?: boolean;
    isActive?: boolean;
  },
  actorName: string
): EmgScenario {
  const { store, emg } = getSlice();
  const ts = nowIso();

  if (input.id) {
    const existing = emg.scenarios.find((s) => s.id === input.id);
    if (!existing) throw new Error('Scenario not found');
    existing.name = input.name.trim();
    existing.category = input.category;
    existing.responseMode = input.responseMode;
    existing.buildingIds = Array.isArray(input.buildingIds) ? input.buildingIds : existing.buildingIds;
    existing.locationsNote = input.locationsNote ?? existing.locationsNote;
    existing.checklist = Array.isArray(input.checklist) ? input.checklist : existing.checklist;
    existing.responsibleRoles = Array.isArray(input.responsibleRoles)
      ? input.responsibleRoles
      : existing.responsibleRoles;
    existing.requiredTeamTypes = Array.isArray(input.requiredTeamTypes)
      ? input.requiredTeamTypes
      : existing.requiredTeamTypes;
    existing.alertTemplate = input.alertTemplate ?? existing.alertTemplate;
    existing.instructions = input.instructions ?? existing.instructions;
    existing.assemblyPointIds = Array.isArray(input.assemblyPointIds)
      ? input.assemblyPointIds
      : existing.assemblyPointIds;
    existing.escalationConditions = input.escalationConditions ?? existing.escalationConditions;
    existing.closureRequirements = input.closureRequirements ?? existing.closureRequirements;
    if (typeof input.safetyReviewed === 'boolean') {
      existing.safetyReviewed = input.safetyReviewed;
      existing.safetyReviewedBy = input.safetyReviewed ? actorName : null;
    }
    if (typeof input.isActive === 'boolean') existing.isActive = input.isActive;
    existing.updatedAt = ts;
    persist(store);
    return existing;
  }

  const scenario: EmgScenario = {
    id: makeId('emgs'),
    referenceCode: makeRefCode('ESC'),
    name: input.name.trim(),
    category: input.category,
    responseMode: input.responseMode,
    buildingIds: Array.isArray(input.buildingIds) ? input.buildingIds : [],
    locationsNote: input.locationsNote || null,
    checklist: Array.isArray(input.checklist) ? input.checklist : [],
    responsibleRoles: Array.isArray(input.responsibleRoles) ? input.responsibleRoles : [],
    requiredTeamTypes: Array.isArray(input.requiredTeamTypes) ? input.requiredTeamTypes : [],
    alertTemplate: input.alertTemplate || '',
    instructions: input.instructions || '',
    assemblyPointIds: Array.isArray(input.assemblyPointIds) ? input.assemblyPointIds : [],
    escalationConditions: input.escalationConditions || '',
    closureRequirements: input.closureRequirements || '',
    safetyReviewed: Boolean(input.safetyReviewed),
    safetyReviewedBy: input.safetyReviewed ? actorName : null,
    isActive: input.isActive !== false,
    createdAt: ts,
    updatedAt: ts,
  };
  emg.scenarios.push(scenario);
  persist(store);
  return scenario;
}

// =========================================================================
// 3. Assembly Points & Evacuation Routes
// =========================================================================

export async function listAssemblyPoints(allowedBuildingIds?: string[] | null): Promise<EmgAssemblyPoint[]> {
  const { emg } = getSlice();
  const meta = await getVamMetadataData();
  const bMap = new Map(meta.buildings.map((b) => [b.id, b.name]));
  return emg.assemblyPoints
    .filter((a) => !allowedBuildingIds || allowedBuildingIds.includes(a.buildingId))
    .map((a) => ({ ...a, buildingName: bMap.get(a.buildingId) || a.buildingId }));
}

export function upsertAssemblyPoint(input: {
  id?: string;
  name: string;
  organizationId: string;
  buildingId: string;
  locationDescription: string;
  capacity?: number | null;
  accessibilityInfo?: string;
  coordinatorUserId?: string;
  coordinatorName?: string;
  status?: EmgAssemblyPoint['status'];
  relatedPlanIds?: string[];
  mapReference?: string;
  coordinates?: string;
}): EmgAssemblyPoint {
  const { store, emg } = getSlice();
  const ts = nowIso();
  if (input.id) {
    const existing = emg.assemblyPoints.find((a) => a.id === input.id);
    if (!existing) throw new Error('Assembly point not found');
    existing.name = input.name.trim();
    existing.organizationId = input.organizationId;
    existing.buildingId = input.buildingId;
    existing.locationDescription = input.locationDescription.trim();
    existing.capacity = input.capacity ?? existing.capacity;
    existing.accessibilityInfo = input.accessibilityInfo ?? existing.accessibilityInfo;
    existing.coordinatorUserId = input.coordinatorUserId ?? existing.coordinatorUserId;
    existing.coordinatorName = input.coordinatorName ?? existing.coordinatorName;
    existing.status = input.status || existing.status;
    existing.relatedPlanIds = Array.isArray(input.relatedPlanIds)
      ? input.relatedPlanIds
      : existing.relatedPlanIds;
    existing.mapReference = input.mapReference ?? existing.mapReference;
    existing.coordinates = input.coordinates ?? existing.coordinates;
    existing.updatedAt = ts;
    persist(store);
    return existing;
  }

  const ap: EmgAssemblyPoint = {
    id: makeId('emgap'),
    referenceCode: makeRefCode('AP'),
    name: input.name.trim(),
    organizationId: input.organizationId,
    buildingId: input.buildingId,
    locationDescription: input.locationDescription.trim(),
    capacity: input.capacity ?? null,
    accessibilityInfo: input.accessibilityInfo || null,
    coordinatorUserId: input.coordinatorUserId || null,
    coordinatorName: input.coordinatorName || null,
    status: input.status || 'active',
    relatedPlanIds: Array.isArray(input.relatedPlanIds) ? input.relatedPlanIds : [],
    mapReference: input.mapReference || null,
    coordinates: input.coordinates || null,
    createdAt: ts,
    updatedAt: ts,
  };
  emg.assemblyPoints.push(ap);
  persist(store);
  return ap;
}

export async function listEvacuationRoutes(allowedBuildingIds?: string[] | null): Promise<EmgEvacuationRoute[]> {
  const { emg } = getSlice();
  const meta = await getVamMetadataData();
  const bMap = new Map(meta.buildings.map((b) => [b.id, b.name]));
  const apMap = new Map(emg.assemblyPoints.map((a) => [a.id, a.name]));
  return emg.routes
    .filter((r) => !allowedBuildingIds || allowedBuildingIds.includes(r.buildingId))
    .map((r) => ({
      ...r,
      buildingName: bMap.get(r.buildingId) || r.buildingId,
      assemblyPointName: r.assemblyPointId ? apMap.get(r.assemblyPointId) || r.assemblyPointId : null,
    }));
}

export function upsertEvacuationRoute(
  input: {
    id?: string;
    name: string;
    buildingId: string;
    floor?: string;
    zone?: string;
    routeType: EmgRouteType;
    emergencyExits?: string;
    restrictedZones?: string;
    assemblyPointId?: string;
    availabilityStatus?: EmgRouteAvailability;
    notes?: string;
  },
  actorName: string
): EmgEvacuationRoute {
  const { store, emg } = getSlice();
  const ts = nowIso();
  if (input.id) {
    const existing = emg.routes.find((r) => r.id === input.id);
    if (!existing) throw new Error('Evacuation route not found');
    existing.name = input.name.trim();
    existing.buildingId = input.buildingId;
    existing.floor = input.floor ?? existing.floor;
    existing.zone = input.zone ?? existing.zone;
    existing.routeType = input.routeType;
    existing.emergencyExits = input.emergencyExits ?? existing.emergencyExits;
    existing.restrictedZones = input.restrictedZones ?? existing.restrictedZones;
    existing.assemblyPointId = input.assemblyPointId ?? existing.assemblyPointId;
    if (input.availabilityStatus && input.availabilityStatus !== existing.availabilityStatus) {
      existing.availabilityStatus = input.availabilityStatus;
      existing.verifiedBy = actorName;
      existing.verifiedAt = ts;
    }
    existing.notes = input.notes ?? existing.notes;
    existing.updatedAt = ts;
    persist(store);
    return existing;
  }

  // Never assume a route is safe until explicitly confirmed by authorized personnel.
  const route: EmgEvacuationRoute = {
    id: makeId('emgrt'),
    referenceCode: makeRefCode('ERT'),
    name: input.name.trim(),
    buildingId: input.buildingId,
    floor: input.floor || null,
    zone: input.zone || null,
    routeType: input.routeType || 'primary',
    emergencyExits: input.emergencyExits || null,
    restrictedZones: input.restrictedZones || null,
    assemblyPointId: input.assemblyPointId || null,
    availabilityStatus: input.availabilityStatus || 'unverified',
    verifiedBy: input.availabilityStatus && input.availabilityStatus !== 'unverified' ? actorName : null,
    verifiedAt: input.availabilityStatus && input.availabilityStatus !== 'unverified' ? ts : null,
    notes: input.notes || null,
    createdAt: ts,
    updatedAt: ts,
  };
  emg.routes.push(route);
  persist(store);
  return route;
}

export function updateRouteAvailability(
  routeId: string,
  status: EmgRouteAvailability,
  notes: string | undefined,
  actorName: string
): EmgEvacuationRoute {
  const { store, emg } = getSlice();
  const route = emg.routes.find((r) => r.id === routeId);
  if (!route) throw new Error('Evacuation route not found');
  route.availabilityStatus = status;
  route.verifiedBy = actorName;
  route.verifiedAt = nowIso();
  if (notes !== undefined) route.notes = notes;
  route.updatedAt = nowIso();
  persist(store);
  return route;
}

// =========================================================================
// 4. Emergency Response Teams (Reuses existing users)
// =========================================================================

export async function listResponseTeams(allowedBuildingIds?: string[] | null): Promise<EmgResponseTeam[]> {
  const { emg } = getSlice();
  const meta = await getVamMetadataData();
  const bMap = new Map(meta.buildings.map((b) => [b.id, b.name]));
  return emg.teams
    .filter((t) => !allowedBuildingIds || !t.buildingId || allowedBuildingIds.includes(t.buildingId))
    .map((t) => ({
      ...t,
      buildingName: t.buildingId ? bMap.get(t.buildingId) || t.buildingId : undefined,
    }));
}

export function upsertResponseTeam(input: {
  id?: string;
  name: string;
  teamType: EmgTeamType;
  leaderUserId?: string;
  leaderName?: string;
  departmentId?: string;
  buildingId?: string;
  contactInfo?: string;
  shiftAssignment?: string;
  responsibilities?: string;
  isActive?: boolean;
  members?: Array<{
    userId: string;
    userName: string;
    roleTitle?: string;
    contactPhone?: string;
    availability?: EmgTeamMember['availability'];
  }>;
}): EmgResponseTeam {
  const { store, emg } = getSlice();
  const ts = nowIso();

  if (input.id) {
    const existing = emg.teams.find((t) => t.id === input.id);
    if (!existing) throw new Error('Response team not found');
    existing.name = input.name.trim();
    existing.teamType = input.teamType;
    existing.leaderUserId = input.leaderUserId ?? existing.leaderUserId;
    existing.leaderName = input.leaderName ?? existing.leaderName;
    existing.departmentId = input.departmentId ?? existing.departmentId;
    existing.buildingId = input.buildingId ?? existing.buildingId;
    existing.contactInfo = input.contactInfo ?? existing.contactInfo;
    existing.shiftAssignment = input.shiftAssignment ?? existing.shiftAssignment;
    existing.responsibilities = input.responsibilities ?? existing.responsibilities;
    if (typeof input.isActive === 'boolean') existing.isActive = input.isActive;
    if (Array.isArray(input.members)) {
      existing.members = input.members.map((m) => ({
        id: makeId('emgtm'),
        teamId: existing.id,
        userId: m.userId,
        userName: m.userName,
        roleTitle: m.roleTitle || null,
        contactPhone: m.contactPhone || null,
        availability: m.availability || 'available',
        addedAt: ts,
      }));
    }
    existing.updatedAt = ts;
    persist(store);
    return existing;
  }

  const teamId = makeId('emgt');
  const team: EmgResponseTeam = {
    id: teamId,
    referenceCode: makeRefCode('ERT'),
    name: input.name.trim(),
    teamType: input.teamType,
    leaderUserId: input.leaderUserId || null,
    leaderName: input.leaderName || null,
    departmentId: input.departmentId || null,
    buildingId: input.buildingId || null,
    contactInfo: input.contactInfo || null,
    shiftAssignment: input.shiftAssignment || null,
    responsibilities: input.responsibilities || null,
    isActive: input.isActive !== false,
    members: Array.isArray(input.members)
      ? input.members.map((m) => ({
          id: makeId('emgtm'),
          teamId,
          userId: m.userId,
          userName: m.userName,
          roleTitle: m.roleTitle || null,
          contactPhone: m.contactPhone || null,
          availability: m.availability || 'available',
          addedAt: ts,
        }))
      : [],
    createdAt: ts,
    updatedAt: ts,
  };
  emg.teams.push(team);
  persist(store);
  return team;
}

// =========================================================================
// 5. Active Emergency Events & Lifecycle
// =========================================================================

export async function listEventsEmg(filters: {
  status?: string;
  buildingId?: string;
  activeOnly?: boolean;
  allowedBuildingIds?: string[] | null;
}): Promise<EmgEvent[]> {
  const { emg } = getSlice();
  const meta = await getVamMetadataData();
  const bMap = new Map(meta.buildings.map((b) => [b.id, b.name]));
  const sMap = new Map(emg.scenarios.map((s) => [s.id, s.name]));

  return emg.events
    .filter((e) => {
      if (filters.allowedBuildingIds && !filters.allowedBuildingIds.includes(e.buildingId)) return false;
      if (filters.buildingId && e.buildingId !== filters.buildingId) return false;
      if (filters.activeOnly && !ACTIVE_EVENT_STATUSES.includes(e.status)) return false;
      if (filters.status && filters.status !== 'all' && e.status !== filters.status) return false;
      return true;
    })
    .sort((a, b) => b.reportedAt.localeCompare(a.reportedAt))
    .map((e) => ({
      ...e,
      buildingName: bMap.get(e.buildingId) || e.buildingId,
      scenarioName: e.scenarioId ? sMap.get(e.scenarioId) || null : null,
    }));
}

export async function getEventDetail(id: string) {
  const { emg } = getSlice();
  const event = emg.events.find((e) => e.id === id);
  if (!event) return null;
  const meta = await getVamMetadataData();
  const bMap = new Map(meta.buildings.map((b) => [b.id, b.name]));
  const apMap = new Map(emg.assemblyPoints.map((a) => [a.id, a.name]));
  const scenario = event.scenarioId ? emg.scenarios.find((s) => s.id === event.scenarioId) || null : null;

  const assignments = emg.assignments.filter((a) => a.eventId === id);
  const alerts = (await listAlerts({ eventId: id }));
  const accountability = emg.accountability
    .filter((a) => a.eventId === id)
    .map((a) => ({
      ...a,
      expectedAssemblyPointName: a.expectedAssemblyPointId
        ? apMap.get(a.expectedAssemblyPointId) || a.expectedAssemblyPointId
        : null,
    }));
  const timeline = emg.timeline
    .filter((t) => t.eventId === id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const review = emg.reviews.find((r) => r.eventId === id) || null;
  const correctiveActions = emg.correctiveActions.filter(
    (c) => c.sourceType === 'event_review' && c.sourceId === id
  );

  return {
    event: {
      ...event,
      buildingName: bMap.get(event.buildingId) || event.buildingId,
      scenarioName: scenario?.name || null,
    },
    scenario,
    assignments,
    alerts,
    accountability,
    timeline,
    review,
    correctiveActions,
  };
}

export function reportEmergencyEvent(
  input: {
    title: string;
    description: string;
    category: EmgCategory;
    responseMode?: EmgResponseMode;
    severity: EmgSeverity;
    organizationId: string;
    buildingId: string;
    affectedFloors?: string[];
    affectedZones?: string[];
    scenarioId?: string;
    planId?: string;
    commanderUserId?: string;
    commanderName?: string;
    declareImmediately?: boolean;
    isOverrideActivation?: boolean;
    overrideReason?: string;
    attachments?: string[];
  },
  actor: { userId: string; fullName: string }
): EmgEvent {
  const { store, emg } = getSlice();
  const ts = nowIso();
  const scenario = input.scenarioId ? emg.scenarios.find((s) => s.id === input.scenarioId) : null;
  const responseMode: EmgResponseMode =
    input.responseMode ||
    scenario?.responseMode ||
    (input.category === 'lockdown'
      ? 'lockdown'
      : input.category === 'shelter_in_place'
        ? 'shelter_in_place'
        : input.category === 'power_outage' || input.category === 'infrastructure_outage'
          ? 'infrastructure'
          : input.category === 'hazmat' || input.category === 'flooding'
            ? 'containment'
            : 'evacuation');

  if (input.isOverrideActivation && !String(input.overrideReason || '').trim()) {
    throw new Error('Override activation requires a mandatory justification reason');
  }

  const initialStatus: EmgEventStatus = input.declareImmediately ? 'active' : 'reported';
  const event: EmgEvent = {
    id: makeId('emge'),
    referenceCode: makeRefCode('EMG'),
    title: input.title.trim(),
    description: input.description.trim(),
    category: input.category,
    responseMode,
    severity: input.severity || 'medium',
    status: initialStatus,
    organizationId: input.organizationId,
    buildingId: input.buildingId,
    affectedFloors: Array.isArray(input.affectedFloors) ? input.affectedFloors : [],
    affectedZones: Array.isArray(input.affectedZones) ? input.affectedZones : [],
    scenarioId: input.scenarioId || null,
    planId: input.planId || null,
    reportedByUserId: actor.userId,
    reportedByName: actor.fullName,
    reportedAt: ts,
    declaredByUserId: input.declareImmediately ? actor.userId : null,
    declaredByName: input.declareImmediately ? actor.fullName : null,
    declaredAt: input.declareImmediately ? ts : null,
    firstResponseAt: null,
    containedAt: null,
    allClearByName: null,
    allClearAt: null,
    closedByName: null,
    closedAt: null,
    commanderUserId: input.commanderUserId || (input.declareImmediately ? actor.userId : null),
    commanderName: input.commanderName || (input.declareImmediately ? actor.fullName : null),
    isOverrideActivation: Boolean(input.isOverrideActivation),
    overrideReason: input.overrideReason?.trim() || null,
    linkedIncidentId: null,
    linkedIncidentCode: null,
    evacuationStatus: responseMode === 'evacuation' ? 'pending' : 'not_required',
    evacuationStartedAt: null,
    evacuationCompletedAt: null,
    attachments: Array.isArray(input.attachments) ? input.attachments : [],
    closureSummary: null,
    createdAt: ts,
    updatedAt: ts,
  };

  emg.events.unshift(event);
  appendTimeline(emg, {
    eventId: event.id,
    entryType: input.isOverrideActivation ? 'override' : 'status_change',
    message: input.isOverrideActivation
      ? `Emergency declared via OVERRIDE by ${actor.fullName}. Reason: ${event.overrideReason}`
      : input.declareImmediately
        ? `Emergency reported and declared ACTIVE by ${actor.fullName}.`
        : `Emergency reported by ${actor.fullName}. Awaiting validation.`,
    actorName: actor.fullName,
    actorUserId: actor.userId,
  });

  persist(store);
  return event;
}

export function transitionEventStatus(
  eventId: string,
  newStatus: EmgEventStatus,
  options: {
    note?: string;
    commanderUserId?: string;
    commanderName?: string;
    evacuationStatus?: EmgEvacuationStatus;
    closureSummary?: string;
    isOverride?: boolean;
    overrideReason?: string;
  },
  actor: { userId: string; fullName: string }
): EmgEvent {
  const { store, emg } = getSlice();
  const event = emg.events.find((e) => e.id === eventId);
  if (!event) throw new Error('Emergency event not found');
  const ts = nowIso();
  const prev = event.status;
  event.status = newStatus;

  if (newStatus === 'active' && !event.declaredAt) {
    event.declaredAt = ts;
    event.declaredByUserId = actor.userId;
    event.declaredByName = actor.fullName;
  }
  if (newStatus === 'response_in_progress' && !event.firstResponseAt) {
    event.firstResponseAt = ts;
  }
  if (newStatus === 'contained' && !event.containedAt) {
    event.containedAt = ts;
  }
  if (newStatus === 'all_clear') {
    event.allClearAt = ts;
    event.allClearByName = actor.fullName;
  }
  if (newStatus === 'closed') {
    event.closedAt = ts;
    event.closedByName = actor.fullName;
    if (options.closureSummary) event.closureSummary = options.closureSummary.trim();
  }

  if (options.commanderUserId !== undefined) event.commanderUserId = options.commanderUserId || null;
  if (options.commanderName !== undefined) event.commanderName = options.commanderName || null;
  if (options.isOverride) {
    if (!String(options.overrideReason || '').trim()) {
      throw new Error('Override requires a justification reason');
    }
    event.isOverrideActivation = true;
    event.overrideReason = options.overrideReason!.trim();
  }

  if (options.evacuationStatus) {
    event.evacuationStatus = options.evacuationStatus;
    if (options.evacuationStatus === 'in_progress' && !event.evacuationStartedAt) {
      event.evacuationStartedAt = ts;
    }
    if (options.evacuationStatus === 'completed' && !event.evacuationCompletedAt) {
      event.evacuationCompletedAt = ts;
    }
  }

  event.updatedAt = ts;

  appendTimeline(emg, {
    eventId: event.id,
    entryType: options.isOverride ? 'override' : 'status_change',
    message: `Status changed: ${prev} → ${newStatus}${options.note ? ` (${options.note})` : ''}${options.overrideReason ? ` [OVERRIDE: ${options.overrideReason}]` : ''}`,
    actorName: actor.fullName,
    actorUserId: actor.userId,
  });

  persist(store);
  return event;
}

export function addEventTimelineNote(
  eventId: string,
  input: {
    entryType?: EmgTimelineEntry['entryType'];
    message: string;
    source?: EmgTimelineEntry['source'];
    clientEventId?: string;
  },
  actor: { userId: string; fullName: string }
): EmgTimelineEntry {
  const { store, emg } = getSlice();
  const event = emg.events.find((e) => e.id === eventId);
  if (!event) throw new Error('Emergency event not found');
  const entry = appendTimeline(emg, {
    eventId,
    entryType: input.entryType || 'note',
    message: input.message.trim(),
    actorName: actor.fullName,
    actorUserId: actor.userId,
    source: input.source || 'panel',
    clientEventId: input.clientEventId || null,
  });
  event.updatedAt = nowIso();
  persist(store);
  return entry;
}

export function assignTeamToEvent(
  eventId: string,
  input: {
    teamId?: string;
    teamName?: string;
    assignedUserId?: string;
    assignedUserName?: string;
    roleInEvent?: string;
    notes?: string;
  },
  actor: { userId: string; fullName: string }
): EmgAssignment {
  const { store, emg } = getSlice();
  const event = emg.events.find((e) => e.id === eventId);
  if (!event) throw new Error('Emergency event not found');
  const team = input.teamId ? emg.teams.find((t) => t.id === input.teamId) : null;
  const ts = nowIso();

  const assignment: EmgAssignment = {
    id: makeId('emgasg'),
    eventId,
    teamId: team?.id || input.teamId || null,
    teamName: team?.name || input.teamName || 'Assigned Responder',
    assignedUserId: input.assignedUserId || null,
    assignedUserName: input.assignedUserName || null,
    roleInEvent: input.roleInEvent || team?.teamType || null,
    status: 'assigned',
    notes: input.notes || null,
    assignedBy: actor.fullName,
    assignedAt: ts,
    updatedAt: ts,
  };
  emg.assignments.unshift(assignment);
  appendTimeline(emg, {
    eventId,
    entryType: 'team',
    message: `Assigned team/responder: ${assignment.teamName}${assignment.assignedUserName ? ` (${assignment.assignedUserName})` : ''}`,
    actorName: actor.fullName,
    actorUserId: actor.userId,
  });
  persist(store);
  return assignment;
}

export function updateAssignmentStatus(
  assignmentId: string,
  status: EmgAssignmentStatus,
  notes: string | undefined,
  actor: { userId: string; fullName: string }
): EmgAssignment {
  const { store, emg } = getSlice();
  const a = emg.assignments.find((x) => x.id === assignmentId);
  if (!a) throw new Error('Assignment not found');
  a.status = status;
  if (notes !== undefined) a.notes = notes;
  a.updatedAt = nowIso();
  appendTimeline(emg, {
    eventId: a.eventId,
    entryType: 'team',
    message: `Team "${a.teamName}" status updated to ${status}${notes ? ` (${notes})` : ''}`,
    actorName: actor.fullName,
    actorUserId: actor.userId,
  });
  persist(store);
  return a;
}

export async function linkOrConvertEventToIncident(
  eventId: string,
  existingIncidentId: string | undefined,
  existingIncidentCode: string | undefined,
  actor: { userId: string; fullName: string; username: string }
) {
  const { store, emg } = getSlice();
  const event = emg.events.find((e) => e.id === eventId);
  if (!event) throw new Error('Emergency event not found');

  // Prevent duplicate incident creation when already linked
  if (event.linkedIncidentId) {
    return { event, alreadyLinked: true };
  }

  if (existingIncidentId) {
    event.linkedIncidentId = existingIncidentId;
    event.linkedIncidentCode = existingIncidentCode || existingIncidentId;
    event.updatedAt = nowIso();
    appendTimeline(emg, {
      eventId,
      entryType: 'incident_link',
      message: `Linked to existing Incident ${event.linkedIncidentCode}`,
      actorName: actor.fullName,
      actorUserId: actor.userId,
      source: 'integration',
    });
    persist(store);
    return { event, alreadyLinked: false };
  }

  const catMap: Record<EmgCategory, string> = {
    fire_smoke: 'inc-cat-safety',
    earthquake: 'inc-cat-safety',
    medical: 'inc-cat-safety',
    hazmat: 'inc-cat-safety',
    flooding: 'inc-cat-facility',
    power_outage: 'inc-cat-facility',
    infrastructure_outage: 'inc-cat-operational',
    security_threat: 'inc-cat-security',
    evacuation: 'inc-cat-safety',
    lockdown: 'inc-cat-security',
    shelter_in_place: 'inc-cat-safety',
  };

  const created = await createIncident(
    {
      title: `[EMG ${event.referenceCode}] ${event.title}`,
      categoryId: catMap[event.category] || 'inc-cat-safety',
      description: `${event.description}\n\nLinked from Emergency Event ${event.referenceCode} (${event.category}, severity: ${event.severity}).`,
      organizationId: event.organizationId,
      buildingId: event.buildingId,
      floorLocation: event.affectedFloors.join(', ') || undefined,
      severity: event.severity,
      priority:
        event.severity === 'critical'
          ? 'urgent'
          : event.severity === 'high'
            ? 'high'
            : event.severity === 'low'
              ? 'low'
              : 'normal',
      source: 'manual' as any,
      sourceRefType: 'emergency_event',
      sourceRefId: event.id,
      sourceRefCode: event.referenceCode,
    },
    { userId: actor.userId, username: actor.username, fullName: actor.fullName } as any
  );

  event.linkedIncidentId = (created as any)?.id || null;
  event.linkedIncidentCode = (created as any)?.referenceCode || null;
  event.updatedAt = nowIso();
  appendTimeline(emg, {
    eventId,
    entryType: 'incident_link',
    message: `Converted to formal Incident ${event.linkedIncidentCode || event.linkedIncidentId}`,
    actorName: actor.fullName,
    actorUserId: actor.userId,
    source: 'integration',
  });
  persist(store);
  return { event, incident: created, alreadyLinked: false };
}

// =========================================================================
// 6. Alerts & Acknowledgments (Honest delivery status!)
// =========================================================================

export async function listAlerts(filters: {
  eventId?: string;
  drillId?: string;
  isDrill?: boolean;
}): Promise<EmgAlert[]> {
  const { emg } = getSlice();
  const meta = await getVamMetadataData();
  const bMap = new Map(meta.buildings.map((b) => [b.id, b.name]));
  const eMap = new Map(emg.events.map((e) => [e.id, e.referenceCode]));
  const dMap = new Map(emg.drills.map((d) => [d.id, d.referenceCode]));

  return emg.alerts
    .filter((a) => {
      if (filters.eventId && a.eventId !== filters.eventId) return false;
      if (filters.drillId && a.drillId !== filters.drillId) return false;
      if (typeof filters.isDrill === 'boolean' && a.isDrill !== filters.isDrill) return false;
      return true;
    })
    .sort((a, b) => b.sentAt.localeCompare(a.sentAt))
    .map((a) => {
      const acks = emg.alertAcks.filter((k) => k.alertId === a.id);
      const stats = {
        total: acks.length,
        sent: acks.filter((k) => k.deliveryStatus === 'sent').length,
        deliveredConfirmed: acks.filter((k) => k.deliveryStatus === 'delivered').length,
        deliveryUnknown: acks.filter((k) => k.deliveryStatus === 'unknown').length,
        failed: acks.filter((k) => k.deliveryStatus === 'failed').length,
        acknowledged: acks.filter((k) => k.ackStatus === 'acknowledged').length,
        notAcknowledged: acks.filter((k) => k.ackStatus === 'not_acknowledged').length,
        escalated: acks.filter((k) => k.ackStatus === 'escalated').length,
      };
      return {
        ...a,
        buildingName: a.buildingId ? bMap.get(a.buildingId) || a.buildingId : undefined,
        eventCode: a.eventId ? eMap.get(a.eventId) || a.eventId : null,
        drillCode: a.drillId ? dMap.get(a.drillId) || a.drillId : null,
        acks,
        stats,
      };
    });
}

export async function createEmergencyAlert(
  input: {
    eventId?: string;
    drillId?: string;
    isDrill?: boolean;
    title: string;
    severity: EmgSeverity;
    organizationId?: string;
    buildingId?: string;
    zone?: string;
    targetAudience: EmgAlertAudience;
    targetRecipientIds?: string[];
    message: string;
    instructions?: string;
    channels?: EmgAlertChannel[];
    escalationMinutes?: number;
  },
  actor: { userId: string; fullName: string }
): Promise<{ alert: EmgAlert; recipientUserIds: string[] }> {
  const { store, emg } = getSlice();
  const supported = await getSupportedAlertChannels();
  const enabledSet = new Set(supported.filter((c) => c.enabled).map((c) => c.channel));
  const requestedChannels: EmgAlertChannel[] =
    Array.isArray(input.channels) && input.channels.length > 0 ? input.channels : ['in_app'];
  const activeChannels = requestedChannels.filter((c) => enabledSet.has(c));
  const unsupportedRequested = requestedChannels.filter((c) => !enabledSet.has(c));

  const users = await getAllUsers().catch(() => []);
  let recipientUsers: Array<{ id: string; fullName: string }> = [];

  if (Array.isArray(input.targetRecipientIds) && input.targetRecipientIds.length > 0) {
    recipientUsers = users
      .filter((u: any) => input.targetRecipientIds!.includes(u.id))
      .map((u: any) => ({ id: u.id, fullName: u.fullName || u.username }));
  } else if (input.targetAudience === 'response_teams') {
    const memberIds = new Set<string>();
    emg.teams
      .filter((t) => t.isActive && (!input.buildingId || !t.buildingId || t.buildingId === input.buildingId))
      .forEach((t) => t.members.forEach((m) => memberIds.add(m.userId)));
    recipientUsers = users
      .filter((u: any) => memberIds.has(u.id))
      .map((u: any) => ({ id: u.id, fullName: u.fullName || u.username }));
  } else if (input.targetAudience === 'managers') {
    recipientUsers = users
      .filter((u: any) => /admin|manager|supervisor|commander/i.test(String(u.role || '')))
      .map((u: any) => ({ id: u.id, fullName: u.fullName || u.username }));
  } else if (input.targetAudience === 'security') {
    recipientUsers = users
      .filter((u: any) => /security|guard|admin|officer/i.test(String(u.role || '')))
      .map((u: any) => ({ id: u.id, fullName: u.fullName || u.username }));
  } else {
    recipientUsers = users.map((u: any) => ({ id: u.id, fullName: u.fullName || u.username }));
  }

  if (recipientUsers.length === 0) {
    recipientUsers = [{ id: actor.userId, fullName: actor.fullName }];
  }

  const ts = nowIso();
  const isDrill = Boolean(input.isDrill || input.drillId);
  const titlePrefix = isDrill ? '[DRILL / مانور] ' : '';
  const ackDeadlineAt =
    input.escalationMinutes && input.escalationMinutes > 0
      ? new Date(Date.now() + input.escalationMinutes * 60_000).toISOString()
      : null;

  const alertRecord: Omit<EmgAlert, 'acks' | 'stats'> = {
    id: makeId('emga'),
    referenceCode: makeRefCode(isDrill ? 'DRL-ALT' : 'EMG-ALT'),
    eventId: isDrill ? null : input.eventId || null,
    drillId: isDrill ? input.drillId || null : null,
    isDrill,
    title: input.title.startsWith('[DRILL') ? input.title.trim() : `${titlePrefix}${input.title.trim()}`,
    severity: input.severity || 'high',
    organizationId: input.organizationId || null,
    buildingId: input.buildingId || null,
    zone: input.zone || null,
    targetAudience: input.targetAudience,
    targetRecipientIds: recipientUsers.map((u) => u.id),
    message: input.message.trim(),
    instructions: input.instructions?.trim() || null,
    channels: requestedChannels,
    channelAvailabilityNote:
      unsupportedRequested.length > 0
        ? `Unsupported channels skipped (${unsupportedRequested.join(', ')}). Active: ${activeChannels.join(', ') || 'none'}. Actual receipt is unknown until acknowledged.`
        : `Dispatched via ${activeChannels.join(', ') || 'none'}. Delivery status remains unknown until confirmed by channel or user acknowledgment.`,
    ackDeadlineAt,
    escalationMinutes: input.escalationMinutes || null,
    sentBy: actor.fullName,
    sentAt: ts,
  };

  emg.alerts.unshift(alertRecord);

  // Delivery status is HONEST: NEVER mark delivered just because created in NEXORA!
  for (const r of recipientUsers) {
    emg.alertAcks.push({
      id: makeId('emgack'),
      alertId: alertRecord.id,
      userId: r.id,
      userName: r.fullName,
      channel: activeChannels[0] || requestedChannels[0] || 'in_app',
      deliveryStatus: activeChannels.length > 0 ? 'unknown' : 'failed',
      ackStatus: 'not_acknowledged',
      acknowledgedAt: null,
      note: null,
    });
  }

  if (alertRecord.eventId) {
    appendTimeline(emg, {
      eventId: alertRecord.eventId,
      entryType: 'alert',
      message: `Alert "${alertRecord.title}" created for ${recipientUsers.length} recipient(s) via ${requestedChannels.join(', ')}.`,
      actorName: actor.fullName,
      actorUserId: actor.userId,
    });
  }

  persist(store);
  const full = (await listAlerts({ eventId: alertRecord.eventId || undefined, drillId: alertRecord.drillId || undefined }))
    .find((x) => x.id === alertRecord.id)!;
  return { alert: full, recipientUserIds: recipientUsers.map((u) => u.id) };
}

export function acknowledgeEmergencyAlert(
  alertId: string,
  user: { userId: string; fullName: string },
  note?: string,
  clientEventId?: string
): EmgAlertAck {
  const { store, emg } = getSlice();
  let ack = emg.alertAcks.find((a) => a.alertId === alertId && a.userId === user.userId);
  if (clientEventId && ack && ack.clientEventId === clientEventId) return ack;
  if (!ack) {
    ack = {
      id: makeId('emgack'),
      alertId,
      userId: user.userId,
      userName: user.fullName,
      channel: 'in_app',
      deliveryStatus: 'delivered',
      ackStatus: 'acknowledged',
      acknowledgedAt: nowIso(),
      note: note || null,
      clientEventId: clientEventId || null,
    };
    emg.alertAcks.push(ack);
  } else {
    ack.deliveryStatus = 'delivered';
    ack.ackStatus = 'acknowledged';
    ack.acknowledgedAt = nowIso();
    if (note) ack.note = note;
    if (clientEventId) ack.clientEventId = clientEventId;
  }
  persist(store);
  return ack;
}

// =========================================================================
// 7. Evacuation & People Accountability (Reuses VAM & users, NO auto-safe!)
// =========================================================================

export async function importAccountabilityEstimatesFromVam(
  eventId: string,
  actor: { userId: string; fullName: string }
): Promise<{ added: number; total: number; warning: string }> {
  const { store, emg } = getSlice();
  const event = emg.events.find((e) => e.id === eventId);
  if (!event) throw new Error('Emergency event not found');

  const events = listEvents({ buildingId: event.buildingId, limit: 200 });
  const persons = listPersons({ includeArchived: false, canViewSensitive: false });
  const pMap = new Map(persons.map((p) => [p.id, p]));

  // Group latest event per visitor/person (strictly labeled as SYSTEM ESTIMATE, NOT proof of physical presence!)
  const latestByPerson = new Map<string, any>();
  for (const ev of events) {
    const pid = ev.personId || ev.personName;
    if (!pid) continue;
    const prev = latestByPerson.get(pid);
    if (!prev || String(ev.createdAt || '') > String(prev.createdAt || '')) {
      latestByPerson.set(pid, ev);
    }
  }

  let added = 0;
  for (const [pid, ev] of latestByPerson.entries()) {
    const exists = emg.accountability.some(
      (a) => a.eventId === eventId && a.personId === pid && a.personSource === 'visitor'
    );
    if (exists) continue;
    const person = pMap.get(pid);
    // Do NOT exclude missing exit records or mark anyone safe from historical access logs.
    emg.accountability.push({
      id: makeId('emgacc'),
      eventId,
      personSource: person?.category === 'contractor' ? 'contractor' : 'visitor',
      personId: pid,
      personName: person?.fullName || ev.personName || pid,
      personRoleOrCompany: person?.company || person?.category || null,
      lastRecordedBuildingId: ev.buildingId || event.buildingId,
      lastRecordedLocation: ev.entranceName || ev.eventType || null,
      lastRecordedAt: ev.createdAt || null,
      expectedAssemblyPointId:
        emg.assemblyPoints.find((ap) => ap.buildingId === event.buildingId && ap.status === 'active')?.id || null,
      status: 'expected',
      isSystemEstimate: true,
      confirmationSource: 'access_estimate',
      confirmedBy: null,
      confirmedAt: null,
      notes: 'Derived from last recorded access log (NOT proof of physical presence; requires manual verification).',
      updatedAt: nowIso(),
    });
    added++;
  }

  if (added > 0) {
    appendTimeline(emg, {
      eventId,
      entryType: 'accountability',
      message: `Imported ${added} system-estimated person record(s) from Visitor & Access logs. Physical verification still required.`,
      actorName: actor.fullName,
      actorUserId: actor.userId,
      source: 'integration',
    });
  }
  persist(store);
  return {
    added,
    total: emg.accountability.filter((a) => a.eventId === eventId).length,
    warning:
      'Last recorded entry does not prove physical presence, and missing exit does not prove someone remains inside. Verify physically.',
  };
}

export function upsertAccountabilityRecord(
  eventId: string,
  input: {
    personSource: EmgPersonSource;
    personId: string;
    personName: string;
    personRoleOrCompany?: string;
    expectedAssemblyPointId?: string;
    status: EmgAccountabilityStatus;
    confirmationSource?: EmgConfirmationSource;
    notes?: string;
    clientEventId?: string;
  },
  actor: { userId: string; fullName: string }
): EmgAccountabilityRecord {
  const { store, emg } = getSlice();
  const event = emg.events.find((e) => e.id === eventId);
  if (!event) throw new Error('Emergency event not found');

  if (input.clientEventId) {
    const dup = emg.accountability.find((a) => a.clientEventId === input.clientEventId);
    if (dup) return dup;
  }

  const ts = nowIso();
  const confSource: EmgConfirmationSource = input.confirmationSource || 'warden_manual';
  const isConfirmedPhysical = confSource !== 'access_estimate';

  let rec = emg.accountability.find(
    (a) =>
      a.eventId === eventId &&
      a.personSource === input.personSource &&
      a.personId === input.personId
  );

  if (rec) {
    rec.personName = input.personName.trim() || rec.personName;
    if (input.personRoleOrCompany !== undefined) rec.personRoleOrCompany = input.personRoleOrCompany || null;
    if (input.expectedAssemblyPointId !== undefined) rec.expectedAssemblyPointId = input.expectedAssemblyPointId || null;
    rec.status = input.status;
    rec.isSystemEstimate = !isConfirmedPhysical;
    rec.confirmationSource = confSource;
    if (isConfirmedPhysical) {
      rec.confirmedBy = actor.fullName;
      rec.confirmedAt = ts;
    }
    if (input.notes !== undefined) rec.notes = input.notes;
    if (input.clientEventId) rec.clientEventId = input.clientEventId;
    rec.updatedAt = ts;
  } else {
    rec = {
      id: makeId('emgacc'),
      eventId,
      personSource: input.personSource,
      personId: input.personId.trim() || makeId('manual'),
      personName: input.personName.trim(),
      personRoleOrCompany: input.personRoleOrCompany || null,
      lastRecordedBuildingId: event.buildingId,
      lastRecordedLocation: null,
      lastRecordedAt: null,
      expectedAssemblyPointId: input.expectedAssemblyPointId || null,
      status: input.status,
      isSystemEstimate: !isConfirmedPhysical,
      confirmationSource: confSource,
      confirmedBy: isConfirmedPhysical ? actor.fullName : null,
      confirmedAt: isConfirmedPhysical ? ts : null,
      notes: input.notes || null,
      clientEventId: input.clientEventId || null,
      updatedAt: ts,
    };
    emg.accountability.push(rec);
  }

  appendTimeline(emg, {
    eventId,
    entryType: 'accountability',
    message: `Accountability updated for "${rec.personName}" → ${rec.status} (${confSource})`,
    actorName: actor.fullName,
    actorUserId: actor.userId,
    source: confSource === 'offline_sync' ? 'offline_sync' : 'panel',
    clientEventId: input.clientEventId ? `acc-tl-${input.clientEventId}` : null,
  });

  persist(store);
  return rec;
}

// =========================================================================
// 8. Emergency Drills & Exercises (STRICTLY separated from live events)
// =========================================================================

export async function listDrills(allowedBuildingIds?: string[] | null): Promise<EmgDrill[]> {
  const { emg } = getSlice();
  const meta = await getVamMetadataData();
  const bMap = new Map(meta.buildings.map((b) => [b.id, b.name]));
  const sMap = new Map(emg.scenarios.map((s) => [s.id, s.name]));
  return emg.drills
    .filter((d) => !allowedBuildingIds || allowedBuildingIds.includes(d.buildingId))
    .sort((a, b) => b.plannedStartAt.localeCompare(a.plannedStartAt))
    .map((d) => ({
      ...d,
      buildingName: bMap.get(d.buildingId) || d.buildingId,
      scenarioName: d.scenarioId ? sMap.get(d.scenarioId) || null : null,
      observations: emg.drillObservations.filter((o) => o.drillId === d.id),
    }));
}

export function upsertDrill(
  input: {
    id?: string;
    title: string;
    scenarioId?: string;
    category: EmgCategory;
    organizationId: string;
    buildingId: string;
    zones?: string[];
    plannedStartAt: string;
    plannedEndAt?: string;
    actualStartAt?: string;
    actualEndAt?: string;
    expectedParticipantsCount?: number;
    actualParticipantsCount?: number;
    coordinatorUserId?: string;
    coordinatorName?: string;
    teamIds?: string[];
    objectives?: string;
    evaluationCriteria?: string;
    status?: EmgDrillStatus;
    evacuationDurationMinutes?: number | null;
    assemblyPointPerformance?: string;
    communicationEffectiveness?: string;
    teamPerformance?: string;
    delaysNotes?: string;
    deviationsNotes?: string;
    summary?: string;
  },
  actorName: string
): EmgDrill {
  const { store, emg } = getSlice();
  const ts = nowIso();
  if (input.id) {
    const d = emg.drills.find((x) => x.id === input.id);
    if (!d) throw new Error('Drill not found');
    Object.assign(d, {
      title: input.title.trim(),
      scenarioId: input.scenarioId ?? d.scenarioId,
      category: input.category,
      organizationId: input.organizationId,
      buildingId: input.buildingId,
      zones: Array.isArray(input.zones) ? input.zones : d.zones,
      plannedStartAt: input.plannedStartAt || d.plannedStartAt,
      plannedEndAt: input.plannedEndAt ?? d.plannedEndAt,
      actualStartAt: input.actualStartAt ?? d.actualStartAt,
      actualEndAt: input.actualEndAt ?? d.actualEndAt,
      expectedParticipantsCount: input.expectedParticipantsCount ?? d.expectedParticipantsCount,
      actualParticipantsCount: input.actualParticipantsCount ?? d.actualParticipantsCount,
      coordinatorUserId: input.coordinatorUserId ?? d.coordinatorUserId,
      coordinatorName: input.coordinatorName ?? d.coordinatorName,
      teamIds: Array.isArray(input.teamIds) ? input.teamIds : d.teamIds,
      objectives: input.objectives ?? d.objectives,
      evaluationCriteria: input.evaluationCriteria ?? d.evaluationCriteria,
      status: input.status || d.status,
      evacuationDurationMinutes:
        input.evacuationDurationMinutes !== undefined ? input.evacuationDurationMinutes : d.evacuationDurationMinutes,
      assemblyPointPerformance: input.assemblyPointPerformance ?? d.assemblyPointPerformance,
      communicationEffectiveness: input.communicationEffectiveness ?? d.communicationEffectiveness,
      teamPerformance: input.teamPerformance ?? d.teamPerformance,
      delaysNotes: input.delaysNotes ?? d.delaysNotes,
      deviationsNotes: input.deviationsNotes ?? d.deviationsNotes,
      summary: input.summary ?? d.summary,
      updatedAt: ts,
    });
    persist(store);
    return { ...d, observations: emg.drillObservations.filter((o) => o.drillId === d.id) };
  }

  const drill: Omit<EmgDrill, 'observations'> = {
    id: makeId('emgd'),
    referenceCode: makeRefCode('DRL'),
    title: input.title.trim(),
    scenarioId: input.scenarioId || null,
    category: input.category,
    organizationId: input.organizationId,
    buildingId: input.buildingId,
    zones: Array.isArray(input.zones) ? input.zones : [],
    plannedStartAt: input.plannedStartAt,
    plannedEndAt: input.plannedEndAt || null,
    actualStartAt: input.actualStartAt || null,
    actualEndAt: input.actualEndAt || null,
    expectedParticipantsCount: Number(input.expectedParticipantsCount || 0),
    actualParticipantsCount: Number(input.actualParticipantsCount || 0),
    coordinatorUserId: input.coordinatorUserId || null,
    coordinatorName: input.coordinatorName || actorName,
    teamIds: Array.isArray(input.teamIds) ? input.teamIds : [],
    objectives: input.objectives || null,
    evaluationCriteria: input.evaluationCriteria || null,
    status: input.status || 'scheduled',
    evacuationDurationMinutes: input.evacuationDurationMinutes ?? null,
    assemblyPointPerformance: input.assemblyPointPerformance || null,
    communicationEffectiveness: input.communicationEffectiveness || null,
    teamPerformance: input.teamPerformance || null,
    delaysNotes: input.delaysNotes || null,
    deviationsNotes: input.deviationsNotes || null,
    summary: input.summary || null,
    createdBy: actorName,
    createdAt: ts,
    updatedAt: ts,
  };
  emg.drills.unshift(drill);
  persist(store);
  return { ...drill, observations: [] };
}

export function addDrillObservation(
  drillId: string,
  input: {
    findingType: EmgDrillFindingType;
    severity: EmgSeverity;
    description: string;
    createCorrectiveAction?: boolean;
    responsibleName?: string;
    dueDate?: string;
  },
  actorName: string
): { observation: EmgDrillObservation; correctiveAction?: EmgCorrectiveAction } {
  const { store, emg } = getSlice();
  const drill = emg.drills.find((d) => d.id === drillId);
  if (!drill) throw new Error('Drill not found');
  const obs: EmgDrillObservation = {
    id: makeId('emgdo'),
    drillId,
    findingType: input.findingType,
    severity: input.severity,
    description: input.description.trim(),
    recordedBy: actorName,
    correctiveActionId: null,
    createdAt: nowIso(),
  };

  let ca: EmgCorrectiveAction | undefined;
  if (input.createCorrectiveAction) {
    ca = {
      id: makeId('emgca'),
      referenceCode: makeRefCode('ECA'),
      sourceType: 'drill',
      sourceId: drillId,
      sourceCode: drill.referenceCode,
      title: `Drill Finding: ${input.findingType}`,
      description: obs.description,
      priority: input.severity,
      responsibleUserId: null,
      responsibleName: input.responsibleName || actorName,
      dueDate: input.dueDate || null,
      status: 'open',
      evidenceNote: null,
      verificationNote: null,
      verifiedBy: null,
      closureApprovedBy: null,
      closedAt: null,
      linkedIncidentId: null,
      createdBy: actorName,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    emg.correctiveActions.unshift(ca);
    obs.correctiveActionId = ca.id;
  }

  emg.drillObservations.push(obs);
  persist(store);
  return { observation: obs, correctiveAction: ca };
}

// =========================================================================
// 9. Post-Emergency Reviews & Corrective Actions
// =========================================================================

export function listReviews(): EmgReview[] {
  const { emg } = getSlice();
  const eMap = new Map(emg.events.map((e) => [e.id, e]));
  return emg.reviews
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((r) => ({
      ...r,
      eventCode: eMap.get(r.eventId)?.referenceCode,
      eventTitle: eMap.get(r.eventId)?.title,
    }));
}

export function upsertReview(
  input: {
    eventId: string;
    summary: string;
    teamPerformance?: string;
    alertEffectiveness?: string;
    accountabilityResults?: string;
    evacuationOrShelterPerformance?: string;
    injuriesOrDamageNotes?: string;
    operationalFailures?: string;
    lessonsLearned?: string;
    status?: EmgReview['status'];
  },
  actorName: string
): EmgReview {
  const { store, emg } = getSlice();
  const event = emg.events.find((e) => e.id === input.eventId);
  if (!event) throw new Error('Emergency event not found');
  const ts = nowIso();
  let rev = emg.reviews.find((r) => r.eventId === input.eventId);
  if (rev) {
    rev.summary = input.summary.trim();
    rev.teamPerformance = input.teamPerformance ?? rev.teamPerformance;
    rev.alertEffectiveness = input.alertEffectiveness ?? rev.alertEffectiveness;
    rev.accountabilityResults = input.accountabilityResults ?? rev.accountabilityResults;
    rev.evacuationOrShelterPerformance =
      input.evacuationOrShelterPerformance ?? rev.evacuationOrShelterPerformance;
    rev.injuriesOrDamageNotes = input.injuriesOrDamageNotes ?? rev.injuriesOrDamageNotes;
    rev.operationalFailures = input.operationalFailures ?? rev.operationalFailures;
    rev.lessonsLearned = input.lessonsLearned ?? rev.lessonsLearned;
    rev.status = input.status || rev.status;
    if (rev.status === 'approved' && !rev.approvedAt) {
      rev.approvedBy = actorName;
      rev.approvedAt = ts;
    }
    rev.updatedAt = ts;
  } else {
    rev = {
      id: makeId('emgrv'),
      eventId: input.eventId,
      summary: input.summary.trim(),
      teamPerformance: input.teamPerformance || null,
      alertEffectiveness: input.alertEffectiveness || null,
      accountabilityResults: input.accountabilityResults || null,
      evacuationOrShelterPerformance: input.evacuationOrShelterPerformance || null,
      injuriesOrDamageNotes: input.injuriesOrDamageNotes || null,
      operationalFailures: input.operationalFailures || null,
      lessonsLearned: input.lessonsLearned || null,
      status: input.status || 'draft',
      reviewedBy: actorName,
      approvedBy: input.status === 'approved' ? actorName : null,
      approvedAt: input.status === 'approved' ? ts : null,
      createdAt: ts,
      updatedAt: ts,
    };
    emg.reviews.unshift(rev);
  }
  persist(store);
  return { ...rev, eventCode: event.referenceCode, eventTitle: event.title };
}

export function listCorrectiveActions(): EmgCorrectiveAction[] {
  const { emg } = getSlice();
  return [...emg.correctiveActions].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function upsertCorrectiveAction(
  input: {
    id?: string;
    sourceType: 'event_review' | 'drill';
    sourceId: string;
    sourceCode?: string;
    title: string;
    description: string;
    priority: EmgSeverity;
    responsibleUserId?: string;
    responsibleName: string;
    dueDate?: string;
    status?: EmgCorrectiveActionStatus;
    evidenceNote?: string;
    verificationNote?: string;
    linkedIncidentId?: string;
  },
  actorName: string
): EmgCorrectiveAction {
  const { store, emg } = getSlice();
  const ts = nowIso();
  if (input.id) {
    const ca = emg.correctiveActions.find((c) => c.id === input.id);
    if (!ca) throw new Error('Corrective action not found');
    ca.title = input.title.trim();
    ca.description = input.description.trim();
    ca.priority = input.priority;
    ca.responsibleUserId = input.responsibleUserId ?? ca.responsibleUserId;
    ca.responsibleName = input.responsibleName.trim();
    ca.dueDate = input.dueDate ?? ca.dueDate;
    if (input.status) ca.status = input.status;
    if (input.evidenceNote !== undefined) ca.evidenceNote = input.evidenceNote;
    if (input.verificationNote !== undefined) {
      ca.verificationNote = input.verificationNote;
      ca.verifiedBy = actorName;
    }
    if (input.status === 'closed' && !ca.closedAt) {
      ca.closureApprovedBy = actorName;
      ca.closedAt = ts;
    }
    if (input.linkedIncidentId !== undefined) ca.linkedIncidentId = input.linkedIncidentId || null;
    ca.updatedAt = ts;
    persist(store);
    return ca;
  }

  const ca: EmgCorrectiveAction = {
    id: makeId('emgca'),
    referenceCode: makeRefCode('ECA'),
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    sourceCode: input.sourceCode || null,
    title: input.title.trim(),
    description: input.description.trim(),
    priority: input.priority || 'medium',
    responsibleUserId: input.responsibleUserId || null,
    responsibleName: input.responsibleName.trim() || actorName,
    dueDate: input.dueDate || null,
    status: input.status || 'open',
    evidenceNote: input.evidenceNote || null,
    verificationNote: null,
    verifiedBy: null,
    closureApprovedBy: null,
    closedAt: null,
    linkedIncidentId: input.linkedIncidentId || null,
    createdBy: actorName,
    createdAt: ts,
    updatedAt: ts,
  };
  emg.correctiveActions.unshift(ca);
  persist(store);
  return ca;
}

// =========================================================================
// 10. Dashboard & Reports (Clearly defined metrics; missing data ≠ success!)
// =========================================================================

export async function getEmergencyDashboardSummary(
  allowedBuildingIds: string[] | null = null
): Promise<EmgDashboardSummary> {
  const { emg } = getSlice();
  const meta = await getVamMetadataData();
  const bMap = new Map(meta.buildings.map((b) => [b.id, b.name]));
  const supportedChannels = await getSupportedAlertChannels();
  const today = new Date().toISOString().slice(0, 10);

  const scopedEvents = emg.events.filter(
    (e) => !allowedBuildingIds || allowedBuildingIds.includes(e.buildingId)
  );
  const scopedEventIds = new Set(scopedEvents.map((e) => e.id));
  const activeEvents = scopedEvents.filter((e) => ACTIVE_EVENT_STATUSES.includes(e.status));
  const activeIds = new Set(activeEvents.map((e) => e.id));

  const byBuildingMap = new Map<string, { buildingId: string; buildingName: string; count: number; activeCount: number }>();
  const bySeverity: Record<EmgSeverity, number> = { low: 0, medium: 0, high: 0, critical: 0 };
  const byCategory: Record<string, number> = {};

  for (const e of scopedEvents) {
    bySeverity[e.severity] = (bySeverity[e.severity] || 0) + 1;
    byCategory[e.category] = (byCategory[e.category] || 0) + 1;
    const entry = byBuildingMap.get(e.buildingId) || {
      buildingId: e.buildingId,
      buildingName: bMap.get(e.buildingId) || e.buildingId,
      count: 0,
      activeCount: 0,
    };
    entry.count++;
    if (ACTIVE_EVENT_STATUSES.includes(e.status)) entry.activeCount++;
    byBuildingMap.set(e.buildingId, entry);
  }

  const activeAcc = emg.accountability.filter((a) => activeIds.has(a.eventId));
  const expected = activeAcc.filter((a) => a.status !== 'exempted').length;
  const confirmedSafe = activeAcc.filter((a) => a.status === 'confirmed_safe' && !a.isSystemEstimate).length;
  const atAssemblyPoint = activeAcc.filter((a) => a.status === 'at_assembly_point' && !a.isSystemEstimate).length;
  const notYetAccountedFor = activeAcc.filter(
    (a) => a.status === 'not_yet_accounted_for' || a.status === 'expected' || a.status === 'evacuating'
  ).length;
  const locationUnknown = activeAcc.filter((a) => a.status === 'location_unknown').length;
  const systemEstimateOnly = activeAcc.filter((a) => a.isSystemEstimate).length;

  // Response time ONLY when both declaredAt/reportedAt AND firstResponseAt are explicitly recorded.
  const respSamples: number[] = [];
  for (const e of scopedEvents) {
    const start = e.declaredAt || e.reportedAt;
    if (start && e.firstResponseAt) {
      const diff = (new Date(e.firstResponseAt).getTime() - new Date(start).getTime()) / 60_000;
      if (diff >= 0 && Number.isFinite(diff)) respSamples.push(diff);
    }
  }

  const evacSamples: number[] = [];
  for (const e of scopedEvents) {
    if (e.evacuationStartedAt && e.evacuationCompletedAt) {
      const diff = (new Date(e.evacuationCompletedAt).getTime() - new Date(e.evacuationStartedAt).getTime()) / 60_000;
      if (diff >= 0 && Number.isFinite(diff)) evacSamples.push(diff);
    }
  }

  const liveAlertIds = new Set(emg.alerts.filter((a) => !a.isDrill && (!a.eventId || scopedEventIds.has(a.eventId))).map((a) => a.id));
  const alertsAwaitingAck = emg.alertAcks.filter(
    (k) => liveAlertIds.has(k.alertId) && k.ackStatus !== 'acknowledged'
  ).length;

  const scopedTeams = emg.teams.filter(
    (t) => !allowedBuildingIds || !t.buildingId || allowedBuildingIds.includes(t.buildingId)
  );
  const availableMembers = scopedTeams.reduce(
    (sum, t) => sum + t.members.filter((m) => m.availability === 'available' || m.availability === 'on_duty').length,
    0
  );

  const scopedDrills = emg.drills.filter(
    (d) => !allowedBuildingIds || allowedBuildingIds.includes(d.buildingId)
  );

  const scopedPlans = emg.plans.filter(
    (p) => !allowedBuildingIds || allowedBuildingIds.includes(p.buildingId)
  );

  return {
    activeEmergencies: activeEvents.length,
    totalLiveEvents: scopedEvents.length,
    awaitingValidation: scopedEvents.filter((e) => e.status === 'reported' || e.status === 'under_validation').length,
    byBuilding: [...byBuildingMap.values()],
    bySeverity,
    byCategory,
    alertsAwaitingAck,
    totalTeams: scopedTeams.length,
    activeTeams: scopedTeams.filter((t) => t.isActive).length,
    availableMembers,
    accountability: {
      expected,
      confirmedSafe,
      atAssemblyPoint,
      notYetAccountedFor,
      locationUnknown,
      systemEstimateOnly,
      progressPercent: expected > 0 ? Math.round(((confirmedSafe + atAssemblyPoint) / expected) * 100) : null,
    },
    evacuationInProgressCount: activeEvents.filter((e) => e.evacuationStatus === 'in_progress').length,
    upcomingDrills: scopedDrills.filter((d) => d.status === 'scheduled' && d.plannedStartAt >= today).length,
    completedDrills: scopedDrills.filter((d) => d.status === 'completed').length,
    outstandingCorrectiveActions: emg.correctiveActions.filter((c) => c.status !== 'closed').length,
    overdueCorrectiveActions: emg.correctiveActions.filter(
      (c) => c.status !== 'closed' && c.dueDate && c.dueDate < today
    ).length,
    plansPendingReview: scopedPlans.filter((p) => p.status === 'under_review').length,
    plansDueForReview: scopedPlans.filter((p) => p.reviewDate && p.reviewDate <= today && p.status === 'active').length,
    averageResponseTimeMinutes:
      respSamples.length > 0
        ? Math.round((respSamples.reduce((a, b) => a + b, 0) / respSamples.length) * 10) / 10
        : null,
    responseTimeSamplesCount: respSamples.length,
    averageEvacuationMinutes:
      evacSamples.length > 0
        ? Math.round((evacSamples.reduce((a, b) => a + b, 0) / evacSamples.length) * 10) / 10
        : null,
    evacuationSamplesCount: evacSamples.length,
    supportedChannels,
    safetySystemDisclaimer: {
      fa: 'NEXORA جایگزین سیستم‌های اعلام حریق دارای گواهی، پیجینگ عمومی (PA) یا مراکز امداد نیست.',
      en: 'NEXORA does not replace certified fire alarms, PA systems, or emergency dispatch services.',
    },
  };
}

export function getEmgReportData(reportType: string): Array<{
  ref: string;
  person: string;
  scope: string;
  status: string;
  timestamp: string;
}> {
  const { emg } = getSlice();

  if (reportType === 'emg_drills') {
    return emg.drills.map((d) => ({
      ref: d.referenceCode,
      person: d.coordinatorName || d.createdBy,
      scope: `${d.title} (${d.category}) [DRILL]`,
      status: d.status,
      timestamp: d.plannedStartAt,
    }));
  }

  if (reportType === 'emg_corrective_actions') {
    return emg.correctiveActions.map((c) => ({
      ref: c.referenceCode,
      person: c.responsibleName,
      scope: `${c.title} (${c.priority})`,
      status: c.status,
      timestamp: c.updatedAt,
    }));
  }

  if (reportType === 'emg_plans') {
    return emg.plans.map((p) => ({
      ref: `${p.referenceCode} v${p.currentVersionNumber}`,
      person: p.ownerName || p.createdBy,
      scope: `${p.title} (${p.category})`,
      status: p.status,
      timestamp: p.reviewDate || p.updatedAt,
    }));
  }

  return emg.events.map((e) => ({
    ref: e.referenceCode,
    person: e.commanderName || e.reportedByName,
    scope: `${e.title} (${e.category} / ${e.severity})`,
    status: e.status,
    timestamp: e.reportedAt,
  }));
}
