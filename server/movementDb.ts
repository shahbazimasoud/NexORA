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
import { getVamMetadataData, listPersons } from './visitorDb';
import {
  MovApproval,
  MovApprovalStageKey,
  MovCustodyTransfer,
  MovDashboardSummary,
  MovDiscrepancy,
  MovDiscrepancyStatus,
  MovDiscrepancyType,
  MovEvent,
  MovItem,
  MovReceipt,
  MovReceiptItemLine,
  MovRequest,
  MovReturn,
  MovStatus,
  MovType,
} from '../src/types/movement';

interface MovStoreSlice {
  requests: Array<MovRequest & { qrTokenHash?: string | null; qrUsedStages?: string[] }>;
  items: MovItem[];
  approvals: MovApproval[];
  custodyTransfers: MovCustodyTransfer[];
  events: MovEvent[];
  receipts: MovReceipt[];
  returns: MovReturn[];
  discrepancies: MovDiscrepancy[];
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

function createEmptySlice(): MovStoreSlice {
  return {
    requests: [],
    items: [],
    approvals: [],
    custodyTransfers: [],
    events: [],
    receipts: [],
    returns: [],
    discrepancies: [],
  };
}

function getSlice(): { store: any; mov: MovStoreSlice } {
  const store = loadFallbackStore() as any;
  if (!store.mov_store || typeof store.mov_store !== 'object') {
    store.mov_store = createEmptySlice();
    saveFallbackStore(store);
  }
  const mov = store.mov_store as MovStoreSlice;
  if (!Array.isArray(mov.requests)) mov.requests = [];
  if (!Array.isArray(mov.items)) mov.items = [];
  if (!Array.isArray(mov.approvals)) mov.approvals = [];
  if (!Array.isArray(mov.custodyTransfers)) mov.custodyTransfers = [];
  if (!Array.isArray(mov.events)) mov.events = [];
  if (!Array.isArray(mov.receipts)) mov.receipts = [];
  if (!Array.isArray(mov.returns)) mov.returns = [];
  if (!Array.isArray(mov.discrepancies)) mov.discrepancies = [];
  return { store, mov };
}

function persist(store: any): void {
  saveFallbackStore(store);
}

export async function initMovementTables(): Promise<void> {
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
    console.warn('[MOV] Postgres migration notice:', err?.message || err);
  }
}

export async function recordMovAudit(params: {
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
      category: 'material_movement',
      action: params.action,
      title: params.action,
      titleEn: params.action,
      actor: {
        username: params.actorUsername || 'system',
        role: params.actorRole || 'user',
        ipAddress: params.ipAddress || 'internal',
      },
      target: {
        type: 'material_movement',
        id: params.targetId || params.target,
        name: params.target,
      },
      severity: params.severity || (params.status === 'denied' || params.status === 'failed' ? 'warning' : 'info'),
      status: params.status === 'denied' ? 'denied' : params.status === 'failed' ? 'failed' : 'success',
      details: params.details,
      detailsEn: params.details,
      metadata: {
        auditCategory: 'material_movement',
        auditAction: params.action,
        buildingName: params.buildingName,
        ...(params.metadata || {}),
      },
    });
  } catch {}
}

function getDefaultApprovalStages(type: MovType): Array<{ key: MovApprovalStageKey; fa: string; en: string; role: string }> {
  if (type === 'permanent_exit') {
    return [
      { key: 'department_manager', fa: 'تایید مدیر دپارتمان مبدا', en: 'Department Manager Approval', role: 'Department Manager' },
      { key: 'asset_owner', fa: 'تایید مسئول اموال / دارایی', en: 'Asset Owner Approval', role: 'Asset Owner' },
      { key: 'management', fa: 'تایید مدیریت مجاز', en: 'Authorized Management Approval', role: 'Management' },
      { key: 'security', fa: 'تایید و کنترل حراست', en: 'Security Verification', role: 'Security' },
    ];
  }
  if (type === 'temporary_exit' || type === 'contractor_handover') {
    return [
      { key: 'department_manager', fa: 'تایید مدیر دپارتمان', en: 'Department Manager Approval', role: 'Department Manager' },
      { key: 'asset_owner', fa: 'تایید مسئول اموال', en: 'Asset Owner Approval', role: 'Asset Owner' },
      { key: 'security', fa: 'مجوز خروج حراست', en: 'Security Release Authorization', role: 'Security' },
    ];
  }
  return [
    { key: 'department_manager', fa: 'تایید مدیر دپارتمان', en: 'Department Manager Approval', role: 'Department Manager' },
    { key: 'asset_owner', fa: 'تایید مسئول اموال', en: 'Asset Owner Approval', role: 'Asset Owner' },
    { key: 'dispatch_auth', fa: 'مجوز خروج از مبدا', en: 'Dispatch Authorization', role: 'Dispatch Officer' },
  ];
}

function logEvent(
  mov: MovStoreSlice,
  params: {
    movementId: string;
    eventType: string;
    fromStatus?: MovStatus | null;
    toStatus?: MovStatus | null;
    location?: string;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
    details: string;
    metadata?: Record<string, any>;
  }
) {
  mov.events.unshift({
    id: makeId('mov-evt'),
    movementId: params.movementId,
    eventType: params.eventType,
    fromStatus: params.fromStatus ?? null,
    toStatus: params.toStatus ?? null,
    location: params.location || '',
    actorId: params.actorId,
    actorName: params.actorName || 'system',
    actorRole: params.actorRole || '',
    details: params.details,
    metadata: params.metadata || {},
    eventTime: nowIso(),
  });
}

