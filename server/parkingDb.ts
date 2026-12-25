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
import { getVamMetadataData, listPersons, listVehicles, listVisitRequests } from './visitorDb';
import {
  PrkArea,
  PrkAreaType,
  PrkAssignment,
  PrkDashboardSummary,
  PrkEventType,
  PrkOccupancyEvent,
  PrkOccupancySource,
  PrkOccupancyStatus,
  PrkOperationalStatus,
  PrkParkingType,
  PrkPermission,
  PrkPermissionStatus,
  PrkPermissionType,
  PrkReservation,
  PrkSpace,
  PrkSpaceCategory,
  PrkViolation,
  PrkViolationStatus,
  PrkViolationType,
  PrkZone,
} from '../src/types/parking';

interface PrkStoreSlice {
  areas: PrkArea[];
  zones: PrkZone[];
  spaces: PrkSpace[];
  permissions: PrkPermission[];
  assignments: PrkAssignment[];
  reservations: PrkReservation[];
  occupancyEvents: PrkOccupancyEvent[];
  violations: PrkViolation[];
  parkingTypes?: PrkParkingType[];
}

function defaultParkingTypes(): PrkParkingType[] {
  const ts = nowIso();
  return [
    { id: 'ptype-mixed', code: 'mixed', labelFa: 'ترکیبی', labelEn: 'Mixed', description: 'ترکیبی از فضاهای عمومی، اختصاصی و مراجعان', isActive: true, isSystem: true, createdAt: ts, updatedAt: ts },
    { id: 'ptype-dedicated', code: 'dedicated', labelFa: 'اختصاصی', labelEn: 'Dedicated', description: 'فضاهای اختصاصی پرسنل یا مدیران', isActive: true, isSystem: true, createdAt: ts, updatedAt: ts },
    { id: 'ptype-general', code: 'general', labelFa: 'عمومی', labelEn: 'General', description: 'پارکینگ عمومی کارکنان', isActive: true, isSystem: true, createdAt: ts, updatedAt: ts },
    { id: 'ptype-visitor', code: 'visitor', labelFa: 'مراجعان', labelEn: 'Visitor', description: 'ویژه مهمانان و مراجعان سازمان', isActive: true, isSystem: true, createdAt: ts, updatedAt: ts },
    { id: 'ptype-ev', code: 'ev', labelFa: 'شارژ برقی (EV)', labelEn: 'EV Charging', description: 'مجهز به ایستگاه شارژ خودرو برقی', isActive: true, isSystem: true, createdAt: ts, updatedAt: ts },
    { id: 'ptype-motorcycle', code: 'motorcycle', labelFa: 'موتورسیکلت', labelEn: 'Motorcycle', description: 'فضای پارک موتورسیکلت و دوچرخه', isActive: true, isSystem: true, createdAt: ts, updatedAt: ts },
  ];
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

function normalizePlate(p?: string | null): string {
  return String(p || '').trim().toUpperCase().replace(/\s+/g, ' ');
}

function createEmptySlice(): PrkStoreSlice {
  return {
    areas: [],
    zones: [],
    spaces: [],
    permissions: [],
    assignments: [],
    reservations: [],
    occupancyEvents: [],
    violations: [],
    parkingTypes: defaultParkingTypes(),
  };
}

function getSlice(): { store: any; prk: PrkStoreSlice } {
  const store = loadFallbackStore() as any;
  if (!store.prk_store || typeof store.prk_store !== 'object') {
    store.prk_store = createEmptySlice();
    saveFallbackStore(store);
  }
  const prk = store.prk_store as PrkStoreSlice;
  if (!Array.isArray(prk.areas)) prk.areas = [];
  if (!Array.isArray(prk.zones)) prk.zones = [];
  if (!Array.isArray(prk.parkingTypes) || prk.parkingTypes.length === 0) {
    prk.parkingTypes = defaultParkingTypes();
    saveFallbackStore(store);
  }
  if (!Array.isArray(prk.spaces)) prk.spaces = [];
  if (!Array.isArray(prk.permissions)) prk.permissions = [];
  if (!Array.isArray(prk.assignments)) prk.assignments = [];
  if (!Array.isArray(prk.reservations)) prk.reservations = [];
  if (!Array.isArray(prk.occupancyEvents)) prk.occupancyEvents = [];
  if (!Array.isArray(prk.violations)) prk.violations = [];
  return { store, prk };
}

function persist(store: any): void {
  saveFallbackStore(store);
}

export async function initParkingTables(): Promise<void> {
  getSlice();
  if (!isPostgresConnected()) return;
  const pool = getPgPool();
  if (!pool) return;
  try {
    const migPath = path.resolve(process.cwd(), 'backend', 'migrations', '004_parking_and_material_movement.sql');
    if (fs.existsSync(migPath)) {
      const sql = fs.readFileSync(migPath, 'utf8');
      await pool.query(sql);
    }
  } catch (err: any) {
    console.warn('[PRK] Postgres migration notice:', err?.message || err);
  }
}

export async function recordPrkAudit(params: {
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
  metadata?: Record<string, any>;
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
      category: 'parking_management',
      action: params.action,
      title: params.action,
      titleEn: params.action,
      actor: {
        username: params.actorUsername || 'system',
        role: params.actorRole || 'user',
        ipAddress: params.ipAddress || 'internal',
      },
      target: {
        type: 'parking_management',
        id: params.targetId || params.target,
        name: params.target,
      },
      severity: params.severity || (params.status === 'denied' || params.status === 'failed' ? 'warning' : 'info'),
      status: params.status === 'denied' ? 'denied' : params.status === 'failed' ? 'failed' : 'success',
      details: params.details,
      detailsEn: params.details,
      metadata: {
        auditCategory: 'parking_management',
        auditAction: params.action,
        buildingName: params.buildingName,
        ...(params.metadata || {}),
      },
    });
  } catch {}
}

function expireStaleRecords(prk: PrkStoreSlice): boolean {
  let dirty = false;
  const today = todayStr();
  const now = new Date();
  const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  for (const perm of prk.permissions) {
    if (perm.status === 'active' && perm.endDate && perm.endDate < today) {
      perm.status = 'expired';
      perm.updatedAt = nowIso();
      dirty = true;
    }
  }
  for (const assign of prk.assignments) {
    if (assign.status === 'active' && assign.endDate && assign.endDate < today) {
      assign.status = 'expired';
      assign.updatedAt = nowIso();
      dirty = true;
    }
  }
  for (const resv of prk.reservations) {
    if (
      (resv.status === 'pending' || resv.status === 'approved') &&
      (resv.requestedDate < today || (resv.requestedDate === today && resv.endTime < nowHHMM))
    ) {
      resv.status = 'expired';
      resv.updatedAt = nowIso();
      dirty = true;
    }
  }
  return dirty;
}

async function getLookupMaps() {
  const vam = await getVamMetadataData();
  const orgMap = new Map<string, any>((vam.organizations || []).map((o: any) => [o.id, o]));
  const bldgMap = new Map<string, any>((vam.buildings || []).map((b: any) => [b.id, b]));
  const persons = listPersons({ includeArchived: false, canViewSensitive: false });
  const vehicles = listVehicles();
  const visitRequests = listVisitRequests({ limit: 500 } as any);
  const personMap = new Map<string, any>(persons.map((p: any) => [p.id, p]));
  const vehicleMap = new Map<string, any>(vehicles.map((v: any) => [v.id, v]));
  const visitMap = new Map<string, any>((Array.isArray(visitRequests) ? visitRequests : []).map((r: any) => [r.id, r]));
  return { vam, orgMap, bldgMap, persons, personMap, vehicles, vehicleMap, visitRequests, visitMap };
}

