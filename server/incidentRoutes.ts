import { Router, Request, Response } from 'express';
import { verifyToken } from './auth';
import { findUserById, findUserByUsername, getEffectivePolicyForUser } from './db';
import { emitSystemNotification } from './commsService';
import { getResolvedIncPermissions, hasIncPermission } from '../src/utils/incPermissions';
import { isSuperAdminUser } from '../src/utils/vamPermissions';
import { IncPermissionKey } from '../src/types/incident';
import {
  acknowledgeShiftHandover,
  addEvidenceItem,
  addInvestigationEntry,
  addLogbookFollowup,
  archiveEvidenceItem,
  archiveLogbookEntry,
  assignIncident,
  convertLogbookToIncident,
  createCorrectiveAction,
  createIncident,
  createLogbookEntry,
  createShiftHandover,
  editLogbookEntry,
  getIncidentAnalyticsReport,
  getIncidentDashboardSummary,
  getIncidentDetails,
  getIncMetadataData,
  getLogbookEntryHistory,
  listActions,
  listIncidents,
  listLogbookEntries,
  listShiftHandovers,
  recordIncAudit,
  transitionIncidentStatus,
  updateCorrectiveAction,
  updateIncidentDetails,
  upsertIncidentCategory,
  upsertLogbookCategory,
} from './incidentDb';

export const incidentRouter = Router();

interface AuthCtx {
  userId: string;
  username: string;
  fullName: string;
  role: string;
  policy: any;
  isSuper: boolean;
  ipAddress: string;
}

async function resolveAuth(req: Request, res: Response): Promise<AuthCtx | null> {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ success: false, error: 'Authentication required' });
    return null;
  }
  const decoded = verifyToken(token);
  if (!decoded) {
    res.status(401).json({ success: false, error: 'Invalid or expired token' });
    return null;
  }
  const user =
    (decoded.userId ? await findUserById(decoded.userId) : null) ||
    (decoded.username ? await findUserByUsername(decoded.username) : null);
  if (!user) {
    res.status(401).json({ success: false, error: 'User not found' });
    return null;
  }
  const policy = await getEffectivePolicyForUser(user).catch(() => null);
  const isSuper = isSuperAdminUser(user, policy);
  return {
    userId: user.id,
    username: user.username,
    fullName: user.fullName || user.username,
    role: user.role || 'user',
    policy,
    isSuper,
    ipAddress: String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim(),
  };
}

function checkPerm(ctx: AuthCtx, perm: IncPermissionKey, res: Response): boolean {
  if (ctx.isSuper || hasIncPermission(perm, ctx.policy, ctx)) return true;
  res.status(403).json({ success: false, error: `Permission denied: ${perm}` });
  return false;
}

function getAllowedBuildingIds(ctx: AuthCtx): string[] | null {
  if (ctx.isSuper) return null;
  const scoped = ctx.policy?.vamBuildingIds;
  return Array.isArray(scoped) && scoped.length > 0 ? scoped : null;
}

// Metadata & Configurable Categories
incidentRouter.get('/inc/metadata', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  try {
    const meta = await getIncMetadataData();
    const allowed = getAllowedBuildingIds(ctx);
    res.json({
      success: true,
      ...meta,
      buildings: allowed ? meta.buildings.filter((b) => allowed.includes(b.id)) : meta.buildings,
      permissions: getResolvedIncPermissions(ctx.policy, ctx),
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed loading incident metadata' });
  }
});

incidentRouter.post('/inc/categories', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!ctx.isSuper && !hasIncPermission('incident.edit', ctx.policy, ctx)) {
    res.status(403).json({ success: false, error: 'Permission denied' });
    return;
  }
  try {
    const category = upsertIncidentCategory(req.body || {});
    await recordIncAudit({
      action: 'INC_CATEGORY_SAVED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: category.name,
      targetId: category.id,
      status: 'success',
      details: `Incident category saved (${category.code})`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, category });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed saving category' });
  }
});

incidentRouter.post('/inc/logbook-categories', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!ctx.isSuper && !hasIncPermission('logbook.edit', ctx.policy, ctx)) {
    res.status(403).json({ success: false, error: 'Permission denied' });
    return;
  }
  try {
    const category = upsertLogbookCategory(req.body || {});
    res.json({ success: true, category });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed saving logbook category' });
  }
});

