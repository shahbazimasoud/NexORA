import { Router, Request, Response } from 'express';
import { verifyToken } from './auth';
import { findUserById, findUserByUsername, getEffectivePolicyForUser } from './db';
import { emitSystemNotification } from './commsService';
import { getResolvedPrkPermissions, hasPrkPermission } from '../src/utils/prkPermissions';
import { isSuperAdminUser } from '../src/utils/vamPermissions';
import { PrkPermissionKey } from '../src/types/parking';
import {
  createParkingAssignment,
  createParkingPermission,
  createParkingReservation,
  createParkingViolation,
  decideParkingPermission,
  getParkingDashboardSummary,
  getPrkMetadataData,
  getPrkReportData,
  listParkingAreas,
  listParkingAssignments,
  listParkingEvents,
  listParkingPermissions,
  listParkingReservations,
  listParkingSpaces,
  listParkingTypes,
  listParkingViolations,
  listParkingZones,
  deleteParkingType,
  recordParkingEvent,
  recordPrkAudit,
  updateParkingAssignmentStatus,
  updateParkingReservationStatus,
  updateParkingViolation,
  upsertParkingArea,
  upsertParkingSpace,
  upsertParkingType,
  upsertParkingZone,
  validateVehicleAccess,
} from './parkingDb';

export const parkingRouter = Router();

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

function checkPerm(ctx: AuthCtx, perm: PrkPermissionKey, res: Response): boolean {
  if (ctx.isSuper || hasPrkPermission(perm, ctx.policy, ctx)) return true;
  res.status(403).json({ success: false, error: `Permission denied: ${perm}` });
  return false;
}

function getAllowedBuildingIds(ctx: AuthCtx): string[] | null {
  if (ctx.isSuper) return null;
  const scoped = ctx.policy?.vamBuildingIds;
  return Array.isArray(scoped) && scoped.length > 0 ? scoped : null;
}

async function notifySafely(title: string, message: string, severity: 'info' | 'warning' | 'critical' = 'info', targetTab = 'prk-permissions') {
  try {
    await emitSystemNotification({
      title,
      titleEn: title,
      body: message,
      bodyEn: message,
      category: 'approval_request',
      severity,
      actionTab: targetTab,
      recipientRoleFilter: 'super_admin',
    } as any);
  } catch {}
}

parkingRouter.get('/prk/metadata', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  try {
    const meta = await getPrkMetadataData(getAllowedBuildingIds(ctx));
    res.json({ success: true, ...meta, permissions: getResolvedPrkPermissions(ctx.policy, ctx) });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed loading parking metadata' });
  }
});

parkingRouter.get('/prk/dashboard', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'parking.dashboard.view', res)) return;
  try {
    const summary = getParkingDashboardSummary({
      organizationId: req.query.organizationId as string | undefined,
      buildingId: req.query.buildingId as string | undefined,
      areaId: req.query.areaId as string | undefined,
      allowedBuildingIds: getAllowedBuildingIds(ctx),
    });
    res.json({ success: true, summary });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed loading dashboard' });
  }
});

// Parking Types Catalog
parkingRouter.get('/prk/parking-types', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!ctx.isSuper && !hasPrkPermission('parking.area.view', ctx.policy, ctx) && !hasPrkPermission('parking.area.manage', ctx.policy, ctx)) {
    res.status(403).json({ success: false, error: 'Permission denied: parking.area.view' });
    return;
  }
  res.json({ success: true, parkingTypes: listParkingTypes() });
});

parkingRouter.post('/prk/parking-types', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'parking.area.manage', res)) return;
  try {
    const isUpdate = Boolean(req.body?.id);
    const parkingType = upsertParkingType(req.body || {});
    await recordPrkAudit({
      action: isUpdate ? 'PRK_TYPE_UPDATED' : 'PRK_TYPE_CREATED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: parkingType.code,
      targetId: parkingType.id,
      status: 'success',
      details: `${isUpdate ? 'Updated' : 'Created'} parking type: ${parkingType.labelFa} / ${parkingType.labelEn}`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, parkingType });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({ success: false, error: err?.message || 'Failed saving parking type' });
  }
});

parkingRouter.delete('/prk/parking-types/:id', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'parking.area.manage', res)) return;
  try {
    const removed = deleteParkingType(req.params.id);
    await recordPrkAudit({
      action: 'PRK_TYPE_DELETED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: removed.code,
      targetId: removed.id,
      status: 'success',
      details: `Deleted parking type: ${removed.labelFa} / ${removed.labelEn}`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, parkingType: removed });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({ success: false, error: err?.message || 'Failed deleting parking type' });
  }
});