export async function getPrkMetadataData(allowedBuildingIds: string[] | null = null) {
  const { vam, persons, vehicles, visitRequests } = await getLookupMaps();
  const { prk, store } = getSlice();
  if (expireStaleRecords(prk)) persist(store);
  const users = await getAllUsers().catch(() => []);
  const buildings = (vam.buildings || []).filter(
    (b: any) => !allowedBuildingIds || allowedBuildingIds.includes(b.id)
  );
  const areas = await listParkingAreas({ allowedBuildingIds });
  return {
    organizations: vam.organizations || [],
    buildings,
    parkingTypes: prk.parkingTypes || defaultParkingTypes(),
    persons: persons.map((p: any) => ({
      id: p.id,
      fullName: p.fullName,
      nationalId: p.nationalId,
      phone: p.phone,
      organizationId: p.organizationId,
      category: p.category,
    })),
    vehicles: vehicles.map((v: any) => ({
      id: v.id,
      licensePlate: v.licensePlate,
      personId: v.personId,
      ownerName: v.ownerName,
      vehicleType: v.vehicleType,
      model: v.model,
      color: v.color,
    })),
    visitRequests: (Array.isArray(visitRequests) ? visitRequests : []).map((r: any) => ({
      id: r.id,
      referenceNo: r.referenceNo,
      personId: r.personId,
      visitorName: r.visitorName || r.personName || '',
      buildingId: r.buildingId,
      visitDate: r.visitDate,
      status: r.status,
      vehiclePlate: r.vehiclePlate || '',
    })),
    users: (Array.isArray(users) ? users : [])
      .filter((u: any) => u && u.status !== 'disabled')
      .map((u: any) => ({
        id: u.id,
        username: u.username,
        fullName: u.fullName || u.username,
        role: u.role || 'User',
      })),
    areas,
  };
}

export function listParkingTypes(): PrkParkingType[] {
  const { prk } = getSlice();
  return prk.parkingTypes || defaultParkingTypes();
}

export function upsertParkingType(input: Partial<PrkParkingType>): PrkParkingType {
  const { store, prk } = getSlice();
  if (!Array.isArray(prk.parkingTypes)) prk.parkingTypes = defaultParkingTypes();
  const ts = nowIso();

  if (input.id) {
    const existing = prk.parkingTypes.find((t) => t.id === input.id);
    if (!existing) {
      const err: any = new Error('Parking type not found');
      err.statusCode = 404;
      throw err;
    }
    const nextFa = input.labelFa !== undefined ? String(input.labelFa).trim() : existing.labelFa;
    const nextEn = input.labelEn !== undefined ? String(input.labelEn).trim() : existing.labelEn;
    if (!nextFa && !nextEn) {
      const err: any = new Error('Parking type label is required');
      err.statusCode = 400;
      throw err;
    }
    existing.labelFa = nextFa || existing.labelFa;
    existing.labelEn = nextEn || existing.labelEn;
    if (input.description !== undefined) existing.description = String(input.description).trim();
    if (input.isActive !== undefined) existing.isActive = Boolean(input.isActive);
    // Keep code immutable for system types so existing area links never break
    if (!existing.isSystem && input.code !== undefined) {
      const cleanCode = String(input.code).trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '_');
      if (cleanCode && cleanCode !== existing.code) {
        const dup = prk.parkingTypes.some((t) => t.id !== existing.id && t.code.toLowerCase() === cleanCode);
        if (dup) {
          const err: any = new Error('Parking type code already exists');
          err.statusCode = 409;
          throw err;
        }
        existing.code = cleanCode;
      }
    }
    existing.updatedAt = ts;
    persist(store);
    return existing;
  }

  const labelFa = String(input.labelFa || '').trim();
  const labelEn = String(input.labelEn || '').trim();
  if (!labelFa && !labelEn) {
    const err: any = new Error('Parking type label is required');
    err.statusCode = 400;
    throw err;
  }
  const rawCode = String(input.code || labelEn || `type_${Date.now().toString(36)}`)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const code = rawCode || `type_${Date.now().toString(36)}`;
  if (prk.parkingTypes.some((t) => t.code.toLowerCase() === code)) {
    const err: any = new Error(`Parking type code "${code}" already exists`);
    err.statusCode = 409;
    throw err;
  }

  const created: PrkParkingType = {
    id: makeId('ptype'),
    code,
    labelFa: labelFa || labelEn,
    labelEn: labelEn || labelFa,
    description: String(input.description || '').trim(),
    isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
    isSystem: false,
    createdAt: ts,
    updatedAt: ts,
  };
  prk.parkingTypes.push(created);
  persist(store);
  return created;
}

export function deleteParkingType(id: string): PrkParkingType {
  const { store, prk } = getSlice();
  if (!Array.isArray(prk.parkingTypes)) prk.parkingTypes = defaultParkingTypes();
  const idx = prk.parkingTypes.findIndex((t) => t.id === id);
  if (idx === -1) {
    const err: any = new Error('Parking type not found');
    err.statusCode = 404;
    throw err;
  }
  const target = prk.parkingTypes[idx];
  if (target.isSystem) {
    const err: any = new Error('Built-in parking types cannot be deleted; deactivate instead.');
    err.statusCode = 400;
    throw err;
  }
  if (prk.areas.some((a) => a.parkingType === target.code)) {
    const err: any = new Error('Cannot delete a parking type currently used by one or more parking areas.');
    err.statusCode = 409;
    throw err;
  }
  const [removed] = prk.parkingTypes.splice(idx, 1);
  persist(store);
  return removed;
}

// ============================================================================
// AREAS, ZONES & SPACES
// ============================================================================

export async function listParkingAreas(filters: {
  organizationId?: string;
  buildingId?: string;
  search?: string;
  allowedBuildingIds?: string[] | null;
}): Promise<PrkArea[]> {
  const { prk, store } = getSlice();
  if (expireStaleRecords(prk)) persist(store);
  const { orgMap, bldgMap } = await getLookupMaps();
  const q = String(filters.search || '').trim().toLowerCase();

  return prk.areas
    .filter((a) => {
      if (filters.allowedBuildingIds && !filters.allowedBuildingIds.includes(a.buildingId)) return false;
      if (filters.organizationId && a.organizationId !== filters.organizationId) return false;
      if (filters.buildingId && a.buildingId !== filters.buildingId) return false;
      if (q && !`${a.name} ${a.code} ${a.location} ${a.floorOrZone}`.toLowerCase().includes(q)) return false;
      return true;
    })
    .map((a) => {
      const areaSpaces = prk.spaces.filter((s) => s.areaId === a.id);
      const areaActiveAssigns = prk.assignments.filter((as) => as.areaId === a.id && as.status === 'active');
      const org = orgMap.get(a.organizationId);
      const bldg = bldgMap.get(a.buildingId);
      return {
        ...a,
        organizationName: org?.nameFa || org?.name || a.organizationId,
        buildingName: bldg?.nameFa || bldg?.name || a.buildingId,
        spacesDefined: areaSpaces.length,
        dedicatedCount: areaSpaces.filter((s) => s.category === 'dedicated' || s.category === 'management').length,
        generalCount: areaSpaces.filter((s) => s.category === 'general').length,
        visitorCount: areaSpaces.filter((s) => s.category === 'visitor').length,
        assignedCount: areaActiveAssigns.length,
        recordedOccupiedCount: areaSpaces.filter((s) => s.recordedOccupancyStatus === 'occupied').length,
        recordedAvailableCount: areaSpaces.filter((s) => s.recordedOccupancyStatus === 'available' && s.operationalStatus === 'active').length,
        reservedCount: areaSpaces.filter((s) => s.recordedOccupancyStatus === 'reserved').length,
      };
    });
}