// Dashboard & Reports
incidentRouter.get('/inc/dashboard', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'incident.view', res)) return;
  try {
    const canViewConfidential = ctx.isSuper || hasIncPermission('incident.view_confidential', ctx.policy, ctx);
    const summary = await getIncidentDashboardSummary({
      buildingIds: getAllowedBuildingIds(ctx),
      buildingId: req.query.buildingId as string,
      departmentId: req.query.departmentId as string,
      categoryId: req.query.categoryId as string,
      severity: req.query.severity as string,
      status: req.query.status as string,
      dateFrom: req.query.dateFrom as string,
      dateTo: req.query.dateTo as string,
      canViewConfidential,
    });
    res.json({ success: true, summary });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed loading dashboard' });
  }
});

incidentRouter.get('/inc/reports/analytics', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'incident.view', res)) return;
  try {
    const canViewConfidential = ctx.isSuper || hasIncPermission('incident.view_confidential', ctx.policy, ctx);
    const report = await getIncidentAnalyticsReport(canViewConfidential, getAllowedBuildingIds(ctx));
    res.json({ success: true, report });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed generating report' });
  }
});

// Incidents CRUD & Lifecycle
incidentRouter.get('/inc/incidents', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'incident.view', res)) return;
  try {
    const canViewConfidential = ctx.isSuper || hasIncPermission('incident.view_confidential', ctx.policy, ctx);
    const incidents = await listIncidents({
      scope: (req.query.scope as any) || 'all',
      userId: ctx.userId,
      buildingIds: getAllowedBuildingIds(ctx),
      search: req.query.search as string,
      buildingId: req.query.buildingId as string,
      departmentId: req.query.departmentId as string,
      categoryId: req.query.categoryId as string,
      severity: req.query.severity as string,
      status: req.query.status as string,
      source: req.query.source as string,
      assignedTo: req.query.assignedTo as string,
      dateFrom: req.query.dateFrom as string,
      dateTo: req.query.dateTo as string,
      canViewConfidential,
    });
    res.json({ success: true, incidents });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed listing incidents' });
  }
});

incidentRouter.get('/inc/incidents/:id', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'incident.view', res)) return;
  try {
    const canViewConfidential = ctx.isSuper || hasIncPermission('incident.view_confidential', ctx.policy, ctx);
    const canViewInv = ctx.isSuper || hasIncPermission('incident.investigation.view', ctx.policy, ctx);
    const canViewEv = ctx.isSuper || hasIncPermission('incident.evidence.view', ctx.policy, ctx);
    const data = await getIncidentDetails(req.params.id, canViewConfidential, canViewInv, canViewEv);
    const allowed = getAllowedBuildingIds(ctx);
    if (allowed && !allowed.includes(data.incident.buildingId)) {
      res.status(403).json({ success: false, error: 'Building scope denied' });
      return;
    }
    res.json({ success: true, ...data });
  } catch (err: any) {
    if (err?.message === 'FORBIDDEN_CONFIDENTIAL') {
      res.status(403).json({ success: false, error: 'Confidential incident access denied' });
      return;
    }
    res.status(404).json({ success: false, error: err?.message || 'Incident not found' });
  }
});

incidentRouter.post('/inc/incidents', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'incident.create', res)) return;
  try {
    const incident = await createIncident(req.body || {}, { id: ctx.userId, fullName: ctx.fullName });
    await recordIncAudit({
      action: 'INC_CREATED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: incident.referenceCode,
      targetId: incident.id,
      buildingName: incident.buildingName,
      status: 'success',
      severity: incident.severity === 'critical' ? 'critical' : incident.severity === 'high' ? 'warning' : 'info',
      // Never log confidential incident body into general audit logs
      details: `Incident registered (${incident.severity}/${incident.priority}, source=${incident.source})`,
      ipAddress: ctx.ipAddress,
    });
    if (incident.severity === 'critical' || incident.severity === 'high' || incident.assignedToUserId) {
      await emitSystemNotification({
        category: 'system_alert',
        severity: incident.severity === 'critical' ? 'critical' : 'warning',
        senderName: 'NEXORA Incident Management',
        senderRole: 'Security Operations',
        title: `حادثه جدید: ${incident.referenceCode} (${incident.severity})`,
        titleEn: `New Incident: ${incident.referenceCode} (${incident.severity})`,
        body: `ساختمان: ${incident.buildingName} | وضعیت: ${incident.status}`,
        bodyEn: `Building: ${incident.buildingName} | Status: ${incident.status}`,
        linkedEntityType: 'incident',
        linkedEntityId: incident.id,
        linkedEntityName: incident.referenceCode,
        actionTab: 'inc-all',
        skipEmail: true,
      });
    }
    res.status(201).json({ success: true, incident });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed creating incident' });
  }
});

