import { Router, Request, Response } from 'express';
import { verifyToken } from './auth';
import { findUserById, findUserByUsername, getEffectivePolicyForUser } from './db';
import { emitSystemNotification } from './commsService';
import { getResolvedMovPermissions, hasMovPermission } from '../src/utils/movPermissions';
import { isSuperAdminUser } from '../src/utils/vamPermissions';
import { MovPermissionKey } from '../src/types/movement';
import {
  acknowledgeCustodyTransfer,
  createMovementDiscrepancy,
  createMovementRequest,
  decideApprovalStage,
  getMovementDashboardSummary,
  getMovementDetails,
  getMovMetadataData,
  getMovReportData,
  issueNewMovementQrToken,
  listMovementDiscrepancies,
  listMovementRequests,
  listMovementReturns,
  performMovementAction,
  recordCustodyTransfer,
  recordMovAudit,
  recordMovementReceipt,
  recordMovementReturn,
  resolveMovementDiscrepancy,
  validateMovementQrToken,
} from './movementDb';

export const movementRouter = Router();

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
  return {
    userId: user.id,
    username: user.username,
    fullName: user.fullName || user.username,
    role: user.role || 'user',
    policy,
    isSuper: isSuperAdminUser(user, policy),
    ipAddress: String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim(),
  };
}

function checkPerm(ctx: AuthCtx, perm: MovPermissionKey, res: Response): boolean {
  if (ctx.isSuper || hasMovPermission(perm, ctx.policy, ctx)) return true;
  res.status(403).json({ success: false, error: `Permission denied: ${perm}` });
  return false;
}

function getAllowedBuildingIds(ctx: AuthCtx): string[] | null {
  if (ctx.isSuper) return null;
  const scoped = ctx.policy?.vamBuildingIds;
  return Array.isArray(scoped) && scoped.length > 0 ? scoped : null;
}

async function notifySafely(title: string, body: string, severity: 'info' | 'warning' | 'critical' = 'info', actionTab = 'mov-requests') {
  try {
    await emitSystemNotification({
      title,
      titleEn: title,
      body,
      bodyEn: body,
      category: 'approval_request',
      severity,
      actionTab,
      recipientRoleFilter: 'super_admin',
    } as any);
  } catch {}
}

movementRouter.get('/mov/metadata', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  try {
    const meta = await getMovMetadataData(getAllowedBuildingIds(ctx));
    res.json({ success: true, ...meta, permissions: getResolvedMovPermissions(ctx.policy, ctx) });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed loading movement metadata' });
  }
});

movementRouter.get('/mov/dashboard', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'movement.dashboard.view', res)) return;
  res.json({ success: true, summary: getMovementDashboardSummary(getAllowedBuildingIds(ctx)) });
});

movementRouter.get('/mov/requests', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'movement.request.view', res)) return;
  try {
    const requests = await listMovementRequests({
      status: req.query.status as string | undefined,
      movementType: req.query.movementType as string | undefined,
      buildingId: req.query.buildingId as string | undefined,
      departmentId: req.query.departmentId as string | undefined,
      search: req.query.search as string | undefined,
      externalOnly: req.query.externalOnly === 'true',
      operationsOnly: req.query.operationsOnly === 'true',
      allowedBuildingIds: getAllowedBuildingIds(ctx),
    });
    res.json({ success: true, requests });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed loading movement requests' });
  }
});

movementRouter.get('/mov/requests/:id', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'movement.request.view', res)) return;
  const details = await getMovementDetails(req.params.id);
  if (!details) {
    res.status(404).json({ success: false, error: 'Movement request not found' });
    return;
  }
  res.json({ success: true, ...details });
});

movementRouter.post('/mov/requests', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'movement.request.create', res)) return;
  try {
    const { request, issuedQrToken } = createMovementRequest({
      ...req.body,
      actorId: ctx.userId,
      actorName: ctx.fullName,
      actorRole: ctx.role,
    });
    await recordMovAudit({
      action: 'MOV_REQUEST_CREATED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: request.referenceNo,
      targetId: request.id,
      status: 'success',
      details: `Movement request created (${request.movementType}, ${request.status})`,
      ipAddress: ctx.ipAddress,
    });
    await notifySafely(
      `New Material Movement Request: ${request.referenceNo}`,
      `${request.requesterName} submitted a ${request.movementType} request awaiting approval.`,
      'info',
      'mov-requests'
    );
    res.json({ success: true, request, issuedQrToken });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed creating movement request' });
  }
});