export async function upsertParkingArea(payload: Partial<PrkArea> & { actorName?: string }): Promise<PrkArea> {
  const { store, prk } = getSlice();
  if (!payload.name?.trim()) throw new Error('Parking area name is required');
  if (!payload.organizationId) throw new Error('Organization is required');
  if (!payload.buildingId) throw new Error('Building is required');
  const cap = Number(payload.totalCapacity ?? 0);
  if (!Number.isFinite(cap) || cap < 0) throw new Error('Total capacity must be a non-negative number');

  const ts = nowIso();
  const existingIdx = payload.id ? prk.areas.findIndex((a) => a.id === payload.id) : -1;
  if (existingIdx >= 0) {
    const updated: PrkArea = {
      ...prk.areas[existingIdx],
      organizationId: payload.organizationId,
      buildingId: payload.buildingId,
      name: payload.name.trim(),
      code: (payload.code || prk.areas[existingIdx].code || '').trim(),
      location: (payload.location || '').trim(),
      floorOrZone: (payload.floorOrZone || '').trim(),
      totalCapacity: Math.floor(cap),
      parkingType: (payload.parkingType || 'mixed') as PrkAreaType,
      operationalStatus: (payload.operationalStatus || 'active') as 'active' | 'maintenance' | 'closed',
      accessRestrictions: (payload.accessRestrictions || '').trim(),
      description: (payload.description || '').trim(),
      updatedAt: ts,
    };
    prk.areas[existingIdx] = updated;
    persist(store);
    return updated;
  }

  const created: PrkArea = {
    id: makeId('prk-area'),
    organizationId: payload.organizationId,
    buildingId: payload.buildingId,
    name: payload.name.trim(),
    code: (payload.code || makeRefCode('PA')).trim(),
    location: (payload.location || '').trim(),
    floorOrZone: (payload.floorOrZone || '').trim(),
    totalCapacity: Math.floor(cap),
    parkingType: (payload.parkingType || 'mixed') as PrkAreaType,
    operationalStatus: (payload.operationalStatus || 'active') as 'active' | 'maintenance' | 'closed',
    accessRestrictions: (payload.accessRestrictions || '').trim(),
    description: (payload.description || '').trim(),
    createdBy: payload.actorName || 'system',
    createdAt: ts,
    updatedAt: ts,
  };
  prk.areas.unshift(created);
  persist(store);
  return created;
}

export function listParkingZones(areaId?: string): PrkZone[] {
  const { prk } = getSlice();
  return areaId ? prk.zones.filter((z) => z.areaId === areaId) : prk.zones;
}

export function upsertParkingZone(payload: Partial<PrkZone>): PrkZone {
  const { store, prk } = getSlice();
  if (!payload.areaId) throw new Error('Parking area is required');
  if (!payload.name?.trim()) throw new Error('Zone name is required');
  const existingIdx = payload.id ? prk.zones.findIndex((z) => z.id === payload.id) : -1;
  if (existingIdx >= 0) {
    prk.zones[existingIdx] = {
      ...prk.zones[existingIdx],
      name: payload.name.trim(),
      levelLabel: (payload.levelLabel || '').trim(),
      rowLabel: (payload.rowLabel || '').trim(),
      capacity: Math.max(0, Math.floor(Number(payload.capacity || 0))),
      description: (payload.description || '').trim(),
    };
    persist(store);
    return prk.zones[existingIdx];
  }
  const created: PrkZone = {
    id: makeId('prk-zone'),
    areaId: payload.areaId,
    name: payload.name.trim(),
    levelLabel: (payload.levelLabel || '').trim(),
    rowLabel: (payload.rowLabel || '').trim(),
    capacity: Math.max(0, Math.floor(Number(payload.capacity || 0))),
    description: (payload.description || '').trim(),
    createdAt: nowIso(),
  };
  prk.zones.push(created);
  persist(store);
  return created;
}

export async function listParkingSpaces(filters: {
  areaId?: string;
  buildingId?: string;
  category?: string;
  occupancyStatus?: string;
  search?: string;
  allowedBuildingIds?: string[] | null;
}): Promise<PrkSpace[]> {
  const { prk, store } = getSlice();
  if (expireStaleRecords(prk)) persist(store);
  const { bldgMap, vehicleMap } = await getLookupMaps();
  const areaMap = new Map(prk.areas.map((a) => [a.id, a]));
  const q = String(filters.search || '').trim().toLowerCase();

  return prk.spaces
    .filter((s) => {
      const area = areaMap.get(s.areaId);
      if (!area) return false;
      if (filters.allowedBuildingIds && !filters.allowedBuildingIds.includes(area.buildingId)) return false;
      if (filters.areaId && s.areaId !== filters.areaId) return false;
      if (filters.buildingId && area.buildingId !== filters.buildingId) return false;
      if (filters.category && s.category !== filters.category) return false;
      if (filters.occupancyStatus && s.recordedOccupancyStatus !== filters.occupancyStatus) return false;
      if (q && !`${s.spaceNumber} ${s.floorOrZone} ${s.rowLabel} ${area.name}`.toLowerCase().includes(q)) return false;
      return true;
    })
    .map((s) => {
      const area = areaMap.get(s.areaId);
      const bldg = area ? bldgMap.get(area.buildingId) : null;
      const activeAssign = prk.assignments.find((as) => as.spaceId === s.id && as.status === 'active') || null;
      const occVehicle = s.lastOccupancyVehicleId ? vehicleMap.get(s.lastOccupancyVehicleId) : null;
      return {
        ...s,
        areaName: area?.name || s.areaId,
        buildingId: area?.buildingId,
        buildingName: bldg?.nameFa || bldg?.name || area?.buildingId,
        lastOccupancyPlate: s.lastOccupancyPlate || occVehicle?.licensePlate || null,
        activeAssignment: activeAssign,
      };
    });
}

export function upsertParkingSpace(payload: Partial<PrkSpace>): PrkSpace {
  const { store, prk } = getSlice();
  if (!payload.areaId) throw new Error('Parking area is required');
  if (!payload.spaceNumber?.trim()) throw new Error('Space number is required');
  const area = prk.areas.find((a) => a.id === payload.areaId);
  if (!area) throw new Error('Parking area not found');

  const spaceNum = payload.spaceNumber.trim();
  const duplicate = prk.spaces.find(
    (s) => s.areaId === payload.areaId && s.spaceNumber.toLowerCase() === spaceNum.toLowerCase() && s.id !== payload.id
  );
  if (duplicate) throw new Error(`Space number "${spaceNum}" already exists in this area`);

  const ts = nowIso();
  const existingIdx = payload.id ? prk.spaces.findIndex((s) => s.id === payload.id) : -1;
  if (existingIdx >= 0) {
    prk.spaces[existingIdx] = {
      ...prk.spaces[existingIdx],
      spaceNumber: spaceNum,
      zoneId: payload.zoneId ?? prk.spaces[existingIdx].zoneId ?? null,
      floorOrZone: (payload.floorOrZone ?? prk.spaces[existingIdx].floorOrZone ?? '').trim(),
      rowLabel: (payload.rowLabel ?? prk.spaces[existingIdx].rowLabel ?? '').trim(),
      category: (payload.category || prk.spaces[existingIdx].category) as PrkSpaceCategory,
      operationalStatus: (payload.operationalStatus || prk.spaces[existingIdx].operationalStatus) as PrkOperationalStatus,
      vehicleRestrictions: (payload.vehicleRestrictions ?? prk.spaces[existingIdx].vehicleRestrictions ?? '').trim(),
      notes: (payload.notes ?? prk.spaces[existingIdx].notes ?? '').trim(),
      updatedAt: ts,
    };
    persist(store);
    return prk.spaces[existingIdx];
  }

  const created: PrkSpace = {
    id: makeId('prk-sp'),
    areaId: payload.areaId,
    zoneId: payload.zoneId || null,
    spaceNumber: spaceNum,
    floorOrZone: (payload.floorOrZone || '').trim(),
    rowLabel: (payload.rowLabel || '').trim(),
    category: (payload.category || 'general') as PrkSpaceCategory,
    operationalStatus: (payload.operationalStatus || 'active') as PrkOperationalStatus,
    // Concept C starts as 'available' (manual_recorded) — NEVER inferred from assignment
    recordedOccupancyStatus: 'available',
    occupancySource: 'manual_recorded',
    lastOccupancyUpdatedAt: null,
    lastOccupancyVehicleId: null,
    lastOccupancyPlate: null,
    vehicleRestrictions: (payload.vehicleRestrictions || '').trim(),
    notes: (payload.notes || '').trim(),
    createdAt: ts,
    updatedAt: ts,
  };
  prk.spaces.push(created);
  persist(store);
  return created;
}

