import { Router, Request, Response } from 'express';
import { verifyToken } from './auth';
import { findUserById, findUserByUsername, getEffectivePolicyForUser } from './db';
import { emitSystemNotification } from './commsService';
import { getResolvedPatPermissions, hasPatPermission } from '../src/utils/patPermissions';
import { isSuperAdminUser } from '../src/utils/vamPermissions';
import { PatPermissionKey } from '../src/types/patrol';
import {
  convertObservationToIncident,
  createObservation,
  createSchedule,
  finishPatrolExecution,
  getExecutionDetail,
  getPatMetadataData,
  getPatReportData,
  getPatrolDashboardSummary,
  listAssignments,
  listCheckpoints,
  listExecutions,
  listObservations,
  listRoutes,
  listSchedules,
  listTemplates,
  manageAssignment,
  recordPatAudit,
  rotateCheckpointQr,
  startPatrolExecution,
  updatePatTolerance,
  upsertCheckpoint,
  upsertRoute,
  upsertTemplate,
  verifyCheckpointVisit,
} from './patrolDb';

export const patrolRouter = Router();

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

function checkPerm(ctx: AuthCtx, perm: PatPermissionKey, res: Response): boolean {
  if (ctx.isSuper || hasPatPermission(perm, ctx.policy, ctx)) return true;
  res.status(403).json({ success: false, error: `Permission denied: ${perm}` });
  return false;
}

function getAllowedBuildingIds(ctx: AuthCtx): string[] | null {
  if (ctx.isSuper) return null;
  const scoped = ctx.policy?.vamBuildingIds;
  return Array.isArray(scoped) && scoped.length > 0 ? scoped : null;
}

async function notifySafely(title: string, message: string, severity: 'info' | 'warning' | 'critical' = 'info', targetTab = 'pat-operations') {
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

patrolRouter.get('/pat/metadata', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  const meta = await getPatMetadataData();
  res.json({ success: true, ...meta, permissions: getResolvedPatPermissions(ctx.policy, ctx) });
});

patrolRouter.get('/pat/dashboard', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'patrol.dashboard.view', res)) return;
  const summary = await getPatrolDashboardSummary(getAllowedBuildingIds(ctx));
  res.json({ success: true, summary });
});

patrolRouter.put('/pat/tolerance', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'patrol.schedule.manage', res)) return;
  const rule = updatePatTolerance(req.body || {}, ctx.fullName);
  recordPatAudit({
    action: 'PAT_TOLERANCE_UPDATED',
    title: 'Patrol tolerance rules updated',
    details: `Start delay: ${rule.allowedStartDelayMinutes}m, checkpoint delay: ${rule.allowedCheckpointDelayMinutes}m, max duration: ${rule.maxPatrolDurationMinutes}m`,
    actorUsername: ctx.username,
    actorRole: ctx.role,
    ipAddress: ctx.ipAddress,
  });
  res.json({ success: true, tolerance: rule });
});

// Checkpoints
patrolRouter.get('/pat/checkpoints', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'patrol.checkpoint.view', res)) return;
  const includeToken = ctx.isSuper || hasPatPermission('patrol.checkpoint.manage', ctx.policy, ctx);
  const checkpoints = await listCheckpoints({
    buildingId: String(req.query.buildingId || ''),
    allowedBuildingIds: getAllowedBuildingIds(ctx),
    includeToken,
  });
  res.json({ success: true, checkpoints });
});

patrolRouter.post('/pat/checkpoints', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'patrol.checkpoint.manage', res)) return;
  try {
    const checkpoint = upsertCheckpoint(req.body || {}, ctx.fullName);
    recordPatAudit({
      action: req.body?.id ? 'PAT_CHECKPOINT_UPDATED' : 'PAT_CHECKPOINT_CREATED',
      title: `Patrol checkpoint ${req.body?.id ? 'updated' : 'created'}`,
      details: `${checkpoint.referenceCode} - ${checkpoint.name}`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, checkpoint });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to save checkpoint' });
  }
});

patrolRouter.post('/pat/checkpoints/:id/rotate-qr', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'patrol.checkpoint.manage', res)) return;
  try {
    const result = rotateCheckpointQr(req.params.id);
    recordPatAudit({
      action: 'PAT_CHECKPOINT_QR_ROTATED',
      title: 'Checkpoint QR token rotated',
      details: result.referenceCode,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to rotate QR token' });
  }
});