movementRouter.post('/mov/requests/:id/qr', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!ctx.isSuper && !hasMovPermission('movement.dispatch.authorize', ctx.policy, ctx) && !hasMovPermission('movement.request.create', ctx.policy, ctx)) {
    res.status(403).json({ success: false, error: 'Permission denied' });
    return;
  }
  try {
    const result = issueNewMovementQrToken(req.params.id);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed issuing QR token' });
  }
});

movementRouter.post('/mov/qr/validate', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  try {
    const result = validateMovementQrToken({
      referenceNo: req.body?.referenceNo,
      token: req.body?.token,
      stage: req.body?.stage,
      actorId: ctx.userId,
      actorName: ctx.fullName,
      actorRole: ctx.role,
    });
    await recordMovAudit({
      action: result.valid ? 'MOV_QR_VALIDATED' : 'MOV_QR_REJECTED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: String(req.body?.referenceNo || 'unknown'),
      status: result.valid ? 'success' : 'denied',
      details: result.valid ? `QR validated for stage ${req.body?.stage || 'lookup'}` : result.reason || 'QR invalid',
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'QR validation failed' });
  }
});

movementRouter.post('/mov/requests/:id/approval', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'movement.request.approve', res)) return;
  try {
    const decision = req.body?.decision === 'rejected' ? 'rejected' : 'approved';
    const request = decideApprovalStage({
      movementId: req.params.id,
      approvalId: req.body?.approvalId,
      decision,
      comments: req.body?.comments,
      rejectionReason: req.body?.rejectionReason,
      actorId: ctx.userId,
      actorName: ctx.fullName,
      actorRole: ctx.role,
    });
    await recordMovAudit({
      action: decision === 'approved' ? 'MOV_APPROVAL_APPROVED' : 'MOV_APPROVAL_REJECTED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: request.referenceNo,
      targetId: request.id,
      status: 'success',
      details: `Approval stage ${decision} (new status: ${request.status})`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, request });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed processing approval' });
  }
});

movementRouter.post('/mov/requests/:id/action', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  const action = String(req.body?.action || '');
  const permMap: Record<string, MovPermissionKey> = {
    submit: 'movement.request.create',
    authorize_dispatch: 'movement.dispatch.authorize',
    confirm_release: 'movement.dispatch.confirm',
    mark_in_transit: 'movement.dispatch.confirm',
    confirm_arrival: 'movement.arrival.confirm',
    cancel: 'movement.request.cancel',
    close: 'movement.close',
  };
  const needed = permMap[action];
  if (!needed) {
    res.status(400).json({ success: false, error: 'Unsupported movement action' });
    return;
  }
  if (!checkPerm(ctx, needed, res)) return;

  try {
    const canOverride = ctx.isSuper || hasMovPermission('movement.close', ctx.policy, ctx);
    const request = performMovementAction({
      movementId: req.params.id,
      action: action as any,
      location: req.body?.location,
      carrierName: req.body?.carrierName,
      carrierContact: req.body?.carrierContact,
      notes: req.body?.notes,
      overrideReason: req.body?.overrideReason,
      canOverride,
      actorId: ctx.userId,
      actorName: ctx.fullName,
      actorRole: ctx.role,
    });
    await recordMovAudit({
      action: `MOV_${action.toUpperCase()}`,
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: request.referenceNo,
      targetId: request.id,
      status: 'success',
      details: `Movement ${action} completed (status: ${request.status})`,
      ipAddress: ctx.ipAddress,
      metadata: { subType: 'movement_event', action, status: request.status },
    });
    res.json({ success: true, request });
  } catch (err: any) {
    if (String(err?.message || '').includes('SECURITY BLOCK')) {
      await recordMovAudit({
        action: 'MOV_UNAUTHORIZED_RELEASE_ATTEMPT',
        actorId: ctx.userId,
        actorUsername: ctx.username,
        actorName: ctx.fullName,
        actorRole: ctx.role,
        target: req.params.id,
        targetId: req.params.id,
        status: 'denied',
        severity: 'warning',
        details: err.message,
        ipAddress: ctx.ipAddress,
      });
    }
    res.status(400).json({ success: false, error: err?.message || 'Action failed' });
  }
});

// Chain of custody
movementRouter.post('/mov/requests/:id/custody', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'movement.custody.transfer', res)) return;
  try {
    const transfer = recordCustodyTransfer({
      ...req.body,
      movementId: req.params.id,
      actorId: ctx.userId,
      actorName: ctx.fullName,
      actorRole: ctx.role,
    });
    await recordMovAudit({
      action: 'MOV_CUSTODY_TRANSFER',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: req.params.id,
      targetId: transfer.id,
      status: 'success',
      details: `Custody transfer: ${transfer.previousCustodianName} -> ${transfer.newCustodianName}`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, transfer });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Custody transfer failed' });
  }
});