// ============================================================================
// CONCEPT A: PARKING PERMISSIONS (ENTITLEMENT)
// ============================================================================

export async function listParkingPermissions(filters: {
  subjectType?: string;
  status?: string;
  permissionType?: string;
  areaId?: string;
  buildingId?: string;
  search?: string;
  allowedBuildingIds?: string[] | null;
}): Promise<PrkPermission[]> {
  const { prk, store } = getSlice();
  if (expireStaleRecords(prk)) persist(store);
  const { orgMap, bldgMap, visitMap } = await getLookupMaps();
  const areaMap = new Map(prk.areas.map((a) => [a.id, a]));
  const q = String(filters.search || '').trim().toLowerCase();

  return prk.permissions
    .filter((p) => {
      if (filters.allowedBuildingIds && !filters.allowedBuildingIds.includes(p.buildingId)) return false;
      if (filters.subjectType && p.subjectType !== filters.subjectType) return false;
      if (filters.status && filters.status !== 'all' && p.status !== filters.status) return false;
      if (filters.permissionType && p.permissionType !== filters.permissionType) return false;
      if (filters.areaId && p.areaId !== filters.areaId) return false;
      if (filters.buildingId && p.buildingId !== filters.buildingId) return false;
      if (q && !`${p.referenceNo} ${p.personName} ${(p.vehiclePlates || []).join(' ')}`.toLowerCase().includes(q)) return false;
      return true;
    })
    .map((p) => {
      const org = orgMap.get(p.organizationId);
      const bldg = bldgMap.get(p.buildingId);
      const area = areaMap.get(p.areaId);
      const visit = p.visitRequestId ? visitMap.get(p.visitRequestId) : null;
      return {
        ...p,
        organizationName: org?.nameFa || org?.name || p.organizationId,
        buildingName: bldg?.nameFa || bldg?.name || p.buildingId,
        areaName: area?.name || p.areaId,
        visitRefNo: visit?.referenceNo || p.visitRefNo || null,
        visitStatus: visit?.status || p.visitStatus || null,
        visitDate: visit?.visitDate || p.visitDate || null,
      };
    });
}

export async function createParkingPermission(payload: {
  subjectType: 'employee' | 'visitor' | 'contractor';
  personId?: string;
  userId?: string;
  personName: string;
  vehicleIds?: string[];
  vehiclePlates?: string[];
  visitRequestId?: string;
  organizationId: string;
  buildingId: string;
  areaId: string;
  permissionType: PrkPermissionType;
  startDate: string;
  endDate?: string;
  allowedDays?: number[];
  allowedTimeFrom?: string;
  allowedTimeTo?: string;
  maxSimultaneousVehicles?: number;
  allowVisitExpiryException?: boolean;
  notes?: string;
  autoApprove?: boolean;
  requestedById?: string;
  requestedByName?: string;
}): Promise<PrkPermission> {
  const { store, prk } = getSlice();
  const area = prk.areas.find((a) => a.id === payload.areaId);
  if (!area) throw new Error('Parking area not found');
  if (!payload.personName?.trim()) throw new Error('Person name is required');
  if (!payload.startDate) throw new Error('Start date is required');

  const { vehicleMap, visitMap } = await getLookupMaps();

  // Visitor parking MUST link to an existing visit request (reusing VAM)
  let resolvedPersonId = payload.personId || null;
  let resolvedVehicleIds = Array.isArray(payload.vehicleIds) ? payload.vehicleIds.filter(Boolean) : [];
  let resolvedPlates = Array.isArray(payload.vehiclePlates)
    ? payload.vehiclePlates.map((x) => normalizePlate(x)).filter(Boolean)
    : [];

  if (payload.subjectType === 'visitor' && payload.visitRequestId) {
    const visit = visitMap.get(payload.visitRequestId);
    if (!visit) throw new Error('Linked visit request not found in Visitor & Access Management');
    if (['cancelled', 'rejected'].includes(String(visit.status || '').toLowerCase()) && !payload.allowVisitExpiryException) {
      throw new Error('Cannot grant parking permission for a cancelled or rejected visit request');
    }
    if (!resolvedPersonId && visit.personId) resolvedPersonId = visit.personId;
    if (visit.vehiclePlate && !resolvedPlates.includes(normalizePlate(visit.vehiclePlate))) {
      resolvedPlates.push(normalizePlate(visit.vehiclePlate));
    }
  }

  for (const vid of resolvedVehicleIds) {
    const v = vehicleMap.get(vid);
    if (v?.licensePlate && !resolvedPlates.includes(normalizePlate(v.licensePlate))) {
      resolvedPlates.push(normalizePlate(v.licensePlate));
    }
  }

  const ts = nowIso();
  const perm: PrkPermission = {
    id: makeId('prk-perm'),
    referenceNo: makeRefCode('PKP'),
    subjectType: payload.subjectType || 'employee',
    personId: resolvedPersonId,
    userId: payload.userId || null,
    personName: payload.personName.trim(),
    vehicleIds: resolvedVehicleIds,
    vehiclePlates: resolvedPlates,
    visitRequestId: payload.visitRequestId || null,
    organizationId: payload.organizationId || area.organizationId,
    buildingId: payload.buildingId || area.buildingId,
    areaId: area.id,
    permissionType: payload.permissionType || (payload.subjectType === 'visitor' ? 'visitor' : 'permanent'),
    startDate: payload.startDate,
    endDate: payload.endDate || null,
    allowedDays: Array.isArray(payload.allowedDays) && payload.allowedDays.length > 0 ? payload.allowedDays : [0, 1, 2, 3, 4, 5, 6],
    allowedTimeFrom: payload.allowedTimeFrom || '00:00',
    allowedTimeTo: payload.allowedTimeTo || '23:59',
    maxSimultaneousVehicles: Math.max(1, Number(payload.maxSimultaneousVehicles || 1)),
    status: payload.autoApprove ? 'active' : 'pending',
    allowVisitExpiryException: Boolean(payload.allowVisitExpiryException),
    requestedById: payload.requestedById,
    requestedByName: payload.requestedByName || 'system',
    approvedById: payload.autoApprove ? payload.requestedById || null : null,
    approvedByName: payload.autoApprove ? payload.requestedByName || null : null,
    approvedAt: payload.autoApprove ? ts : null,
    decisionReason: '',
    notes: (payload.notes || '').trim(),
    createdAt: ts,
    updatedAt: ts,
  };
  prk.permissions.unshift(perm);
  persist(store);
  return perm;
}