// Areas, Zones & Spaces
parkingRouter.get('/prk/areas', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'parking.area.view', res)) return;
  try {
    const areas = await listParkingAreas({
      organizationId: req.query.organizationId as string | undefined,
      buildingId: req.query.buildingId as string | undefined,
      search: req.query.search as string | undefined,
      allowedBuildingIds: getAllowedBuildingIds(ctx),
    });
    res.json({ success: true, areas });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed loading areas' });
  }
});

parkingRouter.post('/prk/areas', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'parking.area.manage', res)) return;
  try {
    const area = await upsertParkingArea({ ...req.body, actorName: ctx.fullName });
    await recordPrkAudit({
      action: req.body?.id ? 'PRK_AREA_UPDATED' : 'PRK_AREA_CREATED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: area.name,
      targetId: area.id,
      status: 'success',
      details: `Parking area saved (${area.code}, capacity: ${area.totalCapacity})`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, area });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed saving parking area' });
  }
});

parkingRouter.get('/prk/zones', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'parking.area.view', res)) return;
  res.json({ success: true, zones: listParkingZones(req.query.areaId as string | undefined) });
});

parkingRouter.post('/prk/zones', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'parking.area.manage', res)) return;
  try {
    const zone = upsertParkingZone(req.body || {});
    res.json({ success: true, zone });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed saving zone' });
  }
});

parkingRouter.get('/prk/spaces', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'parking.space.view', res)) return;
  try {
    const spaces = await listParkingSpaces({
      areaId: req.query.areaId as string | undefined,
      buildingId: req.query.buildingId as string | undefined,
      category: req.query.category as string | undefined,
      occupancyStatus: req.query.occupancyStatus as string | undefined,
      search: req.query.search as string | undefined,
      allowedBuildingIds: getAllowedBuildingIds(ctx),
    });
    res.json({ success: true, spaces });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed loading spaces' });
  }
});

parkingRouter.post('/prk/spaces', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'parking.space.manage', res)) return;
  try {
    const space = upsertParkingSpace(req.body || {});
    await recordPrkAudit({
      action: req.body?.id ? 'PRK_SPACE_UPDATED' : 'PRK_SPACE_CREATED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: space.spaceNumber,
      targetId: space.id,
      status: 'success',
      details: `Parking space ${space.spaceNumber} (${space.category}) saved`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, space });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed saving space' });
  }
});

// Concept A: Permissions (Entitlements)
parkingRouter.get('/prk/permissions', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'parking.permission.view', res)) return;
  try {
    const permissions = await listParkingPermissions({
      subjectType: req.query.subjectType as string | undefined,
      status: req.query.status as string | undefined,
      permissionType: req.query.permissionType as string | undefined,
      areaId: req.query.areaId as string | undefined,
      buildingId: req.query.buildingId as string | undefined,
      search: req.query.search as string | undefined,
      allowedBuildingIds: getAllowedBuildingIds(ctx),
    });
    res.json({ success: true, permissions });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed loading permissions' });
  }
});

parkingRouter.post('/prk/permissions', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'parking.permission.create', res)) return;
  try {
    const canApprove = ctx.isSuper || hasPrkPermission('parking.permission.approve', ctx.policy, ctx);
    const permission = await createParkingPermission({
      ...req.body,
      autoApprove: Boolean(req.body?.autoApprove && canApprove),
      requestedById: ctx.userId,
      requestedByName: ctx.fullName,
    });
    await recordPrkAudit({
      action: 'PRK_PERMISSION_CREATED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: `${permission.referenceNo} (${permission.personName})`,
      targetId: permission.id,
      status: 'success',
      details: `Parking entitlement created (${permission.permissionType}, subject: ${permission.subjectType})`,
      ipAddress: ctx.ipAddress,
    });
    if (permission.status === 'pending') {
      await notifySafely(
        `Parking Permission Request: ${permission.referenceNo}`,
        `${permission.personName} requested ${permission.permissionType} parking access.`,
        'info',
        'prk-permissions'
      );
    }
    res.json({ success: true, permission });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed creating parking permission' });
  }
});

parkingRouter.post('/prk/permissions/:id/decision', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  const action = String(req.body?.action || '').toLowerCase() as 'approve' | 'reject' | 'suspend' | 'revoke' | 'reactivate';
  if (!['approve', 'reject', 'suspend', 'revoke', 'reactivate'].includes(action)) {
    res.status(400).json({ success: false, error: 'Invalid decision action' });
    return;
  }
  const needed: PrkPermissionKey = action === 'suspend' || action === 'revoke' ? 'parking.permission.revoke' : 'parking.permission.approve';
  if (!checkPerm(ctx, needed, res)) return;
  try {
    const permission = decideParkingPermission({
      id: req.params.id,
      action,
      reason: req.body?.reason,
      actorId: ctx.userId,
      actorName: ctx.fullName,
    });
    await recordPrkAudit({
      action: `PRK_PERMISSION_${action.toUpperCase()}`,
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: `${permission.referenceNo} (${permission.personName})`,
      targetId: permission.id,
      status: 'success',
      details: `Permission ${action}d${req.body?.reason ? `: ${req.body.reason}` : ''}`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, permission });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed updating permission' });
  }
});

