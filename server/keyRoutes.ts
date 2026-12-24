import { Router, Request, Response } from 'express';
import { verifyToken } from './auth';
import { findUserById, findUserByUsername, getEffectivePolicyForUser } from './db';
import { emitSystemNotification } from './commsService';
import { getResolvedKeyPermissions, hasKeyPermission } from '../src/utils/keyPermissions';
import { isSuperAdminUser } from '../src/utils/vamPermissions';
import { KeyPermissionKey } from '../src/types/keys';
import {
  changeKeyStatus,
  checkoutKey,
  convertKeyEventToIncident,
  createKeyEvent,
  createKeyRequest,
  decideKeyRequest,
  getKeyDashboardSummary,
  getKeyMetadataData,
  getKeyReportData,
  listKeyCheckouts,
  listKeyEvents,
  listKeyRequests,
  listKeys,
  listPolicies,
  listStorageLocations,
  recordKeyAudit,
  returnKey,
  upsertCategory,
  upsertKey,
  upsertPolicy,
  upsertStorageLocation,
} from './keyDb';

export const keyRouter = Router();

interface AuthCtx {
  userId: string;
  username: string;
  fullName: string;
  role: string;
  policy: any;
  isSuper: boolean;
  canViewRestricted: boolean;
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
    canViewRestricted: isSuper || hasKeyPermission('key.restricted.view', policy, user),
    ipAddress: String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim(),
  };
}

function checkPerm(ctx: AuthCtx, perm: KeyPermissionKey, res: Response): boolean {
  if (ctx.isSuper || hasKeyPermission(perm, ctx.policy, ctx)) return true;
  res.status(403).json({ success: false, error: `Permission denied: ${perm}` });
  return false;
}

function getAllowedBuildingIds(ctx: AuthCtx): string[] | null {
  if (ctx.isSuper) return null;
  const scoped = ctx.policy?.vamBuildingIds;
  return Array.isArray(scoped) && scoped.length > 0 ? scoped : null;
}

async function notifySafely(title: string, message: string, severity: 'info' | 'warning' | 'critical' = 'info', targetTab = 'key-operations') {
  try {
    await emitSystemNotification({
      title,
      titleEn: title,
      body: message,
      bodyEn: message,
      category: 'approval_request',
      severity,
      actionTab: targetTab,
    } as any);
  } catch {}
}

keyRouter.get('/key/metadata', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  const meta = await getKeyMetadataData();
  res.json({ success: true, ...meta, permissions: getResolvedKeyPermissions(ctx.policy, ctx) });
});

keyRouter.get('/key/dashboard', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'key.dashboard.view', res)) return;
  const summary = getKeyDashboardSummary(ctx.canViewRestricted, getAllowedBuildingIds(ctx));
  res.json({ success: true, summary });
});

// Categories & Storage
keyRouter.post('/key/categories', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'key.category.manage', res)) return;
  try {
    const category = upsertCategory(req.body || {});
    res.json({ success: true, category });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to save category' });
  }
});

keyRouter.get('/key/storage', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'key.view', res)) return;
  const storageLocations = await listStorageLocations(getAllowedBuildingIds(ctx));
  res.json({ success: true, storageLocations });
});

keyRouter.post('/key/storage', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'key.storage.manage', res)) return;
  try {
    const storageLocation = upsertStorageLocation(req.body || {});
    recordKeyAudit({
      action: 'KEY_STORAGE_SAVED',
      title: 'Key storage location updated',
      details: storageLocation.name,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, storageLocation });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to save storage location' });
  }
});

// Policies
keyRouter.get('/key/policies', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'key.view', res)) return;
  res.json({ success: true, policies: listPolicies() });
});

keyRouter.post('/key/policies', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'key.policy.manage', res)) return;
  try {
    const policy = upsertPolicy(req.body || {});
    recordKeyAudit({
      action: 'KEY_POLICY_SAVED',
      title: 'Key access policy updated',
      details: `${policy.name} (dualAuth: ${policy.requiresDualAuth})`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, policy });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to save policy' });
  }
});