export function decideParkingPermission(params: {
  id: string;
  action: 'approve' | 'reject' | 'suspend' | 'revoke' | 'reactivate';
  reason?: string;
  actorId: string;
  actorName: string;
}): PrkPermission {
  const { store, prk } = getSlice();
  const perm = prk.permissions.find((p) => p.id === params.id);
  if (!perm) throw new Error('Parking permission not found');

  const statusMap: Record<typeof params.action, PrkPermissionStatus> = {
    approve: 'active',
    reject: 'rejected',
    suspend: 'suspended',
    revoke: 'revoked',
    reactivate: 'active',
  };
  perm.status = statusMap[params.action];
  perm.decisionReason = (params.reason || '').trim();
  if (params.action === 'approve' || params.action === 'reactivate') {
    perm.approvedById = params.actorId;
    perm.approvedByName = params.actorName;
    perm.approvedAt = nowIso();
  }
  perm.updatedAt = nowIso();
  persist(store);
  return perm;
}

// ============================================================================
// CONCEPT B: PARKING ASSIGNMENTS (DEDICATED SPACE ALLOCATION)
// ============================================================================

export async function listParkingAssignments(filters: {
  areaId?: string;
  spaceId?: string;
  status?: string;
  search?: string;
  allowedBuildingIds?: string[] | null;
}): Promise<PrkAssignment[]> {
  const { prk, store } = getSlice();
  if (expireStaleRecords(prk)) persist(store);
  const { bldgMap } = await getLookupMaps();
  const areaMap = new Map(prk.areas.map((a) => [a.id, a]));
  const spaceMap = new Map(prk.spaces.map((s) => [s.id, s]));
  const q = String(filters.search || '').trim().toLowerCase();

  return prk.assignments
    .filter((as) => {
      const area = areaMap.get(as.areaId);
      if (!area) return false;
      if (filters.allowedBuildingIds && !filters.allowedBuildingIds.includes(area.buildingId)) return false;
      if (filters.areaId && as.areaId !== filters.areaId) return false;
      if (filters.spaceId && as.spaceId !== filters.spaceId) return false;
      if (filters.status && filters.status !== 'all' && as.status !== filters.status) return false;
      if (q && !`${as.personName} ${as.licensePlate} ${spaceMap.get(as.spaceId)?.spaceNumber || ''}`.toLowerCase().includes(q)) return false;
      return true;
    })
    .map((as) => {
      const area = areaMap.get(as.areaId);
      const sp = spaceMap.get(as.spaceId);
      const bldg = area ? bldgMap.get(area.buildingId) : null;
      return {
        ...as,
        spaceNumber: sp?.spaceNumber || as.spaceId,
        spaceCategory: sp?.category,
        areaName: area?.name || as.areaId,
        buildingId: area?.buildingId,
        buildingName: bldg?.nameFa || bldg?.name || '',
      };
    });
}

export function createParkingAssignment(payload: {
  spaceId: string;
  personId?: string;
  userId?: string;
  personName: string;
  vehicleId?: string;
  licensePlate?: string;
  permissionId?: string;
  allocationMethod: 'admin_direct' | 'employee_request';
  startDate: string;
  endDate?: string;
  isTemporary?: boolean;
  notes?: string;
  actorId: string;
  actorName: string;
  autoApprove?: boolean;
  releaseExistingOnReassign?: boolean;
}): PrkAssignment {
  const { store, prk } = getSlice();
  const space = prk.spaces.find((s) => s.id === payload.spaceId);
  if (!space) throw new Error('Parking space not found');
  if (!payload.personName?.trim()) throw new Error('Person name is required');
  if (!payload.startDate) throw new Error('Start date is required');

  // General parking shouldn't silently hold a fixed assignment unless explicitly flagged/managed
  if (space.operationalStatus === 'inactive' || space.operationalStatus === 'blocked') {
    throw new Error('Cannot assign an inactive or blocked parking space');
  }

  const existingActive = prk.assignments.find((as) => as.spaceId === space.id && as.status === 'active');
  const shouldActivate = payload.allocationMethod === 'admin_direct' || Boolean(payload.autoApprove);

  if (shouldActivate && existingActive) {
    if (payload.releaseExistingOnReassign) {
      // Preserve history by marking prior assignment released (never deleting)
      existingActive.status = 'released';
      existingActive.releasedAt = nowIso();
      existingActive.releasedByName = payload.actorName;
      existingActive.updatedAt = nowIso();
    } else {
      throw new Error(
        `Space ${space.spaceNumber} already has an active assignment (${existingActive.personName}). Release or choose reassign.`
      );
    }
  }

  const ts = nowIso();
  const created: PrkAssignment = {
    id: makeId('prk-asg'),
    spaceId: space.id,
    areaId: space.areaId,
    personId: payload.personId || null,
    userId: payload.userId || null,
    personName: payload.personName.trim(),
    vehicleId: payload.vehicleId || null,
    licensePlate: normalizePlate(payload.licensePlate),
    permissionId: payload.permissionId || null,
    allocationMethod: payload.allocationMethod,
    startDate: payload.startDate,
    endDate: payload.endDate || null,
    isTemporary: Boolean(payload.isTemporary || payload.endDate),
    status: shouldActivate ? 'active' : 'pending',
    requestedById: payload.actorId,
    requestedByName: payload.actorName,
    approvedById: shouldActivate ? payload.actorId : null,
    approvedByName: shouldActivate ? payload.actorName : null,
    approvedAt: shouldActivate ? ts : null,
    releasedAt: null,
    releasedByName: null,
    notes: (payload.notes || '').trim(),
    createdAt: ts,
    updatedAt: ts,
  };
  prk.assignments.unshift(created);
  // NOTE: Do NOT infer or modify space.recordedOccupancyStatus from assignment alone!
  persist(store);
  return created;
}

export function updateParkingAssignmentStatus(params: {
  id: string;
  action: 'approve' | 'reject' | 'release';
  reason?: string;
  actorId: string;
  actorName: string;
}): PrkAssignment {
  const { store, prk } = getSlice();
  const asg = prk.assignments.find((a) => a.id === params.id);
  if (!asg) throw new Error('Assignment not found');

  if (params.action === 'approve') {
    const conflict = prk.assignments.find((a) => a.spaceId === asg.spaceId && a.status === 'active' && a.id !== asg.id);
    if (conflict) {
      throw new Error(`Cannot approve: space is already actively assigned to ${conflict.personName}`);
    }
    asg.status = 'active';
    asg.approvedById = params.actorId;
    asg.approvedByName = params.actorName;
    asg.approvedAt = nowIso();
  } else if (params.action === 'reject') {
    asg.status = 'rejected';
    asg.notes = params.reason ? `${asg.notes ? asg.notes + ' | ' : ''}Rejected: ${params.reason}` : asg.notes;
  } else {
    asg.status = 'released';
    asg.releasedAt = nowIso();
    asg.releasedByName = params.actorName;
    if (params.reason) {
      asg.notes = `${asg.notes ? asg.notes + ' | ' : ''}Released: ${params.reason}`;
    }
  }
  asg.updatedAt = nowIso();
  persist(store);
  return asg;
}

// ============================================================================
// RESERVATIONS
// ============================================================================