function enrichRequest(req: any, mov: MovStoreSlice, orgMap: Map<string, any>, bldgMap: Map<string, any>, deptMap: Map<string, any>): MovRequest {
  const reqItems = mov.items.filter((i) => i.movementId === req.id);
  const reqDiscs = mov.discrepancies.filter((d) => d.movementId === req.id && d.status !== 'resolved' && d.status !== 'closed');
  const hasReturnItems = reqItems.some((i) => i.returnRequired && i.returnedQuantity < i.receivedQuantity + Math.max(0, i.dispatchedQuantity - i.receivedQuantity));
  const anyUnreturned = reqItems.some((i) => i.returnRequired && i.returnedQuantity < i.quantity);
  const today = todayStr();
  const isOverdueReturn =
    Boolean(req.expectedReturnDate && req.expectedReturnDate < today && anyUnreturned) &&
    !['closed', 'cancelled', 'rejected', 'returned'].includes(req.status);

  const { qrTokenHash: _h, qrUsedStages: _u, ...safe } = req;
  return {
    ...safe,
    organizationName: orgMap.get(req.organizationId)?.nameFa || orgMap.get(req.organizationId)?.name || req.organizationId,
    sourceBuildingName: bldgMap.get(req.sourceBuildingId)?.nameFa || bldgMap.get(req.sourceBuildingId)?.name || req.sourceBuildingId,
    destinationBuildingName: req.destinationBuildingId
      ? bldgMap.get(req.destinationBuildingId)?.nameFa || bldgMap.get(req.destinationBuildingId)?.name || req.destinationBuildingId
      : '',
    departmentName: req.departmentName || deptMap.get(req.departmentId)?.nameFa || deptMap.get(req.departmentId)?.name || '',
    itemCount: reqItems.length,
    returnRequired: hasReturnItems || reqItems.some((i) => i.returnRequired),
    isOverdueReturn,
    openDiscrepancyCount: reqDiscs.length,
    criticalDiscrepancyCount: reqDiscs.filter((d) => d.severity === 'critical' || d.severity === 'high').length,
    items: reqItems,
  };
}

async function getLookups() {
  const vam = await getVamMetadataData();
  const store = loadFallbackStore() as any;
  const orgMap = new Map<string, any>((vam.organizations || []).map((o: any) => [o.id, o]));
  const bldgMap = new Map<string, any>((vam.buildings || []).map((b: any) => [b.id, b]));
  const deptMap = new Map<string, any>((vam.departments || []).map((d: any) => [d.id, d]));

  // Reuse optional ManageEngine asset cache if populated (never creates duplicate asset registry)
  const cachedAssets: Array<{ id: string; name: string; assetTag: string; serialNumber: string; category: string }> = [];
  const cacheObj = store.manageengine_assets_cache || {};
  for (const arr of Object.values(cacheObj)) {
    if (Array.isArray(arr)) {
      for (const a of arr.slice(0, 200)) {
        if (a && (a.id || a.assetTag || a.serialNumber || a.name)) {
          cachedAssets.push({
            id: String(a.id || a.asset_id || a.assetTag || makeId('asset')),
            name: String(a.name || a.asset_name || a.hostname || 'Asset'),
            assetTag: String(a.asset_tag || a.assetTag || ''),
            serialNumber: String(a.serial_number || a.serialNumber || ''),
            category: String(a.product_type || a.category || 'IT Asset'),
          });
        }
      }
    }
  }
  return { vam, orgMap, bldgMap, deptMap, cachedAssets };
}

export async function getMovMetadataData(allowedBuildingIds: string[] | null = null) {
  const { vam, cachedAssets } = await getLookups();
  const persons = listPersons({ includeArchived: false, canViewSensitive: false });
  const users = await getAllUsers().catch(() => []);
  return {
    organizations: vam.organizations || [],
    buildings: (vam.buildings || []).filter((b: any) => !allowedBuildingIds || allowedBuildingIds.includes(b.id)),
    departments: vam.departments || [],
    persons: persons.map((p: any) => ({
      id: p.id,
      fullName: p.fullName,
      phone: p.phone,
      organizationId: p.organizationId,
    })),
    users: (Array.isArray(users) ? users : [])
      .filter((u: any) => u && u.status !== 'disabled')
      .map((u: any) => ({
        id: u.id,
        username: u.username,
        fullName: u.fullName || u.username,
        role: u.role || 'User',
      })),
    cachedAssets,
  };
}

// ============================================================================
// REQUESTS & WORKFLOW
// ============================================================================

