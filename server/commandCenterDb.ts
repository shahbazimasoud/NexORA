import crypto from 'crypto';
import {
  addAuditLog,
  addPortalAuditLog,
  getAllUsers,
  loadFallbackStore,
  saveFallbackStore,
} from './db';
import { emitSystemNotification } from './commsService';
import {
  SccAiInteractionLog,
  SccAiRecommendation,
  SccAiReportRecord,
  SccAlert,
  SccAlertHistoryEntry,
  SccAlertPriority,
  SccAlertSeverity,
  SccAlertStatus,
  SccAnalyticsBundle,
  SccBuildingOverview,
  SccBuildingZoneNode,
  SccDashboardConfig,
  SccDashboardPayload,
  SccEscalationRule,
  SccFreshnessState,
  SccKpiItem,
  SccModuleSourceStatus,
  SccOperationsItem,
  SccRiskAssessment,
  SccRiskIndicator,
  SccSourceModule,
  SccTimelineEvent,
  SccWidgetConfig,
} from '../src/types/commandCenter';

interface SccStoreSlice {
  schemaVersion: number;
  alerts: SccAlert[];
  escalationRules: SccEscalationRule[];
  dashboardConfigs: SccDashboardConfig[];
  riskAssessments: SccRiskAssessment[];
  aiLogs: SccAiInteractionLog[];
  aiReports: SccAiReportRecord[];
  aiRecommendations: SccAiRecommendation[];
}

export const DEFAULT_WIDGETS: SccWidgetConfig[] = [
  { id: 'kpi_active_emergencies', enabled: true, order: 0, size: 'sm' },
  { id: 'kpi_open_incidents', enabled: true, order: 1, size: 'sm' },
  { id: 'kpi_visitors_present', enabled: true, order: 2, size: 'sm' },
  { id: 'kpi_pending_visitors', enabled: true, order: 3, size: 'sm' },
  { id: 'kpi_active_patrols', enabled: true, order: 4, size: 'sm' },
  { id: 'kpi_missed_patrols', enabled: true, order: 5, size: 'sm' },
  { id: 'kpi_overdue_keys', enabled: true, order: 6, size: 'sm' },
  { id: 'kpi_active_movements', enabled: true, order: 7, size: 'sm' },
  { id: 'kpi_movement_discrepancies', enabled: true, order: 8, size: 'sm' },
  { id: 'kpi_parking_violations', enabled: true, order: 9, size: 'sm' },
  { id: 'kpi_corrective_actions', enabled: true, order: 10, size: 'sm' },
  { id: 'kpi_critical_alerts', enabled: true, order: 11, size: 'sm' },
  { id: 'panel_source_freshness', enabled: true, order: 12, size: 'lg' },
  { id: 'panel_priority_alerts', enabled: true, order: 13, size: 'md' },
  { id: 'panel_top_risks', enabled: true, order: 14, size: 'md' },
  { id: 'panel_recent_timeline', enabled: true, order: 15, size: 'lg' },
];

const SEVERITY_RANK: Record<SccAlertSeverity, number> = {
  critical: 5,
  high: 4,
  medium: 3,
  low: 2,
  informational: 1,
};

const ACTIVE_ALERT_STATUSES: SccAlertStatus[] = ['new', 'acknowledged', 'assigned', 'in_progress'];

function nowIso(): string {
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
}