// Concept B: Assignments
parkingRouter.get('/prk/assignments', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'parking.space.view', res)) return;
  try {
    const assignments = await listParkingAssignments({
      areaId: req.query.areaId as string | undefined,
      spaceId: req.query.spaceId as string | undefined,
      status: req.query.status as string | undefined,
      search: req.query.search as string | undefined,
      allowedBuildingIds: getAllowedBuildingIds(ctx),
    });
    res.json({ success: true, assignments });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed loading assignments' });
  }
});

parkingRouter.post('/prk/assignments', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  const method = req.body?.allocationMethod === 'employee_request' ? 'employee_request' : 'admin_direct';
  if (method === 'admin_direct' && !checkPerm(ctx, 'parking.assignment.manage', res)) return;
  if (method === 'employee_request' && !checkPerm(ctx, 'parking.permission.create', res)) return;
  try {
    const canManage = ctx.isSuper || hasPrkPermission('parking.assignment.manage', ctx.policy, ctx);
    const assignment = createParkingAssignment({
      ...req.body,
      allocationMethod: method,
      autoApprove: Boolean(method === 'admin_direct' && canManage),
      actorId: ctx.userId,
      actorName: ctx.fullName,
    });
    await recordPrkAudit({
      action: method === 'admin_direct' ? 'PRK_SPACE_ASSIGNED' : 'PRK_ASSIGNMENT_REQUESTED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: `${assignment.spaceId} -> ${assignment.personName}`,
      targetId: assignment.id,
      status: 'success',
      details: `Allocation (${method}) created for ${assignment.personName}`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, assignment });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed creating assignment' });
  }
});

parkingRouter.post('/prk/assignments/:id/action', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'parking.assignment.manage', res)) return;
  try {
    const action = req.body?.action as 'approve' | 'reject' | 'release';
    const assignment = updateParkingAssignmentStatus({
      id: req.params.id,
      action,
      reason: req.body?.reason,
      actorId: ctx.userId,
      actorName: ctx.fullName,
    });
    await recordPrkAudit({
      action: `PRK_ASSIGNMENT_${action.toUpperCase()}`,
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: `${assignment.spaceId} (${assignment.personName})`,
      targetId: assignment.id,
      status: 'success',
      details: `Assignment ${action}${req.body?.reason ? `: ${req.body.reason}` : ''}`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, assignment });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed updating assignment' });
  }
});

// Reservations
parkingRouter.get('/prk/reservations', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'parking.reservation.view', res)) return;
  try {
    const reservations = await listParkingReservations({
      areaId: req.query.areaId as string | undefined,
      status: req.query.status as string | undefined,
      date: req.query.date as string | undefined,
      allowedBuildingIds: getAllowedBuildingIds(ctx),
    });
    res.json({ success: true, reservations });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed loading reservations' });
  }
});

parkingRouter.post('/prk/reservations', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'parking.reservation.create', res)) return;
  try {
    const canApprove = ctx.isSuper || hasPrkPermission('parking.reservation.approve', ctx.policy, ctx);
    const reservation = createParkingReservation({
      ...req.body,
      autoApprove: Boolean(req.body?.autoApprove && canApprove),
      actorId: ctx.userId,
      actorName: ctx.fullName,
    });
    await recordPrkAudit({
      action: 'PRK_RESERVATION_CREATED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: `${reservation.referenceNo} (${reservation.personName})`,
      targetId: reservation.id,
      status: 'success',
      details: `Reservation for ${reservation.requestedDate} ${reservation.startTime}-${reservation.endTime}`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, reservation });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed creating reservation' });
  }
});

parkingRouter.post('/prk/reservations/:id/action', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'parking.reservation.approve', res)) return;
  try {
    const action = req.body?.action as 'approve' | 'reject' | 'cancel' | 'complete';
    const reservation = updateParkingReservationStatus({
      id: req.params.id,
      action,
      actorId: ctx.userId,
      actorName: ctx.fullName,
      note: req.body?.note,
    });
    res.json({ success: true, reservation });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed updating reservation' });
  }
});

// Concept C: Validation, Gate Entry/Exit & Occupancy Events
parkingRouter.get('/prk/validate', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!ctx.isSuper && !hasPrkPermission('parking.entry.register', ctx.policy, ctx) && !hasPrkPermission('parking.permission.view', ctx.policy, ctx)) {
    res.status(403).json({ success: false, error: 'Permission denied' });
    return;
  }
  try {
    const result = await validateVehicleAccess({
      licensePlate: req.query.plate as string | undefined,
      personQuery: req.query.person as string | undefined,
      areaId: req.query.areaId as string | undefined,
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Validation failed' });
  }
});

