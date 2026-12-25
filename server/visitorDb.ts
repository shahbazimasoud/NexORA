import crypto from 'crypto';
import {
  getPgPool,
  isPostgresConnected,
  loadFallbackStore,
  saveFallbackStore,
  addAuditLog,
  addPortalAuditLog,
  getAllUsers,
} from './db';
import {
  VamAccessPass,
  VamAccessRestriction,
  VamBuilding,
  VamDashboardSummary,
  VamDepartment,
  VamEntrance,
  VamExceptionalAuthorization,
  VamOrganization,
  VamPerson,
  VamRestrictionHistoryEntry,
  VamVehicle,
  VamVisitApproval,
  VamVisitEvent,
  VamVisitRequest,
  VamWorkflowConfig,
} from '../src/types/visitor';

const DEFAULT_ORG_ID = 'org-nexora-hq';
const DEFAULT_BLDG_ID = 'bldg-hq-main';

interface VamStoreSlice {
  organizations: VamOrganization[];
  buildings: VamBuilding[];
  departments: VamDepartment[];
  entrances: VamEntrance[];
  workflowConfigs: VamWorkflowConfig[];
  persons: VamPerson[];
  visitRequests: VamVisitRequest[];
  visitApprovals: VamVisitApproval[];
  accessPasses: Array<VamAccessPass & { tokenHash: string }>;
  restrictions: VamAccessRestriction[];
  restrictionHistory: VamRestrictionHistoryEntry[];
  exceptionalAuthorizations: VamExceptionalAuthorization[];
  vehicles: VamVehicle[];
  events: VamVisitEvent[];
}

function nowIso(): string {
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
}

export function normalizePlate(plate: string): string {
  return String(plate || '')
    .trim()
    .toUpperCase()
    .replace(/[\s\-_]+/g, '');
}

export function hashQrToken(rawToken: string): string {
  return crypto.createHash('sha256').update(String(rawToken || '')).digest('hex');
}