function makeRefCode(prefix: string): string {
  const d = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const r = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${d}-${r}`;
}

function toMs(val?: string | null): number {
  if (!val) return 0;
  const t = Date.parse(val);
  return Number.isFinite(t) ? t : 0;
}

function computeFreshness(lastIso: string | null): SccFreshnessState {
  if (!lastIso) return 'no_data';
  const ageMin = (Date.now() - toMs(lastIso)) / 60000;
  if (ageMin <= 60) return 'fresh';
  if (ageMin <= 24 * 60) return 'delayed';
  return 'stale';
}

function maxIso(dates: Array<string | null | undefined>): string | null {
  let best: string | null = null;
  let bestMs = 0;
  for (const d of dates) {
    const ms = toMs(d);
    if (ms > bestMs) {
      bestMs = ms;
      best = d || null;
    }
  }
  return best;
}

function inBuildingScope(
  buildingId: string | null | undefined,
  allowedBuildingIds: string[] | null
): boolean {
  if (!allowedBuildingIds || allowedBuildingIds.length === 0) return true;
  if (!buildingId) return false;
  return allowedBuildingIds.includes(buildingId);
}

function matchesBuildingFilter(
  buildingId: string | null | undefined,
  filterBuildingId?: string | null
): boolean {
  if (!filterBuildingId || filterBuildingId === 'all') return true;
  return buildingId === filterBuildingId;
}

function levelFromScore(score: number): 'low' | 'moderate' | 'elevated' | 'high' | 'critical' {
  if (score >= 80) return 'critical';
  if (score >= 60) return 'high';
  if (score >= 40) return 'elevated';
  if (score >= 20) return 'moderate';
  return 'low';
}

function priorityFromSeverity(sev: SccAlertSeverity): SccAlertPriority {
  if (sev === 'critical') return 'urgent';
  if (sev === 'high') return 'high';
  if (sev === 'medium') return 'medium';
  return 'low';
}

function normalizeSeverity(raw?: string | null): SccAlertSeverity {
  const s = String(raw || '').toLowerCase();
  if (s === 'critical' || s === 'emergency' || s === 'urgent') return 'critical';
  if (s === 'high' || s === 'major') return 'high';
  if (s === 'medium' || s === 'moderate' || s === 'warning') return 'medium';
  if (s === 'low' || s === 'minor') return 'low';
  return 'informational';
}

function createEmptySccSlice(): SccStoreSlice {
  return {
    schemaVersion: 1,
    alerts: [],
    escalationRules: [
      {
        id: 'scc-esc-critical-15m',
        name: 'ارتقاء هشدارهای بحرانی تاییدنشده (۱۵ دقیقه)',
        nameEn: 'Escalate Unacknowledged Critical Alerts (15m)',
        enabled: true,
        severities: ['critical'],
        categories: [],
        unacknowledgedAfterMinutes: 15,
        escalateToPriority: 'urgent',
        notifySuperAdmins: true,
        notifyUserIds: [],
        updatedAt: nowIso(),
        updatedBy: 'system',
      },
      {
        id: 'scc-esc-high-60m',
        name: 'ارتقاء هشدارهای مهم بدون بررسی (۶۰ دقیقه)',
        nameEn: 'Escalate Unacknowledged High Alerts (60m)',
        enabled: true,
        severities: ['high'],
        categories: [],
        unacknowledgedAfterMinutes: 60,
        escalateToPriority: 'urgent',
        notifySuperAdmins: true,
        notifyUserIds: [],
        updatedAt: nowIso(),
        updatedBy: 'system',
      },
    ],
    dashboardConfigs: [],
    riskAssessments: [],
    aiLogs: [],
    aiReports: [],
    aiRecommendations: [],
  };
}

function getSlice(): { store: any; scc: SccStoreSlice } {
  const store = loadFallbackStore() as any;
  if (!store.scc_store || typeof store.scc_store !== 'object') {
    store.scc_store = createEmptySccSlice();
    saveFallbackStore(store);
  }
  const scc = store.scc_store as SccStoreSlice;
  if (!Array.isArray(scc.alerts)) scc.alerts = [];
  if (!Array.isArray(scc.escalationRules)) scc.escalationRules = createEmptySccSlice().escalationRules;
  if (!Array.isArray(scc.dashboardConfigs)) scc.dashboardConfigs = [];
  if (!Array.isArray(scc.riskAssessments)) scc.riskAssessments = [];
  if (!Array.isArray(scc.aiLogs)) scc.aiLogs = [];
  if (!Array.isArray(scc.aiReports)) scc.aiReports = [];
  if (!Array.isArray(scc.aiRecommendations)) scc.aiRecommendations = [];
  if (!scc.schemaVersion) scc.schemaVersion = 1;
  return { store, scc };
}

function persist(store: any): void {
  saveFallbackStore(store);
}

export function initCommandCenterStore(): void {
  getSlice();
}

export function recordSccAudit(params: {
  action: string;
  title: string;
  titleEn?: string;
  details: string;
  actorUsername: string;
  actorRole?: string;
  severity?: 'info' | 'warning' | 'critical';
  ipAddress?: string;
}): void {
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
      category: 'security_command_center',
      action: params.action,
      title: params.title,
      title_en: params.titleEn || params.title,
      details: params.details,
      details_en: params.details,
      severity: params.severity || 'info',
      actor: { username: params.actorUsername, role: params.actorRole || 'user' },
      ip: params.ipAddress || 'internal',
    } as any);
  } catch {}
}

// ============================================================================
// Safe Read-Only Snapshot Reader Over All Implemented NexORA Modules
// ============================================================================

interface RawSnapshot {
  buildings: Array<{ id: string; code: string; name: string; organizationId: string }>;
  buildingMap: Map<string, { id: string; code: string; name: string; organizationId: string }>;
  vam: {
    operational: boolean;
    visitRequests: any[];
    events: any[];
    restrictions: any[];
    vehicles: any[];
  };
  inc: {
    operational: boolean;
    incidents: any[];
    actions: any[];
    logbook: any[];
  };
  prk: {
    operational: boolean;
    areas: any[];
    violations: any[];
    events: any[];
  };
  mov: {
    operational: boolean;
    requests: any[];
    returns: any[];
    discrepancies: any[];
  };
  pat: {
    operational: boolean;
    checkpoints: any[];
    schedules: any[];
    executions: any[];
    observations: any[];
  };
  keys: {
    operational: boolean;
    items: any[];
    storageLocations: any[];
    checkouts: any[];
    events: any[];
  };
  emg: {
    operational: boolean;
    events: any[];
    alerts: any[];
    assemblyPoints: any[];
    drills: any[];
    correctiveActions: any[];
  };
}

function arr(val: any): any[] {
  return Array.isArray(val) ? val : [];
}

function readRawSnapshot(): RawSnapshot {
  const store = loadFallbackStore() as any;
  const vamRaw = store?.vam || {};
  const incRaw = store?.incident_management || {};
  const prkRaw = store?.prk_store || {};
  const movRaw = store?.mov_store || {};
  const patRaw = store?.pat_store || {};
  const keyRaw = store?.key_store || {};
  const emgRaw = store?.emg_store || {};

  const buildings = arr(vamRaw.buildings).map((b: any) => ({
    id: String(b.id),
    code: String(b.code || b.id),
    name: String(b.name || b.nameFa || b.code || b.id),
    organizationId: String(b.organizationId || 'org-default'),
  }));
  const buildingMap = new Map(buildings.map((b) => [b.id, b]));

  return {
    buildings,
    buildingMap,
    vam: {
      operational: Boolean(store?.vam),
      visitRequests: arr(vamRaw.visitRequests),
      events: arr(vamRaw.events),
      restrictions: arr(vamRaw.restrictions),
      vehicles: arr(vamRaw.vehicles),
    },
    inc: {
      operational: Boolean(store?.incident_management),
      incidents: arr(incRaw.incidents),
      actions: arr(incRaw.actions || incRaw.correctiveActions),
      logbook: arr(incRaw.logbookEntries || incRaw.logbook),
    },
    prk: {
      operational: Boolean(store?.prk_store),
      areas: arr(prkRaw.areas),
      violations: arr(prkRaw.violations),
      events: arr(prkRaw.events),
    },
    mov: {
      operational: Boolean(store?.mov_store),
      requests: arr(movRaw.requests),
      returns: arr(movRaw.returns),
      discrepancies: arr(movRaw.discrepancies),
    },
    pat: {
      operational: Boolean(store?.pat_store),
      checkpoints: arr(patRaw.checkpoints),
      schedules: arr(patRaw.schedules),
      executions: arr(patRaw.executions),
      observations: arr(patRaw.observations),
    },
    keys: {
      operational: Boolean(store?.key_store),
      items: arr(keyRaw.keys || keyRaw.items),
      storageLocations: arr(keyRaw.storageLocations),
      checkouts: arr(keyRaw.checkouts),
      events: arr(keyRaw.events),
    },
    emg: {
      operational: Boolean(store?.emg_store),
      events: arr(emgRaw.events),
      alerts: arr(emgRaw.alerts),
      assemblyPoints: arr(emgRaw.assemblyPoints),
      drills: arr(emgRaw.drills),
      correctiveActions: arr(emgRaw.correctiveActions),
    },
  };
}

function resolveBuildingName(snap: RawSnapshot, bId?: string | null, fallback?: string | null): string | null {
  if (bId && snap.buildingMap.has(bId)) return snap.buildingMap.get(bId)!.name;
  return fallback || bId || null;
}

function isKeyCheckoutOverdue(c: any): boolean {
  if (!c) return false;
  if (c.status === 'returned') return false;
  if (c.status === 'not_returned') return true;
  if (c.status === 'active' || c.status === 'partially_returned') {
    const due = toMs(c.expectedReturnAt);
    return due > 0 && due < Date.now();
  }
  return false;
}

function isEmgActiveStatus(status?: string | null): boolean {
  return ['reported', 'under_validation', 'active', 'response_in_progress', 'contained'].includes(
    String(status || '').toLowerCase()
  );
}

function isIncOpenStatus(status?: string | null): boolean {
  return !['closed', 'cancelled', 'archived', 'resolved'].includes(String(status || '').toLowerCase());
}

function isActionOpenStatus(status?: string | null): boolean {
  return !['completed', 'closed', 'cancelled', 'verified'].includes(String(status || '').toLowerCase());
}

function isVisitorPresent(v: any): boolean {
  const s = String(v?.status || '').toLowerCase();
  return s === 'checked_in' || s === 'inside' || s === 'present';
}

function isVisitPending(v: any): boolean {
  const s = String(v?.status || '').toLowerCase();
  return s === 'pending' || s === 'pending_approval' || s === 'awaiting_approval' || s === 'submitted';
}

function isMovementActive(m: any): boolean {
  const s = String(m?.status || '').toLowerCase();
  return !['closed', 'cancelled', 'completed', 'rejected', 'draft', 'returned'].includes(s);
}

// ============================================================================
// Alert Synchronization (Reference-only, NEVER auto-closes alerts)
// ============================================================================

interface AlertCandidate {
  fingerprint: string;
  title: string;
  titleEn: string;
  description: string;
  descriptionEn: string;
  sourceModule: SccSourceModule;
  sourceRecordType: string;
  sourceRecordId: string;
  sourceRefCode?: string | null;
  sourceTab: string;
  sourceStatus?: string | null;
  sourceUpdatedAt?: string | null;
  buildingId?: string | null;
  buildingName?: string | null;
  category: string;
  severity: SccAlertSeverity;
}

function collectAlertCandidates(snap: RawSnapshot): AlertCandidate[] {
  const out: AlertCandidate[] = [];

  // 1. Active Emergencies
  for (const ev of snap.emg.events) {
    if (!isEmgActiveStatus(ev.status)) continue;
    const sev = normalizeSeverity(ev.severity || 'critical');
    out.push({
      fingerprint: `emg:event:${ev.id}`,
      title: `وضعیت اضطراری فعال: ${ev.title || ev.referenceCode || ev.id}`,
      titleEn: `Active Emergency: ${ev.title || ev.referenceCode || ev.id}`,
      description: String(ev.description || ev.category || 'رویداد اضطراری نیازمند فرماندهی و پیگیری است.'),
      descriptionEn: String(ev.description || ev.category || 'Active emergency requires command follow-up.'),
      sourceModule: 'emergency',
      sourceRecordType: 'emergency_event',
      sourceRecordId: String(ev.id),
      sourceRefCode: ev.referenceCode || ev.code || null,
      sourceTab: 'emg-live',
      sourceStatus: ev.status || null,
      sourceUpdatedAt: ev.updatedAt || ev.createdAt || null,
      buildingId: ev.buildingId || null,
      buildingName: resolveBuildingName(snap, ev.buildingId, ev.buildingName),
      category: 'emergency',
      severity: sev === 'informational' ? 'critical' : sev,
    });
  }

  // 2. Open High/Critical Incidents
  for (const inc of snap.inc.incidents) {
    if (!isIncOpenStatus(inc.status)) continue;
    const sev = normalizeSeverity(inc.severity);
    if (sev !== 'critical' && sev !== 'high') continue;
    out.push({
      fingerprint: `inc:incident:${inc.id}`,
      title: `حادثه ${sev === 'critical' ? 'بحرانی' : 'مهم'}: ${inc.title || inc.referenceCode || inc.id}`,
      titleEn: `${sev === 'critical' ? 'Critical' : 'High'} Incident: ${inc.title || inc.referenceCode || inc.id}`,
      description: String(inc.description || 'حادثه باز نیازمند بررسی امنیتی است.').slice(0, 300),
      descriptionEn: String(inc.description || 'Open incident requires security investigation.').slice(0, 300),
      sourceModule: 'incident',
      sourceRecordType: 'incident',
      sourceRecordId: String(inc.id),
      sourceRefCode: inc.referenceCode || null,
      sourceTab: 'inc-open',
      sourceStatus: inc.status || null,
      sourceUpdatedAt: inc.updatedAt || inc.createdAt || null,
      buildingId: inc.buildingId || null,
      buildingName: resolveBuildingName(snap, inc.buildingId, inc.buildingName),
      category: 'incident',
      severity: sev,
    });
  }

  // 3. Denied Visitor Access Events (last 7 days)
  const sevenDaysAgo = Date.now() - 7 * 86400000;
  for (const ev of snap.vam.events) {
    if (ev.result !== 'denied' && !ev.plateMismatch) continue;
    if (toMs(ev.eventTime || ev.createdAt) < sevenDaysAgo) continue;
    out.push({
      fingerprint: `vam:event:${ev.id}`,
      title: ev.plateMismatch
        ? `مغایرت پلاک خودرو مراجع: ${ev.observedPlate || ''}`
        : `تردد غیرمجاز / رد شده: ${ev.personName || ev.referenceCode || ''}`,
      titleEn: ev.plateMismatch
        ? `Visitor Vehicle Plate Mismatch: ${ev.observedPlate || ''}`
        : `Denied Visitor Access: ${ev.personName || ev.referenceCode || ''}`,
      description: String(ev.details || 'رویداد کنترل دسترسی ثبت‌شده در گیت نگهبانی.'),
      descriptionEn: String(ev.details || 'Access control event recorded at gate.'),
      sourceModule: 'visitor',
      sourceRecordType: 'visit_event',
      sourceRecordId: String(ev.id),
      sourceRefCode: ev.referenceCode || null,
      sourceTab: 'vam-restrictions',
      sourceStatus: ev.result || null,
      sourceUpdatedAt: ev.eventTime || ev.createdAt || null,
      buildingId: ev.buildingId || null,
      buildingName: resolveBuildingName(snap, ev.buildingId, ev.buildingName),
      category: ev.plateMismatch ? 'plate_mismatch' : 'access_violation',
      severity: ev.restrictionId ? 'high' : 'medium',
    });
  }

  // 4. Missed / Incomplete Patrols (last 14 days)
  const fourteenDaysAgo = Date.now() - 14 * 86400000;
  for (const ex of snap.pat.executions) {
    if (ex.status !== 'missed' && ex.status !== 'incomplete') continue;
    if (toMs(ex.actualStartTime || ex.updatedAt || ex.createdAt) < fourteenDaysAgo) continue;
    out.push({
      fingerprint: `pat:exec:${ex.id}`,
      title:
        ex.status === 'missed'
          ? `گشت انجام‌نشده (Missed): ${ex.routeName || ex.referenceCode || ex.id}`
          : `گشت ناقص: ${ex.routeName || ex.referenceCode || ex.id}`,
      titleEn:
        ex.status === 'missed'
          ? `Missed Patrol: ${ex.routeName || ex.referenceCode || ex.id}`
          : `Incomplete Patrol: ${ex.routeName || ex.referenceCode || ex.id}`,
      description: `نگهبان: ${ex.guardName || 'نامشخص'} — چک‌پوینت تاییدشده: ${ex.verifiedCheckpoints ?? 0} از ${ex.requiredCheckpoints ?? 0}`,
      descriptionEn: `Guard: ${ex.guardName || 'N/A'} — Verified checkpoints: ${ex.verifiedCheckpoints ?? 0}/${ex.requiredCheckpoints ?? 0}`,
      sourceModule: 'patrol',
      sourceRecordType: 'patrol_execution',
      sourceRecordId: String(ex.id),
      sourceRefCode: ex.referenceCode || null,
      sourceTab: 'pat-operations',
      sourceStatus: ex.status || null,
      sourceUpdatedAt: ex.actualEndTime || ex.updatedAt || ex.actualStartTime || null,
      buildingId: ex.buildingId || null,
      buildingName: resolveBuildingName(snap, ex.buildingId, ex.buildingName),
      category: 'patrol_missed',
      severity: ex.status === 'missed' ? 'high' : 'medium',
    });
  }

  // 5. Overdue Keys & Open Key Events
  for (const chk of snap.keys.checkouts) {
    if (!isKeyCheckoutOverdue(chk)) continue;
    out.push({
      fingerprint: `key:checkout:${chk.id}`,
      title: `تاخیر در بازگرداندن کلید${chk.isMasterKey ? ' مادر' : ''}: ${chk.keyName || chk.keyRefCode || chk.id}`,
      titleEn: `Overdue ${chk.isMasterKey ? 'Master ' : ''}Key Return: ${chk.keyName || chk.keyRefCode || chk.id}`,
      description: `تحویل‌گیرنده: ${chk.receivingPersonName || 'نامشخص'} — موعد بازگشت: ${chk.expectedReturnAt || '-'}`,
      descriptionEn: `Custodian: ${chk.receivingPersonName || 'N/A'} — Expected return: ${chk.expectedReturnAt || '-'}`,
      sourceModule: 'keys',
      sourceRecordType: 'key_checkout',
      sourceRecordId: String(chk.id),
      sourceRefCode: chk.referenceCode || chk.keyRefCode || null,
      sourceTab: 'key-operations',
      sourceStatus: chk.status || 'overdue',
      sourceUpdatedAt: chk.checkedOutAt || null,
      buildingId: chk.buildingId || null,
      buildingName: resolveBuildingName(snap, chk.buildingId, chk.buildingName),
      category: 'overdue_key',
      severity: chk.isMasterKey ? 'critical' : 'high',
    });
  }

  for (const kev of snap.keys.events) {
    if (kev.investigationStatus === 'closed' || kev.investigationStatus === 'resolved') continue;
    out.push({
      fingerprint: `key:event:${kev.id}`,
      title: `رویداد کلید (${kev.eventType || 'warning'}): ${kev.keyName || kev.referenceCode || kev.id}`,
      titleEn: `Key Event (${kev.eventType || 'warning'}): ${kev.keyName || kev.referenceCode || kev.id}`,
      description: String(kev.description || 'رویداد امنیتی ثبت‌شده برای کلید.'),
      descriptionEn: String(kev.description || 'Key security event recorded.'),
      sourceModule: 'keys',
      sourceRecordType: 'key_event',
      sourceRecordId: String(kev.id),
      sourceRefCode: kev.referenceCode || null,
      sourceTab: 'key-incidents',
      sourceStatus: kev.investigationStatus || null,
      sourceUpdatedAt: kev.eventTime || kev.createdAt || null,
      buildingId: kev.buildingId || null,
      buildingName: resolveBuildingName(snap, kev.buildingId, null),
      category: 'key_security_event',
      severity: kev.isMasterKey || String(kev.eventType).includes('lost') ? 'critical' : 'high',
    });
  }

  // 6. Material Movement Discrepancies
  for (const d of snap.mov.discrepancies) {
    if (d.status === 'resolved' || d.status === 'closed') continue;
    const req = snap.mov.requests.find((r) => r.id === d.movementId);
    const bId = req?.sourceBuildingId || null;
    out.push({
      fingerprint: `mov:disc:${d.id}`,
      title: `مغایرت جابجایی اقلام: ${d.referenceNo || d.itemName || d.id}`,
      titleEn: `Material Movement Discrepancy: ${d.referenceNo || d.itemName || d.id}`,
      description: String(d.description || d.discrepancyType || 'مغایرت ثبت‌شده در حمل‌ونقل اقلام.'),
      descriptionEn: String(d.description || d.discrepancyType || 'Discrepancy in material movement.'),
      sourceModule: 'movement',
      sourceRecordType: 'movement_discrepancy',
      sourceRecordId: String(d.id),
      sourceRefCode: d.referenceNo || d.movementRefNo || null,
      sourceTab: 'mov-discrepancies',
      sourceStatus: d.status || null,
      sourceUpdatedAt: d.updatedAt || d.createdAt || null,
      buildingId: bId,
      buildingName: resolveBuildingName(snap, bId, req?.sourceBuildingName),
      category: 'movement_discrepancy',
      severity: normalizeSeverity(d.severity || 'high'),
    });
  }

  // 7. Open Parking Violations
  for (const v of snap.prk.violations) {
    if (v.status === 'resolved' || v.status === 'closed' || v.status === 'dismissed') continue;
    out.push({
      fingerprint: `prk:viol:${v.id}`,
      title: `تخلف پارکینگ: ${v.licensePlate || v.referenceNo || v.id}`,
      titleEn: `Parking Violation: ${v.licensePlate || v.referenceNo || v.id}`,
      description: String(v.description || v.violationType || 'تخلف ثبت‌شده در پارکینگ.'),
      descriptionEn: String(v.description || v.violationType || 'Violation recorded in parking area.'),
      sourceModule: 'parking',
      sourceRecordType: 'parking_violation',
      sourceRecordId: String(v.id),
      sourceRefCode: v.referenceNo || null,
      sourceTab: 'prk-violations',
      sourceStatus: v.status || null,
      sourceUpdatedAt: v.occurredAt || v.updatedAt || v.createdAt || null,
      buildingId: v.buildingId || null,
      buildingName: resolveBuildingName(snap, v.buildingId, v.buildingName),
      category: 'parking_violation',
      severity: normalizeSeverity(v.severity || 'medium'),
    });
  }

  return out;
}

export function syncAlertsFromModules(snap?: RawSnapshot): { created: number; updated: number; escalated: number } {
  const { store, scc } = getSlice();
  const snapshot = snap || readRawSnapshot();
  const candidates = collectAlertCandidates(snapshot);
  const byFingerprint = new Map(scc.alerts.map((a) => [a.fingerprint, a]));
  const ts = nowIso();
  let created = 0;
  let updated = 0;
  let escalated = 0;

  for (const c of candidates) {
    const existing = byFingerprint.get(c.fingerprint);
    if (!existing) {
      const alert: SccAlert = {
        id: makeId('scc-alert'),
        referenceCode: makeRefCode('ALT'),
        fingerprint: c.fingerprint,
        title: c.title,
        titleEn: c.titleEn,
        description: c.description,
        descriptionEn: c.descriptionEn,
        sourceModule: c.sourceModule,
        sourceRecordType: c.sourceRecordType,
        sourceRecordId: c.sourceRecordId,
        sourceRefCode: c.sourceRefCode || null,
        sourceTab: c.sourceTab,
        sourceStatus: c.sourceStatus || null,
        sourceUpdatedAt: c.sourceUpdatedAt || null,
        buildingId: c.buildingId || null,
        buildingName: c.buildingName || null,
        category: c.category,
        severity: c.severity,
        priority: priorityFromSeverity(c.severity),
        status: 'new',
        dataKind: 'confirmed_event',
        assignedUserId: null,
        assignedUserName: null,
        escalationLevel: 0,
        escalatedAt: null,
        acknowledgedByName: null,
        acknowledgedAt: null,
        resolvedByName: null,
        resolvedAt: null,
        resolutionNote: null,
        closedAt: null,
        createdAt: ts,
        updatedAt: ts,
        history: [
          {
            id: makeId('ah'),
            at: ts,
            actorId: 'system',
            actorName: 'Command Center Sync',
            action: 'created',
            toStatus: 'new',
            note: `Linked to ${c.sourceModule} record ${c.sourceRefCode || c.sourceRecordId}`,
          },
        ],
      };
      scc.alerts.unshift(alert);
      byFingerprint.set(c.fingerprint, alert);
      created++;
    } else if (existing.sourceStatus !== (c.sourceStatus || null)) {
      // NEVER auto-close alerts when source record changes — log upstream change only!
      existing.sourceStatus = c.sourceStatus || null;
      existing.sourceUpdatedAt = c.sourceUpdatedAt || ts;
      existing.updatedAt = ts;
      existing.history.push({
        id: makeId('ah'),
        at: ts,
        actorId: 'system',
        actorName: 'Command Center Sync',
        action: 'source_updated',
        fromStatus: existing.status,
        toStatus: existing.status,
        note: `Upstream record status changed to: ${c.sourceStatus || 'updated'} (alert remains ${existing.status})`,
      });
      updated++;
    }
  }

  // Evaluate automatic escalation rules (reusing existing Notifications service)
  const rules = scc.escalationRules.filter((r) => r.enabled);
  const nowMs = Date.now();
  const pendingNotifications: Array<{ title: string; titleEn: string; body: string; bodyEn: string; severity: 'critical' | 'warning'; alertId: string }> = [];

  for (const alert of scc.alerts) {
    if (alert.status !== 'new') continue;
    const ageMin = (nowMs - toMs(alert.createdAt)) / 60000;
    for (const rule of rules) {
      if (rule.severities.length > 0 && !rule.severities.includes(alert.severity)) continue;
      if (rule.categories.length > 0 && !rule.categories.includes(alert.category)) continue;
      if (ageMin >= rule.unacknowledgedAfterMinutes && alert.escalationLevel < 1) {
        alert.escalationLevel += 1;
        alert.escalatedAt = ts;
        alert.priority = rule.escalateToPriority;
        alert.updatedAt = ts;
        alert.history.push({
          id: makeId('ah'),
          at: ts,
          actorId: 'system',
          actorName: 'Escalation Rule',
          action: 'escalated',
          fromStatus: alert.status,
          toStatus: alert.status,
          note: `Auto-escalated by rule: ${rule.nameEn}`,
        });
        escalated++;
        pendingNotifications.push({
          title: `ارتقاء خودکار هشدار: ${alert.title}`,
          titleEn: `Auto-Escalated Alert: ${alert.titleEn}`,
          body: `هشدار ${alert.referenceCode} بیش از ${rule.unacknowledgedAfterMinutes} دقیقه بدون تایید مانده است.`,
          bodyEn: `Alert ${alert.referenceCode} remained unacknowledged for over ${rule.unacknowledgedAfterMinutes} minutes.`,
          severity: alert.severity === 'critical' ? 'critical' : 'warning',
          alertId: alert.id,
        });
        break;
      }
    }
  }

  // Cap alerts history array length prudently to protect JSON store size
  if (scc.alerts.length > 1000) {
    scc.alerts = scc.alerts.slice(0, 1000);
  }

  if (created > 0 || updated > 0 || escalated > 0) {
    persist(store);
  }

  // Reuse existing notification center asynchronously
  for (const n of pendingNotifications) {
    emitSystemNotification({
      category: 'security_alert' as any,
      severity: n.severity,
      senderName: 'Security Command Center',
      senderRole: 'Escalation Engine',
      title: n.title,
      titleEn: n.titleEn,
      body: n.body,
      bodyEn: n.bodyEn,
      linkedEntityType: 'scc_alert',
      linkedEntityId: n.alertId,
      actionTab: 'scc-alerts-critical',
      requiresAcknowledgment: true,
    }).catch(() => {});
  }

  return { created, updated, escalated };
}

export function listSccAlerts(params: {
  allowedBuildingIds: string[] | null;
  currentUserId?: string;
  view?: 'all' | 'critical' | 'mine';
  status?: string;
  severity?: string;
  priority?: string;
  module?: string;
  buildingId?: string;
  search?: string;
  skipSync?: boolean;
}): SccAlert[] {
  if (!params.skipSync) {
    syncAlertsFromModules();
  }
  const { scc } = getSlice();
  const q = String(params.search || '').trim().toLowerCase();

  return scc.alerts
    .filter((a) => inBuildingScope(a.buildingId, params.allowedBuildingIds))
    .filter((a) => {
      if (params.view === 'critical') {
        return (
          ACTIVE_ALERT_STATUSES.includes(a.status) &&
          (a.severity === 'critical' || a.severity === 'high' || a.priority === 'urgent')
        );
      }
      if (params.view === 'mine') {
        return Boolean(params.currentUserId && a.assignedUserId === params.currentUserId);
      }
      return true;
    })
    .filter((a) => !params.status || params.status === 'all' || a.status === params.status)
    .filter((a) => !params.severity || params.severity === 'all' || a.severity === params.severity)
    .filter((a) => !params.priority || params.priority === 'all' || a.priority === params.priority)
    .filter((a) => !params.module || params.module === 'all' || a.sourceModule === params.module)
    .filter((a) => matchesBuildingFilter(a.buildingId, params.buildingId))
    .filter((a) => {
      if (!q) return true;
      return (
        a.referenceCode.toLowerCase().includes(q) ||
        a.title.toLowerCase().includes(q) ||
        a.titleEn.toLowerCase().includes(q) ||
        (a.buildingName || '').toLowerCase().includes(q) ||
        (a.sourceRefCode || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const aOpen = ACTIVE_ALERT_STATUSES.includes(a.status) ? 1 : 0;
      const bOpen = ACTIVE_ALERT_STATUSES.includes(b.status) ? 1 : 0;
      if (aOpen !== bOpen) return bOpen - aOpen;
      const sevDiff = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
      if (sevDiff !== 0) return sevDiff;
      return toMs(b.updatedAt) - toMs(a.updatedAt);
    });
}

export function getSccAlertById(id: string, allowedBuildingIds: string[] | null): SccAlert | null {
  const { scc } = getSlice();
  const alert = scc.alerts.find((a) => a.id === id);
  if (!alert) return null;
  if (!inBuildingScope(alert.buildingId, allowedBuildingIds)) return null;
  return alert;
}

export async function transitionSccAlert(params: {
  id: string;
  action: 'acknowledge' | 'assign' | 'in_progress' | 'escalate' | 'resolve' | 'close' | 'reopen' | 'note';
  actorId: string;
  actorName: string;
  allowedBuildingIds: string[] | null;
  note?: string;
  assignedUserId?: string;
  assignedUserName?: string;
  priority?: SccAlertPriority;
}): Promise<SccAlert> {
  const { store, scc } = getSlice();
  const alert = scc.alerts.find((a) => a.id === params.id);
  if (!alert) {
    throw new Error('Alert not found');
  }
  if (!inBuildingScope(alert.buildingId, params.allowedBuildingIds)) {
    throw new Error('Building scope access denied');
  }

  const ts = nowIso();
  const prevStatus = alert.status;
  let historyAction: SccAlertHistoryEntry['action'] = 'status_changed';

  switch (params.action) {
    case 'acknowledge':
      alert.status = prevStatus === 'new' ? 'acknowledged' : prevStatus;
      alert.acknowledgedByName = params.actorName;
      alert.acknowledgedAt = ts;
      historyAction = 'acknowledged';
      break;
    case 'assign':
      if (!params.assignedUserId) throw new Error('assignedUserId is required');
      historyAction = alert.assignedUserId ? 'reassigned' : 'assigned';
      alert.assignedUserId = params.assignedUserId;
      alert.assignedUserName = params.assignedUserName || params.assignedUserId;
      if (alert.status === 'new' || alert.status === 'acknowledged') {
        alert.status = 'assigned';
      }
      if (params.priority) alert.priority = params.priority;
      break;
    case 'in_progress':
      alert.status = 'in_progress';
      historyAction = 'status_changed';
      break;
    case 'escalate':
      alert.escalationLevel += 1;
      alert.escalatedAt = ts;
      alert.priority = params.priority || 'urgent';
      historyAction = 'escalated';
      break;
    case 'resolve':
      alert.status = 'resolved';
      alert.resolvedByName = params.actorName;
      alert.resolvedAt = ts;
      alert.resolutionNote = params.note || alert.resolutionNote || '';
      historyAction = 'resolved';
      break;
    case 'close':
      alert.status = 'closed';
      alert.closedAt = ts;
      if (params.note) alert.resolutionNote = params.note;
      historyAction = 'closed';
      break;
    case 'reopen':
      alert.status = 'in_progress';
      alert.closedAt = null;
      historyAction = 'reopened';
      break;
    case 'note':
      historyAction = 'note_added';
      break;
  }

  alert.updatedAt = ts;
  alert.history.push({
    id: makeId('ah'),
    at: ts,
    actorId: params.actorId,
    actorName: params.actorName,
    action: historyAction,
    fromStatus: prevStatus,
    toStatus: alert.status,
    note: params.note || (params.action === 'assign' ? `Assigned to ${alert.assignedUserName}` : null),
  });
  persist(store);

  // Send notification via existing Communications/Notifications engine on assign or escalate
  if (params.action === 'assign' && params.assignedUserId) {
    emitSystemNotification({
      category: 'security_alert' as any,
      severity: alert.severity === 'critical' ? 'critical' : 'warning',
      senderName: params.actorName,
      senderRole: 'Security Command Center',
      title: `ارجاع هشدار امنیتی: ${alert.referenceCode}`,
      titleEn: `Assigned Security Alert: ${alert.referenceCode}`,
      body: `${alert.title}${params.note ? ` — ${params.note}` : ''}`,
      bodyEn: `${alert.titleEn}${params.note ? ` — ${params.note}` : ''}`,
      linkedEntityType: 'scc_alert',
      linkedEntityId: alert.id,
      actionTab: 'scc-alerts-mine',
      requiresAcknowledgment: true,
      recipients: [{ userId: params.assignedUserId, username: params.assignedUserName || params.assignedUserId }],
    }).catch(() => {});
  } else if (params.action === 'escalate') {
    emitSystemNotification({
      category: 'security_alert' as any,
      severity: 'critical',
      senderName: params.actorName,
      senderRole: 'Security Command Center',
      title: `ارتقاء سطح هشدار: ${alert.referenceCode}`,
      titleEn: `Escalated Security Alert: ${alert.referenceCode}`,
      body: `${alert.title} (سطح ${alert.escalationLevel})${params.note ? ` — ${params.note}` : ''}`,
      bodyEn: `${alert.titleEn} (Level ${alert.escalationLevel})${params.note ? ` — ${params.note}` : ''}`,
      linkedEntityType: 'scc_alert',
      linkedEntityId: alert.id,
      actionTab: 'scc-alerts-critical',
      requiresAcknowledgment: true,
    }).catch(() => {});
  }

  return alert;
}

export function listEscalationRules(): SccEscalationRule[] {
  return getSlice().scc.escalationRules;
}

export function upsertEscalationRule(
  input: Partial<SccEscalationRule> & { name: string },
  actorUsername: string
): SccEscalationRule {
  const { store, scc } = getSlice();
  const ts = nowIso();
  const existingIdx = input.id ? scc.escalationRules.findIndex((r) => r.id === input.id) : -1;
  const rule: SccEscalationRule = {
    id: existingIdx >= 0 ? scc.escalationRules[existingIdx].id : makeId('scc-esc'),
    name: String(input.name).trim(),
    nameEn: String(input.nameEn || input.name).trim(),
    enabled: input.enabled !== undefined ? Boolean(input.enabled) : true,
    severities: Array.isArray(input.severities) && input.severities.length > 0 ? input.severities : ['critical'],
    categories: Array.isArray(input.categories) ? input.categories : [],
    unacknowledgedAfterMinutes: Math.max(1, Number(input.unacknowledgedAfterMinutes || 30)),
    escalateToPriority: input.escalateToPriority || 'urgent',
    notifySuperAdmins: input.notifySuperAdmins !== undefined ? Boolean(input.notifySuperAdmins) : true,
    notifyUserIds: Array.isArray(input.notifyUserIds) ? input.notifyUserIds : [],
    messageTemplate: input.messageTemplate || '',
    updatedAt: ts,
    updatedBy: actorUsername,
  };
  if (existingIdx >= 0) {
    scc.escalationRules[existingIdx] = rule;
  } else {
    scc.escalationRules.push(rule);
  }
  persist(store);
  return rule;
}

export function deleteEscalationRule(id: string): boolean {
  const { store, scc } = getSlice();
  const before = scc.escalationRules.length;
  scc.escalationRules = scc.escalationRules.filter((r) => r.id !== id);
  if (scc.escalationRules.length === before) return false;
  persist(store);
  return true;
}

export function getDashboardConfigForUser(userId: string): SccDashboardConfig {
  const { scc } = getSlice();
  const userCfg = scc.dashboardConfigs.find((c) => c.scope === 'user' && c.userId === userId);
  if (userCfg) return userCfg;
  const orgCfg = scc.dashboardConfigs.find((c) => c.scope === 'org_default');
  if (orgCfg) return { ...orgCfg, userId };
  return {
    userId,
    scope: 'user',
    widgets: DEFAULT_WIDGETS,
    updatedAt: nowIso(),
  };
}

export function saveDashboardConfig(
  userId: string,
  widgets: SccWidgetConfig[],
  scope: 'user' | 'org_default' = 'user'
): SccDashboardConfig {
  const { store, scc } = getSlice();
  const cfg: SccDashboardConfig = {
    userId: scope === 'org_default' ? 'org' : userId,
    scope,
    widgets: widgets.map((w, idx) => ({
      id: String(w.id),
      enabled: Boolean(w.enabled),
      order: Number.isFinite(w.order) ? w.order : idx,
      size: w.size === 'lg' || w.size === 'md' ? w.size : 'sm',
    })),
    updatedAt: nowIso(),
  };
  const idx = scc.dashboardConfigs.findIndex(
    (c) => c.scope === scope && (scope === 'org_default' || c.userId === userId)
  );
  if (idx >= 0) {
    scc.dashboardConfigs[idx] = cfg;
  } else {
    scc.dashboardConfigs.push(cfg);
  }
  persist(store);
  return cfg;
}

// ============================================================================
// Consolidated Operational Timeline
// ============================================================================

export function getOperationalTimeline(params: {
  allowedBuildingIds: string[] | null;
  buildingId?: string;
  module?: string;
  category?: string;
  severity?: string;
  status?: string;
  responsible?: string;
  search?: string;
  days?: number;
  limit?: number;
  snap?: RawSnapshot;
}): SccTimelineEvent[] {
  const snap = params.snap || readRawSnapshot();
  const cutoff = params.days && params.days > 0 ? Date.now() - params.days * 86400000 : 0;
  const events: SccTimelineEvent[] = [];

  const pushIfScoped = (ev: SccTimelineEvent) => {
    if (!inBuildingScope(ev.buildingId, params.allowedBuildingIds)) return;
    if (!matchesBuildingFilter(ev.buildingId, params.buildingId)) return;
    if (cutoff > 0 && toMs(ev.timestamp) < cutoff) return;
    events.push(ev);
  };

  for (const e of snap.emg.events) {
    pushIfScoped({
      id: `tl-emg-${e.id}`,
      timestamp: e.updatedAt || e.createdAt || nowIso(),
      sourceModule: 'emergency',
      category: 'emergency',
      severity: normalizeSeverity(e.severity || 'critical'),
      status: String(e.status || 'reported'),
      title: `بحران: ${e.title || e.referenceCode}`,
      titleEn: `Emergency: ${e.title || e.referenceCode}`,
      summary: `${e.category || 'emergency'} — ${e.commanderName || ''}`.trim(),
      summaryEn: `${e.category || 'emergency'} — ${e.commanderName || ''}`.trim(),
      buildingId: e.buildingId || null,
      buildingName: resolveBuildingName(snap, e.buildingId, e.buildingName),
      responsibleName: e.commanderName || null,
      sourceRecordId: String(e.id),
      sourceRefCode: e.referenceCode || null,
      targetTab: 'emg-live',
      dataKind: 'confirmed_event',
    });
  }

  for (const i of snap.inc.incidents) {
    pushIfScoped({
      id: `tl-inc-${i.id}`,
      timestamp: i.updatedAt || i.createdAt || `${i.incidentDate || ''}T${i.incidentTime || '00:00'}`,
      sourceModule: 'incident',
      category: i.categoryName || 'incident',
      severity: normalizeSeverity(i.severity),
      status: String(i.status || 'open'),
      title: `حادثه: ${i.title || i.referenceCode}`,
      titleEn: `Incident: ${i.title || i.referenceCode}`,
      summary: String(i.description || '').slice(0, 180),
      summaryEn: String(i.description || '').slice(0, 180),
      buildingId: i.buildingId || null,
      buildingName: resolveBuildingName(snap, i.buildingId, i.buildingName),
      responsibleName: i.assignedToName || i.reportedByName || null,
      sourceRecordId: String(i.id),
      sourceRefCode: i.referenceCode || null,
      targetTab: 'inc-open',
      dataKind: 'confirmed_event',
    });
  }

  for (const v of snap.vam.events.slice(-200)) {
    pushIfScoped({
      id: `tl-vam-${v.id}`,
      timestamp: v.eventTime || v.createdAt || nowIso(),
      sourceModule: 'visitor',
      category: String(v.eventType || 'visit_event'),
      severity: v.result === 'denied' ? 'high' : v.plateMismatch ? 'medium' : 'informational',
      status: String(v.result || 'success'),
      title: `تردد: ${v.eventType || 'event'} — ${v.personName || v.referenceCode || ''}`,
      titleEn: `Access: ${v.eventType || 'event'} — ${v.personName || v.referenceCode || ''}`,
      summary: String(v.details || (v.observedPlate ? `Plate: ${v.observedPlate}` : '')),
      summaryEn: String(v.details || (v.observedPlate ? `Plate: ${v.observedPlate}` : '')),
      buildingId: v.buildingId || null,
      buildingName: resolveBuildingName(snap, v.buildingId, v.buildingName),
      responsibleName: v.actorName || null,
      sourceRecordId: String(v.id),
      sourceRefCode: v.referenceCode || null,
      targetTab: v.result === 'denied' ? 'vam-restrictions' : 'vam-history',
      dataKind: 'confirmed_event',
    });
  }

  for (const p of snap.pat.executions.slice(-150)) {
    pushIfScoped({
      id: `tl-pat-${p.id}`,
      timestamp: p.actualEndTime || p.actualStartTime || p.updatedAt || nowIso(),
      sourceModule: 'patrol',
      category: 'patrol',
      severity: p.status === 'missed' ? 'high' : p.status === 'incomplete' || p.isLateCompletion ? 'medium' : 'informational',
      status: String(p.status || 'completed'),
      title: `گشت: ${p.routeName || p.referenceCode}`,
      titleEn: `Patrol: ${p.routeName || p.referenceCode}`,
      summary: `${p.guardName || ''} (${p.verifiedCheckpoints ?? 0}/${p.requiredCheckpoints ?? 0})`,
      summaryEn: `${p.guardName || ''} (${p.verifiedCheckpoints ?? 0}/${p.requiredCheckpoints ?? 0})`,
      buildingId: p.buildingId || null,
      buildingName: resolveBuildingName(snap, p.buildingId, p.buildingName),
      responsibleName: p.guardName || null,
      sourceRecordId: String(p.id),
      sourceRefCode: p.referenceCode || null,
      targetTab: 'pat-operations',
      dataKind: 'confirmed_event',
    });
  }

  for (const ke of snap.keys.events.slice(-100)) {
    pushIfScoped({
      id: `tl-key-${ke.id}`,
      timestamp: ke.eventTime || ke.createdAt || nowIso(),
      sourceModule: 'keys',
      category: String(ke.eventType || 'key_event'),
      severity: ke.isMasterKey || String(ke.eventType).includes('lost') ? 'critical' : 'high',
      status: String(ke.investigationStatus || 'open'),
      title: `کلید: ${ke.keyName || ke.referenceCode}`,
      titleEn: `Key: ${ke.keyName || ke.referenceCode}`,
      summary: String(ke.description || ''),
      summaryEn: String(ke.description || ''),
      buildingId: ke.buildingId || null,
      buildingName: resolveBuildingName(snap, ke.buildingId, null),
      responsibleName: ke.lastKnownCustodian || ke.reporterName || null,
      sourceRecordId: String(ke.id),
      sourceRefCode: ke.referenceCode || null,
      targetTab: 'key-incidents',
      dataKind: 'confirmed_event',
    });
  }

  for (const d of snap.mov.discrepancies.slice(-100)) {
    const req = snap.mov.requests.find((r) => r.id === d.movementId);
    const bId = req?.sourceBuildingId || null;
    pushIfScoped({
      id: `tl-mov-${d.id}`,
      timestamp: d.updatedAt || d.createdAt || nowIso(),
      sourceModule: 'movement',
      category: String(d.discrepancyType || 'discrepancy'),
      severity: normalizeSeverity(d.severity || 'high'),
      status: String(d.status || 'open'),
      title: `مغایرت جابجایی: ${d.referenceNo || d.itemName || d.id}`,
      titleEn: `Movement Discrepancy: ${d.referenceNo || d.itemName || d.id}`,
      summary: String(d.description || ''),
      summaryEn: String(d.description || ''),
      buildingId: bId,
      buildingName: resolveBuildingName(snap, bId, req?.sourceBuildingName),
      responsibleName: d.assignedInvestigatorName || d.reportedByName || null,
      sourceRecordId: String(d.id),
      sourceRefCode: d.referenceNo || null,
      targetTab: 'mov-discrepancies',
      dataKind: 'confirmed_event',
    });
  }

  for (const pv of snap.prk.violations.slice(-100)) {
    pushIfScoped({
      id: `tl-prk-${pv.id}`,
      timestamp: pv.occurredAt || pv.createdAt || nowIso(),
      sourceModule: 'parking',
      category: String(pv.violationType || 'parking_violation'),
      severity: normalizeSeverity(pv.severity || 'medium'),
      status: String(pv.status || 'open'),
      title: `تخلف پارکینگ: ${pv.licensePlate || pv.referenceNo}`,
      titleEn: `Parking Violation: ${pv.licensePlate || pv.referenceNo}`,
      summary: String(pv.description || ''),
      summaryEn: String(pv.description || ''),
      buildingId: pv.buildingId || null,
      buildingName: resolveBuildingName(snap, pv.buildingId, pv.buildingName),
      responsibleName: pv.reporterName || pv.personName || null,
      sourceRecordId: String(pv.id),
      sourceRefCode: pv.referenceNo || null,
      targetTab: 'prk-violations',
      dataKind: 'confirmed_event',
    });
  }

  const q = String(params.search || '').trim().toLowerCase();
  const respQ = String(params.responsible || '').trim().toLowerCase();

  return events
    .filter((e) => !params.module || params.module === 'all' || e.sourceModule === params.module)
    .filter((e) => !params.category || params.category === 'all' || e.category.toLowerCase().includes(params.category.toLowerCase()))
    .filter((e) => !params.severity || params.severity === 'all' || e.severity === params.severity)
    .filter((e) => !params.status || params.status === 'all' || e.status.toLowerCase() === params.status.toLowerCase())
    .filter((e) => !respQ || (e.responsibleName || '').toLowerCase().includes(respQ))
    .filter((e) => {
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.titleEn.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q) ||
        (e.sourceRefCode || '').toLowerCase().includes(q) ||
        (e.buildingName || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => toMs(b.timestamp) - toMs(a.timestamp))
    .slice(0, params.limit || 150);
}

// ============================================================================
// Explainable Rule-Based Risk Intelligence & Pattern Detection
// ============================================================================

export function computeRiskIndicators(
  allowedBuildingIds: string[] | null,
  periodDays = 30,
  snap?: RawSnapshot
): SccRiskIndicator[] {
  const snapshot = snap || readRawSnapshot();
  const { scc } = getSlice();
  const cutoff = Date.now() - periodDays * 86400000;
  const indicators: SccRiskIndicator[] = [];
  const ts = nowIso();
  const obsLabel = `${periodDays}d`;

  // Group helper by building
  const groupByBuilding = <T,>(items: T[], getBId: (x: T) => string | null | undefined) => {
    const map = new Map<string, T[]>();
    for (const item of items) {
      const bId = getBId(item) || 'unknown';
      if (!inBuildingScope(bId === 'unknown' ? null : bId, allowedBuildingIds)) continue;
      const list = map.get(bId) || [];
      list.push(item);
      map.set(bId, list);
    }
    return map;
  };

  // Rule 1: Repeated denied/violation access events per building
  const deniedVam = snapshot.vam.events.filter(
    (e) => (e.result === 'denied' || e.plateMismatch) && toMs(e.eventTime || e.createdAt) >= cutoff
  );
  for (const [bId, list] of groupByBuilding(deniedVam, (x) => x.buildingId)) {
    if (list.length >= 2) {
      const score = Math.min(100, 35 + list.length * 12);
      indicators.push({
        id: `risk-access-${bId}`,
        ruleCode: 'REPEATED_ACCESS_VIOLATION',
        titleFa: `تکرار تردد ردشده یا مغایرت پلاک (${list.length} مورد)`,
        titleEn: `Repeated Access Violations / Plate Mismatches (${list.length})`,
        descriptionFa: `در بازه ${periodDays} روز گذشته ${list.length} رویداد رد دسترسی یا مغایرت پلاک در این ساختمان ثبت شده است.`,
        descriptionEn: `${list.length} denied access or plate mismatch events recorded in the last ${periodDays} days.`,
        buildingId: bId === 'unknown' ? null : bId,
        buildingName: resolveBuildingName(snapshot, bId === 'unknown' ? null : bId),
        score,
        level: levelFromScore(score),
        dataKind: 'rule_warning',
        confidence: list.length >= 4 ? 'high' : 'medium',
        detectionMethodFa: 'تحلیل قاعده‌محور شمارش رویدادهای رد شده در گیت نگهبانی',
        detectionMethodEn: 'Rule-based count of denied gate events & plate mismatches',
        observationPeriodLabel: obsLabel,
        evidenceCount: list.length,
        evidenceRefs: list.slice(0, 6).map((e) => ({
          sourceModule: 'visitor',
          recordId: String(e.id),
          refCode: e.referenceCode || null,
          label: e.personName || e.observedPlate || e.eventType,
          at: e.eventTime || e.createdAt || ts,
          targetTab: 'vam-restrictions',
        })),
        factors: [
          { labelFa: 'تعداد پایه', labelEn: 'Base threshold met', points: 35, explanationFa: 'حداقل ۲ رویداد ردشده', explanationEn: 'At least 2 denied events' },
          { labelFa: 'فراوانی تکرار', labelEn: 'Frequency weight', points: Math.min(65, list.length * 12), explanationFa: `${list.length} × ۱۲ امتیاز`, explanationEn: `${list.length} × 12 pts` },
        ],
        detectedAt: ts,
      });
    }
  }

  // Rule 2: Repeated missed/incomplete patrols per building
  const missedPat = snapshot.pat.executions.filter(
    (e) => (e.status === 'missed' || e.status === 'incomplete') && toMs(e.actualStartTime || e.updatedAt || e.createdAt) >= cutoff
  );
  for (const [bId, list] of groupByBuilding(missedPat, (x) => x.buildingId)) {
    if (list.length >= 2) {
      const missedOnly = list.filter((x) => x.status === 'missed').length;
      const score = Math.min(100, 30 + missedOnly * 18 + (list.length - missedOnly) * 10);
      indicators.push({
        id: `risk-patrol-${bId}`,
        ruleCode: 'REPEATED_MISSED_PATROLS',
        titleFa: `پوشش ضعیف گشت‌های نگهبانی (${list.length} مورد ناقص/ازدست‌رفته)`,
        titleEn: `Repeated Missed/Incomplete Patrols (${list.length})`,
        descriptionFa: `${missedOnly} گشت انجام‌نشده و ${list.length - missedOnly} گشت ناقص در بازه ${periodDays} روز.`,
        descriptionEn: `${missedOnly} missed and ${list.length - missedOnly} incomplete patrols over ${periodDays} days.`,
        buildingId: bId === 'unknown' ? null : bId,
        buildingName: resolveBuildingName(snapshot, bId === 'unknown' ? null : bId),
        score,
        level: levelFromScore(score),
        dataKind: 'rule_warning',
        confidence: 'high',
        detectionMethodFa: 'قاعده ارزیابی انطباق اجرای گشت با برنامه',
        detectionMethodEn: 'Rule-based patrol compliance check',
        observationPeriodLabel: obsLabel,
        evidenceCount: list.length,
        evidenceRefs: list.slice(0, 6).map((p) => ({
          sourceModule: 'patrol',
          recordId: String(p.id),
          refCode: p.referenceCode || null,
          label: p.routeName || p.guardName || 'Patrol',
          at: p.actualStartTime || p.updatedAt || ts,
          targetTab: 'pat-operations',
        })),
        factors: [
          { labelFa: 'آستانه پایه', labelEn: 'Base threshold', points: 30, explanationFa: 'حداقل ۲ گشت مشکل‌دار', explanationEn: 'At least 2 non-compliant patrols' },
          { labelFa: 'گشت‌های انجام‌نشده', labelEn: 'Missed patrols', points: missedOnly * 18, explanationFa: `${missedOnly} × ۱۸`, explanationEn: `${missedOnly} × 18` },
          { labelFa: 'گشت‌های ناقص', labelEn: 'Incomplete patrols', points: (list.length - missedOnly) * 10, explanationFa: `${list.length - missedOnly} × ۱۰`, explanationEn: `${list.length - missedOnly} × 10` },
        ],
        detectedAt: ts,
      });
    }
  }

  // Rule 3: Frequent incidents per building + rising trend anomaly
  const recentInc = snapshot.inc.incidents.filter((i) => toMs(i.createdAt || i.incidentDate) >= cutoff);
  const halfCutoff = Date.now() - (periodDays / 2) * 86400000;
  for (const [bId, list] of groupByBuilding(recentInc, (x) => x.buildingId)) {
    const highCrit = list.filter((i) => ['high', 'critical'].includes(String(i.severity).toLowerCase())).length;
    if (list.length >= 2 || highCrit >= 1) {
      const score = Math.min(100, 20 + list.length * 10 + highCrit * 18);
      indicators.push({
        id: `risk-inc-${bId}`,
        ruleCode: 'BUILDING_INCIDENT_CONCENTRATION',
        titleFa: `تمرکز حوادث در ساختمان (${list.length} حادثه، ${highCrit} مهم/بحرانی)`,
        titleEn: `Building Incident Concentration (${list.length} total, ${highCrit} high/critical)`,
        descriptionFa: `تعداد قابل توجهی حادثه امنیتی در این ساختمان ثبت شده که نیازمند بازنگری کنترلی است.`,
        descriptionEn: `Elevated security incident volume detected in this building.`,
        buildingId: bId === 'unknown' ? null : bId,
        buildingName: resolveBuildingName(snapshot, bId === 'unknown' ? null : bId),
        score,
        level: levelFromScore(score),
        dataKind: highCrit > 0 ? 'confirmed_event' : 'rule_warning',
        confidence: list.length >= 3 ? 'high' : 'medium',
        detectionMethodFa: 'تحلیل تراکم و شدت حوادث به تفکیک ساختمان',
        detectionMethodEn: 'Incident density & severity weighting per building',
        observationPeriodLabel: obsLabel,
        evidenceCount: list.length,
        evidenceRefs: list.slice(0, 6).map((i) => ({
          sourceModule: 'incident',
          recordId: String(i.id),
          refCode: i.referenceCode || null,
          label: i.title || 'Incident',
          at: i.createdAt || i.incidentDate || ts,
          targetTab: 'inc-open',
        })),
        factors: [
          { labelFa: 'تراکم حوادث', labelEn: 'Incident count', points: list.length * 10, explanationFa: `${list.length} × ۱۰`, explanationEn: `${list.length} × 10` },
          { labelFa: 'ضریب شدت', labelEn: 'Severity weight', points: highCrit * 18, explanationFa: `${highCrit} حادثه مهم/بحرانی`, explanationEn: `${highCrit} high/critical` },
        ],
        detectedAt: ts,
      });
    }

    // Statistical half-period rising trend
    const firstHalf = list.filter((i) => toMs(i.createdAt || i.incidentDate) < halfCutoff).length;
    const secondHalf = list.length - firstHalf;
    if (secondHalf >= 2 && secondHalf > firstHalf * 1.5) {
      const score = Math.min(95, 45 + (secondHalf - firstHalf) * 12);
      indicators.push({
        id: `risk-inc-trend-${bId}`,
        ruleCode: 'RISING_INCIDENT_TREND',
        titleFa: `روند صعودی حوادث (${firstHalf} ← ${secondHalf})`,
        titleEn: `Rising Incident Trend (${firstHalf} → ${secondHalf})`,
        descriptionFa: `تعداد حوادث در نیمه دوم بازه بیش از ۵۰٪ نسبت به نیمه اول افزایش داشته است.`,
        descriptionEn: `Incident count rose by more than 50% compared to the prior half-period.`,
        buildingId: bId === 'unknown' ? null : bId,
        buildingName: resolveBuildingName(snapshot, bId === 'unknown' ? null : bId),
        score,
        level: levelFromScore(score),
        dataKind: 'statistical_anomaly',
        confidence: secondHalf >= 4 ? 'high' : 'low',
        detectionMethodFa: 'مقایسه آماری دو نیمه زمانی (Baseline Comparison)',
        detectionMethodEn: 'Statistical half-period comparison',
        observationPeriodLabel: obsLabel,
        evidenceCount: secondHalf,
        evidenceRefs: list
          .filter((i) => toMs(i.createdAt || i.incidentDate) >= halfCutoff)
          .slice(0, 5)
          .map((i) => ({
            sourceModule: 'incident',
            recordId: String(i.id),
            refCode: i.referenceCode || null,
            label: i.title || 'Incident',
            at: i.createdAt || i.incidentDate || ts,
            targetTab: 'inc-open',
          })),
        factors: [
          { labelFa: 'رشد دوره‌ای', labelEn: 'Period surge', points: score, explanationFa: `رشد از ${firstHalf} به ${secondHalf}`, explanationEn: `Surge from ${firstHalf} to ${secondHalf}` },
        ],
        detectedAt: ts,
      });
    }
  }

  // Rule 4: Overdue keys (especially master keys)
  const overdueKeys = snapshot.keys.checkouts.filter(isKeyCheckoutOverdue);
  for (const [bId, list] of groupByBuilding(overdueKeys, (x) => x.buildingId)) {
    const masters = list.filter((k) => k.isMasterKey).length;
    const score = Math.min(100, 30 + list.length * 14 + masters * 25);
    indicators.push({
      id: `risk-keys-${bId}`,
      ruleCode: 'OVERDUE_KEY_RETURNS',
      titleFa: `تاخیر در بازگرداندن کلیدها (${list.length} مورد${masters ? `، ${masters} کلید مادر` : ''})`,
      titleEn: `Overdue Key Returns (${list.length}${masters ? `, ${masters} master` : ''})`,
      descriptionFa: `کلیدهای تحویل‌داده‌شده پس از موعد بازگشت هنوز ثبت برگشت نشده‌اند.`,
      descriptionEn: `Checked-out keys remain unreturned past their expected return deadline.`,
      buildingId: bId === 'unknown' ? null : bId,
      buildingName: resolveBuildingName(snapshot, bId === 'unknown' ? null : bId),
      score,
      level: levelFromScore(score),
      dataKind: 'confirmed_event',
      confidence: 'high',
      detectionMethodFa: 'مقایسه زمان جاری با موعد بازگشت ثبت‌شده کلید',
      detectionMethodEn: 'Deterministic overdue deadline check',
      observationPeriodLabel: 'current',
      evidenceCount: list.length,
      evidenceRefs: list.slice(0, 6).map((k) => ({
        sourceModule: 'keys',
        recordId: String(k.id),
        refCode: k.referenceCode || k.keyRefCode || null,
        label: k.keyName || k.receivingPersonName || 'Key',
        at: k.expectedReturnAt || k.checkedOutAt || ts,
        targetTab: 'key-operations',
      })),
      factors: [
        { labelFa: 'کلیدهای دارای تاخیر', labelEn: 'Overdue count', points: list.length * 14, explanationFa: `${list.length} × ۱۴`, explanationEn: `${list.length} × 14` },
        ...(masters ? [{ labelFa: 'ضریب کلید مادر', labelEn: 'Master key penalty', points: masters * 25, explanationFa: `${masters} × ۲۵`, explanationEn: `${masters} × 25` }] : []),
      ],
      detectedAt: ts,
    });
  }

  // Rule 5: Recurring material movement discrepancies
  const openDisc = snapshot.mov.discrepancies.filter(
    (d) => d.status !== 'resolved' && d.status !== 'closed' && toMs(d.createdAt) >= cutoff
  );
  if (openDisc.length >= 1) {
    const score = Math.min(100, 35 + openDisc.length * 16);
    indicators.push({
      id: 'risk-mov-disc-global',
      ruleCode: 'RECURRING_MOVEMENT_DISCREPANCIES',
      titleFa: `مغایرت‌های باز در جابجایی اقلام (${openDisc.length} مورد)`,
      titleEn: `Open Material Movement Discrepancies (${openDisc.length})`,
      descriptionFa: `تعداد ${openDisc.length} مغایرت در تحویل یا بازگشت اقلام بدون بسته شدن باقی مانده است.`,
      descriptionEn: `${openDisc.length} unresolved discrepancies in material movement workflows.`,
      buildingId: null,
      buildingName: null,
      score,
      level: levelFromScore(score),
      dataKind: 'confirmed_event',
      confidence: 'high',
      detectionMethodFa: 'شمارش مغایرت‌های حل‌نشده در ماژول جابجایی اقلام',
      detectionMethodEn: 'Unresolved movement discrepancy aggregation',
      observationPeriodLabel: obsLabel,
      evidenceCount: openDisc.length,
      evidenceRefs: openDisc.slice(0, 6).map((d) => ({
        sourceModule: 'movement',
        recordId: String(d.id),
        refCode: d.referenceNo || null,
        label: d.itemName || d.discrepancyType || 'Discrepancy',
        at: d.createdAt || ts,
        targetTab: 'mov-discrepancies',
      })),
      factors: [
        { labelFa: 'تعداد مغایرت‌های باز', labelEn: 'Open discrepancies', points: score, explanationFa: `۳۵ پایه + ${openDisc.length} × ۱۶`, explanationEn: `35 base + ${openDisc.length} × 16` },
      ],
      detectedAt: ts,
    });
  }

  // Rule 6: Unacknowledged critical/high alerts
  const unackCrit = scc.alerts.filter(
    (a) =>
      inBuildingScope(a.buildingId, allowedBuildingIds) &&
      a.status === 'new' &&
      (a.severity === 'critical' || a.severity === 'high')
  );
  if (unackCrit.length > 0) {
    const score = Math.min(100, 40 + unackCrit.length * 15);
    indicators.push({
      id: 'risk-unack-alerts',
      ruleCode: 'UNACKNOWLEDGED_CRITICAL_ALERTS',
      titleFa: `هشدارهای مهم/بحرانی تاییدنشده (${unackCrit.length} مورد)`,
      titleEn: `Unacknowledged Critical/High Alerts (${unackCrit.length})`,
      descriptionFa: `هشدارهایی با اولویت بالا هنوز توسط اپراتور مرکز فرماندهی تایید (Acknowledge) نشده‌اند.`,
      descriptionEn: `High-priority alerts remain unacknowledged in the Command Center queue.`,
      buildingId: null,
      buildingName: null,
      score,
      level: levelFromScore(score),
      dataKind: 'rule_warning',
      confidence: 'high',
      detectionMethodFa: 'بررسی صف هشدارهای جدید بدون تایید',
      detectionMethodEn: 'Command Center unacknowledged alert queue check',
      observationPeriodLabel: 'current',
      evidenceCount: unackCrit.length,
      evidenceRefs: unackCrit.slice(0, 6).map((a) => ({
        sourceModule: a.sourceModule,
        recordId: a.id,
        refCode: a.referenceCode,
        label: a.titleEn,
        at: a.createdAt,
        targetTab: 'scc-alerts-critical',
      })),
      factors: [
        { labelFa: 'صف بدون تایید', labelEn: 'Unack queue', points: score, explanationFa: `۴۰ پایه + ${unackCrit.length} × ۱۵`, explanationEn: `40 base + ${unackCrit.length} × 15` },
      ],
      detectedAt: ts,
    });
  }

  return indicators.sort((a, b) => b.score - a.score);
}

export function runAndSaveRiskAssessment(params: {
  actorName: string;
  allowedBuildingIds: string[] | null;
  periodDays?: number;
}): SccRiskAssessment {
  const periodDays = Math.min(180, Math.max(7, Number(params.periodDays || 30)));
  const indicators = computeRiskIndicators(params.allowedBuildingIds, periodDays);
  const avgScore =
    indicators.length === 0
      ? 0
      : Math.round(
          Math.min(
            100,
            Math.max(...indicators.map((i) => i.score)) * 0.65 +
              (indicators.reduce((s, i) => s + i.score, 0) / indicators.length) * 0.35
          )
        );
  const assessment: SccRiskAssessment = {
    id: makeId('scc-risk'),
    assessedAt: nowIso(),
    assessedBy: params.actorName,
    periodDays,
    buildingScopeIds: params.allowedBuildingIds,
    overallScore: avgScore,
    overallLevel: levelFromScore(avgScore),
    indicatorCount: indicators.length,
    highOrCriticalCount: indicators.filter((i) => i.level === 'high' || i.level === 'critical').length,
    indicators,
    noteFa: 'امتیازها کاملاً مبتنی بر قواعد شفاف و داده‌های ثبت‌شده واقعی هستند (نه پیش‌بینی قطعی).',
    noteEn: 'Scores are explainable rule-based indicators derived from recorded data (not guaranteed predictions).',
  };
  const { store, scc } = getSlice();
  scc.riskAssessments.unshift(assessment);
  if (scc.riskAssessments.length > 60) {
    scc.riskAssessments = scc.riskAssessments.slice(0, 60);
  }
  persist(store);
  return assessment;
}

export function listRiskAssessments(allowedBuildingIds: string[] | null): SccRiskAssessment[] {
  const { scc } = getSlice();
  if (!allowedBuildingIds || allowedBuildingIds.length === 0) return scc.riskAssessments;
  return scc.riskAssessments.filter(
    (a) =>
      a.buildingScopeIds &&
      a.buildingScopeIds.every((id) => allowedBuildingIds.includes(id))
  );
}

// ============================================================================
// Building-Level Monitoring & Location Intelligence
// ============================================================================

export function getBuildingOverviews(
  allowedBuildingIds: string[] | null,
  snap?: RawSnapshot
): SccBuildingOverview[] {
  const snapshot = snap || readRawSnapshot();
  const { scc } = getSlice();
  const indicators = computeRiskIndicators(allowedBuildingIds, 30, snapshot);

  const visibleBuildings = snapshot.buildings.filter((b) =>
    inBuildingScope(b.id, allowedBuildingIds)
  );

  return visibleBuildings.map((b) => {
    const emgEvents = snapshot.emg.events.filter((e) => e.buildingId === b.id && isEmgActiveStatus(e.status));
    const openInc = snapshot.inc.incidents.filter((i) => i.buildingId === b.id && isIncOpenStatus(i.status));
    const critInc = openInc.filter((i) => ['high', 'critical'].includes(String(i.severity).toLowerCase()));
    const visitorsPresent = snapshot.vam.visitRequests.filter((v) => v.buildingId === b.id && isVisitorPresent(v));
    const missingExits = visitorsPresent.filter((v) => {
      const end = toMs(v.plannedEndAt || v.validUntil || v.visitDate);
      return end > 0 && Date.now() - end > 12 * 3600000;
    });
    const activePat = snapshot.pat.executions.filter(
      (p) => p.buildingId === b.id && (p.status === 'in_progress' || p.status === 'started')
    );
    const missedPat = snapshot.pat.executions.filter((p) => p.buildingId === b.id && p.status === 'missed');
    const overdueKeys = snapshot.keys.checkouts.filter((k) => k.buildingId === b.id && isKeyCheckoutOverdue(k));
    const prkViol = snapshot.prk.violations.filter(
      (v) => v.buildingId === b.id && !['resolved', 'closed', 'dismissed'].includes(v.status)
    );
    const movDisc = snapshot.mov.discrepancies.filter((d) => {
      if (d.status === 'resolved' || d.status === 'closed') return false;
      const req = snapshot.mov.requests.find((r) => r.id === d.movementId);
      return req?.sourceBuildingId === b.id;
    });
    const alerts = scc.alerts.filter(
      (a) => a.buildingId === b.id && ACTIVE_ALERT_STATUSES.includes(a.status)
    );
    const incActions = snapshot.inc.actions.filter((a) => {
      if (!isActionOpenStatus(a.status)) return false;
      const inc = snapshot.inc.incidents.find((i) => i.id === a.incidentId);
      return inc?.buildingId === b.id;
    });
    const emgActions = snapshot.emg.correctiveActions.filter(
      (a) => a.buildingId === b.id && isActionOpenStatus(a.status)
    );

    const bIndicators = indicators.filter((ind) => ind.buildingId === b.id);
    const riskScore = bIndicators.length > 0 ? Math.max(...bIndicators.map((i) => i.score)) : Math.min(100, emgEvents.length * 50 + critInc.length * 20 + alerts.length * 5);

    const zones: SccBuildingZoneNode[] = [];
    for (const area of snapshot.prk.areas.filter((a) => a.buildingId === b.id)) {
      zones.push({
        id: `z-prk-${area.id}`,
        kind: 'parking_area',
        name: area.name,
        floorOrZone: area.floorOrZone || area.location || '-',
        status: area.operationalStatus || 'active',
        sourceModule: 'parking',
        sourceRecordId: String(area.id),
        targetTab: 'prk-areas',
        lastUpdatedAt: area.updatedAt || area.createdAt || null,
      });
    }
    for (const cp of snapshot.pat.checkpoints.filter((c) => c.buildingId === b.id)) {
      zones.push({
        id: `z-pat-${cp.id}`,
        kind: 'patrol_checkpoint',
        name: cp.name,
        floorOrZone: cp.floorZone || '-',
        status: cp.operationalStatus || 'active',
        sourceModule: 'patrol',
        sourceRecordId: String(cp.id),
        targetTab: 'pat-config',
        lastUpdatedAt: cp.updatedAt || cp.createdAt || null,
      });
    }
    for (const ap of snapshot.emg.assemblyPoints.filter((p) => p.buildingId === b.id)) {
      zones.push({
        id: `z-emg-${ap.id}`,
        kind: 'assembly_point',
        name: ap.name,
        floorOrZone: ap.locationDescription || '-',
        status: ap.status || 'active',
        sourceModule: 'emergency',
        sourceRecordId: String(ap.id),
        targetTab: 'emg-plans',
        lastUpdatedAt: ap.updatedAt || ap.createdAt || null,
      });
    }
    for (const st of snapshot.keys.storageLocations.filter((s) => s.buildingId === b.id)) {
      zones.push({
        id: `z-key-${st.id}`,
        kind: 'key_storage',
        name: st.name,
        floorOrZone: st.location || st.floorZone || '-',
        status: st.status || 'active',
        sourceModule: 'keys',
        sourceRecordId: String(st.id),
        targetTab: 'key-registry',
        lastUpdatedAt: st.updatedAt || st.createdAt || null,
      });
    }

    const activeEvents = [
      ...emgEvents.map((e) => ({
        id: String(e.id),
        refCode: e.referenceCode || '',
        title: e.title || 'Emergency',
        severity: 'critical',
        sourceModule: 'emergency' as SccSourceModule,
        targetTab: 'emg-live',
        at: e.updatedAt || e.createdAt || nowIso(),
      })),
      ...critInc.map((i) => ({
        id: String(i.id),
        refCode: i.referenceCode || '',
        title: i.title || 'Incident',
        severity: String(i.severity || 'high'),
        sourceModule: 'incident' as SccSourceModule,
        targetTab: 'inc-open',
        at: i.updatedAt || i.createdAt || nowIso(),
      })),
    ].sort((a, c) => toMs(c.at) - toMs(a.at));

    const lastUpdatedAt = maxIso([
      ...emgEvents.map((x) => x.updatedAt),
      ...openInc.map((x) => x.updatedAt),
      ...snapshot.vam.events.filter((x) => x.buildingId === b.id).slice(-5).map((x) => x.eventTime),
      ...snapshot.pat.executions.filter((x) => x.buildingId === b.id).slice(-5).map((x) => x.updatedAt),
      ...zones.map((z) => z.lastUpdatedAt),
    ]);

    return {
      buildingId: b.id,
      buildingCode: b.code,
      buildingName: b.name,
      organizationId: b.organizationId,
      emergencyStatus: emgEvents.length > 0 ? 'active_emergency' : critInc.length > 0 ? 'elevated' : 'normal',
      activeEmergencies: emgEvents.length,
      activeIncidents: openInc.length,
      criticalIncidents: critInc.length,
      visitorsRecordedPresent: visitorsPresent.length,
      missingExitVisitors: missingExits.length,
      activePatrols: activePat.length,
      missedPatrols: missedPat.length,
      overdueKeys: overdueKeys.length,
      parkingViolations: prkViol.length,
      movementDiscrepancies: movDisc.length,
      outstandingAlerts: alerts.length,
      unresolvedCorrectiveActions: incActions.length + emgActions.length,
      riskScore,
      riskLevel: levelFromScore(riskScore),
      sourceSummaryFa: 'ماژول‌های تردد، حوادث، گشت، کلید، پارکینگ، جابجایی و بحران',
      sourceSummaryEn: 'Visitor, Incident, Patrol, Key, Parking, Movement & Emergency modules',
      lastUpdatedAt,
      freshness: computeFreshness(lastUpdatedAt),
      occupancyCaveatFa: 'آمار مراجعان صرفاً بر اساس ثبت ورود/خروج نرم‌افزاری است و حضور لحظه‌ای واقعی تاییدشده محسوب نمی‌شود.',
      occupancyCaveatEn: 'Visitor count reflects recorded gate entries/exits only — not verified real-time occupancy.',
      zones,
      activeEvents,
    };
  });
}

// ============================================================================
// Dashboard Payload
// ============================================================================

export function getSccDashboardPayload(params: {
  userId: string;
  allowedBuildingIds: string[] | null;
}): SccDashboardPayload {
  const snap = readRawSnapshot();
  syncAlertsFromModules(snap);
  const { scc } = getSlice();
  const ts = nowIso();
  const scope = params.allowedBuildingIds;

  const activeEmergencies = snap.emg.events.filter((e) => inBuildingScope(e.buildingId, scope) && isEmgActiveStatus(e.status));
  const openIncidents = snap.inc.incidents.filter((i) => inBuildingScope(i.buildingId, scope) && isIncOpenStatus(i.status));
  const criticalIncidents = openIncidents.filter((i) => String(i.severity).toLowerCase() === 'critical');
  const visitorsPresent = snap.vam.visitRequests.filter((v) => inBuildingScope(v.buildingId, scope) && isVisitorPresent(v));
  const pendingVisitors = snap.vam.visitRequests.filter((v) => inBuildingScope(v.buildingId, scope) && isVisitPending(v));
  const activePatrols = snap.pat.executions.filter((p) => inBuildingScope(p.buildingId, scope) && ['in_progress', 'started'].includes(p.status));
  const missedPatrols = snap.pat.executions.filter((p) => inBuildingScope(p.buildingId, scope) && (p.status === 'missed' || p.isLateCompletion || p.status === 'incomplete'));
  const overdueKeys = snap.keys.checkouts.filter((k) => inBuildingScope(k.buildingId, scope) && isKeyCheckoutOverdue(k));
  const activeMovements = snap.mov.requests.filter((m) => inBuildingScope(m.sourceBuildingId, scope) && isMovementActive(m));
  const movementDisc = snap.mov.discrepancies.filter((d) => {
    if (d.status === 'resolved' || d.status === 'closed') return false;
    const req = snap.mov.requests.find((r) => r.id === d.movementId);
    return inBuildingScope(req?.sourceBuildingId, scope);
  });
  const parkingViolations = snap.prk.violations.filter(
    (v) => inBuildingScope(v.buildingId, scope) && !['resolved', 'closed', 'dismissed'].includes(v.status)
  );
  const incActions = snap.inc.actions.filter((a) => {
    if (!isActionOpenStatus(a.status)) return false;
    const inc = snap.inc.incidents.find((i) => i.id === a.incidentId);
    return inBuildingScope(inc?.buildingId, scope);
  });
  const emgActions = snap.emg.correctiveActions.filter(
    (a) => inBuildingScope(a.buildingId, scope) && isActionOpenStatus(a.status)
  );
  const scopedAlerts = scc.alerts.filter((a) => inBuildingScope(a.buildingId, scope));
  const openAlerts = scopedAlerts.filter((a) => ACTIVE_ALERT_STATUSES.includes(a.status));
  const criticalAlerts = openAlerts.filter((a) => a.severity === 'critical' || a.priority === 'urgent');

  const kpis: SccKpiItem[] = [
    {
      id: 'kpi_active_emergencies',
      labelFa: 'بحران‌های فعال',
      labelEn: 'Active Emergencies',
      value: activeEmergencies.length,
      severity: activeEmergencies.length > 0 ? 'critical' : 'normal',
      sourceModule: 'emergency',
      sourceLabelFa: 'مدیریت بحران',
      sourceLabelEn: 'Emergency',
      targetTab: 'emg-live',
      lastUpdatedAt: maxIso(snap.emg.events.map((e) => e.updatedAt)) || ts,
      freshness: snap.emg.operational ? computeFreshness(maxIso(snap.emg.events.map((e) => e.updatedAt))) : 'unavailable',
    },
    {
      id: 'kpi_open_incidents',
      labelFa: 'حوادث باز / بحرانی',
      labelEn: 'Open / Critical Incidents',
      value: openIncidents.length,
      subLabelFa: `${criticalIncidents.length} بحرانی`,
      subLabelEn: `${criticalIncidents.length} critical`,
      severity: criticalIncidents.length > 0 ? 'critical' : openIncidents.length > 0 ? 'warning' : 'normal',
      sourceModule: 'incident',
      sourceLabelFa: 'حوادث و گزارش‌ها',
      sourceLabelEn: 'Incidents',
      targetTab: 'inc-open',
      lastUpdatedAt: maxIso(snap.inc.incidents.map((i) => i.updatedAt)) || ts,
      freshness: snap.inc.operational ? computeFreshness(maxIso(snap.inc.incidents.map((i) => i.updatedAt))) : 'unavailable',
    },
    {
      id: 'kpi_visitors_present',
      labelFa: 'مراجعان ثبت‌شده داخل',
      labelEn: 'Visitors Recorded Present',
      value: visitorsPresent.length,
      severity: 'normal',
      sourceModule: 'visitor',
      sourceLabelFa: 'مدیریت مراجعات',
      sourceLabelEn: 'Visitor Mgmt',
      targetTab: 'vam-inside',
      lastUpdatedAt: maxIso(snap.vam.events.map((e) => e.eventTime)) || ts,
      freshness: snap.vam.operational ? computeFreshness(maxIso(snap.vam.events.map((e) => e.eventTime))) : 'unavailable',
      dataCaveatFa: 'بر اساس ثبت ورود/خروج نرم‌افزاری، نه سنسور لحظه‌ای',
      dataCaveatEn: 'Recorded gate check-ins only, not real-time sensor occupancy',
    },
    {
      id: 'kpi_pending_visitors',
      labelFa: 'درخواست‌های ملاقات در انتظار تایید',
      labelEn: 'Pending Visitor Approvals',
      value: pendingVisitors.length,
      severity: pendingVisitors.length > 5 ? 'warning' : 'normal',
      sourceModule: 'visitor',
      sourceLabelFa: 'مدیریت مراجعات',
      sourceLabelEn: 'Visitor Mgmt',
      targetTab: 'vam-requests',
      lastUpdatedAt: maxIso(snap.vam.visitRequests.map((v) => v.updatedAt)) || ts,
      freshness: snap.vam.operational ? computeFreshness(maxIso(snap.vam.visitRequests.map((v) => v.updatedAt))) : 'unavailable',
    },
    {
      id: 'kpi_active_patrols',
      labelFa: 'گشت‌های فعال',
      labelEn: 'Active Patrols',
      value: activePatrols.length,
      severity: 'normal',
      sourceModule: 'patrol',
      sourceLabelFa: 'گشت نگهبانی',
      sourceLabelEn: 'Patrols',
      targetTab: 'pat-operations',
      lastUpdatedAt: maxIso(snap.pat.executions.map((p) => p.updatedAt)) || ts,
      freshness: snap.pat.operational ? computeFreshness(maxIso(snap.pat.executions.map((p) => p.updatedAt))) : 'unavailable',
    },
    {
      id: 'kpi_missed_patrols',
      labelFa: 'گشت‌های انجام‌نشده / دارای تاخیر',
      labelEn: 'Missed / Delayed Patrols',
      value: missedPatrols.length,
      severity: missedPatrols.length > 0 ? 'warning' : 'normal',
      sourceModule: 'patrol',
      sourceLabelFa: 'گشت نگهبانی',
      sourceLabelEn: 'Patrols',
      targetTab: 'pat-operations',
      lastUpdatedAt: maxIso(snap.pat.executions.map((p) => p.updatedAt)) || ts,
      freshness: snap.pat.operational ? computeFreshness(maxIso(snap.pat.executions.map((p) => p.updatedAt))) : 'unavailable',
    },
    {
      id: 'kpi_overdue_keys',
      labelFa: 'کلیدهای معوق (بازنگشته)',
      labelEn: 'Overdue Keys',
      value: overdueKeys.length,
      severity: overdueKeys.some((k) => k.isMasterKey) ? 'critical' : overdueKeys.length > 0 ? 'warning' : 'normal',
      sourceModule: 'keys',
      sourceLabelFa: 'مدیریت کلیدها',
      sourceLabelEn: 'Key Mgmt',
      targetTab: 'key-operations',
      lastUpdatedAt: maxIso(snap.keys.checkouts.map((k) => k.checkedOutAt)) || ts,
      freshness: snap.keys.operational ? computeFreshness(maxIso(snap.keys.checkouts.map((k) => k.checkedOutAt))) : 'unavailable',
    },
    {
      id: 'kpi_active_movements',
      labelFa: 'جابجایی‌های فعال اقلام',
      labelEn: 'Active Material Movements',
      value: activeMovements.length,
      severity: 'normal',
      sourceModule: 'movement',
      sourceLabelFa: 'جابجایی اقلام',
      sourceLabelEn: 'Material Movement',
      targetTab: 'mov-operations',
      lastUpdatedAt: maxIso(snap.mov.requests.map((m) => m.updatedAt)) || ts,
      freshness: snap.mov.operational ? computeFreshness(maxIso(snap.mov.requests.map((m) => m.updatedAt))) : 'unavailable',
    },
    {
      id: 'kpi_movement_discrepancies',
      labelFa: 'مغایرت‌های جابجایی اقلام',
      labelEn: 'Movement Discrepancies',
      value: movementDisc.length,
      severity: movementDisc.length > 0 ? 'warning' : 'normal',
      sourceModule: 'movement',
      sourceLabelFa: 'جابجایی اقلام',
      sourceLabelEn: 'Material Movement',
      targetTab: 'mov-discrepancies',
      lastUpdatedAt: maxIso(snap.mov.discrepancies.map((d) => d.updatedAt)) || ts,
      freshness: snap.mov.operational ? computeFreshness(maxIso(snap.mov.discrepancies.map((d) => d.updatedAt))) : 'unavailable',
    },
    {
      id: 'kpi_parking_violations',
      labelFa: 'تخلفات باز پارکینگ',
      labelEn: 'Parking Violations',
      value: parkingViolations.length,
      severity: parkingViolations.length > 0 ? 'warning' : 'normal',
      sourceModule: 'parking',
      sourceLabelFa: 'مدیریت پارکینگ',
      sourceLabelEn: 'Parking',
      targetTab: 'prk-violations',
      lastUpdatedAt: maxIso(snap.prk.violations.map((v) => v.occurredAt)) || ts,
      freshness: snap.prk.operational ? computeFreshness(maxIso(snap.prk.violations.map((v) => v.occurredAt))) : 'unavailable',
    },
    {
      id: 'kpi_corrective_actions',
      labelFa: 'اقدامات اصلاحی حل‌نشده',
      labelEn: 'Unresolved Corrective Actions',
      value: incActions.length + emgActions.length,
      severity: incActions.length + emgActions.length > 0 ? 'warning' : 'normal',
      sourceModule: 'incident',
      sourceLabelFa: 'حوادث و بحران',
      sourceLabelEn: 'Incidents & Emergency',
      targetTab: 'inc-actions',
      lastUpdatedAt: maxIso([...incActions.map((a) => a.updatedAt), ...emgActions.map((a) => a.updatedAt)]) || ts,
      freshness: snap.inc.operational || snap.emg.operational ? 'fresh' : 'unavailable',
    },
    {
      id: 'kpi_critical_alerts',
      labelFa: 'هشدارهای بحرانی نیازمند توجه',
      labelEn: 'Critical Alerts Requiring Attention',
      value: criticalAlerts.length,
      severity: criticalAlerts.length > 0 ? 'critical' : 'normal',
      sourceModule: 'command_center',
      sourceLabelFa: 'مرکز فرماندهی',
      sourceLabelEn: 'Command Center',
      targetTab: 'scc-alerts-critical',
      lastUpdatedAt: maxIso(openAlerts.map((a) => a.updatedAt)) || ts,
      freshness: 'fresh',
    },
  ];

  const sourceStatuses: SccModuleSourceStatus[] = [
    { module: 'visitor', labelFa: 'مدیریت مراجعات و تردد', labelEn: 'Visitor & Access', operational: snap.vam.operational, lastEventAt: maxIso(snap.vam.events.map((e) => e.eventTime)), freshness: snap.vam.operational ? computeFreshness(maxIso(snap.vam.events.map((e) => e.eventTime))) : 'unavailable', recordCount: snap.vam.visitRequests.length },
    { module: 'incident', labelFa: 'حوادث و گزارش‌های امنیتی', labelEn: 'Incident & Logbook', operational: snap.inc.operational, lastEventAt: maxIso(snap.inc.incidents.map((i) => i.updatedAt)), freshness: snap.inc.operational ? computeFreshness(maxIso(snap.inc.incidents.map((i) => i.updatedAt))) : 'unavailable', recordCount: snap.inc.incidents.length },
    { module: 'parking', labelFa: 'مدیریت پارکینگ', labelEn: 'Parking Management', operational: snap.prk.operational, lastEventAt: maxIso(snap.prk.violations.map((v) => v.occurredAt)), freshness: snap.prk.operational ? computeFreshness(maxIso(snap.prk.violations.map((v) => v.occurredAt))) : 'unavailable', recordCount: snap.prk.areas.length },
    { module: 'movement', labelFa: 'جابجایی اقلام', labelEn: 'Material Movement', operational: snap.mov.operational, lastEventAt: maxIso(snap.mov.requests.map((m) => m.updatedAt)), freshness: snap.mov.operational ? computeFreshness(maxIso(snap.mov.requests.map((m) => m.updatedAt))) : 'unavailable', recordCount: snap.mov.requests.length },
    { module: 'patrol', labelFa: 'گشت نگهبانی', labelEn: 'Patrol Management', operational: snap.pat.operational, lastEventAt: maxIso(snap.pat.executions.map((p) => p.updatedAt)), freshness: snap.pat.operational ? computeFreshness(maxIso(snap.pat.executions.map((p) => p.updatedAt))) : 'unavailable', recordCount: snap.pat.executions.length },
    { module: 'keys', labelFa: 'مدیریت کلیدها', labelEn: 'Key Management', operational: snap.keys.operational, lastEventAt: maxIso(snap.keys.checkouts.map((k) => k.checkedOutAt)), freshness: snap.keys.operational ? computeFreshness(maxIso(snap.keys.checkouts.map((k) => k.checkedOutAt))) : 'unavailable', recordCount: snap.keys.items.length },
    { module: 'emergency', labelFa: 'مدیریت بحران', labelEn: 'Emergency Management', operational: snap.emg.operational, lastEventAt: maxIso(snap.emg.events.map((e) => e.updatedAt)), freshness: snap.emg.operational ? computeFreshness(maxIso(snap.emg.events.map((e) => e.updatedAt))) : 'unavailable', recordCount: snap.emg.events.length },
  ];

  const allowedBuildingsCount = !scope || scope.length === 0
    ? snap.buildings.length
    : snap.buildings.filter((b) => scope.includes(b.id)).length;

  return {
    generatedAt: ts,
    allowedBuildingCount: allowedBuildingsCount,
    totalBuildingCount: snap.buildings.length,
    isAllBuildingsScope: !scope || scope.length === 0,
    kpis,
    sourceStatuses,
    alertBreakdown: {
      totalOpen: openAlerts.length,
      critical: openAlerts.filter((a) => a.severity === 'critical').length,
      high: openAlerts.filter((a) => a.severity === 'high').length,
      medium: openAlerts.filter((a) => a.severity === 'medium').length,
      low: openAlerts.filter((a) => a.severity === 'low').length,
      informational: openAlerts.filter((a) => a.severity === 'informational').length,
      unacknowledged: openAlerts.filter((a) => a.status === 'new').length,
      escalated: openAlerts.filter((a) => a.escalationLevel > 0).length,
      assignedToMe: openAlerts.filter((a) => a.assignedUserId === params.userId).length,
    },
    recentAlerts: listSccAlerts({ allowedBuildingIds: scope, currentUserId: params.userId, skipSync: true }).slice(0, 8),
    recentTimeline: getOperationalTimeline({ allowedBuildingIds: scope, limit: 12, snap }),
    topRisks: computeRiskIndicators(scope, 30, snap).slice(0, 6),
    widgetConfig: getDashboardConfigForUser(params.userId),
    dataCompletenessNoticeFa: 'تمام شاخص‌ها از داده‌های ثبت‌شده واقعی ماژول‌های فعال NEXORA استخراج شده‌اند. آمار حضور مراجعان و وضعیت برخی نقاط ممکن است به‌دلیل ثبت‌نشدن خروج یا نبود سنسور لحظه‌ای کامل نباشد.',
    dataCompletenessNoticeEn: 'All metrics derive from recorded data in active NEXORA modules. Visitor presence and certain zone statuses depend on manual logging and are not verified real-time sensor telemetry.',
  };
}

// ============================================================================
// Active Operations Command View (Links directly to source modules)
// ============================================================================

export function getActiveOperationsList(allowedBuildingIds: string[] | null): SccOperationsItem[] {
  const snap = readRawSnapshot();
  const items: SccOperationsItem[] = [];

  for (const e of snap.emg.events) {
    if (!inBuildingScope(e.buildingId, allowedBuildingIds) || !isEmgActiveStatus(e.status)) continue;
    items.push({
      id: String(e.id), refCode: e.referenceCode || '', title: e.title || 'Emergency',
      category: 'Active Emergency', sourceModule: 'emergency', severity: 'critical',
      status: e.status, buildingId: e.buildingId, buildingName: resolveBuildingName(snap, e.buildingId, e.buildingName),
      assignedTo: e.commanderName || null, targetTab: 'emg-live', updatedAt: e.updatedAt || e.createdAt || nowIso(),
    });
  }
  for (const i of snap.inc.incidents) {
    if (!inBuildingScope(i.buildingId, allowedBuildingIds) || !isIncOpenStatus(i.status)) continue;
    items.push({
      id: String(i.id), refCode: i.referenceCode || '', title: i.title || 'Incident',
      category: 'Open Incident', sourceModule: 'incident', severity: normalizeSeverity(i.severity),
      status: i.status, buildingId: i.buildingId, buildingName: resolveBuildingName(snap, i.buildingId, i.buildingName),
      assignedTo: i.assignedToName || null, targetTab: 'inc-open', updatedAt: i.updatedAt || i.createdAt || nowIso(),
    });
  }
  for (const p of snap.pat.executions) {
    if (!inBuildingScope(p.buildingId, allowedBuildingIds)) continue;
    if (!['in_progress', 'started', 'missed'].includes(p.status)) continue;
    items.push({
      id: String(p.id), refCode: p.referenceCode || '', title: p.routeName || 'Patrol',
      category: p.status === 'missed' ? 'Missed Patrol' : 'Active Patrol', sourceModule: 'patrol',
      severity: p.status === 'missed' ? 'high' : 'informational', status: p.status,
      buildingId: p.buildingId, buildingName: resolveBuildingName(snap, p.buildingId, p.buildingName),
      assignedTo: p.guardName || null, targetTab: 'pat-operations', updatedAt: p.updatedAt || p.actualStartTime || nowIso(),
    });
  }
  for (const k of snap.keys.checkouts) {
    if (!inBuildingScope(k.buildingId, allowedBuildingIds) || !isKeyCheckoutOverdue(k)) continue;
    items.push({
      id: String(k.id), refCode: k.referenceCode || k.keyRefCode || '', title: k.keyName || 'Overdue Key',
      category: 'Overdue Key', sourceModule: 'keys', severity: k.isMasterKey ? 'critical' : 'high',
      status: 'overdue', buildingId: k.buildingId, buildingName: resolveBuildingName(snap, k.buildingId, k.buildingName),
      assignedTo: k.receivingPersonName || null, targetTab: 'key-operations', updatedAt: k.checkedOutAt || nowIso(),
    });
  }
  for (const m of snap.mov.requests) {
    if (!inBuildingScope(m.sourceBuildingId, allowedBuildingIds) || !isMovementActive(m)) continue;
    items.push({
      id: String(m.id), refCode: m.referenceNo || '', title: m.purpose || m.movementType || 'Movement',
      category: 'Active Movement', sourceModule: 'movement', severity: 'low',
      status: m.status, buildingId: m.sourceBuildingId, buildingName: resolveBuildingName(snap, m.sourceBuildingId, m.sourceBuildingName),
      assignedTo: m.currentCustodianName || m.requesterName || null, targetTab: 'mov-operations', updatedAt: m.updatedAt || m.createdAt || nowIso(),
    });
  }
  for (const v of snap.prk.violations) {
    if (!inBuildingScope(v.buildingId, allowedBuildingIds) || ['resolved', 'closed', 'dismissed'].includes(v.status)) continue;
    items.push({
      id: String(v.id), refCode: v.referenceNo || '', title: `${v.licensePlate || ''} — ${v.violationType || ''}`,
      category: 'Parking Violation', sourceModule: 'parking', severity: normalizeSeverity(v.severity),
      status: v.status, buildingId: v.buildingId, buildingName: resolveBuildingName(snap, v.buildingId, v.buildingName),
      assignedTo: v.reporterName || null, targetTab: 'prk-violations', updatedAt: v.occurredAt || v.createdAt || nowIso(),
    });
  }
  return items.sort((a, b) => {
    const d = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
    return d !== 0 ? d : toMs(b.updatedAt) - toMs(a.updatedAt);
  });
}

// ============================================================================
// Security Analytics & Management Reports
// ============================================================================

export function getSccAnalyticsBundle(params: {
  allowedBuildingIds: string[] | null;
  periodDays?: number;
  buildingId?: string | null;
}): SccAnalyticsBundle {
  const snap = readRawSnapshot();
  const { scc } = getSlice();
  const periodDays = Math.min(365, Math.max(1, Number(params.periodDays || 30)));
  const endMs = Date.now();
  const startMs = endMs - periodDays * 86400000;
  const scope = params.allowedBuildingIds;
  const bFilter = params.buildingId && params.buildingId !== 'all' ? params.buildingId : null;

  const filterScoped = <T,>(items: T[], getB: (x: T) => string | null | undefined, getT?: (x: T) => string | null | undefined) =>
    items.filter((x) => {
      const bId = getB(x);
      if (!inBuildingScope(bId, scope)) return false;
      if (bFilter && bId !== bFilter) return false;
      if (getT) {
        const ms = toMs(getT(x));
        if (ms > 0 && ms < startMs) return false;
      }
      return true;
    });

  const countBy = (keys: string[]) => {
    const m = new Map<string, number>();
    for (const k of keys) m.set(k, (m.get(k) || 0) + 1);
    return Array.from(m.entries()).map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count);
  };

  // Incidents
  const incList = filterScoped(snap.inc.incidents, (x) => x.buildingId, (x) => x.createdAt || x.incidentDate);
  let resSum = 0;
  let resCount = 0;
  for (const i of incList) {
    const start = toMs(i.createdAt || i.incidentDate);
    const end = toMs(i.resolvedAt || i.closedAt);
    if (start > 0 && end > start) {
      resSum += (end - start) / 3600000;
      resCount++;
    }
  }
  const incByDayMap = new Map<string, number>();
  for (const i of incList) {
    const d = String(i.incidentDate || i.createdAt || '').slice(0, 10);
    if (d) incByDayMap.set(d, (incByDayMap.get(d) || 0) + 1);
  }
  const incByBuildingMap = new Map<string, number>();
  for (const i of incList) incByBuildingMap.set(i.buildingId || 'unknown', (incByBuildingMap.get(i.buildingId || 'unknown') || 0) + 1);

  // Patrols
  const patList = filterScoped(snap.pat.executions, (x) => x.buildingId, (x) => x.actualStartTime || x.createdAt);
  let reqCp = 0;
  let verCp = 0;
  for (const p of patList) {
    reqCp += Number(p.requiredCheckpoints || 0);
    verCp += Number(p.verifiedCheckpoints || 0);
  }
  const patBMap = new Map<string, { total: number; missed: number; completed: number }>();
  for (const p of patList) {
    const key = p.buildingId || 'unknown';
    const cur = patBMap.get(key) || { total: 0, missed: 0, completed: 0 };
    cur.total++;
    if (p.status === 'missed') cur.missed++;
    if (p.status === 'completed') cur.completed++;
    patBMap.set(key, cur);
  }
  const patObs = filterScoped(snap.pat.observations, (x) => x.buildingId, (x) => x.observedAt || x.createdAt);

  // Access
  const reqs = filterScoped(snap.vam.visitRequests, (x) => x.buildingId, (x) => x.createdAt || x.visitDate);
  const vamEvents = filterScoped(snap.vam.events, (x) => x.buildingId, (x) => x.eventTime || x.createdAt);
  const recordedPresent = filterScoped(snap.vam.visitRequests, (x) => x.buildingId).filter(isVisitorPresent);
  const missingExitRecords = recordedPresent.filter((v) => {
    const end = toMs(v.plannedEndAt || v.validUntil || v.visitDate);
    return end > 0 && Date.now() - end > 12 * 3600000;
  }).length;
  const vamBMap = new Map<string, { visits: number; denied: number }>();
  for (const r of reqs) {
    const k = r.buildingId || 'unknown';
    const c = vamBMap.get(k) || { visits: 0, denied: 0 };
    c.visits++;
    vamBMap.set(k, c);
  }
  for (const e of vamEvents) {
    if (e.result !== 'denied') continue;
    const k = e.buildingId || 'unknown';
    const c = vamBMap.get(k) || { visits: 0, denied: 0 };
    c.denied++;
    vamBMap.set(k, c);
  }

  // Emergency
  const emgList = filterScoped(snap.emg.events, (x) => x.buildingId, (x) => x.createdAt);
  const emgDrills = filterScoped(snap.emg.drills, (x) => x.buildingId, (x) => x.scheduledDate || x.createdAt);
  const emgActions = filterScoped(snap.emg.correctiveActions, (x) => x.buildingId).filter((a) => isActionOpenStatus(a.status));
  const emgAlertsUnack = filterScoped(snap.emg.alerts, (x) => x.buildingId).filter((a) => {
    const acks = arr(a.acks);
    return acks.length === 0;
  }).length;

  // Keys, Movement, Parking
  const overdueKeys = filterScoped(snap.keys.checkouts, (x) => x.buildingId).filter(isKeyCheckoutOverdue);
  const lostDamaged = filterScoped(snap.keys.items, (x) => x.buildingId).filter((k) => ['lost', 'damaged'].includes(String(k.status).toLowerCase()));
  const openKeyEvents = filterScoped(snap.keys.events, (x) => x.buildingId).filter((e) => !['resolved', 'closed'].includes(e.investigationStatus));
  const movReqs = filterScoped(snap.mov.requests, (x) => x.sourceBuildingId, (x) => x.createdAt);
  const movDisc = snap.mov.discrepancies.filter((d) => {
    if (d.status === 'resolved' || d.status === 'closed') return false;
    const req = snap.mov.requests.find((r) => r.id === d.movementId);
    return inBuildingScope(req?.sourceBuildingId, scope) && (!bFilter || req?.sourceBuildingId === bFilter);
  });
  const overdueReturns = snap.mov.returns.filter((r) => r.verificationStatus === 'missing' || r.verificationStatus === 'exception');
  const prkViols = filterScoped(snap.prk.violations, (x) => x.buildingId).filter((v) => !['resolved', 'closed', 'dismissed'].includes(v.status));

  // Building comparison matrix
  const visibleBuildings = snap.buildings.filter((b) => inBuildingScope(b.id, scope) && (!bFilter || b.id === bFilter));
  const buildingComparison = visibleBuildings.map((b) => ({
    buildingId: b.id,
    buildingName: b.name,
    incidents: incList.filter((i) => i.buildingId === b.id).length,
    missedPatrols: patList.filter((p) => p.buildingId === b.id && p.status === 'missed').length,
    deniedAccess: vamEvents.filter((e) => e.buildingId === b.id && e.result === 'denied').length,
    overdueKeys: overdueKeys.filter((k) => k.buildingId === b.id).length,
    movementDiscrepancies: movDisc.filter((d) => snap.mov.requests.find((r) => r.id === d.movementId)?.sourceBuildingId === b.id).length,
    parkingViolations: prkViols.filter((v) => v.buildingId === b.id).length,
    openAlerts: scc.alerts.filter((a) => a.buildingId === b.id && ACTIVE_ALERT_STATUSES.includes(a.status)).length,
  }));

  return {
    generatedAt: nowIso(),
    periodDays,
    startDate: new Date(startMs).toISOString().slice(0, 10),
    endDate: new Date(endMs).toISOString().slice(0, 10),
    buildingId: bFilter,
    incidents: {
      total: incList.length,
      open: incList.filter((i) => isIncOpenStatus(i.status)).length,
      closed: incList.filter((i) => !isIncOpenStatus(i.status)).length,
      bySeverity: countBy(incList.map((i) => String(i.severity || 'unknown'))),
      byCategory: countBy(incList.map((i) => String(i.categoryName || i.categoryId || 'other'))),
      byBuilding: Array.from(incByBuildingMap.entries()).map(([buildingId, count]) => ({
        buildingId,
        buildingName: resolveBuildingName(snap, buildingId === 'unknown' ? null : buildingId) || buildingId,
        count,
      })),
      byDay: Array.from(incByDayMap.entries()).map(([date, count]) => ({ date, count })).sort((a, b) => a.date.localeCompare(b.date)),
      avgResolutionHours: resCount > 0 ? Math.round((resSum / resCount) * 10) / 10 : null,
      resolutionSampleSize: resCount,
      dataNoticeFa: resCount === 0 ? 'برای محاسبه میانگین زمان رسیدگی، هنوز حادثه بسته‌شده با زمان ثبت‌شده کافی وجود ندارد.' : `محاسبه‌شده بر اساس ${resCount} حادثه دارای زمان ثبت و بستن.`,
      dataNoticeEn: resCount === 0 ? 'Insufficient resolved incident timestamps to compute average resolution time.' : `Computed from ${resCount} resolved incidents with valid timestamps.`,
    },
    patrols: {
      totalExecutions: patList.length,
      completed: patList.filter((p) => p.status === 'completed').length,
      missed: patList.filter((p) => p.status === 'missed').length,
      incomplete: patList.filter((p) => p.status === 'incomplete').length,
      delayed: patList.filter((p) => p.isLateCompletion || p.isLateStart).length,
      checkpointComplianceRate: reqCp > 0 ? Math.round((verCp / reqCp) * 1000) / 10 : null,
      observationsCount: patObs.length,
      byBuilding: Array.from(patBMap.entries()).map(([buildingId, v]) => ({
        buildingId,
        buildingName: resolveBuildingName(snap, buildingId === 'unknown' ? null : buildingId) || buildingId,
        ...v,
      })),
    },
    access: {
      totalVisitRequests: reqs.length,
      approved: reqs.filter((r) => String(r.status).toLowerCase() === 'approved' || isVisitorPresent(r) || r.status === 'checked_out').length,
      rejected: reqs.filter((r) => String(r.status).toLowerCase() === 'rejected').length,
      pending: reqs.filter(isVisitPending).length,
      entryEvents: vamEvents.filter((e) => String(e.eventType).includes('entry') || String(e.eventType).includes('check_in')).length,
      exitEvents: vamEvents.filter((e) => String(e.eventType).includes('exit') || String(e.eventType).includes('check_out')).length,
      deniedEvents: vamEvents.filter((e) => e.result === 'denied').length,
      recordedPresent: recordedPresent.length,
      missingExitRecords,
      restrictionViolations: vamEvents.filter((e) => Boolean(e.restrictionId)).length,
      byBuilding: Array.from(vamBMap.entries()).map(([buildingId, v]) => ({
        buildingId,
        buildingName: resolveBuildingName(snap, buildingId === 'unknown' ? null : buildingId) || buildingId,
        ...v,
      })),
      presenceCaveatFa: 'رکوردهای بدون ثبت خروج به‌معنای اثبات قطعی حضور فیزیکی فرد داخل سازمان نیست.',
      presenceCaveatEn: 'Missing exit records are not treated as definitive proof that an individual remains inside.',
    },
    emergency: {
      totalEvents: emgList.length,
      activeEvents: emgList.filter((e) => isEmgActiveStatus(e.status)).length,
      drillsCount: emgDrills.length,
      openCorrectiveActions: emgActions.length,
      overdueCorrectiveActions: emgActions.filter((a) => toMs(a.dueDate) > 0 && toMs(a.dueDate) < Date.now()).length,
      alertsAwaitingAck: emgAlertsUnack,
    },
    keysAndMovement: {
      overdueKeys: overdueKeys.length,
      lostOrDamagedKeys: lostDamaged.length,
      openKeyEvents: openKeyEvents.length,
      totalMovements: movReqs.length,
      activeMovements: movReqs.filter(isMovementActive).length,
      openDiscrepancies: movDisc.length,
      overdueReturns: overdueReturns.length,
      parkingViolationsOpen: prkViols.length,
    },
    buildingComparison,
  };
}

// ============================================================================
// AI Logs, Reports & Advisory Recommendations Persistence
// ============================================================================

export function saveAiInteractionLog(log: Omit<SccAiInteractionLog, 'id' | 'createdAt'>): SccAiInteractionLog {
  const { store, scc } = getSlice();
  const item: SccAiInteractionLog = {
    ...log,
    id: makeId('ai-log'),
    createdAt: nowIso(),
  };
  scc.aiLogs.unshift(item);
  if (scc.aiLogs.length > 250) scc.aiLogs = scc.aiLogs.slice(0, 250);
  persist(store);
  return item;
}

export function listAiInteractionLogs(allowedBuildingIds: string[] | null): SccAiInteractionLog[] {
  const { scc } = getSlice();
  if (!allowedBuildingIds || allowedBuildingIds.length === 0) return scc.aiLogs;
  return scc.aiLogs.filter(
    (l) => l.buildingScopeIds && l.buildingScopeIds.every((id) => allowedBuildingIds.includes(id))
  );
}

export function saveAiReportRecord(rec: Omit<SccAiReportRecord, 'id'>): SccAiReportRecord {
  const { store, scc } = getSlice();
  const item: SccAiReportRecord = { ...rec, id: makeId('ai-rep') };
  scc.aiReports.unshift(item);
  if (scc.aiReports.length > 100) scc.aiReports = scc.aiReports.slice(0, 100);
  persist(store);
  return item;
}

export function listAiReports(allowedBuildingIds: string[] | null): SccAiReportRecord[] {
  return getSlice().scc.aiReports.filter((r) =>
    !r.buildingId ? true : inBuildingScope(r.buildingId, allowedBuildingIds)
  );
}

export function saveAiRecommendations(
  items: Array<Omit<SccAiRecommendation, 'id' | 'reviewStatus' | 'isAutonomousAllowed'>>
): SccAiRecommendation[] {
  const { store, scc } = getSlice();
  const created = items.map((x) => ({
    ...x,
    id: makeId('ai-rec'),
    isAutonomousAllowed: false as const,
    reviewStatus: 'pending_review' as const,
  }));
  scc.aiRecommendations = [...created, ...scc.aiRecommendations].slice(0, 200);
  persist(store);
  return created;
}

export function listAiRecommendations(allowedBuildingIds: string[] | null): SccAiRecommendation[] {
  return getSlice().scc.aiRecommendations.filter((r) =>
    !r.buildingId ? true : inBuildingScope(r.buildingId, allowedBuildingIds)
  );
}

export function reviewAiRecommendation(params: {
  id: string;
  reviewStatus: 'approved_for_followup' | 'dismissed' | 'pending_review';
  reviewNote?: string;
  reviewerName: string;
  allowedBuildingIds: string[] | null;
}): SccAiRecommendation {
  const { store, scc } = getSlice();
  const rec = scc.aiRecommendations.find((r) => r.id === params.id);
  if (!rec) throw new Error('Recommendation not found');
  if (rec.buildingId && !inBuildingScope(rec.buildingId, params.allowedBuildingIds)) {
    throw new Error('Building scope access denied');
  }
  rec.reviewStatus = params.reviewStatus;
  rec.reviewedBy = params.reviewerName;
  rec.reviewedAt = nowIso();
  rec.reviewNote = params.reviewNote || null;
  persist(store);
  return rec;
}

// ============================================================================
// Metadata & Safe Minimized Read-Only Context Builder for AI
// ============================================================================

export async function getSccMetadata(allowedBuildingIds: string[] | null) {
  const snap = readRawSnapshot();
  const users = (await getAllUsers().catch(() => []))
    .filter((u: any) => u && u.status !== 'disabled')
    .map((u: any) => ({
      id: String(u.id),
      username: String(u.username),
      fullName: String(u.fullName || u.username),
      role: String(u.role || 'user'),
    }));

  return {
    buildings: snap.buildings.filter((b) => inBuildingScope(b.id, allowedBuildingIds)),
    assignableUsers: users,
  };
}

export function buildMinimizedAiContext(params: {
  allowedBuildingIds: string[] | null;
  buildingId?: string | null;
  periodDays?: number;
}) {
  const periodDays = Math.min(90, Math.max(1, Number(params.periodDays || 14)));
  const bId = params.buildingId && params.buildingId !== 'all' ? params.buildingId : null;
  const effectiveScope = bId
    ? params.allowedBuildingIds && !params.allowedBuildingIds.includes(bId)
      ? []
      : [bId]
    : params.allowedBuildingIds;

  const analytics = getSccAnalyticsBundle({
    allowedBuildingIds: effectiveScope,
    periodDays,
    buildingId: bId,
  });
  const risks = computeRiskIndicators(effectiveScope, periodDays).slice(0, 12);
  const alerts = listSccAlerts({ allowedBuildingIds: effectiveScope, skipSync: true }).slice(0, 20);
  const timeline = getOperationalTimeline({ allowedBuildingIds: effectiveScope, days: periodDays, limit: 25 });

  // Strip PII / national IDs / raw secrets before sending to external model
  const cleanText = (v: any) =>
    String(v || '')
      .replace(/[\r\n]+/g, ' ')
      .replace(/[<>]/g, '')
      .slice(0, 180);

  return {
    periodDays,
    generatedAt: nowIso(),
    buildingFilter: bId || 'all_permitted',
    analytics: {
      incidents: analytics.incidents,
      patrols: analytics.patrols,
      access: {
        ...analytics.access,
        // Never send visitor names or IDs
      },
      emergency: analytics.emergency,
      keysAndMovement: analytics.keysAndMovement,
      buildingComparison: analytics.buildingComparison,
    },
    riskIndicators: risks.map((r) => ({
      ruleCode: r.ruleCode,
      title: cleanText(r.titleEn),
      building: cleanText(r.buildingName || 'multiple/global'),
      score: r.score,
      level: r.level,
      kind: r.dataKind,
      confidence: r.confidence,
      evidenceCount: r.evidenceCount,
    })),
    openAlerts: alerts.map((a) => ({
      ref: a.referenceCode,
      module: a.sourceModule,
      severity: a.severity,
      priority: a.priority,
      status: a.status,
      building: cleanText(a.buildingName || 'N/A'),
      title: cleanText(a.titleEn),
      escalationLevel: a.escalationLevel,
    })),
    recentEvents: timeline.map((t) => ({
      at: t.timestamp,
      module: t.sourceModule,
      severity: t.severity,
      status: t.status,
      ref: t.sourceRefCode || '',
      building: cleanText(t.buildingName || 'N/A'),
      summary: cleanText(t.titleEn),
    })),
  };
}