export async function listMovementRequests(filters: {
  status?: string;
  movementType?: string;
  buildingId?: string;
  departmentId?: string;
  search?: string;
  externalOnly?: boolean;
  operationsOnly?: boolean;
  allowedBuildingIds?: string[] | null;
}): Promise<MovRequest[]> {
  const { mov } = getSlice();
  const { orgMap, bldgMap, deptMap } = await getLookups();
  const q = String(filters.search || '').trim().toLowerCase();

  return mov.requests
    .filter((r) => {
      if (
        filters.allowedBuildingIds &&
        !filters.allowedBuildingIds.includes(r.sourceBuildingId) &&
        !(r.destinationBuildingId && filters.allowedBuildingIds.includes(r.destinationBuildingId))
      ) {
        return false;
      }
      if (filters.status && filters.status !== 'all') {
        if (filters.status === 'approved_group') {
          if (!['approved', 'ready_for_dispatch'].includes(r.status)) return false;
        } else if (r.status !== filters.status) {
          return false;
        }
      }
      if (filters.movementType && r.movementType !== filters.movementType) return false;
      if (filters.externalOnly && !['temporary_exit', 'permanent_exit', 'contractor_handover'].includes(r.movementType)) return false;
      if (
        filters.operationsOnly &&
        !['approved', 'ready_for_dispatch', 'released', 'in_transit', 'arrived', 'awaiting_receipt', 'partially_received', 'disputed'].includes(r.status)
      ) {
        return false;
      }
      if (filters.buildingId && r.sourceBuildingId !== filters.buildingId && r.destinationBuildingId !== filters.buildingId) return false;
      if (filters.departmentId && r.departmentId !== filters.departmentId) return false;
      if (q) {
        const itemsText = mov.items.filter((i) => i.movementId === r.id).map((i) => `${i.itemName} ${i.assetTag} ${i.serialNumber}`).join(' ');
        if (!`${r.referenceNo} ${r.requesterName} ${r.reason} ${r.externalRecipient} ${r.carrierName} ${itemsText}`.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    })
    .map((r) => enrichRequest(r, mov, orgMap, bldgMap, deptMap));
}

export async function getMovementDetails(idOrRef: string) {
  const { mov } = getSlice();
  const req = mov.requests.find((r) => r.id === idOrRef || r.referenceNo.toLowerCase() === String(idOrRef).toLowerCase());
  if (!req) return null;
  const { orgMap, bldgMap, deptMap } = await getLookups();
  return {
    request: enrichRequest(req, mov, orgMap, bldgMap, deptMap),
    items: mov.items.filter((i) => i.movementId === req.id),
    approvals: mov.approvals.filter((a) => a.movementId === req.id).sort((a, b) => a.stageOrder - b.stageOrder),
    custodyTransfers: mov.custodyTransfers.filter((c) => c.movementId === req.id).sort((a, b) => a.handoverTime.localeCompare(b.handoverTime)),
    events: mov.events.filter((e) => e.movementId === req.id),
    receipts: mov.receipts.filter((rc) => rc.movementId === req.id),
    returns: mov.returns.filter((rt) => rt.movementId === req.id),
    discrepancies: mov.discrepancies.filter((d) => d.movementId === req.id),
  };
}

export function createMovementRequest(payload: {
  movementType: MovType;
  organizationId: string;
  departmentId?: string;
  departmentName?: string;
  requesterPersonId?: string;
  requesterName: string;
  requesterUserId?: string;
  sourceBuildingId: string;
  sourceLocation?: string;
  destinationBuildingId?: string;
  destinationLocation?: string;
  externalRecipient?: string;
  carrierName?: string;
  carrierContact?: string;
  plannedMovementDate: string;
  expectedArrivalTime?: string;
  expectedReturnDate?: string;
  returnConditions?: string;
  reason: string;
  notes?: string;
  submitNow?: boolean;
  items: Array<{
    itemName: string;
    category?: string;
    description?: string;
    quantity: number;
    unit?: string;
    assetRecordId?: string;
    assetTag?: string;
    serialNumber?: string;
    conditionBefore?: string;
    estimatedValue?: number;
    currency?: string;
    returnRequired?: boolean;
    expectedReturnDate?: string;
  }>;
  actorId: string;
  actorName: string;
  actorRole: string;
}): { request: MovRequest; issuedQrToken: string } {
  const { store, mov } = getSlice();
  if (!payload.organizationId) throw new Error('Organization is required');
  if (!payload.sourceBuildingId) throw new Error('Source building is required');
  if (!payload.reason?.trim()) throw new Error('Movement reason is required');
  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    throw new Error('At least one movement item is required');
  }

  const ts = nowIso();
  const id = makeId('mov-req');
  const rawQrToken = crypto.randomBytes(24).toString('hex');
  const qrExpiresAt = new Date(Date.now() + 30 * 86400_000).toISOString();
  const initialStatus: MovStatus = payload.submitNow === false ? 'draft' : 'pending_approval';

  const newReq: MovRequest & { qrTokenHash?: string | null; qrUsedStages?: string[] } = {
    id,
    referenceNo: makeRefCode('MOV'),
    movementType: payload.movementType || 'internal_transfer',
    organizationId: payload.organizationId,
    requesterUserId: payload.requesterUserId || payload.actorId,
    requesterPersonId: payload.requesterPersonId || null,
    requesterName: (payload.requesterName || payload.actorName).trim(),
    departmentId: payload.departmentId || null,
    departmentName: (payload.departmentName || '').trim(),
    sourceBuildingId: payload.sourceBuildingId,
    sourceLocation: (payload.sourceLocation || '').trim(),
    destinationBuildingId: payload.destinationBuildingId || null,
    destinationLocation: (payload.destinationLocation || '').trim(),
    externalRecipient: (payload.externalRecipient || '').trim(),
    carrierName: (payload.carrierName || '').trim(),
    carrierContact: (payload.carrierContact || '').trim(),
    currentCustodianId: payload.actorId,
    currentCustodianName: (payload.requesterName || payload.actorName).trim(),
    requestDate: todayStr(),
    plannedMovementDate: payload.plannedMovementDate || todayStr(),
    expectedArrivalTime: (payload.expectedArrivalTime || '').trim(),
    expectedReturnDate: (payload.expectedReturnDate || '').trim(),
    returnConditions: (payload.returnConditions || '').trim(),
    reason: payload.reason.trim(),
    status: initialStatus,
    currentApprovalStageOrder: 1,
    qrExpiresAt,
    qrTokenHash: hashToken(rawQrToken),
    qrUsedStages: [],
    releasedAt: null,
    arrivedAt: null,
    closedAt: null,
    closedByName: null,
    overrideReason: '',
    notes: (payload.notes || '').trim(),
    createdAt: ts,
    updatedAt: ts,
  };
  mov.requests.unshift(newReq);

  for (const it of payload.items) {
    if (!it.itemName?.trim()) continue;
    mov.items.push({
      id: makeId('mov-itm'),
      movementId: id,
      itemName: it.itemName.trim(),
      category: (it.category || '').trim(),
      description: (it.description || '').trim(),
      quantity: Math.max(0.01, Number(it.quantity || 1)),
      dispatchedQuantity: 0,
      receivedQuantity: 0,
      returnedQuantity: 0,
      unit: (it.unit || 'pcs').trim(),
      assetRecordId: it.assetRecordId || null,
      assetTag: (it.assetTag || '').trim(),
      serialNumber: (it.serialNumber || '').trim(),
      conditionBefore: (it.conditionBefore || 'good').trim(),
      estimatedValue: it.estimatedValue !== undefined && it.estimatedValue !== null ? Number(it.estimatedValue) : null,
      currency: it.currency || 'IRR',
      attachments: [],
      returnRequired: Boolean(it.returnRequired || payload.movementType === 'temporary_exit'),
      expectedReturnDate: (it.expectedReturnDate || payload.expectedReturnDate || '').trim(),
      createdAt: ts,
    });
  }

  const stages = getDefaultApprovalStages(newReq.movementType);
  stages.forEach((st, idx) => {
    mov.approvals.push({
      id: makeId('mov-apr'),
      movementId: id,
      stageOrder: idx + 1,
      stageKey: st.key,
      stageLabelFa: st.fa,
      stageLabelEn: st.en,
      requiredRole: st.role,
      decision: 'pending',
      approverId: null,
      approverName: null,
      approverRole: null,
      comments: '',
      rejectionReason: '',
      decidedAt: null,
      createdAt: ts,
    });
  });

  logEvent(mov, {
    movementId: id,
    eventType: 'request_created',
    fromStatus: null,
    toStatus: initialStatus,
    location: newReq.sourceLocation,
    actorId: payload.actorId,
    actorName: payload.actorName,
    actorRole: payload.actorRole,
    details: `Created movement request ${newReq.referenceNo} (${newReq.movementType}) with ${payload.items.length} item(s).`,
  });

  persist(store);
  const { qrTokenHash: _h, qrUsedStages: _u, ...safe } = newReq;
  return { request: { ...safe, qrIssuedToken: rawQrToken }, issuedQrToken: rawQrToken };
}

export function issueNewMovementQrToken(movementId: string): { token: string; expiresAt: string } {
  const { store, mov } = getSlice();
  const req = mov.requests.find((r) => r.id === movementId);
  if (!req) throw new Error('Movement request not found');
  const rawToken = crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + 30 * 86400_000).toISOString();
  req.qrTokenHash = hashToken(rawToken);
  req.qrExpiresAt = expiresAt;
  req.qrUsedStages = [];
  req.updatedAt = nowIso();
  persist(store);
  return { token: rawToken, expiresAt };
}