function generateReferenceCode(prefix = 'VIS'): string {
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${datePart}-${rand}`;
}

function createInitialSlice(): VamStoreSlice {
  const ts = nowIso();
  return {
    organizations: [
      {
        id: DEFAULT_ORG_ID,
        name: 'NEXORA Headquarters',
        code: 'NEX-HQ',
        isActive: true,
        createdAt: ts,
        updatedAt: ts,
      },
    ],
    buildings: [
      {
        id: DEFAULT_BLDG_ID,
        organizationId: DEFAULT_ORG_ID,
        name: 'Main Operations Building',
        code: 'BLDG-A',
        address: 'Central Campus',
        isActive: true,
        createdAt: ts,
        updatedAt: ts,
      },
      {
        id: 'bldg-hq-north',
        organizationId: DEFAULT_ORG_ID,
        name: 'North Technical Wing',
        code: 'BLDG-B',
        address: 'North Campus',
        isActive: true,
        createdAt: ts,
        updatedAt: ts,
      },
    ],
    departments: [
      {
        id: 'dept-security',
        organizationId: DEFAULT_ORG_ID,
        buildingId: DEFAULT_BLDG_ID,
        name: 'Security Operations',
        code: 'SEC',
        isActive: true,
        createdAt: ts,
        updatedAt: ts,
      },
      {
        id: 'dept-it',
        organizationId: DEFAULT_ORG_ID,
        buildingId: DEFAULT_BLDG_ID,
        name: 'IT & Infrastructure',
        code: 'IT',
        isActive: true,
        createdAt: ts,
        updatedAt: ts,
      },
      {
        id: 'dept-hr',
        organizationId: DEFAULT_ORG_ID,
        buildingId: DEFAULT_BLDG_ID,
        name: 'Human Resources',
        code: 'HR',
        isActive: true,
        createdAt: ts,
        updatedAt: ts,
      },
      {
        id: 'dept-finance',
        organizationId: DEFAULT_ORG_ID,
        buildingId: 'bldg-hq-north',
        name: 'Finance & Admin',
        code: 'FIN',
        isActive: true,
        createdAt: ts,
        updatedAt: ts,
      },
    ],
    entrances: [
      {
        id: 'ent-main-lobby',
        buildingId: DEFAULT_BLDG_ID,
        name: 'Main Lobby Gate',
        code: 'G-MAIN',
        supportsVehicle: false,
        isActive: true,
        createdAt: ts,
        updatedAt: ts,
      },
      {
        id: 'ent-vehicle-west',
        buildingId: DEFAULT_BLDG_ID,
        name: 'West Vehicle Gate',
        code: 'G-VEH1',
        supportsVehicle: true,
        isActive: true,
        createdAt: ts,
        updatedAt: ts,
      },
      {
        id: 'ent-north-desk',
        buildingId: 'bldg-hq-north',
        name: 'North Wing Reception',
        code: 'G-NORTH',
        supportsVehicle: false,
        isActive: true,
        createdAt: ts,
        updatedAt: ts,
      },
    ],
    workflowConfigs: [
      {
        organizationId: DEFAULT_ORG_ID,
        requireHostApproval: true,
        requireDepartmentApproval: false,
        requireSecurityApproval: true,
        allowUnscheduledVisits: true,
        defaultPassBufferMinutes: 30,
        updatedAt: ts,
      },
    ],
    persons: [],
    visitRequests: [],
    visitApprovals: [],
    accessPasses: [],
    restrictions: [],
    restrictionHistory: [],
    exceptionalAuthorizations: [],
    vehicles: [],
    events: [],
  };
}

function getSlice(): { store: any; vam: VamStoreSlice } {
  const store = loadFallbackStore() as any;
  if (!store.visitor_access_management || typeof store.visitor_access_management !== 'object') {
    store.visitor_access_management = createInitialSlice();
    saveFallbackStore(store);
  }
  const vam = store.visitor_access_management as VamStoreSlice;
  // Defensive defaults in case older store JSON exists
  const seed = createInitialSlice();
  if (!Array.isArray(vam.organizations) || vam.organizations.length === 0) vam.organizations = seed.organizations;
  if (!Array.isArray(vam.buildings) || vam.buildings.length === 0) vam.buildings = seed.buildings;
  if (!Array.isArray(vam.departments) || vam.departments.length === 0) vam.departments = seed.departments;
  if (!Array.isArray(vam.entrances) || vam.entrances.length === 0) vam.entrances = seed.entrances;
  if (!Array.isArray(vam.workflowConfigs) || vam.workflowConfigs.length === 0) vam.workflowConfigs = seed.workflowConfigs;
  if (!Array.isArray(vam.persons)) vam.persons = [];
  if (!Array.isArray(vam.visitRequests)) vam.visitRequests = [];
  if (!Array.isArray(vam.visitApprovals)) vam.visitApprovals = [];
  if (!Array.isArray(vam.accessPasses)) vam.accessPasses = [];
  if (!Array.isArray(vam.restrictions)) vam.restrictions = [];
  if (!Array.isArray(vam.restrictionHistory)) vam.restrictionHistory = [];
  if (!Array.isArray(vam.exceptionalAuthorizations)) vam.exceptionalAuthorizations = [];
  if (!Array.isArray(vam.vehicles)) vam.vehicles = [];
  if (!Array.isArray(vam.events)) vam.events = [];

  // Reconcile expired temporary restrictions & passes lazily
  const today = new Date().toISOString().slice(0, 10);
  const nowMs = Date.now();
  let dirty = false;
  for (const r of vam.restrictions) {
    if (r.status === 'active' && r.restrictionType === 'temporary' && r.endDate && r.endDate < today) {
      r.status = 'expired';
      r.updatedAt = nowIso();
      vam.restrictionHistory.unshift({
        id: makeId('rh'),
        restrictionId: r.id,
        personId: r.personId,
        action: 'expired',
        previousStatus: 'active',
        newStatus: 'expired',
        notes: 'Automatically expired based on end date',
        actorUserId: 'system',
        actorName: 'System',
        createdAt: nowIso(),
      });
      dirty = true;
    }
  }
  for (const p of vam.accessPasses) {
    if (p.status === 'active' && new Date(p.validUntil).getTime() < nowMs) {
      p.status = 'expired';
      dirty = true;
    }
  }
  for (const vr of vam.visitRequests) {
    if (vr.status === 'approved' && vr.visitDate < today) {
      vr.status = 'expired';
      vr.updatedAt = nowIso();
      dirty = true;
    }
  }
  for (const ex of vam.exceptionalAuthorizations) {
    if (ex.status === 'active' && new Date(ex.validUntil).getTime() < nowMs) {
      ex.status = 'expired';
      dirty = true;
    }
  }
  if (dirty) {
    saveFallbackStore(store);
  }
  return { store, vam };
}

/**
 * Initialize VAM PostgreSQL tables (idempotent) using existing database connection pool.
 */
export async function initVisitorTables(): Promise<void> {
  if (!isPostgresConnected()) return;
  const pool = getPgPool();
  if (!pool) return;
  try {
    const fs = await import('fs');
    const path = await import('path');
    const migPath = path.resolve(process.cwd(), 'backend', 'migrations', '002_visitor_access_management.sql');
    if (fs.existsSync(migPath)) {
      const sql = fs.readFileSync(migPath, 'utf8');
      const upOnly = sql.split('-- +migrate DOWN')[0] || sql;
      await pool.query(upOnly);
    }
  } catch (err) {
    console.warn('[VAM] PostgreSQL migration warning (continuing with store sync):', (err as any)?.message || err);
  }
}

/**
 * Unified audit logging into the EXISTING Audit & Log Center (zero duplicate Audit Center).
 */
export async function recordVamAudit(params: {
  action: string;
  actorUsername: string;
  actorName?: string;
  actorRole?: string;
  actorId?: string;
  target: string;
  targetId?: string;
  status: 'success' | 'failed' | 'denied' | 'warning' | 'info';
  severity?: 'info' | 'notice' | 'warning' | 'critical';
  details: string;
  ipAddress?: string;
  buildingName?: string;
  before?: Record<string, any> | null;
  after?: Record<string, any> | null;
}): Promise<void> {
  try {
    await addAuditLog({
      userName: params.actorUsername || 'System',
      action: params.action,
      category: 'visitor_access',
      target: params.target,
      status: params.status === 'info' ? 'success' : params.status,
      details: params.details,
      ipAddress: params.ipAddress || '127.0.0.1',
    });
  } catch (err) {
    console.warn('[VAM Audit] Failed writing audit_logs:', (err as any)?.message);
  }
  try {
    await addPortalAuditLog({
      category: 'visitor_access',
      action: params.action,
      title: params.action,
      title_en: params.action,
      actor: {
        userId: params.actorId || params.actorUsername,
        username: params.actorUsername || 'System',
        fullName: params.actorName || params.actorUsername || 'System',
        role: params.actorRole || 'Operator',
        ipAddress: params.ipAddress || '127.0.0.1',
      },
      target: {
        type: 'visitor_access',
        id: params.targetId || params.target,
        name: params.target,
        building: params.buildingName || undefined,
      },
      severity: params.severity || (params.status === 'denied' || params.status === 'failed' ? 'warning' : 'info'),
      status: params.status === 'warning' || params.status === 'info' ? 'success' : params.status,
      details: params.details,
      details_en: params.details,
      metadata: {
        before: params.before || undefined,
        after: params.after || undefined,
      },
    });
  } catch {
    // portal_audit_logs is best-effort mirror
  }
}

export function maskSensitiveValue(value?: string | null): string | null {
  if (!value) return null;
  const s = String(value).trim();
  if (!s) return null;
  if (s.length <= 4) return '****';
  return `${'*'.repeat(Math.min(6, s.length - 4))}${s.slice(-4)}`;
}

export function isPersonRestrictedForBuilding(
  vam: VamStoreSlice,
  personId: string,
  buildingId?: string
): VamAccessRestriction | null {
  const today = new Date().toISOString().slice(0, 10);
  return (
    vam.restrictions.find((r) => {
      if (r.personId !== personId || r.status !== 'active') return false;
      if (r.startDate && r.startDate > today) return false;
      if (r.restrictionType === 'temporary' && r.endDate && r.endDate < today) return false;
      if (r.scope === 'organization') return true;
      if (!buildingId) return true;
      return Array.isArray(r.buildingIds) && r.buildingIds.includes(buildingId);
    }) || null
  );
}

export function findActiveExceptionForPerson(
  vam: VamStoreSlice,
  personId: string,
  buildingId: string
): VamExceptionalAuthorization | null {
  const nowMs = Date.now();
  return (
    vam.exceptionalAuthorizations.find(
      (ex) =>
        ex.personId === personId &&
        ex.buildingId === buildingId &&
        ex.status === 'active' &&
        new Date(ex.validFrom).getTime() <= nowMs &&
        new Date(ex.validUntil).getTime() >= nowMs
    ) || null
  );
}

function enrichPerson(vam: VamStoreSlice, p: VamPerson, canViewSensitive: boolean): VamPerson {
  const personVisits = vam.visitRequests.filter((v) => v.personId === p.id);
  const currentlyInside = personVisits.some((v) => v.status === 'checked_in');
  const restriction = isPersonRestrictedForBuilding(vam, p.id);
  const sorted = [...personVisits].sort((a, b) => (b.visitDate || '').localeCompare(a.visitDate || ''));
  return {
    ...p,
    nationalId: canViewSensitive ? p.nationalId || null : maskSensitiveValue(p.nationalId),
    nationalIdMasked: !canViewSensitive && Boolean(p.nationalId),
    phone: canViewSensitive ? p.phone || null : maskSensitiveValue(p.phone),
    phoneMasked: !canViewSensitive && Boolean(p.phone),
    notes: canViewSensitive ? p.notes || null : p.notes ? '[Restricted]' : null,
    hasActiveRestriction: Boolean(restriction),
    currentlyInside,
    totalVisits: personVisits.length,
    lastVisitDate: sorted[0]?.visitDate || null,
  };
}

function enrichVisitRequest(
  vam: VamStoreSlice,
  v: VamVisitRequest,
  canViewSensitive: boolean
): VamVisitRequest {
  const person = vam.persons.find((p) => p.id === v.personId);
  const building = vam.buildings.find((b) => b.id === v.buildingId);
  const dept = vam.departments.find((d) => d.id === v.departmentId);
  const approvals = vam.visitApprovals.filter((a) => a.visitRequestId === v.id);
  const pass = vam.accessPasses.find((p) => p.visitRequestId === v.id && p.status === 'active');
  const anyPass = vam.accessPasses.find((p) => p.visitRequestId === v.id);
  const restriction = isPersonRestrictedForBuilding(vam, v.personId, v.buildingId);

  return {
    ...v,
    personName: person?.fullName || v.personName || 'Unknown',
    personCompany: person?.company || '',
    personCategory: person?.category || 'visitor',
    personPhone: canViewSensitive ? person?.phone || null : maskSensitiveValue(person?.phone),
    personNationalId: canViewSensitive ? person?.nationalId || null : maskSensitiveValue(person?.nationalId),
    buildingName: building?.name || v.buildingName || v.buildingId,
    departmentName: dept?.name || v.departmentName || '',
    approvals,
    hasActivePass: Boolean(pass),
    activePassStatus: pass?.status || anyPass?.status || null,
    hasActiveRestriction: Boolean(restriction),
    // Operational action ONLY — never expose confidential reason here!
    restrictionAction: restriction ? restriction.operationalAction : null,
  };
}

function sanitizeRestrictionForUser(
  vam: VamStoreSlice,
  r: VamAccessRestriction,
  canViewReason: boolean
): VamAccessRestriction {
  const person = vam.persons.find((p) => p.id === r.personId);
  const buildingNames = (r.buildingIds || []).map(
    (bid) => vam.buildings.find((b) => b.id === bid)?.name || bid
  );
  return {
    ...r,
    personName: person?.fullName || r.personName || 'Unknown',
    personCompany: person?.company || '',
    buildingNames,
    // STRICT field-level confidentiality: strip reason & docs for Guards / unauthorized users
    confidentialReason: canViewReason ? r.confidentialReason || '' : null,
    reasonRedacted: !canViewReason,
    reasonCategory: canViewReason ? r.reasonCategory : 'restricted_policy',
    supportingDocs: canViewReason ? r.supportingDocs || [] : [],
  };
}

// ==============================================================================
// Metadata & Workflow Config
// ==============================================================================
export async function getVamMetadataData() {
  const { vam } = getSlice();
  const users = await getAllUsers().catch(() => []);
  const hosts = (Array.isArray(users) ? users : [])
    .filter((u: any) => u && u.status !== 'disabled')
    .map((u: any) => ({
      id: u.id,
      username: u.username,
      fullName: u.fullName || u.username,
      role: u.role || 'User',
    }));
  return {
    organizations: vam.organizations,
    buildings: vam.buildings,
    departments: vam.departments,
    entrances: vam.entrances,
    workflowConfigs: vam.workflowConfigs,
    hosts,
  };
}

export function saveWorkflowConfig(input: Partial<VamWorkflowConfig>, actorUsername: string): VamWorkflowConfig {
  const { store, vam } = getSlice();
  const orgId = input.organizationId || DEFAULT_ORG_ID;
  const idx = vam.workflowConfigs.findIndex((c) => c.organizationId === orgId);
  const updated: VamWorkflowConfig = {
    organizationId: orgId,
    requireHostApproval: Boolean(input.requireHostApproval),
    requireDepartmentApproval: Boolean(input.requireDepartmentApproval),
    requireSecurityApproval: Boolean(input.requireSecurityApproval),
    allowUnscheduledVisits: input.allowUnscheduledVisits !== undefined ? Boolean(input.allowUnscheduledVisits) : true,
    defaultPassBufferMinutes: Math.max(0, Math.min(240, Number(input.defaultPassBufferMinutes ?? 30))),
    updatedBy: actorUsername,
    updatedAt: nowIso(),
  };
  if (idx >= 0) vam.workflowConfigs[idx] = updated;
  else vam.workflowConfigs.push(updated);
  saveFallbackStore(store);
  return updated;
}

export function upsertBuilding(input: Partial<VamBuilding>): VamBuilding {
  const { store, vam } = getSlice();
  const ts = nowIso();
  if (input.id) {
    const existing = vam.buildings.find((b) => b.id === input.id);
    if (!existing) throw new Error('Building not found');
    const nextName = input.name !== undefined ? String(input.name).trim() : existing.name;
    if (!nextName) throw new Error('Building name is required');
    existing.name = nextName;
    if (input.code !== undefined) {
      const nextCode = String(input.code).trim().toUpperCase();
      if (nextCode) existing.code = nextCode;
    }
    if (input.organizationId !== undefined && input.organizationId) {
      existing.organizationId = String(input.organizationId).trim();
    }
    existing.address = input.address !== undefined ? String(input.address).trim() : existing.address;
    existing.isActive = input.isActive !== undefined ? Boolean(input.isActive) : existing.isActive;
    existing.updatedAt = ts;
    saveFallbackStore(store);
    return existing;
  }
  const cleanName = String(input.name || '').trim();
  if (!cleanName) throw new Error('Building name is required');
  const cleanCode = String(input.code || 'BLDG').trim().toUpperCase() || 'BLDG';
  const created: VamBuilding = {
    id: makeId('bldg'),
    organizationId: input.organizationId || DEFAULT_ORG_ID,
    name: cleanName,
    code: cleanCode,
    address: String(input.address || '').trim(),
    isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
    createdAt: ts,
    updatedAt: ts,
  };
  vam.buildings.push(created);
  saveFallbackStore(store);
  return created;
}

export function deleteBuilding(buildingId: string): VamBuilding {
  const { store, vam } = getSlice();
  const idx = vam.buildings.findIndex((b) => b.id === buildingId);
  if (idx === -1) {
    const err: any = new Error('Building not found');
    err.statusCode = 404;
    throw err;
  }
  const usedInVisits = vam.visitRequests.some((v) => v.buildingId === buildingId);
  const usedInPrkAreas = Array.isArray((store as any).prk_store?.areas)
    && (store as any).prk_store.areas.some((a: any) => a.buildingId === buildingId);
  if (usedInVisits || usedInPrkAreas) {
    const err: any = new Error('Cannot delete a building that has linked visits or parking areas. Deactivate it instead.');
    err.statusCode = 409;
    throw err;
  }
  const [removed] = vam.buildings.splice(idx, 1);
  saveFallbackStore(store);
  return removed;
}

// ==============================================================================
// Persons / Visitors Registry
// ==============================================================================
export function listPersons(options: { search?: string; category?: string; includeArchived?: boolean; canViewSensitive: boolean }): VamPerson[] {
  const { vam } = getSlice();
  const q = String(options.search || '').trim().toLowerCase();
  return vam.persons
    .filter((p) => {
      if (!options.includeArchived && p.isArchived) return false;
      if (options.category && options.category !== 'all' && p.category !== options.category) return false;
      if (q) {
        const hay = [p.fullName, p.nationalId, p.phone, p.company]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
    .map((p) => enrichPerson(vam, p, options.canViewSensitive));
}

export function getPersonDetails(personId: string, canViewSensitive: boolean, canViewReason: boolean) {
  const { vam } = getSlice();
  const person = vam.persons.find((p) => p.id === personId);
  if (!person) return null;
  const visits = vam.visitRequests
    .filter((v) => v.personId === personId)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .map((v) => enrichVisitRequest(vam, v, canViewSensitive));
  const vehicles = vam.vehicles.filter((veh) => veh.personId === personId);
  const restrictions = vam.restrictions
    .filter((r) => r.personId === personId)
    .map((r) => sanitizeRestrictionForUser(vam, r, canViewReason));
  const events = vam.events
    .filter((e) => e.personId === personId)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .slice(0, 50);
  return {
    person: enrichPerson(vam, person, canViewSensitive),
    visits,
    vehicles,
    restrictions,
    events,
  };
}

export function findDuplicatePersons(input: { fullName?: string; nationalId?: string; phone?: string }): VamPerson[] {
  const { vam } = getSlice();
  const nat = String(input.nationalId || '').trim().toLowerCase();
  const ph = String(input.phone || '').replace(/\D+/g, '');
  const nm = String(input.fullName || '').trim().toLowerCase();
  return vam.persons
    .filter((p) => {
      if (p.isArchived) return false;
      if (nat && p.nationalId && p.nationalId.trim().toLowerCase() === nat) return true;
      if (ph && ph.length >= 6 && p.phone && p.phone.replace(/\D+/g, '').endsWith(ph.slice(-8))) return true;
      if (nm && nm.length >= 3 && p.fullName.trim().toLowerCase().includes(nm)) return true;
      return false;
    })
    .map((p) => enrichPerson(vam, p, false));
}

export function createPerson(
  input: Partial<VamPerson>,
  actorId: string,
  canViewSensitive: boolean
): VamPerson {
  const { store, vam } = getSlice();
  const fullName = String(input.fullName || '').trim();
  if (!fullName) throw new Error('Full name is required');
  const nat = String(input.nationalId || '').trim();
  if (nat) {
    const dup = vam.persons.find(
      (p) => !p.isArchived && p.nationalId && p.nationalId.trim().toLowerCase() === nat.toLowerCase()
    );
    if (dup) {
      const err: any = new Error(`A person with this ID number already exists: ${dup.fullName}`);
      err.statusCode = 409;
      err.existingPersonId = dup.id;
      throw err;
    }
  }
  const ts = nowIso();
  const created: VamPerson = {
    id: makeId('per'),
    organizationId: input.organizationId || DEFAULT_ORG_ID,
    fullName,
    nationalId: nat || null,
    idType: input.idType || 'national_id',
    phone: input.phone ? String(input.phone).trim() : null,
    company: input.company ? String(input.company).trim() : '',
    category: input.category || 'visitor',
    avatarUrl: input.avatarUrl || '',
    notes: input.notes ? String(input.notes).trim() : null,
    hasVehicle: Boolean(input.hasVehicle || (input.defaultVehiclePlate && String(input.defaultVehiclePlate).trim())),
    defaultVehiclePlate: input.defaultVehiclePlate ? String(input.defaultVehiclePlate).trim() || null : null,
    linkedUserId: input.linkedUserId || null,
    isArchived: false,
    createdBy: actorId,
    createdAt: ts,
    updatedAt: ts,
  };
  vam.persons.push(created);
  saveFallbackStore(store);
  return enrichPerson(vam, created, canViewSensitive);
}

export function updatePerson(
  personId: string,
  input: Partial<VamPerson>,
  canViewSensitive: boolean
): { before: VamPerson; after: VamPerson } {
  const { store, vam } = getSlice();
  const person = vam.persons.find((p) => p.id === personId);
  if (!person) throw new Error('Person not found');
  const before = { ...person };
  if (input.fullName !== undefined) person.fullName = String(input.fullName).trim() || person.fullName;
  if (input.nationalId !== undefined && canViewSensitive) person.nationalId = input.nationalId ? String(input.nationalId).trim() : null;
  if (input.idType !== undefined) person.idType = input.idType;
  if (input.phone !== undefined && canViewSensitive) person.phone = input.phone ? String(input.phone).trim() : null;
  if (input.company !== undefined) person.company = String(input.company).trim();
  if (input.category !== undefined) person.category = input.category;
  if (input.notes !== undefined && canViewSensitive) person.notes = input.notes ? String(input.notes).trim() : null;
  if (input.hasVehicle !== undefined) {
    person.hasVehicle = Boolean(input.hasVehicle);
    if (!person.hasVehicle) person.defaultVehiclePlate = null;
  }
  if (input.defaultVehiclePlate !== undefined) {
    const cleanDefPlate = input.defaultVehiclePlate ? String(input.defaultVehiclePlate).trim() : '';
    person.defaultVehiclePlate = cleanDefPlate || null;
    if (cleanDefPlate) person.hasVehicle = true;
  }
  person.updatedAt = nowIso();
  saveFallbackStore(store);
  return { before: enrichPerson(vam, before, false), after: enrichPerson(vam, person, canViewSensitive) };
}

export function archivePerson(personId: string): VamPerson {
  const { store, vam } = getSlice();
  const person = vam.persons.find((p) => p.id === personId);
  if (!person) throw new Error('Person not found');
  person.isArchived = true;
  person.updatedAt = nowIso();
  saveFallbackStore(store);
  return person;
}

const VALID_ID_TYPES = new Set(['national_id', 'passport', 'employee_card', 'driver_license', 'other']);
const ID_TYPE_ALIASES: Record<string, VamPerson['idType']> = {
  national_id: 'national_id',
  nationalid: 'national_id',
  'کد ملی': 'national_id',
  'کدملی': 'national_id',
  passport: 'passport',
  'گذرنامه': 'passport',
  'پاسپورت': 'passport',
  employee_card: 'employee_card',
  'کارت پرسنلی': 'employee_card',
  driver_license: 'driver_license',
  'گواهینامه': 'driver_license',
  other: 'other',
  'سایر': 'other',
};

const CATEGORY_ALIASES: Record<string, VamPerson['category']> = {
  visitor: 'visitor',
  'مراجع عادی': 'visitor',
  'مراجع': 'visitor',
  contractor: 'contractor',
  'پیمانکار': 'contractor',
  vendor: 'vendor',
  'تامین‌کننده': 'vendor',
  'تأمین‌کننده': 'vendor',
  'تامین کننده': 'vendor',
  vip: 'vip',
  'مهمان ویژه (vip)': 'vip',
  'مهمان ویژه': 'vip',
  'vip guest': 'vip',
  auditor: 'auditor',
  'ممیز / بازرس': 'auditor',
  'ممیز': 'auditor',
  'بازرس': 'auditor',
  former_employee: 'former_employee',
  'کارمند سابق': 'former_employee',
  delivery: 'delivery',
  'پیک / تحویل': 'delivery',
  'پیک': 'delivery',
  other: 'other',
  'سایر': 'other',
};

function isMaskedOrPlaceholder(val?: string | null): boolean {
  if (!val) return true;
  const trimmed = String(val).trim();
  if (!trimmed) return true;
  if (trimmed === '[Restricted]' || trimmed.includes('••••') || trimmed.includes('***')) return true;
  return false;
}

export function importPersonsBatch(
  rows: Array<Record<string, any>>,
  options: {
    updateExisting: boolean;
    actorId: string;
    canViewSensitive: boolean;
    canEdit: boolean;
  }
): {
  total: number;
  created: number;
  updated: number;
  skipped: number;
  errors: Array<{ row: number; reason: string }>;
} {
  const { store, vam } = getSlice();
  const maxRows = 1000;
  const limitedRows = rows.slice(0, maxRows);

  let created = 0;
  let updated = 0;
  let skipped = 0;
  const errors: Array<{ row: number; reason: string }> = [];
  let dirty = false;

  const ts = nowIso();

  for (let i = 0; i < limitedRows.length; i++) {
    const raw = limitedRows[i] || {};
    const rowNum = i + 1;

    const fullName = String(raw.fullName || '').trim().slice(0, 200);
    if (!fullName) {
      errors.push({ row: rowNum, reason: 'Missing fullName' });
      continue;
    }

    const rawIdType = String(raw.idType || '').trim().toLowerCase();
    const idType: VamPerson['idType'] =
      ID_TYPE_ALIASES[rawIdType] || (VALID_ID_TYPES.has(rawIdType) ? (rawIdType as VamPerson['idType']) : 'national_id');

    const rawCat = String(raw.category || '').trim().toLowerCase();
    const category: VamPerson['category'] = CATEGORY_ALIASES[rawCat] || 'visitor';

    const rawNat = raw.nationalId !== undefined && raw.nationalId !== null ? String(raw.nationalId).trim().slice(0, 64) : '';
    const nationalId = isMaskedOrPlaceholder(rawNat) ? '' : rawNat;

    const rawPhone = raw.phone !== undefined && raw.phone !== null ? String(raw.phone).trim().slice(0, 40) : '';
    const phone = isMaskedOrPlaceholder(rawPhone) ? '' : rawPhone;
    const phoneDigits = phone.replace(/\D+/g, '');

    const company = raw.company !== undefined && raw.company !== null ? String(raw.company).trim().slice(0, 200) : '';

    const rawNotes = raw.notes !== undefined && raw.notes !== null ? String(raw.notes).trim().slice(0, 1000) : '';
    const notes = isMaskedOrPlaceholder(rawNotes) ? '' : rawNotes;

    // Duplicate lookup: prioritize nationalId, then exact fullName + phone digits
    const existing = vam.persons.find((p) => {
      if (p.isArchived) return false;
      if (nationalId && p.nationalId && p.nationalId.trim().toLowerCase() === nationalId.toLowerCase()) {
        return true;
      }
      if (
        !nationalId &&
        phoneDigits.length >= 6 &&
        p.fullName.trim().toLowerCase() === fullName.toLowerCase() &&
        p.phone &&
        p.phone.replace(/\D+/g, '') === phoneDigits
      ) {
        return true;
      }
      return false;
    });

    if (existing) {
      if (options.updateExisting && options.canEdit) {
        existing.fullName = fullName;
        existing.idType = idType;
        if (company) existing.company = company;
        existing.category = category;
        if (options.canViewSensitive) {
          if (nationalId) existing.nationalId = nationalId;
          if (phone) existing.phone = phone;
          if (notes) existing.notes = notes;
        }
        existing.updatedAt = ts;
        updated++;
        dirty = true;
      } else {
        skipped++;
      }
      continue;
    }

    const newPerson: VamPerson = {
      id: makeId('per'),
      organizationId: DEFAULT_ORG_ID,
      fullName,
      nationalId: nationalId || null,
      idType,
      phone: phone || null,
      company,
      category,
      avatarUrl: '',
      notes: notes || null,
      linkedUserId: null,
      isArchived: false,
      createdBy: options.actorId,
      createdAt: ts,
      updatedAt: ts,
    };
    vam.persons.push(newPerson);
    created++;
    dirty = true;
  }

  if (dirty) {
    saveFallbackStore(store);
  }

  return {
    total: limitedRows.length,
    created,
    updated,
    skipped,
    errors,
  };
}

// ==============================================================================
// Visit Requests, Multi-Stage Approvals & Access Passes
// ==============================================================================
function getRequiredStages(vam: VamStoreSlice, orgId: string): Array<'host' | 'department' | 'security'> {
  const cfg = vam.workflowConfigs.find((c) => c.organizationId === orgId) || vam.workflowConfigs[0];
  const stages: Array<'host' | 'department' | 'security'> = [];
  if (cfg?.requireHostApproval) stages.push('host');
  if (cfg?.requireDepartmentApproval) stages.push('department');
  if (cfg?.requireSecurityApproval) stages.push('security');
  return stages;
}

export function listVisitRequests(options: {
  status?: string;
  buildingId?: string;
  departmentId?: string;
  hostName?: string;
  date?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  allowedBuildingIds?: string[];
  canViewSensitive: boolean;
}): VamVisitRequest[] {
  const { vam } = getSlice();
  const q = String(options.search || '').trim().toLowerCase();
  return vam.visitRequests
    .filter((v) => {
      if (options.allowedBuildingIds && options.allowedBuildingIds.length > 0) {
        if (!options.allowedBuildingIds.includes(v.buildingId)) return false;
      }
      if (options.status && options.status !== 'all' && v.status !== options.status) return false;
      if (options.buildingId && options.buildingId !== 'all' && v.buildingId !== options.buildingId) return false;
      if (options.departmentId && options.departmentId !== 'all' && v.departmentId !== options.departmentId) return false;
      if (options.hostName && !v.hostName.toLowerCase().includes(options.hostName.toLowerCase())) return false;
      if (options.date && v.visitDate !== options.date) return false;
      if (options.dateFrom && v.visitDate < options.dateFrom) return false;
      if (options.dateTo && v.visitDate > options.dateTo) return false;
      if (q) {
        const p = vam.persons.find((x) => x.id === v.personId);
        const hay = [
          v.referenceCode,
          v.hostName,
          v.purpose,
          v.vehiclePlate,
          v.buildingName,
          p?.fullName,
          p?.nationalId,
          p?.phone,
          p?.company,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .map((v) => enrichVisitRequest(vam, v, options.canViewSensitive));
}

export function createVisitRequest(
  input: {
    personId: string;
    hostUserId?: string;
    hostName: string;
    departmentId?: string;
    departmentName?: string;
    buildingId: string;
    entranceId?: string;
    visitDate: string;
    expectedArrival: string;
    expectedDeparture: string;
    purpose: string;
    notes?: string;
    hasVehicle?: boolean;
    vehiclePlate?: string;
    isDraft?: boolean;
    isUnscheduled?: boolean;
  },
  actor: { id: string; fullName: string },
  canViewSensitive: boolean
): { request: VamVisitRequest; pass?: VamAccessPass & { rawToken?: string } } {
  const { store, vam } = getSlice();
  const person = vam.persons.find((p) => p.id === input.personId && !p.isArchived);
  if (!person) throw new Error('Selected person does not exist');
  const building = vam.buildings.find((b) => b.id === input.buildingId);
  if (!building) throw new Error('Selected building does not exist');
  const dept = input.departmentId ? vam.departments.find((d) => d.id === input.departmentId) : null;

  const orgId = building.organizationId || DEFAULT_ORG_ID;
  const requiredStages = getRequiredStages(vam, orgId);
  const restriction = isPersonRestrictedForBuilding(vam, person.id, building.id);
  const activeEx = restriction ? findActiveExceptionForPerson(vam, person.id, building.id) : null;

  // Vehicle association if plate entered
  let vehicleId: string | null = null;
  const cleanPlate = input.vehiclePlate ? String(input.vehiclePlate).trim() : '';
  const hasVehicle = Boolean(input.hasVehicle || cleanPlate);
  if (cleanPlate) {
    const norm = normalizePlate(cleanPlate);
    let veh = vam.vehicles.find((x) => x.normalizedPlate === norm);
    if (!veh) {
      veh = {
        id: makeId('veh'),
        organizationId: orgId,
        licensePlate: cleanPlate,
        normalizedPlate: norm,
        personId: person.id,
        parkingAuthorized: false,
        createdBy: actor.id,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      vam.vehicles.push(veh);
    }
    vehicleId = veh.id;
  }

  const ts = nowIso();
  const initialStatus = input.isDraft
    ? 'draft'
    : input.isUnscheduled
    ? 'approved'
    : requiredStages.length === 0
    ? 'approved'
    : 'pending_approval';

  const request: VamVisitRequest = {
    id: makeId('vr'),
    referenceCode: generateReferenceCode(input.isUnscheduled ? 'UNS' : 'VIS'),
    organizationId: orgId,
    personId: person.id,
    personName: person.fullName,
    hostUserId: input.hostUserId || null,
    hostName: String(input.hostName || '').trim(),
    departmentId: dept?.id || null,
    departmentName: dept?.name || String(input.departmentName || '').trim(),
    buildingId: building.id,
    buildingName: building.name,
    entranceId: input.entranceId || null,
    visitDate: String(input.visitDate || ts.slice(0, 10)),
    expectedArrival: String(input.expectedArrival || '09:00'),
    expectedDeparture: String(input.expectedDeparture || '17:00'),
    purpose: String(input.purpose || '').trim(),
    notes: input.notes ? String(input.notes).trim() : null,
    hasVehicle,
    vehiclePlate: hasVehicle ? cleanPlate || null : null,
    vehicleId: hasVehicle ? vehicleId : null,
    isUnscheduled: Boolean(input.isUnscheduled),
    isExceptional: Boolean(activeEx),
    exceptionAuthId: activeEx?.id || null,
    status: initialStatus,
    currentStage: initialStatus === 'pending_approval' ? requiredStages[0] : null,
    requiredStages,
    createdBy: actor.id,
    createdByName: actor.fullName,
    createdAt: ts,
    updatedAt: ts,
  };
  vam.visitRequests.push(request);

  if (initialStatus === 'pending_approval') {
    for (const st of requiredStages) {
      vam.visitApprovals.push({
        id: makeId('apr'),
        visitRequestId: request.id,
        stage: st,
        decision: 'pending',
        createdAt: ts,
      });
    }
  }

  let issuedPass: (VamAccessPass & { rawToken?: string }) | undefined;
  if (initialStatus === 'approved' && (!restriction || activeEx)) {
    issuedPass = issueAccessPassInternal(store, vam, request, actor.id);
  }

  saveFallbackStore(store);
  return {
    request: enrichVisitRequest(vam, request, canViewSensitive),
    pass: issuedPass,
  };
}

export function updateVisitRequest(
  requestId: string,
  input: {
    hostName?: string;
    departmentId?: string | null;
    departmentName?: string | null;
    buildingId?: string;
    entranceId?: string | null;
    visitDate?: string;
    expectedArrival?: string;
    expectedDeparture?: string;
    purpose?: string;
    notes?: string | null;
    hasVehicle?: boolean;
    vehiclePlate?: string | null;
  },
  actor: { id: string; fullName: string },
  canViewSensitive: boolean
): { before: VamVisitRequest; after: VamVisitRequest } {
  const { store, vam } = getSlice();
  const req = vam.visitRequests.find((v) => v.id === requestId);
  if (!req) {
    const err: any = new Error('Visit request not found');
    err.statusCode = 404;
    throw err;
  }
  if (req.status === 'checked_in' || req.status === 'checked_out' || req.status === 'cancelled') {
    const err: any = new Error(`Cannot edit a visit request with status "${req.status}"`);
    err.statusCode = 400;
    throw err;
  }

  const before = { ...req };
  const ts = nowIso();

  if (input.buildingId !== undefined && input.buildingId !== req.buildingId) {
    const building = vam.buildings.find((b) => b.id === input.buildingId);
    if (!building) {
      const err: any = new Error('Selected building does not exist');
      err.statusCode = 400;
      throw err;
    }
    req.buildingId = building.id;
    req.buildingName = building.name;
    req.organizationId = building.organizationId || req.organizationId;
  }

  if (input.departmentId !== undefined || input.departmentName !== undefined) {
    const dept = input.departmentId
      ? vam.departments.find((d) => d.id === input.departmentId)
      : null;
    req.departmentId = dept?.id || null;
    req.departmentName = dept?.name ?? (input.departmentName ? String(input.departmentName).trim() : '');
  }

  if (input.hostName !== undefined) {
    const cleanHost = String(input.hostName || '').trim();
    if (!cleanHost) {
      const err: any = new Error('Host name is required');
      err.statusCode = 400;
      throw err;
    }
    req.hostName = cleanHost;
  }

  if (input.entranceId !== undefined) {
    req.entranceId = input.entranceId || null;
  }

  if (input.visitDate !== undefined) {
    const cleanDate = String(input.visitDate || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      const err: any = new Error('Invalid visit date format (expected YYYY-MM-DD)');
      err.statusCode = 400;
      throw err;
    }
    req.visitDate = cleanDate;
  }

  if (input.expectedArrival !== undefined) {
    req.expectedArrival = String(input.expectedArrival || '09:00').trim();
  }

  if (input.expectedDeparture !== undefined) {
    req.expectedDeparture = String(input.expectedDeparture || '17:00').trim();
  }

  if (input.purpose !== undefined) {
    const cleanPurpose = String(input.purpose || '').trim();
    if (!cleanPurpose) {
      const err: any = new Error('Visit purpose is required');
      err.statusCode = 400;
      throw err;
    }
    req.purpose = cleanPurpose;
  }

  if (input.notes !== undefined) {
    req.notes = input.notes ? String(input.notes).trim() : null;
  }

  if (input.hasVehicle === false) {
    req.hasVehicle = false;
    req.vehiclePlate = null;
    req.vehicleId = null;
  } else {
    if (input.hasVehicle === true) {
      req.hasVehicle = true;
    }
    if (input.vehiclePlate !== undefined) {
      const cleanPlate = input.vehiclePlate ? String(input.vehiclePlate).trim() : '';
      req.vehiclePlate = cleanPlate || null;
      if (cleanPlate) {
        req.hasVehicle = true;
        const norm = normalizePlate(cleanPlate);
        let veh = vam.vehicles.find((x) => x.normalizedPlate === norm);
        if (!veh) {
          veh = {
            id: makeId('veh'),
            organizationId: req.organizationId,
            licensePlate: cleanPlate,
            normalizedPlate: norm,
            personId: req.personId,
            parkingAuthorized: false,
            createdBy: actor.id,
            createdAt: ts,
            updatedAt: ts,
          };
          vam.vehicles.push(veh);
        }
        req.vehicleId = veh.id;
      } else {
        req.vehicleId = null;
        if (input.hasVehicle === undefined) {
          req.hasVehicle = false;
        }
      }
    }
  }

  // Keep active QR access pass synchronized if date, time, or building changed
  const dateOrBuildingChanged =
    before.visitDate !== req.visitDate ||
    before.expectedArrival !== req.expectedArrival ||
    before.expectedDeparture !== req.expectedDeparture ||
    before.buildingId !== req.buildingId;

  if (dateOrBuildingChanged) {
    const cfg = vam.workflowConfigs.find((c) => c.organizationId === req.organizationId);
    const bufferMin = cfg?.defaultPassBufferMinutes ?? 30;
    const validFromDate = new Date(`${req.visitDate}T${req.expectedArrival || '00:00'}:00`);
    const validUntilDate = new Date(`${req.visitDate}T${req.expectedDeparture || '23:59'}:00`);
    const validFromIso = Number.isNaN(validFromDate.getTime())
      ? undefined
      : new Date(validFromDate.getTime() - bufferMin * 60 * 1000).toISOString();
    const validUntilIso = Number.isNaN(validUntilDate.getTime())
      ? undefined
      : new Date(validUntilDate.getTime() + bufferMin * 60 * 1000).toISOString();

    for (const pass of vam.accessPasses) {
      if (pass.visitRequestId === req.id && pass.status === 'active') {
        pass.authorizedBuildingId = req.buildingId;
        pass.authorizedBuildingName = req.buildingName || req.buildingId;
        if (validFromIso) pass.validFrom = validFromIso;
        if (validUntilIso) pass.validUntil = validUntilIso;
      }
    }
  }

  req.updatedAt = ts;
  saveFallbackStore(store);

  return {
    before: enrichVisitRequest(vam, before, false),
    after: enrichVisitRequest(vam, req, canViewSensitive),
  };
}

function issueAccessPassInternal(
  _store: any,
  vam: VamStoreSlice,
  request: VamVisitRequest,
  issuerId: string
): VamAccessPass & { rawToken: string } {
  // Revoke any previous active pass for this request
  for (const old of vam.accessPasses) {
    if (old.visitRequestId === request.id && old.status === 'active') {
      old.status = 'revoked';
      old.revokedBy = issuerId;
      old.revokedAt = nowIso();
    }
  }

  const rawToken = `NX-${crypto.randomBytes(24).toString('base64url')}`;
  const tokenHash = hashQrToken(rawToken);
  const cfg = vam.workflowConfigs.find((c) => c.organizationId === request.organizationId);
  const bufferMin = cfg?.defaultPassBufferMinutes ?? 30;

  const validFromDate = new Date(`${request.visitDate}T${request.expectedArrival || '00:00'}:00`);
  const validUntilDate = new Date(`${request.visitDate}T${request.expectedDeparture || '23:59'}:00`);
  const validFrom = Number.isNaN(validFromDate.getTime())
    ? new Date(Date.now() - 5 * 60 * 1000)
    : new Date(validFromDate.getTime() - bufferMin * 60 * 1000);
  const validUntil = Number.isNaN(validUntilDate.getTime())
    ? new Date(Date.now() + 12 * 3600 * 1000)
    : new Date(validUntilDate.getTime() + bufferMin * 60 * 1000);

  const passRecord: VamAccessPass & { tokenHash: string } = {
    id: makeId('pass'),
    visitRequestId: request.id,
    personId: request.personId,
    referenceCode: request.referenceCode,
    tokenHash,
    tokenPreview: `${rawToken.slice(0, 8)}...${rawToken.slice(-4)}`,
    authorizedBuildingId: request.buildingId,
    authorizedBuildingName: request.buildingName || request.buildingId,
    validFrom: validFrom.toISOString(),
    validUntil: validUntil.toISOString(),
    status: 'active',
    useCount: 0,
    maxUses: 1,
    issuedBy: issuerId,
    createdAt: nowIso(),
  };
  vam.accessPasses.push(passRecord);

  const { tokenHash: _omit, ...publicPass } = passRecord;
  return { ...publicPass, rawToken };
}

export function decideVisitRequest(
  requestId: string,
  decision: 'approved' | 'rejected' | 'cancelled',
  comment: string | undefined,
  actor: { id: string; fullName: string },
  canViewSensitive: boolean
): { request: VamVisitRequest; pass?: VamAccessPass & { rawToken?: string } } {
  const { store, vam } = getSlice();
  const req = vam.visitRequests.find((v) => v.id === requestId);
  if (!req) throw new Error('Visit request not found');

  const ts = nowIso();
  let issuedPass: (VamAccessPass & { rawToken?: string }) | undefined;

  if (decision === 'cancelled') {
    if (req.status === 'checked_in' || req.status === 'checked_out') {
      throw new Error('Cannot cancel a visit that is already checked in or completed');
    }
    req.status = 'cancelled';
    req.currentStage = null;
    req.rejectionReason = comment || 'Cancelled';
    req.updatedAt = ts;
    for (const p of vam.accessPasses) {
      if (p.visitRequestId === req.id && p.status === 'active') {
        p.status = 'revoked';
        p.revokedBy = actor.id;
        p.revokedAt = ts;
      }
    }
    saveFallbackStore(store);
    return { request: enrichVisitRequest(vam, req, canViewSensitive) };
  }

  if (req.status !== 'pending_approval' && req.status !== 'draft') {
    throw new Error(`Request is already ${req.status}`);
  }

  const stage = req.currentStage || req.requiredStages[0] || 'security';
  let apr = vam.visitApprovals.find((a) => a.visitRequestId === req.id && a.stage === stage);
  if (!apr) {
    apr = {
      id: makeId('apr'),
      visitRequestId: req.id,
      stage,
      decision: 'pending',
      createdAt: ts,
    };
    vam.visitApprovals.push(apr);
  }
  apr.decision = decision;
  apr.decidedBy = actor.id;
  apr.decidedByName = actor.fullName;
  apr.comment = comment || null;
  apr.decidedAt = ts;

  if (decision === 'rejected') {
    req.status = 'rejected';
    req.currentStage = null;
    req.rejectionReason = comment || 'Rejected';
    req.updatedAt = ts;
    saveFallbackStore(store);
    return { request: enrichVisitRequest(vam, req, canViewSensitive) };
  }

  // Approved: advance stage or finalize
  const pendingNext = req.requiredStages.find((st) => {
    const rec = vam.visitApprovals.find((a) => a.visitRequestId === req.id && a.stage === st);
    return !rec || rec.decision !== 'approved';
  });

  if (pendingNext) {
    req.currentStage = pendingNext;
    req.status = 'pending_approval';
  } else {
    req.currentStage = null;
    req.status = 'approved';
    const restriction = isPersonRestrictedForBuilding(vam, req.personId, req.buildingId);
    const activeEx = restriction ? findActiveExceptionForPerson(vam, req.personId, req.buildingId) : null;
    if (!restriction || activeEx) {
      if (activeEx) {
        req.isExceptional = true;
        req.exceptionAuthId = activeEx.id;
      }
      issuedPass = issueAccessPassInternal(store, vam, req, actor.id);
    }
  }
  req.updatedAt = ts;
  saveFallbackStore(store);
  return { request: enrichVisitRequest(vam, req, canViewSensitive), pass: issuedPass };
}

export function reissueAccessPass(requestId: string, actorId: string): VamAccessPass & { rawToken: string } {
  const { store, vam } = getSlice();
  const req = vam.visitRequests.find((v) => v.id === requestId);
  if (!req) throw new Error('Visit request not found');
  if (req.status !== 'approved' && req.status !== 'checked_in') {
    throw new Error('Access pass can only be issued for approved visits');
  }
  const restriction = isPersonRestrictedForBuilding(vam, req.personId, req.buildingId);
  const activeEx = restriction ? findActiveExceptionForPerson(vam, req.personId, req.buildingId) : null;
  if (restriction && !activeEx) {
    const err: any = new Error('Person has an active access restriction for this building. Exceptional authorization is required.');
    err.statusCode = 403;
    throw err;
  }
  const pass = issueAccessPassInternal(store, vam, req, actorId);
  saveFallbackStore(store);
  return pass;
}

export function getPassForRequest(requestId: string): VamAccessPass | null {
  const { vam } = getSlice();
  const found = vam.accessPasses
    .filter((p) => p.visitRequestId === requestId)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))[0];
  if (!found) return null;
  const { tokenHash: _omit, ...pub } = found;
  return pub;
}

// ==============================================================================
// Server-Side QR Validation & Guard Entry / Exit Operations
// ==============================================================================
export function verifyQrOrReferenceToken(
  tokenOrRef: string,
  buildingId: string | undefined,
  actor: { id: string; fullName: string; ipAddress?: string },
  canViewSensitive: boolean
) {
  const { store, vam } = getSlice();
  const raw = String(tokenOrRef || '').trim();
  if (!raw) throw new Error('Token or reference code is required');

  const hashed = hashQrToken(raw);
  const pass = vam.accessPasses.find((p) => p.tokenHash === hashed);
  const reqByRef = !pass
    ? vam.visitRequests.find((v) => v.referenceCode.toUpperCase() === raw.toUpperCase())
    : vam.visitRequests.find((v) => v.id === pass.visitRequestId);

  if (!pass && !reqByRef) {
    vam.events.unshift({
      id: makeId('ev'),
      organizationId: DEFAULT_ORG_ID,
      eventType: 'qr_validation_failed',
      buildingId: buildingId || null,
      plateMismatch: false,
      result: 'denied',
      details: `Invalid QR token or reference code scanned`,
      isManualCorrection: false,
      actorUserId: actor.id,
      actorName: actor.fullName,
      ipAddress: actor.ipAddress || '127.0.0.1',
      createdAt: nowIso(),
    });
    saveFallbackStore(store);
    return { valid: false, reason: 'invalid_token', message: 'Invalid or unrecognized access pass' };
  }

  const req = reqByRef!;
  const person = vam.persons.find((p) => p.id === req.personId);
  const restriction = isPersonRestrictedForBuilding(vam, req.personId, buildingId || req.buildingId);
  const exceptionAuth = restriction
    ? findActiveExceptionForPerson(vam, req.personId, buildingId || req.buildingId)
    : null;

  if (buildingId && req.buildingId !== buildingId) {
    return {
      valid: false,
      reason: 'wrong_building',
      message: `Pass is authorized for ${req.buildingName || req.buildingId}, not this building`,
      request: enrichVisitRequest(vam, req, canViewSensitive),
    };
  }

  if (pass) {
    if (pass.status === 'revoked') {
      return { valid: false, reason: 'revoked', message: 'Access pass has been revoked', request: enrichVisitRequest(vam, req, canViewSensitive) };
    }
    if (pass.status === 'used' || pass.useCount >= pass.maxUses) {
      return { valid: false, reason: 'replay_prevented', message: 'Access pass has already been used', request: enrichVisitRequest(vam, req, canViewSensitive) };
    }
    if (new Date(pass.validUntil).getTime() < Date.now()) {
      pass.status = 'expired';
      saveFallbackStore(store);
      return { valid: false, reason: 'expired', message: 'Access pass has expired', request: enrichVisitRequest(vam, req, canViewSensitive) };
    }
  }

  if (req.status === 'rejected' || req.status === 'cancelled' || req.status === 'expired') {
    return { valid: false, reason: req.status, message: `Visit request is ${req.status}`, request: enrichVisitRequest(vam, req, canViewSensitive) };
  }

  if (restriction && !exceptionAuth) {
    vam.events.unshift({
      id: makeId('ev'),
      organizationId: req.organizationId,
      eventType: 'restricted_access_attempt',
      visitRequestId: req.id,
      referenceCode: req.referenceCode,
      personId: req.personId,
      personName: person?.fullName || req.personName,
      buildingId: buildingId || req.buildingId,
      buildingName: req.buildingName,
      passId: pass?.id || null,
      restrictionId: restriction.id,
      plateMismatch: false,
      result: 'denied',
      details: `Restricted individual attempted access verification. Required action: ${restriction.operationalAction}`,
      isManualCorrection: false,
      actorUserId: actor.id,
      actorName: actor.fullName,
      ipAddress: actor.ipAddress || '127.0.0.1',
      createdAt: nowIso(),
    });
    saveFallbackStore(store);
    return {
      valid: false,
      reason: 'restricted',
      message: 'ACCESS RESTRICTED',
      operationalAction: restriction.operationalAction,
      restrictionType: restriction.restrictionType,
      restrictionScope: restriction.scope,
      request: enrichVisitRequest(vam, req, canViewSensitive),
    };
  }

  vam.events.unshift({
    id: makeId('ev'),
    organizationId: req.organizationId,
    eventType: 'qr_validation_success',
    visitRequestId: req.id,
    referenceCode: req.referenceCode,
    personId: req.personId,
    personName: person?.fullName || req.personName,
    buildingId: buildingId || req.buildingId,
    buildingName: req.buildingName,
    passId: pass?.id || null,
    exceptionAuthId: exceptionAuth?.id || null,
    plateMismatch: false,
    result: 'success',
    details: exceptionAuth ? 'Valid pass with active exceptional access authorization' : 'Valid access pass verified',
    isManualCorrection: false,
    actorUserId: actor.id,
    actorName: actor.fullName,
    ipAddress: actor.ipAddress || '127.0.0.1',
    createdAt: nowIso(),
  });
  saveFallbackStore(store);

  return {
    valid: true,
    reason: exceptionAuth ? 'valid_exceptional' : 'valid',
    message: exceptionAuth ? 'Valid with exceptional access authorization' : 'Access pass verified',
    operationalAction: restriction?.operationalAction || null,
    exceptionAuth: exceptionAuth ? { id: exceptionAuth.id, validUntil: exceptionAuth.validUntil, purpose: exceptionAuth.purpose } : null,
    request: enrichVisitRequest(vam, req, canViewSensitive),
  };
}

export function registerVisitorEntry(
  input: {
    visitRequestId: string;
    entranceId?: string;
    observedPlate?: string;
    qrToken?: string;
    isManualCorrection?: boolean;
    correctionNote?: string;
  },
  actor: { id: string; fullName: string; ipAddress?: string },
  canViewSensitive: boolean
): { request: VamVisitRequest; event: VamVisitEvent; plateMismatch: boolean } {
  const { store, vam } = getSlice();
  const req = vam.visitRequests.find((v) => v.id === input.visitRequestId);
  if (!req) throw new Error('Visit request not found');
  if (req.status === 'checked_in') throw new Error('Visitor is already checked in');
  if (req.status === 'rejected' || req.status === 'cancelled' || req.status === 'expired') {
    throw new Error(`Cannot check in a ${req.status} visit`);
  }

  const person = vam.persons.find((p) => p.id === req.personId);
  const restriction = isPersonRestrictedForBuilding(vam, req.personId, req.buildingId);
  const exceptionAuth = restriction ? findActiveExceptionForPerson(vam, req.personId, req.buildingId) : null;

  if (restriction && !exceptionAuth) {
    const ev: VamVisitEvent = {
      id: makeId('ev'),
      organizationId: req.organizationId,
      eventType: 'restricted_access_attempt',
      visitRequestId: req.id,
      referenceCode: req.referenceCode,
      personId: req.personId,
      personName: person?.fullName || req.personName,
      buildingId: req.buildingId,
      buildingName: req.buildingName,
      restrictionId: restriction.id,
      plateMismatch: false,
      result: 'denied',
      details: `Entry denied due to active access restriction. Action: ${restriction.operationalAction}`,
      isManualCorrection: false,
      actorUserId: actor.id,
      actorName: actor.fullName,
      ipAddress: actor.ipAddress || '127.0.0.1',
      createdAt: nowIso(),
    };
    vam.events.unshift(ev);
    saveFallbackStore(store);
    const err: any = new Error(`ACCESS RESTRICTED: ${restriction.operationalAction}`);
    err.statusCode = 403;
    err.operationalAction = restriction.operationalAction;
    throw err;
  }

  // Validate pass replay if token provided
  let passId: string | null = null;
  if (input.qrToken) {
    const hashed = hashQrToken(input.qrToken);
    const pass = vam.accessPasses.find((p) => p.tokenHash === hashed && p.visitRequestId === req.id);
    if (!pass || pass.status !== 'active' || pass.useCount >= pass.maxUses) {
      const err: any = new Error('Invalid, expired, or already-used QR pass');
      err.statusCode = 400;
      throw err;
    }
    pass.useCount += 1;
    pass.status = pass.useCount >= pass.maxUses ? 'used' : 'active';
    passId = pass.id;
  } else {
    const activePass = vam.accessPasses.find((p) => p.visitRequestId === req.id && p.status === 'active');
    if (activePass) {
      activePass.useCount += 1;
      activePass.status = 'used';
      passId = activePass.id;
    }
  }

  if (exceptionAuth) {
    exceptionAuth.status = 'used';
    exceptionAuth.usedAt = nowIso();
  }

  const expectedPlate = req.vehiclePlate || null;
  const observedPlate = input.observedPlate ? String(input.observedPlate).trim() : null;
  const plateMismatch = Boolean(
    expectedPlate && observedPlate && normalizePlate(expectedPlate) !== normalizePlate(observedPlate)
  );

  const entrance = input.entranceId ? vam.entrances.find((e) => e.id === input.entranceId) : null;
  const ts = nowIso();
  req.status = 'checked_in';
  req.checkedInAt = ts;
  req.entranceId = entrance?.id || req.entranceId;
  req.updatedAt = ts;

  const event: VamVisitEvent = {
    id: makeId('ev'),
    organizationId: req.organizationId,
    eventType: input.isManualCorrection
      ? 'manual_correction'
      : exceptionAuth
      ? 'exceptional_entry'
      : 'visitor_entry',
    visitRequestId: req.id,
    referenceCode: req.referenceCode,
    personId: req.personId,
    personName: person?.fullName || req.personName,
    buildingId: req.buildingId,
    buildingName: req.buildingName,
    entranceId: entrance?.id || null,
    entranceName: entrance?.name || null,
    vehicleId: req.vehicleId || null,
    expectedPlate,
    observedPlate,
    plateMismatch,
    passId,
    restrictionId: restriction?.id || null,
    exceptionAuthId: exceptionAuth?.id || null,
    result: plateMismatch ? 'warning' : 'success',
    details: plateMismatch
      ? `Entry recorded with license plate mismatch (expected ${expectedPlate}, observed ${observedPlate})`
      : exceptionAuth
      ? 'Exceptional entry recorded under approved authorization'
      : 'Visitor checked in',
    isManualCorrection: Boolean(input.isManualCorrection),
    correctionNote: input.correctionNote || null,
    actorUserId: actor.id,
    actorName: actor.fullName,
    ipAddress: actor.ipAddress || '127.0.0.1',
    createdAt: ts,
  };
  vam.events.unshift(event);

  if (plateMismatch) {
    vam.events.unshift({
      ...event,
      id: makeId('ev'),
      eventType: 'plate_mismatch',
      details: `Plate mismatch detected: expected ${expectedPlate}, observed ${observedPlate}`,
      result: 'warning',
    });
  }

  saveFallbackStore(store);
  return { request: enrichVisitRequest(vam, req, canViewSensitive), event, plateMismatch };
}

export function registerVisitorExit(
  input: {
    visitRequestId: string;
    entranceId?: string;
    observedPlate?: string;
    isManualCorrection?: boolean;
    correctionNote?: string;
  },
  actor: { id: string; fullName: string; ipAddress?: string },
  canViewSensitive: boolean
): { request: VamVisitRequest; event: VamVisitEvent } {
  const { store, vam } = getSlice();
  const req = vam.visitRequests.find((v) => v.id === input.visitRequestId);
  if (!req) throw new Error('Visit request not found');
  if (req.status !== 'checked_in') throw new Error('Visitor is not currently checked in');

  const person = vam.persons.find((p) => p.id === req.personId);
  const entrance = input.entranceId ? vam.entrances.find((e) => e.id === input.entranceId) : null;
  const ts = nowIso();
  req.status = 'checked_out';
  req.checkedOutAt = ts;
  req.updatedAt = ts;

  const event: VamVisitEvent = {
    id: makeId('ev'),
    organizationId: req.organizationId,
    eventType: input.isManualCorrection ? 'manual_correction' : 'visitor_exit',
    visitRequestId: req.id,
    referenceCode: req.referenceCode,
    personId: req.personId,
    personName: person?.fullName || req.personName,
    buildingId: req.buildingId,
    buildingName: req.buildingName,
    entranceId: entrance?.id || null,
    entranceName: entrance?.name || null,
    vehicleId: req.vehicleId || null,
    expectedPlate: req.vehiclePlate || null,
    observedPlate: input.observedPlate || null,
    plateMismatch: false,
    result: 'success',
    details: input.isManualCorrection ? `Manual exit correction: ${input.correctionNote || ''}` : 'Visitor checked out',
    isManualCorrection: Boolean(input.isManualCorrection),
    correctionNote: input.correctionNote || null,
    actorUserId: actor.id,
    actorName: actor.fullName,
    ipAddress: actor.ipAddress || '127.0.0.1',
    createdAt: ts,
  };
  vam.events.unshift(event);
  saveFallbackStore(store);
  return { request: enrichVisitRequest(vam, req, canViewSensitive), event };
}

export function listEvents(options: {
  eventType?: string;
  buildingId?: string;
  vehicleOnly?: boolean;
  search?: string;
  limit?: number;
}): VamVisitEvent[] {
  const { vam } = getSlice();
  const q = String(options.search || '').trim().toLowerCase();
  const limit = Math.min(2000, Math.max(1, Number(options.limit || 250)));
  return vam.events
    .filter((e) => {
      if (options.vehicleOnly && !['vehicle_entry', 'vehicle_exit', 'plate_mismatch'].includes(e.eventType) && !e.observedPlate && !e.expectedPlate) {
        return false;
      }
      if (options.eventType && options.eventType !== 'all' && e.eventType !== options.eventType) return false;
      if (options.buildingId && options.buildingId !== 'all' && e.buildingId !== options.buildingId) return false;
      if (q) {
        const hay = [e.personName, e.referenceCode, e.buildingName, e.expectedPlate, e.observedPlate, e.details, e.actorName]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .slice(0, limit);
}

// ==============================================================================
// Access Restrictions & Exceptional Authorizations
// ==============================================================================
export function listRestrictions(options: {
  status?: string;
  search?: string;
  canViewReason: boolean;
}): VamAccessRestriction[] {
  const { vam } = getSlice();
  const q = String(options.search || '').trim().toLowerCase();
  return vam.restrictions
    .filter((r) => {
      if (options.status && options.status !== 'all' && r.status !== options.status) return false;
      if (q) {
        const person = vam.persons.find((p) => p.id === r.personId);
        const hay = [person?.fullName, person?.company, r.operationalAction, r.restrictionType, r.scope]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
    .map((r) => sanitizeRestrictionForUser(vam, r, options.canViewReason));
}

export function listRestrictionHistory(canViewReason: boolean): VamRestrictionHistoryEntry[] {
  const { vam } = getSlice();
  return vam.restrictionHistory.slice(0, 500).map((h) => {
    const person = vam.persons.find((p) => p.id === h.personId);
    return {
      ...h,
      personName: person?.fullName || 'Unknown',
      notes: canViewReason ? h.notes || null : h.notes ? '[Confidential detail hidden]' : null,
    };
  });
}

export function createRestriction(
  input: {
    personId: string;
    restrictionType: 'temporary' | 'permanent';
    scope: 'building' | 'organization';
    buildingIds?: string[];
    startDate: string;
    endDate?: string;
    reasonCategory: string;
    confidentialReason?: string;
    operationalAction: string;
    autoApprove?: boolean;
  },
  actor: { id: string; fullName: string },
  canViewReason: boolean
): VamAccessRestriction {
  const { store, vam } = getSlice();
  const person = vam.persons.find((p) => p.id === input.personId);
  if (!person) throw new Error('Person not found');
  if (input.restrictionType === 'temporary' && !input.endDate) {
    throw new Error('End date is required for temporary restrictions');
  }

  const ts = nowIso();
  const status = input.autoApprove ? 'active' : 'pending_approval';
  const restriction: VamAccessRestriction = {
    id: makeId('rst'),
    organizationId: person.organizationId || DEFAULT_ORG_ID,
    personId: person.id,
    personName: person.fullName,
    restrictionType: input.restrictionType,
    scope: input.scope,
    buildingIds: input.scope === 'building' ? input.buildingIds || [] : [],
    startDate: input.startDate || ts.slice(0, 10),
    endDate: input.restrictionType === 'temporary' ? input.endDate || null : null,
    reasonCategory: input.reasonCategory || 'security_policy',
    confidentialReason: input.confidentialReason || '',
    operationalAction: input.operationalAction || 'Deny entry and contact Security Supervisor immediately.',
    supportingDocs: [],
    requestedBy: actor.id,
    requestedByName: actor.fullName,
    approvedBy: input.autoApprove ? actor.id : null,
    approvedByName: input.autoApprove ? actor.fullName : null,
    approvedAt: input.autoApprove ? ts : null,
    status,
    createdAt: ts,
    updatedAt: ts,
  };
  vam.restrictions.unshift(restriction);
  vam.restrictionHistory.unshift({
    id: makeId('rh'),
    restrictionId: restriction.id,
    personId: person.id,
    action: 'created',
    previousStatus: null,
    newStatus: status,
    notes: input.confidentialReason || undefined,
    actorUserId: actor.id,
    actorName: actor.fullName,
    createdAt: ts,
  });
  saveFallbackStore(store);
  return sanitizeRestrictionForUser(vam, restriction, canViewReason);
}

export function transitionRestriction(
  restrictionId: string,
  action: 'approve' | 'suspend' | 'resume' | 'cancel' | 'extend',
  payload: { endDate?: string; notes?: string },
  actor: { id: string; fullName: string },
  canViewReason: boolean
): VamAccessRestriction {
  const { store, vam } = getSlice();
  const r = vam.restrictions.find((x) => x.id === restrictionId);
  if (!r) throw new Error('Access restriction not found');
  const prev = r.status;
  const ts = nowIso();

  if (action === 'approve') {
    r.status = 'active';
    r.approvedBy = actor.id;
    r.approvedByName = actor.fullName;
    r.approvedAt = ts;
  } else if (action === 'suspend') {
    r.status = 'suspended';
  } else if (action === 'resume') {
    r.status = 'active';
  } else if (action === 'cancel') {
    r.status = 'cancelled';
  } else if (action === 'extend') {
    if (!payload.endDate) throw new Error('New end date is required');
    r.restrictionType = 'temporary';
    r.endDate = payload.endDate;
    if (r.status === 'expired') r.status = 'active';
  }
  r.updatedAt = ts;

  const actionMap = {
    approve: 'approved',
    suspend: 'suspended',
    resume: 'resumed',
    cancel: 'cancelled',
    extend: 'extended',
  } as const;

  vam.restrictionHistory.unshift({
    id: makeId('rh'),
    restrictionId: r.id,
    personId: r.personId,
    action: actionMap[action],
    previousStatus: prev,
    newStatus: r.status,
    notes: payload.notes || (action === 'extend' ? `Extended until ${payload.endDate}` : undefined),
    actorUserId: actor.id,
    actorName: actor.fullName,
    createdAt: ts,
  });

  saveFallbackStore(store);
  return sanitizeRestrictionForUser(vam, r, canViewReason);
}

export function createExceptionalAuthorization(
  input: {
    restrictionId: string;
    buildingId: string;
    validFrom: string;
    validUntil: string;
    purpose: string;
    conditions?: string;
  },
  actor: { id: string; fullName: string; ipAddress?: string }
): VamExceptionalAuthorization {
  const { store, vam } = getSlice();
  const r = vam.restrictions.find((x) => x.id === input.restrictionId);
  if (!r) throw new Error('Restriction not found');
  const person = vam.persons.find((p) => p.id === r.personId);
  const bldg = vam.buildings.find((b) => b.id === input.buildingId);
  if (!bldg) throw new Error('Building not found');

  const ts = nowIso();
  const auth: VamExceptionalAuthorization = {
    id: makeId('exa'),
    restrictionId: r.id,
    personId: r.personId,
    personName: person?.fullName || r.personName,
    buildingId: bldg.id,
    buildingName: bldg.name,
    validFrom: new Date(input.validFrom).toISOString(),
    validUntil: new Date(input.validUntil).toISOString(),
    purpose: String(input.purpose || '').trim(),
    conditions: input.conditions ? String(input.conditions).trim() : null,
    requestedBy: actor.id,
    approvedBy: actor.id,
    approvedByName: actor.fullName,
    status: 'active',
    createdAt: ts,
  };
  vam.exceptionalAuthorizations.unshift(auth);
  vam.restrictionHistory.unshift({
    id: makeId('rh'),
    restrictionId: r.id,
    personId: r.personId,
    action: 'exception_authorized',
    previousStatus: r.status,
    newStatus: r.status,
    notes: `Exceptional access authorized for ${bldg.name} until ${auth.validUntil}`,
    actorUserId: actor.id,
    actorName: actor.fullName,
    createdAt: ts,
  });
  vam.events.unshift({
    id: makeId('ev'),
    organizationId: r.organizationId,
    eventType: 'exceptional_access_granted',
    personId: r.personId,
    personName: person?.fullName || r.personName,
    buildingId: bldg.id,
    buildingName: bldg.name,
    restrictionId: r.id,
    exceptionAuthId: auth.id,
    plateMismatch: false,
    result: 'warning',
    details: `Exceptional access authorized for ${bldg.name}: ${auth.purpose}`,
    isManualCorrection: false,
    actorUserId: actor.id,
    actorName: actor.fullName,
    ipAddress: actor.ipAddress || '127.0.0.1',
    createdAt: ts,
  });
  saveFallbackStore(store);
  return auth;
}

export function listExceptionalAuthorizations(): VamExceptionalAuthorization[] {
  const { vam } = getSlice();
  return vam.exceptionalAuthorizations.slice(0, 200);
}

// ==============================================================================
// Visitor Vehicles
// ==============================================================================
export function listVehicles(search?: string): VamVehicle[] {
  const { vam } = getSlice();
  const q = String(search || '').trim().toLowerCase();
  const normQ = normalizePlate(search || '');
  return vam.vehicles
    .filter((veh) => {
      if (!q) return true;
      const p = vam.persons.find((x) => x.id === veh.personId);
      return (
        veh.normalizedPlate.includes(normQ) ||
        veh.licensePlate.toLowerCase().includes(q) ||
        (veh.makeModel || '').toLowerCase().includes(q) ||
        (p?.fullName || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
    .map((veh) => {
      const p = vam.persons.find((x) => x.id === veh.personId);
      const evs = vam.events.filter((e) => e.vehicleId === veh.id || (e.expectedPlate && normalizePlate(e.expectedPlate) === veh.normalizedPlate));
      return {
        ...veh,
        personName: p?.fullName || null,
        visitCount: vam.visitRequests.filter((v) => v.vehicleId === veh.id || (v.vehiclePlate && normalizePlate(v.vehiclePlate) === veh.normalizedPlate)).length,
        lastAccessAt: evs[0]?.createdAt || null,
      };
    });
}

export function saveVehicle(input: Partial<VamVehicle>, actorId: string): VamVehicle {
  const { store, vam } = getSlice();
  const plate = String(input.licensePlate || '').trim();
  if (!plate) throw new Error('License plate is required');
  const norm = normalizePlate(plate);
  const ts = nowIso();

  if (input.id) {
    const existing = vam.vehicles.find((v) => v.id === input.id);
    if (!existing) throw new Error('Vehicle not found');
    existing.licensePlate = plate;
    existing.normalizedPlate = norm;
    existing.makeModel = input.makeModel !== undefined ? String(input.makeModel).trim() : existing.makeModel;
    existing.color = input.color !== undefined ? String(input.color).trim() : existing.color;
    existing.personId = input.personId !== undefined ? input.personId || null : existing.personId;
    existing.parkingAuthorized = input.parkingAuthorized !== undefined ? Boolean(input.parkingAuthorized) : existing.parkingAuthorized;
    existing.notes = input.notes !== undefined ? String(input.notes).trim() : existing.notes;
    existing.updatedAt = ts;
    saveFallbackStore(store);
    return existing;
  }

  const created: VamVehicle = {
    id: makeId('veh'),
    organizationId: input.organizationId || DEFAULT_ORG_ID,
    licensePlate: plate,
    normalizedPlate: norm,
    makeModel: input.makeModel ? String(input.makeModel).trim() : '',
    color: input.color ? String(input.color).trim() : '',
    personId: input.personId || null,
    parkingAuthorized: Boolean(input.parkingAuthorized),
    notes: input.notes ? String(input.notes).trim() : null,
    createdBy: actorId,
    createdAt: ts,
    updatedAt: ts,
  };
  vam.vehicles.unshift(created);
  saveFallbackStore(store);
  return created;
}

export function recordVehicleAccess(
  input: {
    vehicleId: string;
    direction: 'entry' | 'exit';
    buildingId: string;
    entranceId?: string;
    observedPlate?: string;
    visitRequestId?: string;
  },
  actor: { id: string; fullName: string; ipAddress?: string }
): { event: VamVisitEvent; plateMismatch: boolean } {
  const { store, vam } = getSlice();
  const veh = vam.vehicles.find((v) => v.id === input.vehicleId);
  if (!veh) throw new Error('Vehicle not found');
  const bldg = vam.buildings.find((b) => b.id === input.buildingId);
  const entrance = input.entranceId ? vam.entrances.find((e) => e.id === input.entranceId) : null;
  const person = veh.personId ? vam.persons.find((p) => p.id === veh.personId) : null;

  const observed = input.observedPlate ? String(input.observedPlate).trim() : veh.licensePlate;
  const plateMismatch = normalizePlate(observed) !== veh.normalizedPlate;

  const event: VamVisitEvent = {
    id: makeId('ev'),
    organizationId: veh.organizationId,
    eventType: plateMismatch ? 'plate_mismatch' : input.direction === 'entry' ? 'vehicle_entry' : 'vehicle_exit',
    visitRequestId: input.visitRequestId || null,
    personId: person?.id || null,
    personName: person?.fullName || null,
    buildingId: bldg?.id || input.buildingId,
    buildingName: bldg?.name || input.buildingId,
    entranceId: entrance?.id || null,
    entranceName: entrance?.name || null,
    vehicleId: veh.id,
    expectedPlate: veh.licensePlate,
    observedPlate: observed,
    plateMismatch,
    result: plateMismatch ? 'warning' : 'success',
    details: plateMismatch
      ? `Vehicle ${input.direction} plate mismatch! Expected ${veh.licensePlate}, observed ${observed}`
      : `Vehicle ${input.direction}: ${veh.licensePlate}`,
    isManualCorrection: false,
    actorUserId: actor.id,
    actorName: actor.fullName,
    ipAddress: actor.ipAddress || '127.0.0.1',
    createdAt: nowIso(),
  };
  vam.events.unshift(event);
  saveFallbackStore(store);
  return { event, plateMismatch };
}

// ==============================================================================
// Dashboard Summary & Email Report Bundle Data
// ==============================================================================
export function getDashboardSummary(filters: {
  dateFrom?: string;
  dateTo?: string;
  localToday?: string;
  buildingId?: string;
  departmentId?: string;
  host?: string;
  status?: string;
  allowedBuildingIds?: string[];
  canViewSensitive: boolean;
}): VamDashboardSummary {
  const { vam } = getSlice();
  const today =
    filters.localToday && /^\d{4}-\d{2}-\d{2}$/.test(filters.localToday)
      ? filters.localToday
      : new Date().toISOString().slice(0, 10);

  const filteredVisits = vam.visitRequests.filter((v) => {
    if (filters.allowedBuildingIds && filters.allowedBuildingIds.length > 0) {
      if (!filters.allowedBuildingIds.includes(v.buildingId)) return false;
    }
    if (filters.dateFrom && v.visitDate < filters.dateFrom) return false;
    if (filters.dateTo && v.visitDate > filters.dateTo) return false;
    if (filters.buildingId && filters.buildingId !== 'all' && v.buildingId !== filters.buildingId) return false;
    if (filters.departmentId && filters.departmentId !== 'all' && v.departmentId !== filters.departmentId) return false;
    if (filters.host && !v.hostName.toLowerCase().includes(filters.host.toLowerCase())) return false;
    if (filters.status && filters.status !== 'all' && v.status !== filters.status) return false;
    return true;
  });

  const todayVisits = filteredVisits.filter((v) => v.visitDate === today);
  const todayActiveVisits = todayVisits.filter(
    (v) => v.status !== 'rejected' && v.status !== 'cancelled' && v.status !== 'expired'
  );
  const todayVehicles = todayActiveVisits.filter((v) => Boolean(v.hasVehicle || (v.vehiclePlate && v.vehiclePlate.trim())));
  const todayVehiclesWithPlateCount = todayVehicles.filter((v) => Boolean(v.vehiclePlate && v.vehiclePlate.trim())).length;
  const todayVehiclesWithoutPlateCount = todayVehicles.length - todayVehiclesWithPlateCount;
  const currentlyInsideList = filteredVisits
    .filter((v) => v.status === 'checked_in')
    .map((v) => enrichVisitRequest(vam, v, filters.canViewSensitive));

  const missingExitRecords = filteredVisits.filter(
    (v) => v.status === 'checked_in' && v.visitDate < today
  ).length;

  const byBuilding = vam.buildings
    .filter((b) => !filters.allowedBuildingIds || filters.allowedBuildingIds.length === 0 || filters.allowedBuildingIds.includes(b.id))
    .map((b) => ({
      buildingId: b.id,
      buildingName: b.name,
      total: filteredVisits.filter((v) => v.buildingId === b.id).length,
      inside: filteredVisits.filter((v) => v.buildingId === b.id && v.status === 'checked_in').length,
    }));

  const statusCounts: Record<string, number> = {};
  for (const v of filteredVisits) {
    statusCounts[v.status] = (statusCounts[v.status] || 0) + 1;
  }
  const byStatus = Object.entries(statusCounts).map(([status, count]) => ({ status, count }));

  const deptCounts: Record<string, number> = {};
  for (const v of filteredVisits) {
    const key = v.departmentName || 'Unassigned';
    deptCounts[key] = (deptCounts[key] || 0) + 1;
  }
  const byDepartment = Object.entries(deptCounts).map(([departmentName, count]) => ({ departmentName, count }));

  return {
    todayTotalVisits: todayVisits.length,
    todayVehiclesCount: todayVehicles.length,
    todayVehiclesWithPlateCount,
    todayVehiclesWithoutPlateCount,
    currentlyInside: currentlyInsideList.length,
    pendingApprovals: filteredVisits.filter((v) => v.status === 'pending_approval').length,
    approvedVisits: filteredVisits.filter((v) => v.status === 'approved').length,
    rejectedVisits: filteredVisits.filter((v) => v.status === 'rejected').length,
    expiredPasses: vam.accessPasses.filter((p) => p.status === 'expired').length,
    activeRestrictions: vam.restrictions.filter((r) => r.status === 'active').length,
    unscheduledVisits: filteredVisits.filter((v) => v.isUnscheduled).length,
    missingExitRecords,
    byBuilding,
    byStatus,
    byDepartment,
    recentEvents: vam.events.slice(0, 15),
    peopleInsideList: currentlyInsideList.slice(0, 15),
  };
}

export function getVamReportData(reportType: string) {
  const { vam } = getSlice();
  const today = new Date().toISOString().slice(0, 10);
  switch (reportType) {
    case 'vam_people_inside':
      return vam.visitRequests
        .filter((v) => v.status === 'checked_in')
        .map((v) => enrichVisitRequest(vam, v, false));
    case 'vam_unscheduled':
      return vam.visitRequests
        .filter((v) => v.isUnscheduled)
        .map((v) => enrichVisitRequest(vam, v, false));
    case 'vam_restrictions':
      return vam.restrictions.map((r) => sanitizeRestrictionForUser(vam, r, false));
    case 'vam_failed_access':
      return vam.events.filter((e) => e.result === 'denied' || e.eventType === 'qr_validation_failed' || e.eventType === 'restricted_access_attempt');
    case 'vam_exceptions':
      return vam.exceptionalAuthorizations;
    case 'vam_entry_exit':
      return vam.events.slice(0, 200);
    case 'vam_daily_visitors':
    default:
      return vam.visitRequests
        .filter((v) => v.visitDate === today || v.createdAt.slice(0, 10) === today)
        .map((v) => enrichVisitRequest(vam, v, false));
  }
}