// Key Registry
keyRouter.get('/key/items', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'key.view', res)) return;
  const keys = await listKeys({
    buildingId: String(req.query.buildingId || ''),
    categoryId: String(req.query.categoryId || ''),
    status: String(req.query.status || ''),
    canViewRestricted: ctx.canViewRestricted,
    allowedBuildingIds: getAllowedBuildingIds(ctx),
  });
  res.json({ success: true, keys });
});

keyRouter.post('/key/items', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  const perm: KeyPermissionKey = req.body?.id ? 'key.edit' : 'key.create';
  if (!ctx || !checkPerm(ctx, perm, res)) return;
  try {
    const key = upsertKey(req.body || {}, ctx.fullName);
    recordKeyAudit({
      action: req.body?.id ? 'KEY_UPDATED' : 'KEY_CREATED',
      title: `Key ${req.body?.id ? 'updated' : 'registered'}`,
      details: `${key.referenceCode} - ${key.name}${key.isMasterKey ? ' [MASTER]' : ''}`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      severity: key.isMasterKey ? 'warning' : 'info',
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, key });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to save key' });
  }
});

keyRouter.post('/key/items/:id/status', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'key.edit', res)) return;
  try {
    const key = changeKeyStatus(req.params.id, req.body?.status, req.body?.note);
    recordKeyAudit({
      action: `KEY_STATUS_${String(key.status).toUpperCase()}`,
      title: `Key status changed to ${key.status}`,
      details: `${key.referenceCode} - ${req.body?.note || ''}`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      severity: ['lost', 'restricted', 'under_investigation'].includes(key.status) ? 'warning' : 'info',
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, key });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to update key status' });
  }
});

// Requests & Approvals
keyRouter.get('/key/requests', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'key.view', res)) return;
  const requests = await listKeyRequests(ctx.canViewRestricted, getAllowedBuildingIds(ctx));
  res.json({ success: true, requests });
});

keyRouter.post('/key/requests', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'key.request', res)) return;
  try {
    const request = createKeyRequest(req.body || {}, { id: ctx.userId, fullName: ctx.fullName });
    recordKeyAudit({
      action: request.isEmergency ? 'KEY_EMERGENCY_REQUESTED' : 'KEY_REQUESTED',
      title: request.isEmergency ? 'Emergency key access requested' : 'Key checkout requested',
      details: `${request.referenceCode} for ${request.receivingPersonName}`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      severity: request.isEmergency ? 'critical' : 'info',
      ipAddress: ctx.ipAddress,
    });
    if (request.status === 'pending_approval') {
      await notifySafely(`Key Request Pending: ${request.referenceCode}`, `Requested for ${request.receivingPersonName}`, 'info', 'key-operations');
    }
    res.json({ success: true, request });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to create request' });
  }
});

keyRouter.post('/key/requests/:id/decision', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'key.approve', res)) return;
  try {
    const request = decideKeyRequest(req.params.id, req.body || {}, { id: ctx.userId, fullName: ctx.fullName, role: ctx.role });
    recordKeyAudit({
      action: `KEY_REQUEST_${String(req.body?.decision || '').toUpperCase()}`,
      title: `Key request ${req.body?.decision}`,
      details: `${request.referenceCode} (${request.approvalCount}/${request.requiredApprovals})`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, request });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to decide request' });
  }
});

// Checkouts & Returns
keyRouter.get('/key/checkouts', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!(ctx.isSuper || hasKeyPermission('key.checkout', ctx.policy, ctx) || hasKeyPermission('key.return', ctx.policy, ctx) || hasKeyPermission('key.overdue.view', ctx.policy, ctx) || hasKeyPermission('key.view', ctx.policy, ctx))) {
    return res.status(403).json({ success: false, error: 'Permission denied' });
  }
  const checkouts = await listKeyCheckouts({
    status: String(req.query.status || ''),
    overdueOnly: String(req.query.overdueOnly || '') === 'true',
    canViewRestricted: ctx.canViewRestricted,
    allowedBuildingIds: getAllowedBuildingIds(ctx),
  });
  res.json({ success: true, checkouts });
});