export function validateMovementQrToken(params: {
  referenceNo: string;
  token: string;
  stage?: string;
  actorId: string;
  actorName: string;
  actorRole: string;
}) {
  const { store, mov } = getSlice();
  const req = mov.requests.find(
    (r) => r.referenceNo.toLowerCase() === String(params.referenceNo || '').trim().toLowerCase() || r.id === params.referenceNo
  );
  if (!req) return { valid: false, reason: 'Movement reference not found' };
  if (req.status === 'cancelled' || req.status === 'rejected') {
    return { valid: false, reason: `Movement authorization is ${req.status}` };
  }
  if (req.qrExpiresAt && req.qrExpiresAt < nowIso()) {
    return { valid: false, reason: 'QR verification token has expired' };
  }
  const presentedHash = hashToken(String(params.token || '').trim());
  if (!req.qrTokenHash || presentedHash !== req.qrTokenHash) {
    logEvent(mov, {
      movementId: req.id,
      eventType: 'qr_validation_failed',
      actorId: params.actorId,
      actorName: params.actorName,
      actorRole: params.actorRole,
      details: 'Invalid QR verification token presented',
    });
    persist(store);
    return { valid: false, reason: 'Invalid QR token' };
  }
  if (params.stage && Array.isArray(req.qrUsedStages) && req.qrUsedStages.includes(params.stage)) {
    return { valid: false, reason: `QR token already consumed for stage: ${params.stage}` };
  }
  if (params.stage) {
    req.qrUsedStages = [...(req.qrUsedStages || []), params.stage];
  }
  logEvent(mov, {
    movementId: req.id,
    eventType: 'qr_validated',
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    details: `QR token validated for stage: ${params.stage || 'lookup'} (reference check only, not proof of delivery).`,
  });
  persist(store);
  return {
    valid: true,
    movementId: req.id,
    referenceNo: req.referenceNo,
    status: req.status,
    movementType: req.movementType,
    notice: 'QR validates authorization reference only; explicit party acknowledgment is required for custody/delivery.',
  };
}

export function decideApprovalStage(params: {
  movementId: string;
  approvalId?: string;
  decision: 'approved' | 'rejected';
  comments?: string;
  rejectionReason?: string;
  actorId: string;
  actorName: string;
  actorRole: string;
}) {
  const { store, mov } = getSlice();
  const req = mov.requests.find((r) => r.id === params.movementId);
  if (!req) throw new Error('Movement request not found');
  if (['cancelled', 'rejected', 'closed'].includes(req.status)) {
    throw new Error(`Cannot approve/reject request in status ${req.status}`);
  }

  const stages = mov.approvals.filter((a) => a.movementId === req.id).sort((a, b) => a.stageOrder - b.stageOrder);
  const targetStage = params.approvalId
    ? stages.find((s) => s.id === params.approvalId)
    : stages.find((s) => s.decision === 'pending');

  if (!targetStage) throw new Error('No pending approval stage found');
  if (targetStage.decision !== 'pending') throw new Error('This approval stage was already decided');

  targetStage.decision = params.decision;
  targetStage.approverId = params.actorId;
  targetStage.approverName = params.actorName;
  targetStage.approverRole = params.actorRole;
  targetStage.comments = (params.comments || '').trim();
  targetStage.rejectionReason = (params.rejectionReason || '').trim();
  targetStage.decidedAt = nowIso();

  const prevStatus = req.status;
  if (params.decision === 'rejected') {
    req.status = 'rejected';
  } else {
    const nextPending = stages.find((s) => s.decision === 'pending');
    if (nextPending) {
      req.currentApprovalStageOrder = nextPending.stageOrder;
      req.status = 'pending_approval';
    } else {
      req.status = 'approved';
    }
  }
  req.updatedAt = nowIso();

  logEvent(mov, {
    movementId: req.id,
    eventType: params.decision === 'approved' ? 'approval_approved' : 'approval_rejected',
    fromStatus: prevStatus,
    toStatus: req.status,
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    details: `Stage "${targetStage.stageLabelEn}" ${params.decision}${params.rejectionReason ? `: ${params.rejectionReason}` : params.comments ? `: ${params.comments}` : ''}`,
  });

  persist(store);
  return req;
}