// Routes
patrolRouter.get('/pat/routes', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'patrol.route.view', res)) return;
  const routes = await listRoutes({
    buildingId: String(req.query.buildingId || ''),
    allowedBuildingIds: getAllowedBuildingIds(ctx),
  });
  res.json({ success: true, routes });
});

patrolRouter.post('/pat/routes', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'patrol.route.manage', res)) return;
  try {
    const route = upsertRoute(req.body || {}, ctx.fullName);
    recordPatAudit({
      action: req.body?.id ? 'PAT_ROUTE_UPDATED' : 'PAT_ROUTE_CREATED',
      title: `Patrol route ${req.body?.id ? 'updated' : 'created'}`,
      details: `${route.referenceCode} - ${route.name} (${route.checkpointIds.length} checkpoints)`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, route });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to save route' });
  }
});

// Templates
patrolRouter.get('/pat/templates', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'patrol.route.view', res)) return;
  const templates = await listTemplates(getAllowedBuildingIds(ctx));
  res.json({ success: true, templates });
});

patrolRouter.post('/pat/templates', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'patrol.route.manage', res)) return;
  try {
    const template = upsertTemplate(req.body || {}, ctx.fullName);
    res.json({ success: true, template });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to save template' });
  }
});

// Schedules & Assignments
patrolRouter.get('/pat/schedules', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'patrol.schedule.view', res)) return;
  const schedules = await listSchedules({
    date: req.query.date ? String(req.query.date) : undefined,
    status: req.query.status ? String(req.query.status) : undefined,
    allowedBuildingIds: getAllowedBuildingIds(ctx),
  });
  res.json({ success: true, schedules });
});

patrolRouter.post('/pat/schedules', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'patrol.schedule.create', res)) return;
  try {
    const schedule = createSchedule(req.body || {}, ctx.fullName);
    recordPatAudit({
      action: 'PAT_SCHEDULE_CREATED',
      title: 'Patrol scheduled',
      details: `${schedule.referenceCode} (${schedule.scheduledDate} ${schedule.startTime})`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      ipAddress: ctx.ipAddress,
    });
    if (schedule.assignedUserName) {
      await notifySafely('New Patrol Assigned', `Patrol ${schedule.referenceCode} assigned to ${schedule.assignedUserName} for ${schedule.scheduledDate} ${schedule.startTime}`, 'info', 'pat-planning');
    }
    res.json({ success: true, schedule });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to create schedule' });
  }
});

patrolRouter.get('/pat/assignments', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'patrol.schedule.view', res)) return;
  const assignments = await listAssignments(getAllowedBuildingIds(ctx));
  res.json({ success: true, assignments });
});

patrolRouter.post('/pat/schedules/:id/assignment', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  const action = String(req.body?.action || '');
  const needed: PatPermissionKey = action === 'acknowledge' ? 'patrol.execute' : 'patrol.assignment.manage';
  if (!checkPerm(ctx, needed, res)) return;
  try {
    const schedule = manageAssignment(req.params.id, req.body || {}, ctx.fullName);
    recordPatAudit({
      action: `PAT_ASSIGNMENT_${action.toUpperCase()}`,
      title: `Patrol assignment ${action}`,
      details: `${schedule.referenceCode} -> ${schedule.assignedUserName || schedule.assignedTeam || '-'}`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, schedule });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to update assignment' });
  }
});

// Executions & Checkpoint Verification
patrolRouter.get('/pat/executions', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!(ctx.isSuper || hasPatPermission('patrol.history.view', ctx.policy, ctx) || hasPatPermission('patrol.execute', ctx.policy, ctx))) {
    return res.status(403).json({ success: false, error: 'Permission denied: patrol.history.view' });
  }
  const executions = await listExecutions({
    status: req.query.status ? String(req.query.status) : undefined,
    allowedBuildingIds: getAllowedBuildingIds(ctx),
  });
  res.json({ success: true, executions });
});

patrolRouter.get('/pat/executions/:id', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!(ctx.isSuper || hasPatPermission('patrol.history.view', ctx.policy, ctx) || hasPatPermission('patrol.execute', ctx.policy, ctx))) {
    return res.status(403).json({ success: false, error: 'Permission denied' });
  }
  const detail = await getExecutionDetail(req.params.id);
  if (!detail) return res.status(404).json({ success: false, error: 'Execution not found' });
  res.json({ success: true, ...detail });
});