parkingRouter.get('/prk/events', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!ctx.isSuper && !hasPrkPermission('parking.space.view', ctx.policy, ctx) && !hasPrkPermission('parking.entry.register', ctx.policy, ctx)) {
    res.status(403).json({ success: false, error: 'Permission denied' });
    return;
  }
  try {
    const events = await listParkingEvents({
      areaId: req.query.areaId as string | undefined,
      eventType: req.query.eventType as string | undefined,
      plate: req.query.plate as string | undefined,
      allowedBuildingIds: getAllowedBuildingIds(ctx),
    });
    res.json({ success: true, events });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed loading events' });
  }
});

parkingRouter.post('/prk/events', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  const eventType = String(req.body?.eventType || '');
  const neededPerm: PrkPermissionKey =
    eventType === 'exit'
      ? 'parking.exit.register'
      : eventType === 'manual_occupancy'
      ? 'parking.occupancy.manage'
      : 'parking.entry.register';
  if (!checkPerm(ctx, neededPerm, res)) return;

  try {
    const event = await recordParkingEvent({
      ...req.body,
      actorId: ctx.userId,
      actorName: ctx.fullName,
    });
    await recordPrkAudit({
      action: `PRK_EVENT_${event.eventType.toUpperCase()}`,
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: event.licensePlate || event.spaceId || event.areaId,
      targetId: event.id,
      status: event.validationResult === 'denied' ? 'denied' : 'success',
      severity: event.validationResult === 'denied' ? 'warning' : 'info',
      details: `${event.eventType}: ${event.licensePlate || '-'} ${event.validationReason || event.notes || ''}`.trim(),
      ipAddress: ctx.ipAddress,
      metadata: {
        subType: 'parking_event',
        eventType: event.eventType,
        licensePlate: event.licensePlate,
        areaId: event.areaId,
        spaceId: event.spaceId,
      },
    });
    res.json({ success: true, event });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed recording parking event' });
  }
});

// Violations
parkingRouter.get('/prk/violations', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'parking.violation.view', res)) return;
  try {
    const violations = await listParkingViolations({
      areaId: req.query.areaId as string | undefined,
      status: req.query.status as string | undefined,
      violationType: req.query.violationType as string | undefined,
      search: req.query.search as string | undefined,
      allowedBuildingIds: getAllowedBuildingIds(ctx),
    });
    res.json({ success: true, violations });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed loading violations' });
  }
});

parkingRouter.post('/prk/violations', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'parking.violation.create', res)) return;
  try {
    const violation = createParkingViolation({
      ...req.body,
      actorId: ctx.userId,
      actorName: ctx.fullName,
    });
    await recordPrkAudit({
      action: 'PRK_VIOLATION_CREATED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: `${violation.referenceNo} (${violation.licensePlate})`,
      targetId: violation.id,
      status: 'warning',
      severity: violation.severity === 'critical' || violation.severity === 'high' ? 'critical' : 'warning',
      details: `${violation.violationType}: ${violation.description}`,
      ipAddress: ctx.ipAddress,
    });
    await notifySafely(
      `Parking Violation: ${violation.referenceNo}`,
      `${violation.licensePlate} — ${violation.violationType}`,
      violation.severity === 'critical' ? 'critical' : 'warning',
      'prk-violations'
    );
    res.json({ success: true, violation });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed creating violation' });
  }
});

parkingRouter.post('/prk/violations/:id/resolve', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'parking.violation.resolve', res)) return;
  try {
    const violation = updateParkingViolation({
      id: req.params.id,
      status: req.body?.status || 'resolved',
      followupAction: req.body?.followupAction,
      resolutionDetails: req.body?.resolutionDetails,
      actorId: ctx.userId,
      actorName: ctx.fullName,
    });
    await recordPrkAudit({
      action: 'PRK_VIOLATION_UPDATED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: `${violation.referenceNo} (${violation.licensePlate})`,
      targetId: violation.id,
      status: 'success',
      details: `Violation status set to ${violation.status}`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, violation });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed resolving violation' });
  }
});

// Reports
parkingRouter.get('/prk/reports', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'parking.report.view', res)) return;
  const reportType = String(req.query.type || 'prk_activity');
  const rows = getPrkReportData(reportType);
  const summary = getParkingDashboardSummary({ allowedBuildingIds: getAllowedBuildingIds(ctx) });
  const areas = await listParkingAreas({ allowedBuildingIds: getAllowedBuildingIds(ctx) });
  res.json({ success: true, reportType, rows, summary, areas });
});