incidentRouter.put('/inc/incidents/:id', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'incident.edit', res)) return;
  try {
    const incident = updateIncidentDetails(req.params.id, req.body || {}, { id: ctx.userId, fullName: ctx.fullName });
    await recordIncAudit({
      action: 'INC_UPDATED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: incident.referenceCode,
      targetId: incident.id,
      status: 'success',
      details: `Incident details updated (sev=${incident.severity}, pri=${incident.priority})`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, incident });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed updating incident' });
  }
});

incidentRouter.post('/inc/incidents/:id/assign', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  const isReassign = Boolean(req.body?.isReassign);
  if (!checkPerm(ctx, isReassign ? 'incident.reassign' : 'incident.assign', res)) return;
  try {
    const incident = assignIncident(req.params.id, req.body || {}, { id: ctx.userId, fullName: ctx.fullName });
    await recordIncAudit({
      action: isReassign ? 'INC_REASSIGNED' : 'INC_ASSIGNED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: incident.referenceCode,
      targetId: incident.id,
      status: 'success',
      details: `Assigned to ${incident.assignedToName || incident.assignedToUserId}`,
      ipAddress: ctx.ipAddress,
    });
    await emitSystemNotification({
      category: 'approval_request',
      severity: 'info',
      senderName: 'NEXORA Incident Management',
      senderRole: 'Assignment',
      title: `ارجاع حادثه: ${incident.referenceCode}`,
      titleEn: `Incident Assigned: ${incident.referenceCode}`,
      body: `مسئول جدید: ${incident.assignedToName}`,
      bodyEn: `Assigned to: ${incident.assignedToName}`,
      linkedEntityType: 'incident',
      linkedEntityId: incident.id,
      linkedEntityName: incident.referenceCode,
      actionTab: 'inc-mine',
      skipEmail: true,
    });
    res.json({ success: true, incident });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed assigning incident' });
  }
});

incidentRouter.post('/inc/incidents/:id/status', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  const newStatus = String(req.body?.status || '') as any;
  const permMap: Record<string, IncPermissionKey> = {
    rejected: 'incident.reject',
    resolved: 'incident.resolve',
    closed: 'incident.close',
    reopened: 'incident.reopen',
  };
  const neededPerm: IncPermissionKey = permMap[newStatus] || 'incident.edit';
  if (!checkPerm(ctx, neededPerm, res)) return;
  try {
    const incident = transitionIncidentStatus(req.params.id, newStatus, req.body || {}, {
      id: ctx.userId,
      fullName: ctx.fullName,
    });
    await recordIncAudit({
      action: `INC_STATUS_${String(newStatus).toUpperCase()}`,
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: incident.referenceCode,
      targetId: incident.id,
      status: 'success',
      severity: newStatus === 'reopened' ? 'warning' : 'info',
      details: `Incident status transitioned to ${newStatus}`,
      ipAddress: ctx.ipAddress,
    });
    if (['pending_review', 'closed'].includes(newStatus)) {
      await emitSystemNotification({
        category: 'system_alert',
        severity: 'info',
        senderName: 'NEXORA Incident Management',
        senderRole: 'Lifecycle',
        title: `تغییر وضعیت حادثه ${incident.referenceCode}: ${newStatus}`,
        titleEn: `Incident ${incident.referenceCode} → ${newStatus}`,
        body: `اقدام توسط: ${ctx.fullName}`,
        bodyEn: `Updated by: ${ctx.fullName}`,
        linkedEntityType: 'incident',
        linkedEntityId: incident.id,
        linkedEntityName: incident.referenceCode,
        actionTab: newStatus === 'closed' ? 'inc-closed' : 'inc-review',
        skipEmail: true,
      });
    }
    res.json({ success: true, incident });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed changing status' });
  }
});

// Investigation & Evidence
incidentRouter.post('/inc/incidents/:id/investigations', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'incident.investigation.manage', res)) return;
  try {
    const entry = addInvestigationEntry(req.params.id, req.body || {}, { id: ctx.userId, fullName: ctx.fullName });
    await recordIncAudit({
      action: 'INC_INVESTIGATION_ADDED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: req.params.id,
      targetId: entry.id,
      status: 'success',
      details: `Investigation entry added (${entry.entryType})`,
      ipAddress: ctx.ipAddress,
    });
    res.status(201).json({ success: true, entry });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed adding investigation entry' });
  }
});