export async function listParkingReservations(filters: {
  areaId?: string;
  status?: string;
  date?: string;
  allowedBuildingIds?: string[] | null;
}): Promise<PrkReservation[]> {
  const { prk, store } = getSlice();
  if (expireStaleRecords(prk)) persist(store);
  const { bldgMap } = await getLookupMaps();
  const areaMap = new Map(prk.areas.map((a) => [a.id, a]));
  const spaceMap = new Map(prk.spaces.map((s) => [s.id, s]));

  return prk.reservations
    .filter((r) => {
      if (filters.allowedBuildingIds && !filters.allowedBuildingIds.includes(r.buildingId)) return false;
      if (filters.areaId && r.areaId !== filters.areaId) return false;
      if (filters.status && filters.status !== 'all' && r.status !== filters.status) return false;
      if (filters.date && r.requestedDate !== filters.date) return false;
      return true;
    })
    .map((r) => ({
      ...r,
      areaName: areaMap.get(r.areaId)?.name || r.areaId,
      buildingName: bldgMap.get(r.buildingId)?.nameFa || bldgMap.get(r.buildingId)?.name || r.buildingId,
      spaceNumber: r.spaceId ? spaceMap.get(r.spaceId)?.spaceNumber || null : null,
    }));
}

function timesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function createParkingReservation(payload: {
  areaId: string;
  spaceId?: string;
  personId?: string;
  userId?: string;
  personName: string;
  vehicleId?: string;
  licensePlate?: string;
  requestedDate: string;
  startTime: string;
  endTime: string;
  parkingType: 'dedicated' | 'shared' | 'visitor' | 'ev_charging' | 'accessible';
  notes?: string;
  autoApprove?: boolean;
  actorId: string;
  actorName: string;
}): PrkReservation {
  const { store, prk } = getSlice();
  expireStaleRecords(prk);
  const area = prk.areas.find((a) => a.id === payload.areaId);
  if (!area) throw new Error('Parking area not found');
  if (!payload.requestedDate || !payload.startTime || !payload.endTime) {
    throw new Error('Date, start time, and end time are required');
  }
  if (payload.startTime >= payload.endTime) {
    throw new Error('End time must be after start time');
  }

  const activeStatuses = new Set(['pending', 'approved']);

  if (payload.spaceId) {
    const sp = prk.spaces.find((s) => s.id === payload.spaceId);
    if (!sp) throw new Error('Parking space not found');
    const overlap = prk.reservations.find(
      (r) =>
        r.spaceId === sp.id &&
        r.requestedDate === payload.requestedDate &&
        activeStatuses.has(r.status) &&
        timesOverlap(payload.startTime, payload.endTime, r.startTime, r.endTime)
    );
    if (overlap) {
      throw new Error(`Overlapping reservation exists for space ${sp.spaceNumber} (${overlap.startTime}-${overlap.endTime})`);
    }
  } else {
    // Validate shared capacity for overlapping window
    const overlappingCount = prk.reservations.filter(
      (r) =>
        r.areaId === area.id &&
        !r.spaceId &&
        r.requestedDate === payload.requestedDate &&
        activeStatuses.has(r.status) &&
        timesOverlap(payload.startTime, payload.endTime, r.startTime, r.endTime)
    ).length;
    const sharedCap = area.totalCapacity > 0
      ? area.totalCapacity
      : prk.spaces.filter((s) => s.areaId === area.id && s.category !== 'dedicated').length;
    if (sharedCap > 0 && overlappingCount >= sharedCap) {
      throw new Error('Shared parking capacity is full for the requested time window');
    }
  }

  const ts = nowIso();
  const resv: PrkReservation = {
    id: makeId('prk-res'),
    referenceNo: makeRefCode('PKR'),
    organizationId: area.organizationId,
    buildingId: area.buildingId,
    areaId: area.id,
    spaceId: payload.spaceId || null,
    personId: payload.personId || null,
    userId: payload.userId || null,
    personName: payload.personName.trim(),
    vehicleId: payload.vehicleId || null,
    licensePlate: normalizePlate(payload.licensePlate),
    requestedDate: payload.requestedDate,
    startTime: payload.startTime,
    endTime: payload.endTime,
    parkingType: payload.parkingType || 'shared',
    status: payload.autoApprove ? 'approved' : 'pending',
    approvedById: payload.autoApprove ? payload.actorId : null,
    approvedByName: payload.autoApprove ? payload.actorName : null,
    approvedAt: payload.autoApprove ? ts : null,
    notes: (payload.notes || '').trim(),
    createdAt: ts,
    updatedAt: ts,
  };
  prk.reservations.unshift(resv);
  persist(store);
  return resv;
}

export function updateParkingReservationStatus(params: {
  id: string;
  action: 'approve' | 'reject' | 'cancel' | 'complete';
  actorId: string;
  actorName: string;
  note?: string;
}): PrkReservation {
  const { store, prk } = getSlice();
  const r = prk.reservations.find((item) => item.id === params.id);
  if (!r) throw new Error('Reservation not found');
  const map = {
    approve: 'approved',
    reject: 'rejected',
    cancel: 'cancelled',
    complete: 'completed',
  } as const;
  r.status = map[params.action];
  if (params.action === 'approve') {
    r.approvedById = params.actorId;
    r.approvedByName = params.actorName;
    r.approvedAt = nowIso();
  }
  if (params.note) r.notes = `${r.notes ? r.notes + ' | ' : ''}${params.note}`;
  r.updatedAt = nowIso();
  persist(store);
  return r;
}

// ============================================================================
// CONCEPT C: VALIDATION, ENTRY / EXIT & MANUAL OCCUPANCY UPDATES
// ============================================================================

export async function validateVehicleAccess(params: {
  licensePlate?: string;
  personQuery?: string;
  areaId?: string;
}) {
  const { prk, store } = getSlice();
  if (expireStaleRecords(prk)) persist(store);
  const { vehicles, visitMap, persons } = await getLookupMaps();
  const plateNorm = normalizePlate(params.licensePlate);
  const pQuery = String(params.personQuery || '').trim().toLowerCase();

  const matchedVehicle = plateNorm
    ? vehicles.find((v: any) => normalizePlate(v.licensePlate) === plateNorm) || null
    : null;
  const matchedPerson = matchedVehicle?.personId
    ? persons.find((p: any) => p.id === matchedVehicle.personId) || null
    : pQuery
    ? persons.find((p: any) => `${p.fullName} ${p.nationalId || ''} ${p.phone || ''}`.toLowerCase().includes(pQuery)) || null
    : null;

  const matchingPermissions = prk.permissions.filter((perm) => {
    if (params.areaId && perm.areaId !== params.areaId) return false;
    const plateHit = plateNorm && (perm.vehiclePlates || []).some((p) => normalizePlate(p) === plateNorm);
    const vehicleHit = matchedVehicle && (perm.vehicleIds || []).includes(matchedVehicle.id);
    const personHit =
      (matchedPerson && perm.personId === matchedPerson.id) ||
      (pQuery && perm.personName.toLowerCase().includes(pQuery));
    return Boolean(plateHit || vehicleHit || personHit);
  });

  const today = todayStr();
  const now = new Date();
  const day = now.getDay();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  let validPermission: PrkPermission | null = null;
  let denialReason = '';

  for (const perm of matchingPermissions) {
    if (perm.status !== 'active') {
      denialReason = `Permission ${perm.referenceNo} status is ${perm.status}`;
      continue;
    }
    if (perm.startDate > today || (perm.endDate && perm.endDate < today)) {
      denialReason = `Permission ${perm.referenceNo} is outside validity dates`;
      continue;
    }
    if (Array.isArray(perm.allowedDays) && perm.allowedDays.length > 0 && !perm.allowedDays.includes(day)) {
      denialReason = `Permission ${perm.referenceNo} is not valid on today's weekday`;
      continue;
    }
    if (perm.allowedTimeFrom && perm.allowedTimeTo && (hhmm < perm.allowedTimeFrom || hhmm > perm.allowedTimeTo)) {
      denialReason = `Permission ${perm.referenceNo} is outside permitted hours (${perm.allowedTimeFrom}-${perm.allowedTimeTo})`;
      continue;
    }
    if (perm.subjectType === 'visitor' && perm.visitRequestId) {
      const visit = visitMap.get(perm.visitRequestId);
      if (visit && ['cancelled', 'rejected', 'expired'].includes(String(visit.status || '').toLowerCase()) && !perm.allowVisitExpiryException) {
        denialReason = `Linked visit request (${visit.referenceNo}) is ${visit.status}`;
        continue;
      }
    }
    validPermission = perm;
    break;
  }

  const assignment =
    prk.assignments.find(
      (a) =>
        a.status === 'active' &&
        (!params.areaId || a.areaId === params.areaId) &&
        ((plateNorm && normalizePlate(a.licensePlate) === plateNorm) ||
          (matchedPerson && a.personId === matchedPerson.id) ||
          (validPermission && a.permissionId === validPermission.id))
    ) || null;

  const assignedSpace = assignment ? prk.spaces.find((s) => s.id === assignment.spaceId) || null : null;

  return {
    authorized: Boolean(validPermission),
    reason: validPermission ? 'Authorized parking entitlement verified' : denialReason || 'No active parking permission found',
    vehicle: matchedVehicle || (plateNorm ? { licensePlate: plateNorm } : null),
    person: matchedPerson,
    permission: validPermission || matchingPermissions[0] || null,
    assignment,
    assignedSpace,
  };
}

