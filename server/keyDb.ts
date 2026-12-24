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
  KeyAccessPolicy,
  KeyCategory,
  KeyCheckout,
  KeyClassification,
  KeyDashboardSummary,
  KeyEvent,
  KeyEventType,
  KeyItem,
  KeyRequest,
  KeyStatus,
  KeyStorageLocation,
} from '../src/types/keys';

interface KeyStoreSlice {
  categories: KeyCategory[];
  storageLocations: KeyStorageLocation[];
  keys: KeyItem[];
  policies: KeyAccessPolicy[];
  requests: KeyRequest[];
  checkouts: KeyCheckout[];
  events: KeyEvent[];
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

function defaultCategories(): KeyCategory[] {
  const ts = nowIso();
  return [
    { id: 'key-cat-office', name: 'Office Keys', nameFa: 'کلیدهای اداری', code: 'OFF', isRestrictedDefault: false, requiresApprovalDefault: false, maxCheckoutHoursDefault: 12, isActive: true, createdAt: ts, updatedAt: ts },
    { id: 'key-cat-server', name: 'Server Room Keys', nameFa: 'کلید اتاق سرور', code: 'SRV', isRestrictedDefault: true, requiresApprovalDefault: true, maxCheckoutHoursDefault: 2, isActive: true, createdAt: ts, updatedAt: ts },
    { id: 'key-cat-dc', name: 'Data Center Keys', nameFa: 'کلید دیتاسنتر', code: 'DC', isRestrictedDefault: true, requiresApprovalDefault: true, maxCheckoutHoursDefault: 2, isActive: true, createdAt: ts, updatedAt: ts },
    { id: 'key-cat-warehouse', name: 'Warehouse Keys', nameFa: 'کلید انبار', code: 'WH', isRestrictedDefault: false, requiresApprovalDefault: true, maxCheckoutHoursDefault: 8, isActive: true, createdAt: ts, updatedAt: ts },
    { id: 'key-cat-meeting', name: 'Meeting Room Keys', nameFa: 'کلید اتاق جلسات', code: 'MTG', isRestrictedDefault: false, requiresApprovalDefault: false, maxCheckoutHoursDefault: 6, isActive: true, createdAt: ts, updatedAt: ts },
    { id: 'key-cat-restricted', name: 'Restricted Area Keys', nameFa: 'کلید نواحی محدود', code: 'RST', isRestrictedDefault: true, requiresApprovalDefault: true, maxCheckoutHoursDefault: 4, isActive: true, createdAt: ts, updatedAt: ts },
    { id: 'key-cat-emergency', name: 'Emergency Keys', nameFa: 'کلیدهای اضطراری', code: 'EMG', isRestrictedDefault: true, requiresApprovalDefault: false, maxCheckoutHoursDefault: 2, isActive: true, createdAt: ts, updatedAt: ts },
    { id: 'key-cat-master', name: 'Master Keys', nameFa: 'کلیدهای مادر (Master)', code: 'MST', isRestrictedDefault: true, requiresApprovalDefault: true, maxCheckoutHoursDefault: 1, isActive: true, createdAt: ts, updatedAt: ts },
  ];
}

function getSlice(): { store: any; keyStore: KeyStoreSlice } {
  const store = loadFallbackStore() as any;
  if (!store.key_store || typeof store.key_store !== 'object') {
    store.key_store = {
      categories: defaultCategories(),
      storageLocations: [],
      keys: [],
      policies: [],
      requests: [],
      checkouts: [],
      events: [],
    };
    saveFallbackStore(store);
  }
  const keyStore = store.key_store as KeyStoreSlice;
  if (!Array.isArray(keyStore.categories) || keyStore.categories.length === 0) keyStore.categories = defaultCategories();
  if (!Array.isArray(keyStore.storageLocations)) keyStore.storageLocations = [];
  if (!Array.isArray(keyStore.keys)) keyStore.keys = [];
  if (!Array.isArray(keyStore.policies)) keyStore.policies = [];
  if (!Array.isArray(keyStore.requests)) keyStore.requests = [];
  if (!Array.isArray(keyStore.checkouts)) keyStore.checkouts = [];
  if (!Array.isArray(keyStore.events)) keyStore.events = [];
  return { store, keyStore };
}

function persist(store: any) {
  saveFallbackStore(store);
}

export async function initKeyTables(): Promise<void> {
  getSlice();
  if (!isPostgresConnected()) return;
  const pool = getPgPool();
  if (!pool) return;
  const migPath = path.resolve(process.cwd(), 'backend/migrations/005_patrol_and_key_management.sql');
  if (!fs.existsSync(migPath)) return;
  const sql = fs.readFileSync(migPath, 'utf8');
  await pool.query(sql);
}

export function recordKeyAudit(params: {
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
      category: 'key_management',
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

function isSensitiveKey(k: KeyItem): boolean {
  return k.isMasterKey || k.securityClassification === 'master' || k.securityClassification === 'high_security' || k.securityClassification === 'restricted';
}

export async function getKeyMetadataData() {
  const vamMeta = await getVamMetadataData();
  const users = await getAllUsers().catch(() => []);
  const { keyStore } = getSlice();
  return {
    organizations: vamMeta.organizations || [],
    buildings: vamMeta.buildings || [],
    departments: vamMeta.departments || [],
    users: (users || []).map((u: any) => ({
      id: u.id,
      username: u.username,
      fullName: u.fullName || u.username,
      role: u.role || 'user',
    })),
    categories: keyStore.categories,
    storageLocations: keyStore.storageLocations,
  };
}

// Categories & Storage Locations
export function upsertCategory(input: Partial<KeyCategory> & { name: string; code: string }): KeyCategory {
  const { store, keyStore } = getSlice();
  const ts = nowIso();
  if (!input.name?.trim() || !input.code?.trim()) throw new Error('Category name and code are required');
  if (input.id) {
    const existing = keyStore.categories.find((c) => c.id === input.id);
    if (!existing) throw new Error('Category not found');
    existing.name = input.name.trim();
    existing.nameFa = (input.nameFa ?? existing.nameFa).trim();
    existing.isRestrictedDefault = input.isRestrictedDefault !== undefined ? Boolean(input.isRestrictedDefault) : existing.isRestrictedDefault;
    existing.requiresApprovalDefault = input.requiresApprovalDefault !== undefined ? Boolean(input.requiresApprovalDefault) : existing.requiresApprovalDefault;
    existing.maxCheckoutHoursDefault = Math.max(1, Number(input.maxCheckoutHoursDefault ?? existing.maxCheckoutHoursDefault));
    existing.isActive = input.isActive !== undefined ? Boolean(input.isActive) : existing.isActive;
    existing.updatedAt = ts;
    persist(store);
    return existing;
  }
  const cat: KeyCategory = {
    id: makeId('key-cat'),
    name: input.name.trim(),
    nameFa: (input.nameFa || input.name).trim(),
    code: input.code.trim().toUpperCase(),
    isRestrictedDefault: Boolean(input.isRestrictedDefault),
    requiresApprovalDefault: Boolean(input.requiresApprovalDefault),
    maxCheckoutHoursDefault: Math.max(1, Number(input.maxCheckoutHoursDefault || 8)),
    isActive: true,
    createdAt: ts,
    updatedAt: ts,
  };
  keyStore.categories.push(cat);
  persist(store);
  return cat;
}

export async function listStorageLocations(allowedBuildingIds?: string[] | null): Promise<KeyStorageLocation[]> {
  const { keyStore } = getSlice();
  const meta = await getVamMetadataData();
  const bMap = new Map(meta.buildings.map((b) => [b.id, b.nameFa || b.name]));
  return keyStore.storageLocations
    .filter((s) => !allowedBuildingIds || allowedBuildingIds.includes(s.buildingId))
    .map((s) => ({ ...s, buildingName: bMap.get(s.buildingId) || s.buildingId }));
}

export function upsertStorageLocation(
  input: Partial<KeyStorageLocation> & { name: string; buildingId: string; organizationId: string }
): KeyStorageLocation {
  const { store, keyStore } = getSlice();
  const ts = nowIso();
  if (!input.name?.trim() || !input.buildingId?.trim()) throw new Error('Storage name and building are required');
  if (input.id) {
    const existing = keyStore.storageLocations.find((s) => s.id === input.id);
    if (!existing) throw new Error('Storage location not found');
    existing.name = input.name.trim();
    existing.buildingId = input.buildingId;
    existing.physicalLocation = (input.physicalLocation ?? existing.physicalLocation).trim();
    existing.responsibleDepartmentName = (input.responsibleDepartmentName ?? existing.responsibleDepartmentName).trim();
    if (Array.isArray(input.authorizedCustodians)) existing.authorizedCustodians = input.authorizedCustodians;
    existing.operationalStatus = (input.operationalStatus || existing.operationalStatus) as any;
    existing.managementMode = 'manual'; // Never claim sensor integration without hardware
    existing.updatedAt = ts;
    persist(store);
    return existing;
  }
  const loc: KeyStorageLocation = {
    id: makeId('key-loc'),
    name: input.name.trim(),
    organizationId: input.organizationId || 'org-default',
    buildingId: input.buildingId,
    physicalLocation: (input.physicalLocation || '').trim(),
    responsibleDepartmentId: input.responsibleDepartmentId || null,
    responsibleDepartmentName: (input.responsibleDepartmentName || '').trim(),
    authorizedCustodians: Array.isArray(input.authorizedCustodians) ? input.authorizedCustodians : [],
    managementMode: 'manual',
    operationalStatus: 'active',
    createdAt: ts,
    updatedAt: ts,
  };
  keyStore.storageLocations.unshift(loc);
  persist(store);
  return loc;
}

// Keys Registry
export async function listKeys(filters: {
  buildingId?: string;
  categoryId?: string;
  status?: string;
  canViewRestricted: boolean;
  allowedBuildingIds?: string[] | null;
}): Promise<KeyItem[]> {
  const { keyStore } = getSlice();
  const meta = await getVamMetadataData();
  const bMap = new Map(meta.buildings.map((b) => [b.id, b.nameFa || b.name]));
  const cMap = new Map(keyStore.categories.map((c) => [c.id, c]));
  const lMap = new Map(keyStore.storageLocations.map((l) => [l.id, l.name]));

  return keyStore.keys
    .filter((k) => {
      if (filters.allowedBuildingIds && !filters.allowedBuildingIds.includes(k.buildingId)) return false;
      if (!filters.canViewRestricted && isSensitiveKey(k)) return false;
      if (filters.buildingId && filters.buildingId !== 'all' && k.buildingId !== filters.buildingId) return false;
      if (filters.categoryId && filters.categoryId !== 'all' && k.categoryId !== filters.categoryId) return false;
      if (filters.status && filters.status !== 'all' && k.status !== filters.status) return false;
      return true;
    })
    .map((k) => {
      const activeCo = keyStore.checkouts.find((co) => co.keyId === k.id && co.status === 'active');
      const cat = cMap.get(k.categoryId);
      return {
        ...k,
        buildingName: bMap.get(k.buildingId) || k.buildingId,
        categoryName: cat?.name || k.categoryId,
        categoryNameFa: cat?.nameFa || cat?.name || k.categoryId,
        storageLocationName: k.storageLocationId ? lMap.get(k.storageLocationId) || k.storageLocationId : '',
        activeCheckoutId: activeCo?.id || null,
        currentCustodianName: activeCo?.receivingPersonName || null,
        expectedReturnAt: activeCo?.expectedReturnAt || null,
      };
    });
}

export function upsertKey(
  input: Partial<KeyItem> & { name: string; categoryId: string; buildingId: string; organizationId: string },
  actor: string
): KeyItem {
  const { store, keyStore } = getSlice();
  const ts = nowIso();
  if (!input.name?.trim() || !input.categoryId || !input.buildingId) {
    throw new Error('Key name, category, and building are required');
  }
  const cat = keyStore.categories.find((c) => c.id === input.categoryId);
  if (!cat) throw new Error('Invalid key category');

  if (input.id) {
    const existing = keyStore.keys.find((k) => k.id === input.id);
    if (!existing) throw new Error('Key not found');
    existing.name = input.name.trim();
    existing.categoryId = input.categoryId;
    existing.buildingId = input.buildingId;
    existing.floorZone = (input.floorZone ?? existing.floorZone).trim();
    existing.roomArea = (input.roomArea ?? existing.roomArea).trim();
    existing.accessPointDescription = (input.accessPointDescription ?? existing.accessPointDescription).trim();
    existing.internalIdCode = (input.internalIdCode ?? existing.internalIdCode).trim();
    existing.storageLocationId = input.storageLocationId !== undefined ? input.storageLocationId : existing.storageLocationId;
    existing.keySetLabel = (input.keySetLabel ?? existing.keySetLabel).trim();
    existing.isMasterKey = input.isMasterKey !== undefined ? Boolean(input.isMasterKey) : existing.isMasterKey;
    existing.securityClassification = (input.securityClassification || existing.securityClassification) as KeyClassification;
    existing.allowMultipleCheckouts = input.allowMultipleCheckouts !== undefined ? Boolean(input.allowMultipleCheckouts) : existing.allowMultipleCheckouts;
    if (input.status) existing.status = input.status;
    existing.notes = (input.notes ?? existing.notes).trim();
    existing.updatedAt = ts;
    persist(store);
    return existing;
  }

  const isMaster = Boolean(input.isMasterKey || cat.code === 'MST');
  const keyItem: KeyItem = {
    id: makeId('key'),
    referenceCode: makeRefCode(isMaster ? 'MST' : 'KEY'),
    name: input.name.trim(),
    categoryId: input.categoryId,
    organizationId: input.organizationId || 'org-default',
    buildingId: input.buildingId,
    floorZone: (input.floorZone || '').trim(),
    roomArea: (input.roomArea || '').trim(),
    accessPointDescription: (input.accessPointDescription || '').trim(),
    internalIdCode: (input.internalIdCode || '').trim(),
    storageLocationId: input.storageLocationId || null,
    keySetLabel: (input.keySetLabel || '').trim(),
    isMasterKey: isMaster,
    securityClassification: isMaster ? 'master' : (input.securityClassification || (cat.isRestrictedDefault ? 'restricted' : 'standard')),
    allowMultipleCheckouts: Boolean(input.allowMultipleCheckouts),
    status: 'available',
    notes: (input.notes || '').trim(),
    createdBy: actor,
    createdAt: ts,
    updatedAt: ts,
  };
  keyStore.keys.unshift(keyItem);
  persist(store);
  return keyItem;
}

export function changeKeyStatus(id: string, status: KeyStatus, note?: string): KeyItem {
  const { store, keyStore } = getSlice();
  const key = keyStore.keys.find((k) => k.id === id);
  if (!key) throw new Error('Key not found');
  key.status = status;
  if (note?.trim()) key.notes = `${key.notes ? `${key.notes} | ` : ''}[${status}] ${note.trim()}`;
  key.updatedAt = nowIso();
  persist(store);
  return key;
}

// Policies
export function listPolicies(): KeyAccessPolicy[] {
  const { keyStore } = getSlice();
  const cMap = new Map(keyStore.categories.map((c) => [c.id, c.name]));
  return keyStore.policies.map((p) => ({ ...p, categoryName: cMap.get(p.categoryId) || p.categoryId }));
}

export function upsertPolicy(input: Partial<KeyAccessPolicy> & { name: string; categoryId: string }): KeyAccessPolicy {
  const { store, keyStore } = getSlice();
  const ts = nowIso();
  if (!input.name?.trim() || !input.categoryId) throw new Error('Policy name and category are required');
  if (input.id) {
    const existing = keyStore.policies.find((p) => p.id === input.id);
    if (!existing) throw new Error('Policy not found');
    Object.assign(existing, {
      name: input.name.trim(),
      categoryId: input.categoryId,
      buildingId: input.buildingId || null,
      authorizedRoles: Array.isArray(input.authorizedRoles) ? input.authorizedRoles : existing.authorizedRoles,
      requiresApproval: input.requiresApproval !== undefined ? Boolean(input.requiresApproval) : existing.requiresApproval,
      requiresDualAuth: input.requiresDualAuth !== undefined ? Boolean(input.requiresDualAuth) : existing.requiresDualAuth,
      maxCheckoutHours: Math.max(1, Number(input.maxCheckoutHours ?? existing.maxCheckoutHours)),
      allowedStartHour: input.allowedStartHour || existing.allowedStartHour,
      allowedEndHour: input.allowedEndHour || existing.allowedEndHour,
      emergencyAccessAllowed: input.emergencyAccessAllowed !== undefined ? Boolean(input.emergencyAccessAllowed) : existing.emergencyAccessAllowed,
      isActive: input.isActive !== undefined ? Boolean(input.isActive) : existing.isActive,
      updatedAt: ts,
    });
    persist(store);
    return existing;
  }
  const policy: KeyAccessPolicy = {
    id: makeId('key-pol'),
    name: input.name.trim(),
    categoryId: input.categoryId,
    buildingId: input.buildingId || null,
    authorizedRoles: Array.isArray(input.authorizedRoles) ? input.authorizedRoles : [],
    authorizedDepartmentIds: Array.isArray(input.authorizedDepartmentIds) ? input.authorizedDepartmentIds : [],
    requiresApproval: input.requiresApproval !== undefined ? Boolean(input.requiresApproval) : true,
    requiresDualAuth: Boolean(input.requiresDualAuth),
    maxCheckoutHours: Math.max(1, Number(input.maxCheckoutHours || 8)),
    allowedStartHour: input.allowedStartHour || '00:00',
    allowedEndHour: input.allowedEndHour || '23:59',
    emergencyAccessAllowed: input.emergencyAccessAllowed !== undefined ? Boolean(input.emergencyAccessAllowed) : true,
    requireReturnConfirmation: true,
    isActive: true,
    createdAt: ts,
    updatedAt: ts,
  };
  keyStore.policies.unshift(policy);
  persist(store);
  return policy;
}

function resolveApplicablePolicy(keyStore: KeyStoreSlice, key: KeyItem) {
  return (
    keyStore.policies.find((p) => p.isActive && p.categoryId === key.categoryId && p.buildingId === key.buildingId) ||
    keyStore.policies.find((p) => p.isActive && p.categoryId === key.categoryId && !p.buildingId) ||
    null
  );
}

// Requests & Approvals
export async function listKeyRequests(canViewRestricted: boolean, allowedBuildingIds?: string[] | null): Promise<KeyRequest[]> {
  const { keyStore } = getSlice();
  const kMap = new Map(keyStore.keys.map((k) => [k.id, k]));
  return keyStore.requests
    .filter((r) => {
      if (allowedBuildingIds && !allowedBuildingIds.includes(r.buildingId)) return false;
      const k = kMap.get(r.keyId);
      if (k && !canViewRestricted && isSensitiveKey(k)) return false;
      return true;
    })
    .map((r) => {
      const k = kMap.get(r.keyId);
      return { ...r, keyRefCode: k?.referenceCode || r.keyId, keyName: k?.name || r.keyId, isMasterKey: k?.isMasterKey };
    });
}

export function createKeyRequest(
  input: {
    keyId: string;
    receivingPersonName: string;
    purpose: string;
    expectedReturnAt: string;
    isEmergency?: boolean;
    emergencyJustification?: string;
  },
  actor: { id: string; fullName: string }
): KeyRequest {
  const { store, keyStore } = getSlice();
  const key = keyStore.keys.find((k) => k.id === input.keyId);
  if (!key) throw new Error('Key not found');
  if (['lost', 'decommissioned', 'restricted', 'under_investigation'].includes(key.status) && !input.isEmergency) {
    throw new Error(`Key is currently ${key.status} and cannot be requested`);
  }
  if (!input.purpose?.trim() || !input.receivingPersonName?.trim() || !input.expectedReturnAt) {
    throw new Error('Receiving person, purpose, and expected return time are required');
  }
  if (input.isEmergency && !input.emergencyJustification?.trim()) {
    throw new Error('Emergency justification is required for emergency key access');
  }
  const policy = resolveApplicablePolicy(keyStore, key);
  const cat = keyStore.categories.find((c) => c.id === key.categoryId);
  const requiresDual = Boolean(key.isMasterKey || policy?.requiresDualAuth);
  const requiresApproval = Boolean(isSensitiveKey(key) || policy?.requiresApproval || cat?.requiresApprovalDefault);
  const requiredApprovals = input.isEmergency ? 0 : requiresDual ? 2 : requiresApproval ? 1 : 0;
  const ts = nowIso();
  const req: KeyRequest = {
    id: makeId('key-req'),
    referenceCode: makeRefCode('KRQ'),
    keyId: key.id,
    organizationId: key.organizationId,
    buildingId: key.buildingId,
    requesterUserId: actor.id,
    requesterName: actor.fullName,
    receivingPersonName: input.receivingPersonName.trim(),
    purpose: input.purpose.trim(),
    expectedReturnAt: input.expectedReturnAt,
    isEmergency: Boolean(input.isEmergency),
    emergencyJustification: (input.emergencyJustification || '').trim(),
    status: requiredApprovals === 0 ? 'approved' : 'pending_approval',
    requiredApprovals,
    approvalCount: 0,
    approvals: [],
    createdAt: ts,
    updatedAt: ts,
  };
  keyStore.requests.unshift(req);
  persist(store);
  return req;
}

export function decideKeyRequest(
  requestId: string,
  input: { decision: 'approved' | 'rejected'; comments?: string },
  actor: { id: string; fullName: string; role: string }
): KeyRequest {
  const { store, keyStore } = getSlice();
  const req = keyStore.requests.find((r) => r.id === requestId);
  if (!req) throw new Error('Key request not found');
  if (req.status !== 'pending_approval') throw new Error(`Request is already ${req.status}`);

  const alreadyDecided = req.approvals.some((a) => a.approverId === actor.id && a.decision === 'approved');
  if (alreadyDecided && req.requiredApprovals > 1 && input.decision === 'approved') {
    throw new Error('Dual authorization requires a second distinct approver.');
  }

  req.approvals.push({
    approverId: actor.id,
    approverName: actor.fullName,
    approverRole: actor.role,
    decision: input.decision,
    comments: (input.comments || '').trim(),
    decidedAt: nowIso(),
  });

  if (input.decision === 'rejected') {
    req.status = 'rejected';
  } else {
    req.approvalCount = req.approvals.filter((a) => a.decision === 'approved').length;
    if (req.approvalCount >= req.requiredApprovals) {
      req.status = 'approved';
    }
  }
  req.updatedAt = nowIso();
  persist(store);
  return req;
}

// Checkouts & Returns
export async function listKeyCheckouts(filters: {
  status?: string;
  overdueOnly?: boolean;
  canViewRestricted: boolean;
  allowedBuildingIds?: string[] | null;
}): Promise<KeyCheckout[]> {
  const { keyStore } = getSlice();
  const meta = await getVamMetadataData();
  const bMap = new Map(meta.buildings.map((b) => [b.id, b.nameFa || b.name]));
  const kMap = new Map(keyStore.keys.map((k) => [k.id, k]));
  const nowMs = Date.now();

  return keyStore.checkouts
    .filter((co) => {
      if (filters.allowedBuildingIds && !filters.allowedBuildingIds.includes(co.buildingId)) return false;
      const k = kMap.get(co.keyId);
      if (k && !filters.canViewRestricted && isSensitiveKey(k)) return false;
      if (filters.status && filters.status !== 'all' && co.status !== filters.status) return false;
      const overdue = co.status === 'active' && new Date(co.expectedReturnAt).getTime() < nowMs;
      if (filters.overdueOnly && !overdue) return false;
      return true;
    })
    .map((co) => {
      const k = kMap.get(co.keyId);
      const expMs = new Date(co.expectedReturnAt).getTime();
      const isOverdue = co.status === 'active' && !Number.isNaN(expMs) && expMs < nowMs;
      return {
        ...co,
        buildingName: bMap.get(co.buildingId) || co.buildingId,
        keyRefCode: k?.referenceCode || co.keyId,
        keyName: k?.name || co.keyId,
        isMasterKey: k?.isMasterKey,
        isOverdue,
        overdueMinutes: isOverdue ? Math.round((nowMs - expMs) / 60000) : 0,
      };
    });
}

export function checkoutKey(
  input: {
    keyId: string;
    requestId?: string;
    receivingPersonName: string;
    requestingPersonName?: string;
    purpose: string;
    expectedReturnAt: string;
    conditionAtCheckout?: string;
    dualAcknowledged?: boolean;
    isEmergency?: boolean;
    emergencyJustification?: string;
  },
  actor: { id: string; fullName: string }
): KeyCheckout {
  const { store, keyStore } = getSlice();
  const key = keyStore.keys.find((k) => k.id === input.keyId);
  if (!key) throw new Error('Key not found');
  if (['lost', 'decommissioned', 'under_investigation'].includes(key.status)) {
    throw new Error(`Cannot checkout key in status: ${key.status}`);
  }

  // Prevent conflicting active checkout on same physical key!
  const existingActive = keyStore.checkouts.find((co) => co.keyId === key.id && co.status === 'active');
  if (existingActive && !key.allowMultipleCheckouts) {
    throw new Error(`CONFLICT: Key ${key.referenceCode} is already checked out to ${existingActive.receivingPersonName} (${existingActive.referenceCode})`);
  }

  const req = input.requestId ? keyStore.requests.find((r) => r.id === input.requestId) : null;
  if (req && req.status !== 'approved' && !input.isEmergency) {
    throw new Error(`Key request ${req.referenceCode} is not approved (status: ${req.status})`);
  }

  const policy = resolveApplicablePolicy(keyStore, key);
  if ((isSensitiveKey(key) || policy?.requiresApproval) && !req && !input.isEmergency) {
    throw new Error('This restricted/master key requires an approved request or emergency justification before checkout.');
  }
  if (input.isEmergency && !input.emergencyJustification?.trim()) {
    throw new Error('Emergency justification is required for emergency key access.');
  }

  const ts = nowIso();
  const co: KeyCheckout = {
    id: makeId('key-co'),
    referenceCode: makeRefCode('KCO'),
    keyId: key.id,
    requestId: req?.id || null,
    organizationId: key.organizationId,
    buildingId: key.buildingId,
    receivingPersonName: input.receivingPersonName.trim(),
    requestingPersonName: (input.requestingPersonName || req?.requesterName || input.receivingPersonName).trim(),
    approverName: req?.approvals.map((a) => a.approverName).join(', ') || '',
    issuingOfficerId: actor.id,
    issuingOfficerName: actor.fullName,
    purpose: (input.purpose || req?.purpose || '').trim(),
    conditionAtCheckout: (input.conditionAtCheckout || 'good').trim(),
    dualAcknowledged: Boolean(input.dualAcknowledged),
    isEmergency: Boolean(input.isEmergency),
    checkedOutAt: ts,
    expectedReturnAt: input.expectedReturnAt || req?.expectedReturnAt || new Date(Date.now() + 8 * 3600_000).toISOString(),
    returnedAt: null,
    status: 'active',
    returnCondition: null,
    receivingOfficerName: null,
    returnNotes: '',
    escalatedAt: null,
    createdAt: ts,
    updatedAt: ts,
  };
  keyStore.checkouts.unshift(co);
  key.status = 'checked_out';
  key.updatedAt = ts;
  if (req) {
    req.status = 'issued';
    req.updatedAt = ts;
  }
  if (input.isEmergency) {
    keyStore.events.unshift({
      id: makeId('key-ev'),
      referenceCode: makeRefCode('KEV'),
      keyId: key.id,
      organizationId: key.organizationId,
      buildingId: key.buildingId,
      eventType: 'emergency_access',
      description: input.emergencyJustification!.trim(),
      lastKnownCustodian: co.receivingPersonName,
      location: key.roomArea || key.floorZone,
      reporterId: actor.id,
      reporterName: actor.fullName,
      investigationStatus: 'open',
      resolution: '',
      lockChangeRequired: false,
      lockChangeCompleted: false,
      eventTime: ts,
      createdAt: ts,
    });
  }
  persist(store);
  return co;
}

export function returnKey(
  checkoutId: string,
  input: {
    returnCondition: 'good' | 'damaged' | 'not_returned' | 'partially_returned';
    returnNotes?: string;
  },
  actor: { id: string; fullName: string }
): KeyCheckout {
  const { store, keyStore } = getSlice();
  const co = keyStore.checkouts.find((c) => c.id === checkoutId);
  if (!co) throw new Error('Checkout record not found');
  if (co.status !== 'active') throw new Error(`Checkout is already ${co.status}`);
  const key = keyStore.keys.find((k) => k.id === co.keyId);
  const ts = nowIso();

  co.receivingOfficerName = actor.fullName;
  co.returnCondition = input.returnCondition;
  co.returnNotes = (input.returnNotes || '').trim();
  co.returnedAt = ts;
  co.status =
    input.returnCondition === 'partially_returned'
      ? 'partially_returned'
      : input.returnCondition === 'not_returned'
        ? 'not_returned'
        : 'returned';
  co.updatedAt = ts;

  // Only confirmed good return makes key available again
  if (key) {
    if (input.returnCondition === 'good') key.status = 'available';
    else if (input.returnCondition === 'damaged') key.status = 'damaged';
    else if (input.returnCondition === 'not_returned') key.status = 'lost';
    key.updatedAt = ts;
  }
  persist(store);
  return co;
}

// Key Incidents / Events + Linked Incident conversion
export async function listKeyEvents(canViewRestricted: boolean, allowedBuildingIds?: string[] | null): Promise<KeyEvent[]> {
  const { keyStore } = getSlice();
  const kMap = new Map(keyStore.keys.map((k) => [k.id, k]));
  return keyStore.events
    .filter((ev) => {
      if (allowedBuildingIds && !allowedBuildingIds.includes(ev.buildingId)) return false;
      const k = kMap.get(ev.keyId);
      if (k && !canViewRestricted && isSensitiveKey(k)) return false;
      return true;
    })
    .map((ev) => {
      const k = kMap.get(ev.keyId);
      return { ...ev, keyRefCode: k?.referenceCode || ev.keyId, keyName: k?.name || ev.keyId, isMasterKey: k?.isMasterKey };
    });
}

export function createKeyEvent(
  input: {
    keyId: string;
    eventType: KeyEventType;
    description: string;
    lastKnownCustodian?: string;
    location?: string;
    lockChangeRequired?: boolean;
    newKeyStatus?: KeyStatus;
  },
  actor: { id: string; fullName: string }
): KeyEvent {
  const { store, keyStore } = getSlice();
  const key = keyStore.keys.find((k) => k.id === input.keyId);
  if (!key) throw new Error('Key not found');
  if (!input.description?.trim()) throw new Error('Description is required');
  const ts = nowIso();
  const ev: KeyEvent = {
    id: makeId('key-ev'),
    referenceCode: makeRefCode('KEV'),
    keyId: key.id,
    organizationId: key.organizationId,
    buildingId: key.buildingId,
    eventType: input.eventType,
    description: input.description.trim(),
    lastKnownCustodian: (input.lastKnownCustodian || '').trim(),
    location: (input.location || key.roomArea || key.floorZone).trim(),
    reporterId: actor.id,
    reporterName: actor.fullName,
    investigationStatus: 'open',
    resolution: '',
    lockChangeRequired: Boolean(input.lockChangeRequired),
    lockChangeCompleted: false,
    eventTime: ts,
    createdAt: ts,
  };
  keyStore.events.unshift(ev);

  if (input.newKeyStatus) key.status = input.newKeyStatus;
  else if (input.eventType === 'lost' || input.eventType === 'missing_from_storage') key.status = 'lost';
  else if (input.eventType === 'damaged') key.status = 'damaged';
  else if (input.eventType === 'unauthorized_use') key.status = 'under_investigation';
  key.updatedAt = ts;

  persist(store);
  return ev;
}

export async function convertKeyEventToIncident(
  eventId: string,
  actor: { id: string; fullName: string }
): Promise<{ event: KeyEvent; incidentId: string; incidentRef: string }> {
  const { store, keyStore } = getSlice();
  const ev = keyStore.events.find((e) => e.id === eventId);
  if (!ev) throw new Error('Key event not found');
  if (ev.linkedIncidentId) {
    throw new Error(`This key event is already linked to incident ${ev.linkedIncidentRef || ev.linkedIncidentId}`);
  }
  const key = keyStore.keys.find((k) => k.id === ev.keyId);
  const inc = await createIncident(
    {
      title: `Key Event ${ev.referenceCode}: ${ev.eventType.replace(/_/g, ' ')}${key ? ` (${key.referenceCode})` : ''}`,
      categoryId: ev.eventType === 'unauthorized_use' ? 'inc-cat-unauth' : 'inc-cat-property',
      description: `${ev.description}\nLast known custodian: ${ev.lastKnownCustodian || '-'}\n[Source Key Event: ${ev.referenceCode}]`,
      organizationId: ev.organizationId,
      buildingId: ev.buildingId,
      severity: key?.isMasterKey || ev.eventType === 'lost' || ev.eventType === 'unauthorized_use' ? 'critical' : 'high',
      source: 'key_management' as any,
      sourceRefType: 'key_event',
      sourceRefId: ev.id,
      sourceRefCode: ev.referenceCode,
    },
    actor
  );

  ev.linkedIncidentId = inc.id;
  ev.linkedIncidentRef = inc.referenceCode;
  ev.convertedByName = actor.fullName;
  ev.convertedAt = nowIso();
  persist(store);
  return { event: ev, incidentId: inc.id, incidentRef: inc.referenceCode };
}

// Dashboard & Reports
export function getKeyDashboardSummary(canViewRestricted: boolean, allowedBuildingIds: string[] | null = null): KeyDashboardSummary {
  const { keyStore } = getSlice();
  const nowMs = Date.now();
  const keys = keyStore.keys.filter((k) => {
    if (allowedBuildingIds && !allowedBuildingIds.includes(k.buildingId)) return false;
    if (!canViewRestricted && isSensitiveKey(k)) return false;
    return true;
  });
  const keyIds = new Set(keys.map((k) => k.id));
  const checkouts = keyStore.checkouts.filter((co) => keyIds.has(co.keyId));
  return {
    totalKeys: keys.length,
    availableKeys: keys.filter((k) => k.status === 'available').length,
    issuedKeys: keys.filter((k) => k.status === 'checked_out').length,
    overdueKeys: checkouts.filter((co) => co.status === 'active' && new Date(co.expectedReturnAt).getTime() < nowMs).length,
    restrictedKeys: keys.filter((k) => k.securityClassification === 'restricted' || k.securityClassification === 'high_security').length,
    masterKeys: keys.filter((k) => k.isMasterKey).length,
    lostOrDamagedKeys: keys.filter((k) => k.status === 'lost' || k.status === 'damaged').length,
    pendingRequests: keyStore.requests.filter((r) => keyIds.has(r.keyId) && r.status === 'pending_approval').length,
    emergencyCheckouts: checkouts.filter((co) => co.isEmergency).length,
    openKeyEvents: keyStore.events.filter((ev) => keyIds.has(ev.keyId) && (ev.investigationStatus === 'open' || ev.investigationStatus === 'investigating')).length,
    storageLocationsCount: keyStore.storageLocations.length,
    cabinetIntegrationNotice: 'Key cabinets are manually managed; no sensor-based electronic cabinet integration is claimed.',
  };
}

export function getKeyReportData(reportType: string, canViewRestricted = true): any[] {
  const { keyStore } = getSlice();
  const kMap = new Map(keyStore.keys.map((k) => [k.id, k]));
  const nowMs = Date.now();
  const allow = (keyId: string) => {
    const k = kMap.get(keyId);
    if (!k) return true;
    return canViewRestricted || !isSensitiveKey(k);
  };

  if (reportType === 'key_overdue') {
    return keyStore.checkouts
      .filter((co) => allow(co.keyId) && co.status === 'active' && new Date(co.expectedReturnAt).getTime() < nowMs)
      .map((co) => ({
        ref: co.referenceCode,
        person: co.receivingPersonName,
        scope: `${kMap.get(co.keyId)?.referenceCode || co.keyId} - ${kMap.get(co.keyId)?.name || ''}`,
        status: 'overdue',
        timestamp: co.expectedReturnAt,
      }));
  }
  if (reportType === 'key_events') {
    return keyStore.events
      .filter((ev) => allow(ev.keyId))
      .map((ev) => ({
        ref: ev.referenceCode,
        person: ev.lastKnownCustodian || ev.reporterName,
        scope: `${ev.eventType} (${kMap.get(ev.keyId)?.referenceCode || ev.keyId})`,
        status: ev.linkedIncidentRef ? `incident:${ev.linkedIncidentRef}` : ev.investigationStatus,
        timestamp: ev.eventTime,
      }));
  }
  if (reportType === 'key_master' || reportType === 'key_emergency') {
    return keyStore.checkouts
      .filter((co) => allow(co.keyId) && (reportType === 'key_emergency' ? co.isEmergency : Boolean(kMap.get(co.keyId)?.isMasterKey)))
      .map((co) => ({
        ref: co.referenceCode,
        person: co.receivingPersonName,
        scope: kMap.get(co.keyId)?.name || co.keyId,
        status: co.status,
        timestamp: co.checkedOutAt,
      }));
  }
  return keyStore.checkouts
    .filter((co) => allow(co.keyId))
    .map((co) => ({
      ref: co.referenceCode,
      person: co.receivingPersonName,
      scope: `${kMap.get(co.keyId)?.referenceCode || co.keyId} - ${kMap.get(co.keyId)?.name || ''}`,
      status: co.status,
      timestamp: co.checkedOutAt,
    }));
}