movementRouter.post('/mov/custody/:transferId/acknowledge', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'movement.custody.transfer', res)) return;
  try {
    const transfer = acknowledgeCustodyTransfer({
      transferId: req.params.transferId,
      actorId: ctx.userId,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      notes: req.body?.notes,
    });
    res.json({ success: true, transfer });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Acknowledge failed' });
  }
});

// Receipt confirmation (full & partial)
movementRouter.post('/mov/requests/:id/receipt', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'movement.receipt.confirm', res)) return;
  try {
    const receipt = recordMovementReceipt({
      ...req.body,
      movementId: req.params.id,
      actorId: ctx.userId,
      actorName: ctx.fullName,
      actorRole: ctx.role,
    });
    await recordMovAudit({
      action: receipt.receiptType === 'partial' ? 'MOV_PARTIAL_RECEIPT' : 'MOV_FULL_RECEIPT',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: req.params.id,
      targetId: receipt.id,
      status: 'success',
      details: `${receipt.receiptType} receipt confirmed at ${receipt.receivedLocation || 'destination'}`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, receipt });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Receipt confirmation failed' });
  }
});

// Returns
movementRouter.get('/mov/returns', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'movement.request.view', res)) return;
  const data = await listMovementReturns({
    overdueOnly: req.query.overdueOnly === 'true',
    allowedBuildingIds: getAllowedBuildingIds(ctx),
  });
  res.json({ success: true, ...data });
});

movementRouter.post('/mov/returns', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'movement.return.confirm', res)) return;
  try {
    const ret = recordMovementReturn({
      ...req.body,
      actorId: ctx.userId,
      actorName: ctx.fullName,
      actorRole: ctx.role,
    });
    await recordMovAudit({
      action: 'MOV_ITEM_RETURNED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: ret.movementId,
      targetId: ret.id,
      status: 'success',
      details: `Return recorded (${ret.returnedQuantity}, ${ret.verificationStatus})`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, returnRecord: ret });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed recording return' });
  }
});

// Discrepancies
movementRouter.get('/mov/discrepancies', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'movement.request.view', res)) return;
  const discrepancies = await listMovementDiscrepancies({
    status: req.query.status as string | undefined,
    movementId: req.query.movementId as string | undefined,
    allowedBuildingIds: getAllowedBuildingIds(ctx),
  });
  res.json({ success: true, discrepancies });
});

movementRouter.post('/mov/discrepancies', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'movement.discrepancy.create', res)) return;
  try {
    const discrepancy = createMovementDiscrepancy({
      ...req.body,
      actorId: ctx.userId,
      actorName: ctx.fullName,
      actorRole: ctx.role,
    });
    await recordMovAudit({
      action: 'MOV_DISCREPANCY_CREATED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: discrepancy.referenceNo,
      targetId: discrepancy.id,
      status: 'warning',
      severity: discrepancy.severity === 'critical' ? 'critical' : 'warning',
      details: `${discrepancy.discrepancyType}: ${discrepancy.description}`,
      ipAddress: ctx.ipAddress,
    });
    await notifySafely(
      `Material Movement Discrepancy: ${discrepancy.referenceNo}`,
      `${discrepancy.discrepancyType} — ${discrepancy.description}`,
      discrepancy.severity === 'critical' ? 'critical' : 'warning',
      'mov-discrepancies'
    );
    res.json({ success: true, discrepancy });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed creating discrepancy' });
  }
});

movementRouter.post('/mov/discrepancies/:id/resolve', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'movement.discrepancy.manage', res)) return;
  try {
    const discrepancy = resolveMovementDiscrepancy({
      id: req.params.id,
      status: req.body?.status || 'resolved',
      assignedInvestigatorName: req.body?.assignedInvestigatorName,
      resolution: req.body?.resolution,
      actorId: ctx.userId,
      actorName: ctx.fullName,
      actorRole: ctx.role,
    });
    res.json({ success: true, discrepancy });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed updating discrepancy' });
  }
});

// Reports
movementRouter.get('/mov/reports', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'movement.report.view', res)) return;
  const reportType = String(req.query.type || 'mov_summary');
  res.json({
    success: true,
    reportType,
    rows: getMovReportData(reportType),
    summary: getMovementDashboardSummary(getAllowedBuildingIds(ctx)),
  });
});