export async function recordParkingEvent(payload: {
  eventType: PrkEventType;
  areaId: string;
  spaceId?: string;
  vehicleId?: string;
  licensePlate?: string;
  personId?: string;
  personName?: string;
  permissionId?: string;
  assignmentId?: string;
  reservationId?: string;
  visitRequestId?: string;
  occupancyStatusAfter?: PrkOccupancyStatus;
  occupancySource?: PrkOccupancySource;
  validationResult?: 'allowed' | 'denied' | 'warning';
  validationReason?: string;
  notes?: string;
  actorId: string;
  actorName: string;
}): Promise<PrkOccupancyEvent> {
  const { store, prk } = getSlice();
  const area = prk.areas.find((a) => a.id === payload.areaId);
  if (!area) throw new Error('Parking area not found');
  const space = payload.spaceId ? prk.spaces.find((s) => s.id === payload.spaceId) || null : null;
  const ts = nowIso();
  const plateNorm = normalizePlate(payload.licensePlate);

  // Update last recorded occupancy status on space when applicable
  let occAfter = payload.occupancyStatusAfter || null;
  if (space) {
    if (!occAfter) {
      if (payload.eventType === 'entry' || payload.eventType === 'reservation_checkin') occAfter = 'occupied';
      else if (payload.eventType === 'exit') occAfter = 'available';
    }
    if (occAfter) {
      space.recordedOccupancyStatus = occAfter;
      space.occupancySource = payload.occupancySource || (payload.eventType === 'manual_occupancy' ? 'manual_recorded' : 'gate_event');
      space.lastOccupancyUpdatedAt = ts;
      space.lastOccupancyVehicleId = occAfter === 'occupied' ? payload.vehicleId || null : null;
      space.lastOccupancyPlate = occAfter === 'occupied' ? plateNorm || null : null;
      space.updatedAt = ts;
    }
  }

  const event: PrkOccupancyEvent = {
    id: makeId('prk-evt'),
    eventType: payload.eventType,
    organizationId: area.organizationId,
    buildingId: area.buildingId,
    areaId: area.id,
    spaceId: space?.id || null,
    vehicleId: payload.vehicleId || null,
    licensePlate: plateNorm,
    personId: payload.personId || null,
    personName: (payload.personName || '').trim(),
    permissionId: payload.permissionId || null,
    assignmentId: payload.assignmentId || null,
    reservationId: payload.reservationId || null,
    visitRequestId: payload.visitRequestId || null,
    occupancyStatusAfter: occAfter,
    occupancySource: payload.occupancySource || (payload.eventType === 'manual_occupancy' ? 'manual_recorded' : 'gate_event'),
    validationResult: payload.validationResult || (payload.eventType === 'unauthorized_attempt' || payload.eventType === 'validation_failed' ? 'denied' : 'allowed'),
    validationReason: (payload.validationReason || '').trim(),
    recordedById: payload.actorId,
    recordedByName: payload.actorName,
    eventTime: ts,
    notes: (payload.notes || '').trim(),
  };
  prk.occupancyEvents.unshift(event);
  if (prk.occupancyEvents.length > 5000) prk.occupancyEvents = prk.occupancyEvents.slice(0, 5000);
  persist(store);
  return event;
}

export async function listParkingEvents(filters: {
  areaId?: string;
  eventType?: string;
  plate?: string;
  allowedBuildingIds?: string[] | null;
  limit?: number;
}): Promise<PrkOccupancyEvent[]> {
  const { prk } = getSlice();
  const { bldgMap } = await getLookupMaps();
  const areaMap = new Map(prk.areas.map((a) => [a.id, a]));
  const spaceMap = new Map(prk.spaces.map((s) => [s.id, s]));
  const plateQ = normalizePlate(filters.plate);

  return prk.occupancyEvents
    .filter((e) => {
      if (filters.allowedBuildingIds && !filters.allowedBuildingIds.includes(e.buildingId)) return false;
      if (filters.areaId && e.areaId !== filters.areaId) return false;
      if (filters.eventType && e.eventType !== filters.eventType) return false;
      if (plateQ && !normalizePlate(e.licensePlate).includes(plateQ)) return false;
      return true;
    })
    .slice(0, filters.limit || 200)
    .map((e) => ({
      ...e,
      areaName: areaMap.get(e.areaId)?.name || e.areaId,
      buildingName: bldgMap.get(e.buildingId)?.nameFa || bldgMap.get(e.buildingId)?.name || e.buildingId,
      spaceNumber: e.spaceId ? spaceMap.get(e.spaceId)?.spaceNumber || null : null,
    }));
}

// ============================================================================
// VIOLATIONS
// ============================================================================

export async function listParkingViolations(filters: {
  areaId?: string;
  status?: string;
  violationType?: string;
  search?: string;
  allowedBuildingIds?: string[] | null;
}): Promise<PrkViolation[]> {
  const { prk } = getSlice();
  const { bldgMap } = await getLookupMaps();
  const areaMap = new Map(prk.areas.map((a) => [a.id, a]));
  const spaceMap = new Map(prk.spaces.map((s) => [s.id, s]));
  const q = String(filters.search || '').trim().toLowerCase();

  return prk.violations
    .filter((v) => {
      if (filters.allowedBuildingIds && !filters.allowedBuildingIds.includes(v.buildingId)) return false;
      if (filters.areaId && v.areaId !== filters.areaId) return false;
      if (filters.status && filters.status !== 'all' && v.status !== filters.status) return false;
      if (filters.violationType && v.violationType !== filters.violationType) return false;
      if (q && !`${v.referenceNo} ${v.licensePlate} ${v.personName} ${v.description}`.toLowerCase().includes(q)) return false;
      return true;
    })
    .map((v) => ({
      ...v,
      areaName: areaMap.get(v.areaId)?.name || v.areaId,
      buildingName: bldgMap.get(v.buildingId)?.nameFa || bldgMap.get(v.buildingId)?.name || v.buildingId,
      spaceNumber: v.spaceId ? spaceMap.get(v.spaceId)?.spaceNumber || null : null,
    }));
}