// Controlled lifecycle transitions + authorize/confirm dispatch, arrival, cancel, close
export function performMovementAction(params: {
  movementId: string;
  action: 'submit' | 'authorize_dispatch' | 'confirm_release' | 'mark_in_transit' | 'confirm_arrival' | 'cancel' | 'close';
  location?: string;
  carrierName?: string;
  carrierContact?: string;
  notes?: string;
  overrideReason?: string;
  canOverride?: boolean;
  actorId: string;
  actorName: string;
  actorRole: string;
}) {
  const { store, mov } = getSlice();
  const req = mov.requests.find((r) => r.id === params.movementId);
  if (!req) throw new Error('Movement request not found');

  const prev = req.status;
  const reqApprovals = mov.approvals.filter((a) => a.movementId === req.id);
  const allApproved = reqApprovals.length === 0 || reqApprovals.every((a) => a.decision === 'approved' || a.decision === 'skipped');
  const reqItems = mov.items.filter((i) => i.movementId === req.id);
  const openCriticalDisc = mov.discrepancies.filter(
    (d) => d.movementId === req.id && (d.status === 'open' || d.status === 'investigating') && (d.severity === 'critical' || d.severity === 'high')
  );

  switch (params.action) {
    case 'submit':
      if (req.status !== 'draft') throw new Error('Only draft requests can be submitted');
      req.status = 'pending_approval';
      break;
    case 'authorize_dispatch':
      if (!allApproved && !(params.canOverride && params.overrideReason?.trim())) {
        throw new Error('All mandatory approval stages must be approved before dispatch authorization');
      }
      if (!['approved', 'pending_approval'].includes(req.status) && !(params.canOverride && params.overrideReason?.trim())) {
        throw new Error(`Cannot authorize dispatch from status ${req.status}`);
      }
      req.status = 'ready_for_dispatch';
      if (params.carrierName) req.carrierName = params.carrierName;
      if (params.carrierContact) req.carrierContact = params.carrierContact;
      if (params.overrideReason) req.overrideReason = params.overrideReason.trim();
      break;
    case 'confirm_release':
      // HARD GATE: Unauthorized movement cannot be released!
      if (!allApproved) {
        throw new Error('SECURITY BLOCK: Unapproved movement cannot be released from source');
      }
      if (!['approved', 'ready_for_dispatch'].includes(req.status)) {
        throw new Error(`Movement cannot be released from status ${req.status}`);
      }
      req.status = 'released';
      req.releasedAt = nowIso();
      reqItems.forEach((it) => {
        if (it.dispatchedQuantity === 0) it.dispatchedQuantity = it.quantity;
      });
      if (params.carrierName) {
        // Append immutable custody transfer to carrier upon release
        mov.custodyTransfers.push({
          id: makeId('mov-cus'),
          movementId: req.id,
          itemId: null,
          itemScopeLabel: `All ${reqItems.length} Item(s)`,
          stageLabel: 'Security Release to Carrier',
          previousCustodianId: req.currentCustodianId,
          previousCustodianName: req.currentCustodianName || req.requesterName,
          newCustodianId: null,
          newCustodianName: params.carrierName,
          handoverLocation: params.location || req.sourceLocation || 'Source Gate',
          quantity: reqItems.reduce((s, i) => s + i.quantity, 0),
          itemCondition: 'verified_at_gate',
          verificationMethod: 'digital_ack',
          otpVerified: false,
          qrVerified: false,
          acknowledged: true,
          acknowledgedById: params.actorId,
          acknowledgedByName: params.actorName,
          acknowledgedAt: nowIso(),
          recordedById: params.actorId,
          recordedByName: params.actorName,
          evidence: [],
          notes: params.notes || 'Released by security gate',
          handoverTime: nowIso(),
        });
        req.currentCustodianName = params.carrierName;
        req.carrierName = params.carrierName;
      }
      break;
    case 'mark_in_transit':
      if (!['released', 'ready_for_dispatch'].includes(req.status)) {
        throw new Error(`Cannot mark in transit from status ${req.status}`);
      }
      req.status = 'in_transit';
      break;
    case 'confirm_arrival':
      if (!['released', 'in_transit', 'disputed'].includes(req.status)) {
        throw new Error(`Cannot confirm arrival from status ${req.status}`);
      }
      req.status = 'awaiting_receipt';
      req.arrivedAt = nowIso();
      break;
    case 'cancel':
      if (['closed', 'received', 'returned'].includes(req.status)) {
        throw new Error(`Cannot cancel movement in status ${req.status}`);
      }
      req.status = 'cancelled';
      break;
    case 'close': {
      if (openCriticalDisc.length > 0 && !(params.canOverride && params.overrideReason?.trim())) {
        throw new Error('Cannot close movement while critical/high discrepancies remain unresolved');
      }
      const unreturned = reqItems.filter((i) => i.returnRequired && i.returnedQuantity < i.quantity);
      if (unreturned.length > 0 && !(params.canOverride && params.overrideReason?.trim())) {
        throw new Error('Cannot close movement while mandatory returnable items are not fully returned');
      }
      if (!['received', 'returned', 'cancelled', 'rejected'].includes(req.status) && !(params.canOverride && params.overrideReason?.trim())) {
        throw new Error(`Cannot close movement from status ${req.status} without receipt/return completion or authorized override reason`);
      }
      req.status = 'closed';
      req.closedAt = nowIso();
      req.closedByName = params.actorName;
      if (params.overrideReason) req.overrideReason = params.overrideReason.trim();
      break;
    }
  }

  req.updatedAt = nowIso();
  logEvent(mov, {
    movementId: req.id,
    eventType: `action_${params.action}`,
    fromStatus: prev,
    toStatus: req.status,
    location: params.location || '',
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    details: `${params.action.replace(/_/g, ' ')}${params.notes ? `: ${params.notes}` : ''}${params.overrideReason ? ` [OVERRIDE: ${params.overrideReason}]` : ''}`,
  });

  persist(store);
  return req;
}

// ============================================================================
// IMMUTABLE CHAIN OF CUSTODY
// ============================================================================