incidentRouter.post('/inc/incidents/:id/evidence', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'incident.evidence.upload', res)) return;
  try {
    const item = addEvidenceItem(req.params.id, req.body || {}, { id: ctx.userId, fullName: ctx.fullName });
    await recordIncAudit({
      action: 'INC_EVIDENCE_UPLOADED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: req.params.id,
      targetId: item.id,
      status: 'success',
      details: `Evidence attached (${item.evidenceType}, sha256=${item.checksumSha256?.slice(0, 12)})`,
      ipAddress: ctx.ipAddress,
    });
    res.status(201).json({ success: true, evidence: item });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed adding evidence' });
  }
});

incidentRouter.delete('/inc/evidence/:evidenceId', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'incident.evidence.manage', res)) return;
  try {
    const ev = archiveEvidenceItem(req.params.evidenceId, { id: ctx.userId, fullName: ctx.fullName });
    await recordIncAudit({
      action: 'INC_EVIDENCE_ARCHIVED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: ev.incidentId,
      targetId: ev.id,
      status: 'success',
      details: `Evidence archived (${ev.title})`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, evidence: ev });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed archiving evidence' });
  }
});

// Corrective & Preventive Actions
incidentRouter.get('/inc/actions', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'incident.action.view', res)) return;
  try {
    const actions = await listActions({
      incidentId: req.query.incidentId as string,
      status: req.query.status as string,
      mineOnlyUserId: req.query.mine === 'true' ? ctx.userId : undefined,
    });
    res.json({ success: true, actions });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed listing actions' });
  }
});

incidentRouter.post('/inc/actions', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'incident.action.create', res)) return;
  try {
    const action = createCorrectiveAction(req.body || {}, { id: ctx.userId, fullName: ctx.fullName });
    await recordIncAudit({
      action: 'INC_ACTION_CREATED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: action.incidentId,
      targetId: action.id,
      status: 'success',
      details: `Action created (${action.actionType}): ${action.title}`,
      ipAddress: ctx.ipAddress,
    });
    res.status(201).json({ success: true, action });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed creating action' });
  }
});

incidentRouter.put('/inc/actions/:id', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  const needed: IncPermissionKey = req.body?.reviewResult
    ? 'incident.action.review'
    : req.body?.status === 'completed'
    ? 'incident.action.complete'
    : 'incident.action.assign';
  if (!checkPerm(ctx, needed, res)) return;
  try {
    const action = updateCorrectiveAction(req.params.id, req.body || {}, { id: ctx.userId, fullName: ctx.fullName });
    await recordIncAudit({
      action: 'INC_ACTION_UPDATED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: action.incidentId,
      targetId: action.id,
      status: 'success',
      details: `Action updated -> status=${action.status}`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, action });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed updating action' });
  }
});

// Occurrence Logbook
incidentRouter.get('/inc/logbook', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'logbook.view', res)) return;
  try {
    const entries = await listLogbookEntries({
      date: req.query.date as string,
      buildingId: req.query.buildingId as string,
      buildingIds: getAllowedBuildingIds(ctx),
      shift: req.query.shift as string,
      categoryId: req.query.categoryId as string,
      search: req.query.search as string,
    });
    res.json({ success: true, entries });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed listing logbook' });
  }
});

incidentRouter.get('/inc/logbook/:id/history', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'logbook.view', res)) return;
  try {
    const history = getLogbookEntryHistory(req.params.id);
    res.json({ success: true, history });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed loading history' });
  }
});

incidentRouter.post('/inc/logbook', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'logbook.create', res)) return;
  try {
    const entry = createLogbookEntry(req.body || {}, { id: ctx.userId, fullName: ctx.fullName });
    await recordIncAudit({
      action: 'INC_LOGBOOK_CREATED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: entry.referenceCode,
      targetId: entry.id,
      status: 'success',
      details: `Occurrence log entry created (shift=${entry.shift})`,
      ipAddress: ctx.ipAddress,
    });
    res.status(201).json({ success: true, entry });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed creating logbook entry' });
  }
});