export function createParkingViolation(payload: {
  areaId: string;
  spaceId?: string;
  vehicleId?: string;
  licensePlate: string;
  personId?: string;
  personName?: string;
  permissionId?: string;
  assignmentId?: string;
  reservationId?: string;
  violationType: PrkViolationType;
  severity?: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  evidence?: Array<{ name: string; note?: string; url?: string }>;
  actorId: string;
  actorName: string;
}): PrkViolation {
  const { store, prk } = getSlice();
  const area = prk.areas.find((a) => a.id === payload.areaId);
  if (!area) throw new Error('Parking area not found');
  if (!payload.licensePlate?.trim()) throw new Error('License plate is required');
  if (!payload.description?.trim()) throw new Error('Description is required');
  const ts = nowIso();
  const v: PrkViolation = {
    id: makeId('prk-vio'),
    referenceNo: makeRefCode('PKV'),
    organizationId: area.organizationId,
    buildingId: area.buildingId,
    areaId: area.id,
    spaceId: payload.spaceId || null,
    vehicleId: payload.vehicleId || null,
    licensePlate: normalizePlate(payload.licensePlate),
    personId: payload.personId || null,
    personName: (payload.personName || '').trim(),
    permissionId: payload.permissionId || null,
    assignmentId: payload.assignmentId || null,
    reservationId: payload.reservationId || null,
    violationType: payload.violationType || 'other',
    severity: payload.severity || 'medium',
    occurredAt: ts,
    description: payload.description.trim(),
    reporterId: payload.actorId,
    reporterName: payload.actorName,
    evidence: Array.isArray(payload.evidence) ? payload.evidence : [],
    status: 'open',
    followupAction: '',
    resolutionDetails: '',
    resolvedById: null,
    resolvedByName: null,
    resolvedAt: null,
    createdAt: ts,
    updatedAt: ts,
  };
  prk.violations.unshift(v);
  persist(store);
  return v;
}

export function updateParkingViolation(params: {
  id: string;
  status: PrkViolationStatus;
  followupAction?: string;
  resolutionDetails?: string;
  actorId: string;
  actorName: string;
}): PrkViolation {
  const { store, prk } = getSlice();
  const v = prk.violations.find((item) => item.id === params.id);
  if (!v) throw new Error('Violation not found');
  v.status = params.status;
  if (params.followupAction !== undefined) v.followupAction = params.followupAction;
  if (params.resolutionDetails !== undefined) v.resolutionDetails = params.resolutionDetails;
  if (params.status === 'resolved' || params.status === 'dismissed') {
    v.resolvedById = params.actorId;
    v.resolvedByName = params.actorName;
    v.resolvedAt = nowIso();
  }
  v.updatedAt = nowIso();
  persist(store);
  return v;
}

// ============================================================================
// DASHBOARD & REPORTS
// ============================================================================

export function getParkingDashboardSummary(filters: {
  organizationId?: string;
  buildingId?: string;
  areaId?: string;
  allowedBuildingIds?: string[] | null;
}): PrkDashboardSummary {
  const { prk, store } = getSlice();
  if (expireStaleRecords(prk)) persist(store);

  const areas = prk.areas.filter((a) => {
    if (filters.allowedBuildingIds && !filters.allowedBuildingIds.includes(a.buildingId)) return false;
    if (filters.organizationId && a.organizationId !== filters.organizationId) return false;
    if (filters.buildingId && a.buildingId !== filters.buildingId) return false;
    if (filters.areaId && a.id !== filters.areaId) return false;
    return true;
  });
  const areaIds = new Set(areas.map((a) => a.id));
  const spaces = prk.spaces.filter((s) => areaIds.has(s.areaId));
  const perms = prk.permissions.filter((p) => areaIds.has(p.areaId));
  const assigns = prk.assignments.filter((a) => areaIds.has(a.areaId));
  const resvs = prk.reservations.filter((r) => areaIds.has(r.areaId));
  const vios = prk.violations.filter((v) => areaIds.has(v.areaId));

  const soonLimit = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
  const today = todayStr();

  const totalCapFromAreas = areas.reduce((sum, a) => sum + (a.totalCapacity || 0), 0);

  return {
    totalCapacity: Math.max(totalCapFromAreas, spaces.length),
    spacesDefined: spaces.length,
    dedicatedSpaces: spaces.filter((s) => s.category === 'dedicated' || s.category === 'management').length,
    generalSpaces: spaces.filter((s) => s.category === 'general').length,
    visitorSpaces: spaces.filter((s) => s.category === 'visitor').length,
    assignedSpaces: assigns.filter((a) => a.status === 'active').length,
    recordedAvailableSpaces: spaces.filter((s) => s.recordedOccupancyStatus === 'available' && s.operationalStatus === 'active').length,
    recordedOccupiedSpaces: spaces.filter((s) => s.recordedOccupancyStatus === 'occupied').length,
    recordedReservedSpaces: spaces.filter((s) => s.recordedOccupancyStatus === 'reserved').length,
    unavailableSpaces: spaces.filter((s) => s.recordedOccupancyStatus === 'unavailable' || s.operationalStatus !== 'active').length,
    activePermissions: perms.filter((p) => p.status === 'active').length,
    expiringPermissions: perms.filter((p) => p.status === 'active' && p.endDate && p.endDate >= today && p.endDate <= soonLimit).length,
    pendingPermissions: perms.filter((p) => p.status === 'pending').length,
    activeReservations: resvs.filter((r) => r.status === 'approved' || r.status === 'pending').length,
    openViolations: vios.filter((v) => v.status === 'open' || v.status === 'under_review').length,
    visitorPermissionsActive: perms.filter((p) => p.status === 'active' && p.subjectType === 'visitor').length,
    occupancyDataNotice:
      'Occupancy reflects last recorded operational status (manual/gate logs), not sensor-confirmed real-time presence.',
    sensorConfirmedCount: spaces.filter((s) => s.occupancySource === 'sensor_confirmed').length,
    manualRecordedCount: spaces.filter((s) => s.occupancySource !== 'sensor_confirmed').length,
  };
}

export function getPrkReportData(reportType: string): any[] {
  const { prk } = getSlice();
  const areaMap = new Map(prk.areas.map((a) => [a.id, a]));
  const today = todayStr();
  const soon = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);

  if (reportType === 'prk_violations') {
    return prk.violations.map((v) => ({
      ref: v.referenceNo,
      person: `${v.licensePlate}${v.personName ? ` — ${v.personName}` : ''}`,
      scope: areaMap.get(v.areaId)?.name || v.areaId,
      status: v.status,
      timestamp: v.occurredAt,
    }));
  }
  if (reportType === 'prk_expiring_permissions') {
    return prk.permissions
      .filter((p) => p.status === 'active' && p.endDate && p.endDate >= today && p.endDate <= soon)
      .map((p) => ({
        ref: p.referenceNo,
        person: p.personName,
        scope: areaMap.get(p.areaId)?.name || p.areaId,
        status: `expires ${p.endDate}`,
        timestamp: p.updatedAt,
      }));
  }
  if (reportType === 'prk_occupancy') {
    return prk.spaces.map((s) => ({
      ref: s.spaceNumber,
      person: s.lastOccupancyPlate || '-',
      scope: `${areaMap.get(s.areaId)?.name || s.areaId} (${s.occupancySource})`,
      status: s.recordedOccupancyStatus,
      timestamp: s.lastOccupancyUpdatedAt || s.updatedAt,
    }));
  }
  return prk.occupancyEvents.slice(0, 200).map((e) => ({
    ref: e.eventType,
    person: `${e.licensePlate || '-'} ${e.personName ? `(${e.personName})` : ''}`,
    scope: areaMap.get(e.areaId)?.name || e.areaId,
    status: e.validationResult,
    timestamp: e.eventTime,
  }));
}