export function recordCustodyTransfer(payload: {
  movementId: string;
  itemId?: string;
  itemScopeLabel?: string;
  stageLabel: string;
  newCustodianId?: string;
  newCustodianName: string;
  handoverLocation?: string;
  quantity?: number;
  itemCondition?: string;
  verificationMethod?: 'digital_ack' | 'otp' | 'qr_plus_ack' | 'exception_override';
  otpVerified?: boolean;
  qrVerified?: boolean;
  acknowledged?: boolean;
  evidence?: Array<{ name: string; url?: string; note?: string }>;
  notes?: string;
  actorId: string;
  actorName: string;
  actorRole: string;
}): MovCustodyTransfer {
  const { store, mov } = getSlice();
  const req = mov.requests.find((r) => r.id === payload.movementId);
  if (!req) throw new Error('Movement request not found');
  if (!payload.newCustodianName?.trim()) throw new Error('New custodian name is required');

  const ts = nowIso();
  const transfer: MovCustodyTransfer = {
    id: makeId('mov-cus'),
    movementId: req.id,
    itemId: payload.itemId || null,
    itemScopeLabel: (payload.itemScopeLabel || 'All Items').trim(),
    stageLabel: (payload.stageLabel || 'Custody Handover').trim(),
    previousCustodianId: req.currentCustodianId || null,
    previousCustodianName: req.currentCustodianName || req.requesterName,
    newCustodianId: payload.newCustodianId || null,
    newCustodianName: payload.newCustodianName.trim(),
    handoverLocation: (payload.handoverLocation || '').trim(),
    quantity: payload.quantity !== undefined ? Number(payload.quantity) : null,
    itemCondition: (payload.itemCondition || 'good').trim(),
    verificationMethod: payload.verificationMethod || 'digital_ack',
    otpVerified: Boolean(payload.otpVerified),
    qrVerified: Boolean(payload.qrVerified),
    acknowledged: Boolean(payload.acknowledged),
    acknowledgedById: payload.acknowledged ? payload.actorId : null,
    acknowledgedByName: payload.acknowledged ? payload.actorName : null,
    acknowledgedAt: payload.acknowledged ? ts : null,
    recordedById: payload.actorId,
    recordedByName: payload.actorName,
    evidence: Array.isArray(payload.evidence) ? payload.evidence : [],
    notes: (payload.notes || '').trim(),
    handoverTime: ts,
  };
  // Append-only ledger — NEVER overwrite prior transfer rows
  mov.custodyTransfers.push(transfer);
  if (transfer.acknowledged) {
    req.currentCustodianId = transfer.newCustodianId || null;
    req.currentCustodianName = transfer.newCustodianName;
  }
  req.updatedAt = ts;

  logEvent(mov, {
    movementId: req.id,
    eventType: 'custody_transfer',
    location: transfer.handoverLocation,
    actorId: payload.actorId,
    actorName: payload.actorName,
    actorRole: payload.actorRole,
    details: `${transfer.previousCustodianName} -> ${transfer.newCustodianName} (${transfer.stageLabel}${transfer.acknowledged ? ', acknowledged' : ', awaiting acknowledgment'})`,
  });

  persist(store);
  return transfer;
}

export function acknowledgeCustodyTransfer(params: {
  transferId: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  notes?: string;
}): MovCustodyTransfer {
  const { store, mov } = getSlice();
  const tr = mov.custodyTransfers.find((t) => t.id === params.transferId);
  if (!tr) throw new Error('Custody transfer record not found');
  const req = mov.requests.find((r) => r.id === tr.movementId);
  if (!req) throw new Error('Parent movement request not found');
  const ts = nowIso();
  tr.acknowledged = true;
  tr.acknowledgedById = params.actorId;
  tr.acknowledgedByName = params.actorName;
  tr.acknowledgedAt = ts;
  if (params.notes) tr.notes = `${tr.notes ? tr.notes + ' | ' : ''}${params.notes}`;
  req.currentCustodianId = tr.newCustodianId || params.actorId;
  req.currentCustodianName = tr.newCustodianName;
  req.updatedAt = ts;
  logEvent(mov, {
    movementId: req.id,
    eventType: 'custody_acknowledged',
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    details: `Custody explicitly acknowledged by ${params.actorName} for ${tr.newCustodianName}`,
  });
  persist(store);
  return tr;
}

// ============================================================================
// RECEIPTS (FULL & PARTIAL), RETURNS & DISCREPANCIES
// ============================================================================

export function recordMovementReceipt(payload: {
  movementId: string;
  receivedLocation?: string;
  items: Array<{ itemId: string; receivedQty: number; condition?: string; notes?: string }>;
  evidence?: Array<{ name: string; url?: string; note?: string }>;
  notes?: string;
  actorId: string;
  actorName: string;
  actorRole: string;
}): MovReceipt {
  const { store, mov } = getSlice();
  const req = mov.requests.find((r) => r.id === payload.movementId);
  if (!req) throw new Error('Movement request not found');
  if (!['released', 'in_transit', 'arrived', 'awaiting_receipt', 'partially_received', 'disputed'].includes(req.status)) {
    throw new Error(`Cannot confirm receipt from status ${req.status}`);
  }

  const reqItems = mov.items.filter((i) => i.movementId === req.id);
  const receiptLines: MovReceiptItemLine[] = [];
  let isPartial = false;

  for (const line of payload.items) {
    const it = reqItems.find((x) => x.id === line.itemId);
    if (!it) continue;
    const qty = Math.max(0, Number(line.receivedQty || 0));
    it.receivedQuantity = Number((it.receivedQuantity + qty).toFixed(2));
    const outstanding = Math.max(0, Number((it.quantity - it.receivedQuantity).toFixed(2)));
    if (outstanding > 0) isPartial = true;
    receiptLines.push({
      itemId: it.id,
      itemName: it.itemName,
      expectedQty: it.quantity,
      receivedQty: qty,
      outstandingQty: outstanding,
      condition: line.condition || 'good',
      notes: line.notes || '',
    });
  }

  if (reqItems.some((it) => it.receivedQuantity < it.quantity)) {
    isPartial = true;
  }

  const ts = nowIso();
  const receipt: MovReceipt = {
    id: makeId('mov-rcp'),
    movementId: req.id,
    receiptType: isPartial ? 'partial' : 'full',
    receivedById: payload.actorId,
    receivedByName: payload.actorName,
    receivedLocation: (payload.receivedLocation || req.destinationLocation || '').trim(),
    items: receiptLines,
    evidence: Array.isArray(payload.evidence) ? payload.evidence : [],
    notes: (payload.notes || '').trim(),
    receivedAt: ts,
  };
  mov.receipts.unshift(receipt);

  const prev = req.status;
  const anyReturnRequired = reqItems.some((i) => i.returnRequired && i.returnedQuantity < i.quantity);
  if (isPartial) {
    req.status = 'partially_received';
  } else if (anyReturnRequired) {
    req.status = 'return_pending';
  } else {
    req.status = 'received';
  }
  req.currentCustodianId = payload.actorId;
  req.currentCustodianName = payload.actorName;
  req.updatedAt = ts;

  logEvent(mov, {
    movementId: req.id,
    eventType: isPartial ? 'partial_receipt' : 'full_receipt',
    fromStatus: prev,
    toStatus: req.status,
    location: receipt.receivedLocation,
    actorId: payload.actorId,
    actorName: payload.actorName,
    actorRole: payload.actorRole,
    details: `${isPartial ? 'Partial' : 'Full'} receipt confirmed by ${payload.actorName}`,
  });

  persist(store);
  return receipt;
}