keyRouter.post('/key/checkouts', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'key.checkout', res)) return;
  try {
    const checkout = checkoutKey(req.body || {}, { id: ctx.userId, fullName: ctx.fullName });
    recordKeyAudit({
      action: checkout.isEmergency ? 'KEY_EMERGENCY_CHECKOUT' : 'KEY_CHECKED_OUT',
      title: checkout.isEmergency ? 'Emergency key issued' : 'Key checked out',
      details: `${checkout.referenceCode} -> ${checkout.receivingPersonName}`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      severity: checkout.isEmergency ? 'critical' : 'info',
      ipAddress: ctx.ipAddress,
    });
    if (checkout.isEmergency) {
      await notifySafely(`Emergency Key Access: ${checkout.referenceCode}`, `Issued to ${checkout.receivingPersonName}: ${req.body?.emergencyJustification}`, 'critical', 'key-operations');
    }
    res.json({ success: true, checkout });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to checkout key' });
  }
});

keyRouter.post('/key/checkouts/:id/return', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'key.return', res)) return;
  try {
    const checkout = returnKey(req.params.id, req.body || {}, { id: ctx.userId, fullName: ctx.fullName });
    recordKeyAudit({
      action: 'KEY_RETURNED',
      title: 'Key returned',
      details: `${checkout.referenceCode} (${checkout.returnCondition})`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      severity: checkout.returnCondition === 'good' ? 'info' : 'warning',
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, checkout });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to return key' });
  }
});

// Key Events & Incident Link
keyRouter.get('/key/events', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!(ctx.isSuper || hasKeyPermission('key.incident.create', ctx.policy, ctx) || hasKeyPermission('key.view', ctx.policy, ctx))) {
    return res.status(403).json({ success: false, error: 'Permission denied' });
  }
  const events = await listKeyEvents(ctx.canViewRestricted, getAllowedBuildingIds(ctx));
  res.json({ success: true, events });
});

keyRouter.post('/key/events', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'key.incident.create', res)) return;
  try {
    const event = createKeyEvent(req.body || {}, { id: ctx.userId, fullName: ctx.fullName });
    recordKeyAudit({
      action: `KEY_EVENT_${event.eventType.toUpperCase()}`,
      title: `Key event reported: ${event.eventType}`,
      details: `${event.referenceCode} - ${event.description}`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      severity: ['lost', 'unauthorized_use', 'missing_from_storage'].includes(event.eventType) ? 'critical' : 'warning',
      ipAddress: ctx.ipAddress,
    });
    if (['lost', 'unauthorized_use', 'missing_from_storage'].includes(event.eventType)) {
      await notifySafely(`Key Security Event: ${event.referenceCode}`, event.description, 'critical', 'key-incidents');
    }
    res.json({ success: true, event });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to report key event' });
  }
});

keyRouter.post('/key/events/:id/convert-incident', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'key.incident.create', res)) return;
  try {
    const result = await convertKeyEventToIncident(req.params.id, { id: ctx.userId, fullName: ctx.fullName });
    recordKeyAudit({
      action: 'KEY_EVENT_CONVERTED_TO_INCIDENT',
      title: 'Key event converted to Incident',
      details: `${result.event.referenceCode} -> ${result.incidentRef}`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      severity: 'critical',
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to convert key event' });
  }
});

keyRouter.get('/key/reports', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'key.report.view', res)) return;
  const type = String(req.query.type || 'key_checkouts');
  const rows = getKeyReportData(type, ctx.canViewRestricted);
  const summary = getKeyDashboardSummary(ctx.canViewRestricted, getAllowedBuildingIds(ctx));
  res.json({ success: true, reportType: type, rows, summary });
});