patrolRouter.post('/pat/executions/start', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'patrol.execute', res)) return;
  try {
    const execution = startPatrolExecution({
      ...(req.body || {}),
      guardUserId: ctx.userId,
      guardName: ctx.fullName,
    });
    recordPatAudit({
      action: 'PAT_STARTED',
      title: 'Patrol execution started',
      details: `${execution.referenceCode} by ${ctx.fullName}${execution.isLateStart ? ' (late start)' : ''}`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      severity: execution.isLateStart ? 'warning' : 'info',
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, execution });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to start patrol' });
  }
});

patrolRouter.post('/pat/executions/:id/verify-checkpoint', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'patrol.checkpoint.verify', res)) return;
  try {
    const event = verifyCheckpointVisit({
      ...(req.body || {}),
      executionId: req.params.id,
      guardUserId: ctx.userId,
      guardName: ctx.fullName,
    });
    recordPatAudit({
      action: 'PAT_CHECKPOINT_VERIFIED',
      title: 'Patrol checkpoint verified',
      details: `${event.checkpointId} via ${event.verificationMethod} (${event.result})`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      severity: event.result === 'manual_exception' ? 'warning' : 'info',
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, event });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Checkpoint verification failed' });
  }
});

patrolRouter.post('/pat/executions/:id/finish', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'patrol.execute', res)) return;
  try {
    const action = (req.body?.action || 'complete') as 'complete' | 'cancel' | 'mark_missed';
    const execution = finishPatrolExecution(req.params.id, action, req.body?.reason);
    recordPatAudit({
      action: `PAT_${execution.status.toUpperCase()}`,
      title: `Patrol ${execution.status}`,
      details: `${execution.referenceCode} (${execution.verifiedCheckpoints}/${execution.requiredCheckpoints})`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      severity: execution.status === 'missed' || execution.status === 'incomplete' ? 'warning' : 'info',
      ipAddress: ctx.ipAddress,
    });
    if (execution.status === 'missed' || execution.status === 'incomplete') {
      await notifySafely(`Patrol ${execution.status}: ${execution.referenceCode}`, `Guard: ${execution.guardName}. Verified: ${execution.verifiedCheckpoints}/${execution.requiredCheckpoints}`, 'warning', 'pat-operations');
    }
    res.json({ success: true, execution });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to finish patrol' });
  }
});

// Observations & Incident conversion
patrolRouter.get('/pat/observations', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!(ctx.isSuper || hasPatPermission('patrol.observation.create', ctx.policy, ctx) || hasPatPermission('patrol.history.view', ctx.policy, ctx))) {
    return res.status(403).json({ success: false, error: 'Permission denied' });
  }
  const observations = await listObservations(getAllowedBuildingIds(ctx));
  res.json({ success: true, observations });
});

patrolRouter.post('/pat/observations', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'patrol.observation.create', res)) return;
  try {
    const observation = createObservation({
      ...(req.body || {}),
      reportedById: ctx.userId,
      reportedByName: ctx.fullName,
    });
    recordPatAudit({
      action: 'PAT_OBSERVATION_CREATED',
      title: 'Patrol observation recorded',
      details: `${observation.referenceCode} (${observation.category}, ${observation.severity})`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      severity: observation.severity === 'critical' || observation.severity === 'high' ? 'warning' : 'info',
      ipAddress: ctx.ipAddress,
    });
    if (observation.severity === 'critical') {
      await notifySafely(`Critical Patrol Observation: ${observation.referenceCode}`, observation.description, 'critical', 'pat-observations');
    }
    res.json({ success: true, observation });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to create observation' });
  }
});

patrolRouter.post('/pat/observations/:id/convert-incident', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'patrol.observation.create', res)) return;
  try {
    const result = await convertObservationToIncident(req.params.id, { id: ctx.userId, fullName: ctx.fullName });
    recordPatAudit({
      action: 'PAT_OBSERVATION_CONVERTED_TO_INCIDENT',
      title: 'Patrol observation converted to Incident',
      details: `${result.observation.referenceCode} -> ${result.incidentRef}`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      severity: 'warning',
      ipAddress: ctx.ipAddress,
    });
    await notifySafely(`Incident Created from Patrol: ${result.incidentRef}`, `Observation ${result.observation.referenceCode} escalated to formal incident.`, 'warning', 'inc-all');
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to convert observation' });
  }
});

patrolRouter.get('/pat/reports', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx || !checkPerm(ctx, 'patrol.report.view', res)) return;
  const type = String(req.query.type || 'pat_executions');
  const rows = getPatReportData(type);
  const summary = await getPatrolDashboardSummary(getAllowedBuildingIds(ctx));
  res.json({ success: true, reportType: type, rows, summary });
});