incidentRouter.put('/inc/logbook/:id', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'logbook.edit', res)) return;
  try {
    const entry = editLogbookEntry(req.params.id, req.body || {}, { id: ctx.userId, fullName: ctx.fullName });
    await recordIncAudit({
      action: 'INC_LOGBOOK_EDITED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: entry.referenceCode,
      targetId: entry.id,
      status: 'success',
      details: 'Occurrence log entry edited (snapshot preserved)',
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, entry });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed editing logbook entry' });
  }
});

incidentRouter.post('/inc/logbook/:id/followup', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'logbook.followup', res)) return;
  try {
    const entry = addLogbookFollowup(
      req.params.id,
      String(req.body?.note || ''),
      Boolean(req.body?.markCompleted),
      { id: ctx.userId, fullName: ctx.fullName }
    );
    res.json({ success: true, entry });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed adding follow-up' });
  }
});

incidentRouter.post('/inc/logbook/:id/convert', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'logbook.convert_to_incident', res)) return;
  try {
    const allowDuplicate = Boolean(req.body?.allowDuplicate && (ctx.isSuper || hasIncPermission('incident.close', ctx.policy, ctx)));
    const result = await convertLogbookToIncident(
      req.params.id,
      { ...(req.body || {}), allowDuplicate },
      { id: ctx.userId, fullName: ctx.fullName }
    );
    await recordIncAudit({
      action: 'INC_LOGBOOK_CONVERTED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: result.entry.referenceCode,
      targetId: result.incident.id,
      status: 'success',
      severity: 'warning',
      details: `Converted logbook entry ${result.entry.referenceCode} -> ${result.incident.referenceCode}`,
      ipAddress: ctx.ipAddress,
    });
    res.status(201).json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed converting entry' });
  }
});

incidentRouter.delete('/inc/logbook/:id', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'logbook.delete', res)) return;
  try {
    const entry = archiveLogbookEntry(req.params.id, { id: ctx.userId, fullName: ctx.fullName });
    await recordIncAudit({
      action: 'INC_LOGBOOK_ARCHIVED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: entry.referenceCode,
      targetId: entry.id,
      status: 'success',
      details: 'Logbook entry archived',
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, entry });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed archiving entry' });
  }
});

// Shift Handovers
incidentRouter.get('/inc/handovers', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'shift_handover.view', res)) return;
  try {
    const handovers = await listShiftHandovers(getAllowedBuildingIds(ctx));
    res.json({ success: true, handovers });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed listing shift handovers' });
  }
});

incidentRouter.post('/inc/handovers', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'shift_handover.create', res)) return;
  try {
    const handover = createShiftHandover(req.body || {}, { id: ctx.userId, fullName: ctx.fullName });
    await recordIncAudit({
      action: 'INC_HANDOVER_CREATED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: handover.referenceCode,
      targetId: handover.id,
      status: 'success',
      details: `Shift handover created (${handover.outgoingShift} -> ${handover.incomingShift})`,
      ipAddress: ctx.ipAddress,
    });
    await emitSystemNotification({
      category: 'approval_request',
      severity: 'info',
      senderName: 'NEXORA Shift Handover',
      senderRole: 'Operations Continuity',
      title: `تحویل شیفت جدید در انتظار تایید: ${handover.referenceCode}`,
      titleEn: `New Shift Handover Pending Acknowledgment: ${handover.referenceCode}`,
      body: `${handover.outgoingShift} → ${handover.incomingShift} (${handover.openIncidentIds.length} حادثه باز)`,
      bodyEn: `${handover.outgoingShift} → ${handover.incomingShift} (${handover.openIncidentIds.length} open incidents)`,
      linkedEntityType: 'shift_handover',
      linkedEntityId: handover.id,
      linkedEntityName: handover.referenceCode,
      actionTab: 'inc-logbook-daily',
      skipEmail: true,
    });
    res.status(201).json({ success: true, handover });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed creating handover' });
  }
});

incidentRouter.post('/inc/handovers/:id/ack', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'shift_handover.acknowledge', res)) return;
  try {
    const handover = acknowledgeShiftHandover(req.params.id, String(req.body?.notes || ''), {
      id: ctx.userId,
      fullName: ctx.fullName,
    });
    await recordIncAudit({
      action: 'INC_HANDOVER_ACKNOWLEDGED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: handover.referenceCode,
      targetId: handover.id,
      status: 'success',
      details: `Shift handover acknowledged by ${ctx.fullName}`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, handover });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed acknowledging handover' });
  }
});