export async function listMovementReturns(filters: { overdueOnly?: boolean; allowedBuildingIds?: string[] | null }) {
  const { mov } = getSlice();
  const reqMap = new Map(mov.requests.map((r) => [r.id, r]));
  const itemMap = new Map(mov.items.map((i) => [i.id, i]));
  const today = todayStr();

  const returnableItems = mov.items
    .filter((it) => {
      if (!it.returnRequired) return false;
      const req = reqMap.get(it.movementId);
      if (!req) return false;
      if (filters.allowedBuildingIds && !filters.allowedBuildingIds.includes(req.sourceBuildingId)) return false;
      const isOverdue = Boolean((it.expectedReturnDate || req.expectedReturnDate) < today && it.returnedQuantity < it.quantity);
      if (filters.overdueOnly && !isOverdue) return false;
      return true;
    })
    .map((it) => {
      const req = reqMap.get(it.movementId)!;
      const exp = it.expectedReturnDate || req.expectedReturnDate;
      return {
        ...it,
        movementRefNo: req.referenceNo,
        movementStatus: req.status,
        externalRecipient: req.externalRecipient,
        responsiblePerson: req.currentCustodianName || req.requesterName,
        outstandingQty: Math.max(0, Number((it.quantity - it.returnedQuantity).toFixed(2))),
        expectedReturnDate: exp,
        isOverdue: Boolean(exp && exp < today && it.returnedQuantity < it.quantity),
      };
    });

  const history = mov.returns.map((rt) => ({
    ...rt,
    movementRefNo: reqMap.get(rt.movementId)?.referenceNo || rt.movementId,
    itemName: itemMap.get(rt.itemId)?.itemName || rt.itemId,
  }));

  return { returnableItems, history };
}

export function recordMovementReturn(payload: {
  movementId: string;
  itemId: string;
  returnedQuantity: number;
  conditionOnReturn: string;
  returnedByName?: string;
  verificationStatus?: 'pending_verification' | 'verified' | 'damaged' | 'missing' | 'exception';
  exceptionReason?: string;
  notes?: string;
  actorId: string;
  actorName: string;
  actorRole: string;
}): MovReturn {
  const { store, mov } = getSlice();
  const req = mov.requests.find((r) => r.id === payload.movementId);
  if (!req) throw new Error('Movement request not found');
  const item = mov.items.find((i) => i.id === payload.itemId && i.movementId === req.id);
  if (!item) throw new Error('Movement item not found');
  const qty = Math.max(0, Number(payload.returnedQuantity || 0));

  const ret: MovReturn = {
    id: makeId('mov-ret'),
    movementId: req.id,
    itemId: item.id,
    returnedQuantity: qty,
    conditionOnReturn: (payload.conditionOnReturn || 'good').trim(),
    returnedByName: (payload.returnedByName || req.externalRecipient || req.currentCustodianName || '').trim(),
    verifiedById: payload.actorId,
    verifiedByName: payload.actorName,
    verificationStatus: payload.verificationStatus || 'verified',
    exceptionReason: (payload.exceptionReason || '').trim(),
    evidence: [],
    notes: (payload.notes || '').trim(),
    returnedAt: nowIso(),
  };
  mov.returns.unshift(ret);

  if (ret.verificationStatus === 'verified' || ret.verificationStatus === 'exception') {
    item.returnedQuantity = Number((item.returnedQuantity + qty).toFixed(2));
  }

  const allReturnItemsDone = mov.items
    .filter((i) => i.movementId === req.id && i.returnRequired)
    .every((i) => i.returnedQuantity >= i.quantity);

  const prev = req.status;
  if (allReturnItemsDone && !['closed', 'cancelled'].includes(req.status)) {
    req.status = 'returned';
  } else if (req.status === 'received' || req.status === 'released' || req.status === 'in_transit') {
    req.status = 'return_pending';
  }
  req.updatedAt = nowIso();

  logEvent(mov, {
    movementId: req.id,
    eventType: 'item_return',
    fromStatus: prev,
    toStatus: req.status,
    actorId: payload.actorId,
    actorName: payload.actorName,
    actorRole: payload.actorRole,
    details: `Return recorded for ${item.itemName}: qty ${qty} (${ret.verificationStatus}, condition: ${ret.conditionOnReturn})`,
  });

  persist(store);
  return ret;
}

export async function listMovementDiscrepancies(filters: { status?: string; movementId?: string; allowedBuildingIds?: string[] | null }) {
  const { mov } = getSlice();
  const reqMap = new Map(mov.requests.map((r) => [r.id, r]));
  const itemMap = new Map(mov.items.map((i) => [i.id, i]));
  return mov.discrepancies
    .filter((d) => {
      const req = reqMap.get(d.movementId);
      if (!req) return false;
      if (filters.allowedBuildingIds && !filters.allowedBuildingIds.includes(req.sourceBuildingId)) return false;
      if (filters.status && filters.status !== 'all' && d.status !== filters.status) return false;
      if (filters.movementId && d.movementId !== filters.movementId) return false;
      return true;
    })
    .map((d) => ({
      ...d,
      movementRefNo: reqMap.get(d.movementId)?.referenceNo || d.movementId,
      itemName: d.itemId ? itemMap.get(d.itemId)?.itemName || null : null,
    }));
}

export function createMovementDiscrepancy(payload: {
  movementId: string;
  itemId?: string;
  discrepancyType: MovDiscrepancyType;
  severity?: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  assignedInvestigatorId?: string;
  assignedInvestigatorName?: string;
  evidence?: Array<{ name: string; url?: string; note?: string }>;
  actorId: string;
  actorName: string;
  actorRole: string;
}): MovDiscrepancy {
  const { store, mov } = getSlice();
  const req = mov.requests.find((r) => r.id === payload.movementId);
  if (!req) throw new Error('Movement request not found');
  if (!payload.description?.trim()) throw new Error('Description is required');
  const ts = nowIso();
  const disc: MovDiscrepancy = {
    id: makeId('mov-dsc'),
    referenceNo: makeRefCode('DSC'),
    movementId: req.id,
    itemId: payload.itemId || null,
    discrepancyType: payload.discrepancyType || 'other',
    severity: payload.severity || 'high',
    description: payload.description.trim(),
    reportedById: payload.actorId,
    reportedByName: payload.actorName,
    assignedInvestigatorId: payload.assignedInvestigatorId || null,
    assignedInvestigatorName: (payload.assignedInvestigatorName || '').trim(),
    evidence: Array.isArray(payload.evidence) ? payload.evidence : [],
    status: 'open',
    resolution: '',
    closureApprovedById: null,
    closureApprovedByName: null,
    resolvedAt: null,
    createdAt: ts,
    updatedAt: ts,
  };
  mov.discrepancies.unshift(disc);
  if (disc.severity === 'critical' || disc.severity === 'high') {
    req.status = 'disputed';
    req.updatedAt = ts;
  }
  logEvent(mov, {
    movementId: req.id,
    eventType: 'discrepancy_created',
    actorId: payload.actorId,
    actorName: payload.actorName,
    actorRole: payload.actorRole,
    details: `Discrepancy ${disc.referenceNo} (${disc.discrepancyType}, ${disc.severity}): ${disc.description}`,
  });
  persist(store);
  return disc;
}

export function resolveMovementDiscrepancy(params: {
  id: string;
  status: MovDiscrepancyStatus;
  assignedInvestigatorName?: string;
  resolution?: string;
  actorId: string;
  actorName: string;
  actorRole: string;
}): MovDiscrepancy {
  const { store, mov } = getSlice();
  const disc = mov.discrepancies.find((d) => d.id === params.id);
  if (!disc) throw new Error('Discrepancy not found');
  disc.status = params.status;
  if (params.assignedInvestigatorName !== undefined) disc.assignedInvestigatorName = params.assignedInvestigatorName;
  if (params.resolution !== undefined) disc.resolution = params.resolution;
  if (params.status === 'resolved' || params.status === 'closed') {
    disc.closureApprovedById = params.actorId;
    disc.closureApprovedByName = params.actorName;
    disc.resolvedAt = nowIso();
  }
  disc.updatedAt = nowIso();
  logEvent(mov, {
    movementId: disc.movementId,
    eventType: 'discrepancy_updated',
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    details: `Discrepancy ${disc.referenceNo} -> ${params.status}${params.resolution ? `: ${params.resolution}` : ''}`,
  });
  persist(store);
  return disc;
}

// ============================================================================
// DASHBOARD & REPORTS
// ============================================================================

export function getMovementDashboardSummary(allowedBuildingIds: string[] | null = null): MovDashboardSummary {
  const { mov } = getSlice();
  const reqs = mov.requests.filter(
    (r) =>
      !allowedBuildingIds ||
      allowedBuildingIds.includes(r.sourceBuildingId) ||
      (r.destinationBuildingId && allowedBuildingIds.includes(r.destinationBuildingId))
  );
  const reqIds = new Set(reqs.map((r) => r.id));
  const today = todayStr();

  const overdueReturns = mov.items.filter((it) => {
    if (!it.returnRequired || !reqIds.has(it.movementId)) return false;
    const req = reqs.find((r) => r.id === it.movementId);
    const exp = it.expectedReturnDate || req?.expectedReturnDate || '';
    return Boolean(exp && exp < today && it.returnedQuantity < it.quantity && !['closed', 'cancelled', 'returned'].includes(req?.status || ''));
  }).length;

  return {
    totalRequests: reqs.length,
    pendingApprovals: reqs.filter((r) => r.status === 'pending_approval').length,
    approvedMovements: reqs.filter((r) => r.status === 'approved').length,
    readyForDispatch: reqs.filter((r) => r.status === 'ready_for_dispatch').length,
    inTransit: reqs.filter((r) => r.status === 'released' || r.status === 'in_transit').length,
    awaitingReceipt: reqs.filter((r) => r.status === 'arrived' || r.status === 'awaiting_receipt').length,
    partiallyReceived: reqs.filter((r) => r.status === 'partially_received').length,
    overdueReturns,
    openDiscrepancies: mov.discrepancies.filter((d) => reqIds.has(d.movementId) && (d.status === 'open' || d.status === 'investigating')).length,
    completedMovements: reqs.filter((r) => r.status === 'received' || r.status === 'returned' || r.status === 'closed').length,
  };
}

export function getMovReportData(reportType: string): any[] {
  const { mov } = getSlice();
  const reqMap = new Map(mov.requests.map((r) => [r.id, r]));
  const today = todayStr();

  if (reportType === 'mov_discrepancies') {
    return mov.discrepancies.map((d) => ({
      ref: d.referenceNo,
      person: d.reportedByName || '-',
      scope: `${reqMap.get(d.movementId)?.referenceNo || d.movementId} (${d.discrepancyType})`,
      status: d.status,
      timestamp: d.createdAt,
    }));
  }
  if (reportType === 'mov_overdue_returns') {
    return mov.items
      .filter((i) => i.returnRequired && i.returnedQuantity < i.quantity && (i.expectedReturnDate || reqMap.get(i.movementId)?.expectedReturnDate || '') < today)
      .map((i) => ({
        ref: reqMap.get(i.movementId)?.referenceNo || i.movementId,
        person: reqMap.get(i.movementId)?.currentCustodianName || '-',
        scope: i.itemName,
        status: `overdue (${i.returnedQuantity}/${i.quantity})`,
        timestamp: i.expectedReturnDate || i.createdAt,
      }));
  }
  if (reportType === 'mov_custody') {
    return mov.custodyTransfers.slice(0, 200).map((c) => ({
      ref: reqMap.get(c.movementId)?.referenceNo || c.movementId,
      person: `${c.previousCustodianName} → ${c.newCustodianName}`,
      scope: c.stageLabel,
      status: c.acknowledged ? 'acknowledged' : 'pending_ack',
      timestamp: c.handoverTime,
    }));
  }
  return mov.requests.map((r) => ({
    ref: r.referenceNo,
    person: r.requesterName,
    scope: `${r.movementType} (${r.sourceLocation || r.sourceBuildingId})`,
    status: r.status,
    timestamp: r.createdAt,
  }));
}
