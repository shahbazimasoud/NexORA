import { Router, Request, Response } from 'express';
import { verifyToken } from './auth';
import { findUserById, findUserByUsername, getEffectivePolicyForUser } from './db';
import { emitSystemNotification } from './commsService';
import { getResolvedEmgPermissions, hasEmgPermission } from '../src/utils/emgPermissions';
import { isSuperAdminUser } from '../src/utils/vamPermissions';
import { EmgPermissionKey } from '../src/types/emergency';
import {
  acknowledgeEmergencyAlert,
  addDrillObservation,
  addEventTimelineNote,
  assignTeamToEvent,
  createEmergencyAlert,
  getEmergencyDashboardSummary,
  getEmgMetadataData,
  getEmgReportData,
  getEventDetail,
  importAccountabilityEstimatesFromVam,
  linkOrConvertEventToIncident,
  listAlerts,
  listAssemblyPoints,
  listCorrectiveActions,
  listDrills,
  listEvacuationRoutes,
  listEventsEmg,
  listPlans,
  listResponseTeams,
  listReviews,
  listScenarios,
  recordEmgAudit,
  reportEmergencyEvent,
  transitionEventStatus,
  transitionPlanStatus,
  updateAssignmentStatus,
  updateRouteAvailability,
  upsertAccountabilityRecord,
  upsertAssemblyPoint,
  upsertCorrectiveAction,
  upsertDrill,
  upsertEvacuationRoute,
  upsertPlan,
  upsertResponseTeam,
  upsertReview,
  upsertScenario,
} from './emergencyDb';

export const emergencyRouter = Router();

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

function checkPerm(ctx: AuthCtx, perm: EmgPermissionKey, res: Response): boolean {
  if (ctx.isSuper || hasEmgPermission(perm, ctx.policy, ctx)) return true;
  res.status(403).json({ success: false, error: `Permission denied: ${perm}` });
  return false;
}

function getAllowedBuildingIds(ctx: AuthCtx): string[] | null {
  if (ctx.isSuper || hasEmgPermission('emergency.view_all_buildings', ctx.policy, ctx)) return null;
  const ids = ctx.policy?.vamBuildingIds;
  return Array.isArray(ids) && ids.length > 0 ? ids : null;
}

// Metadata & permissions
emergencyRouter.get('/emg/metadata', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.view', res)) return;
  const meta = await getEmgMetadataData();
  return res.json({
    success: true,
    ...meta,
    permissions: getResolvedEmgPermissions(ctx.policy, ctx),
  });
});

// Dashboard
emergencyRouter.get('/emg/dashboard', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.view', res)) return;
  const summary = await getEmergencyDashboardSummary(getAllowedBuildingIds(ctx));
  return res.json({ success: true, summary });
});

// Plans
emergencyRouter.get('/emg/plans', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.view', res)) return;
  const plans = await listPlans({
    buildingId: req.query.buildingId ? String(req.query.buildingId) : undefined,
    status: req.query.status ? String(req.query.status) : undefined,
    category: req.query.category ? String(req.query.category) : undefined,
    allowedBuildingIds: getAllowedBuildingIds(ctx),
  });
  return res.json({ success: true, plans });
});

emergencyRouter.post('/emg/plans', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.manage_plans', res)) return;
  try {
    const plan = upsertPlan(req.body, ctx.fullName);
    recordEmgAudit({
      action: req.body?.id ? 'emg_plan_updated' : 'emg_plan_created',
      title: `Emergency plan saved: ${plan.referenceCode} v${plan.currentVersionNumber}`,
      details: `${plan.title} (${plan.status})`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      ipAddress: ctx.ipAddress,
    });
    return res.json({ success: true, plan });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Failed to save plan' });
  }
});

emergencyRouter.post('/emg/plans/:id/status', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.manage_plans', res)) return;
  try {
    const plan = transitionPlanStatus(String(req.params.id), req.body?.status, ctx.fullName);
    recordEmgAudit({
      action: 'emg_plan_status_changed',
      title: `Emergency plan ${plan.referenceCode} → ${plan.status}`,
      details: `v${plan.currentVersionNumber} transitioned by ${ctx.fullName}`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      ipAddress: ctx.ipAddress,
    });
    return res.json({ success: true, plan });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Status transition failed' });
  }
});

// Scenarios
emergencyRouter.get('/emg/scenarios', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.view', res)) return;
  return res.json({ success: true, scenarios: listScenarios() });
});

emergencyRouter.post('/emg/scenarios', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.manage_scenarios', res)) return;
  try {
    const scenario = upsertScenario(req.body, ctx.fullName);
    recordEmgAudit({
      action: 'emg_scenario_saved',
      title: `Scenario saved: ${scenario.referenceCode}`,
      details: `${scenario.name} (${scenario.responseMode})`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      ipAddress: ctx.ipAddress,
    });
    return res.json({ success: true, scenario });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Failed to save scenario' });
  }
});

// Assembly Points & Evacuation Routes
emergencyRouter.get('/emg/assembly-points', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.view', res)) return;
  const assemblyPoints = await listAssemblyPoints(getAllowedBuildingIds(ctx));
  return res.json({ success: true, assemblyPoints });
});

emergencyRouter.post('/emg/assembly-points', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.manage_assembly_points', res)) return;
  try {
    const assemblyPoint = upsertAssemblyPoint(req.body);
    recordEmgAudit({
      action: 'emg_assembly_point_saved',
      title: `Assembly point saved: ${assemblyPoint.referenceCode}`,
      details: assemblyPoint.name,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      ipAddress: ctx.ipAddress,
    });
    return res.json({ success: true, assemblyPoint });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Failed to save assembly point' });
  }
});

emergencyRouter.get('/emg/routes', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.view', res)) return;
  const routes = await listEvacuationRoutes(getAllowedBuildingIds(ctx));
  return res.json({ success: true, routes });
});

emergencyRouter.post('/emg/routes', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.manage_assembly_points', res)) return;
  try {
    const route = upsertEvacuationRoute(req.body, ctx.fullName);
    return res.json({ success: true, route });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Failed to save route' });
  }
});

emergencyRouter.post('/emg/routes/:id/availability', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.manage_evacuation', res)) return;
  try {
    const route = updateRouteAvailability(
      String(req.params.id),
      req.body?.availabilityStatus,
      req.body?.notes,
      ctx.fullName
    );
    recordEmgAudit({
      action: 'emg_route_availability_updated',
      title: `Evacuation route ${route.referenceCode} → ${route.availabilityStatus}`,
      details: route.notes || route.name,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      severity: route.availabilityStatus === 'blocked' ? 'warning' : 'info',
      ipAddress: ctx.ipAddress,
    });
    return res.json({ success: true, route });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Update failed' });
  }
});

// Response Teams
emergencyRouter.get('/emg/teams', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.view', res)) return;
  const teams = await listResponseTeams(getAllowedBuildingIds(ctx));
  return res.json({ success: true, teams });
});

emergencyRouter.post('/emg/teams', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.manage_response_teams', res)) return;
  try {
    const team = upsertResponseTeam(req.body);
    recordEmgAudit({
      action: 'emg_team_saved',
      title: `Response team saved: ${team.referenceCode}`,
      details: `${team.name} (${team.members.length} members)`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      ipAddress: ctx.ipAddress,
    });
    return res.json({ success: true, team });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Failed to save team' });
  }
});

// Live Emergency Events
emergencyRouter.get('/emg/events', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.view', res)) return;
  const events = await listEventsEmg({
    status: req.query.status ? String(req.query.status) : undefined,
    buildingId: req.query.buildingId ? String(req.query.buildingId) : undefined,
    activeOnly: req.query.activeOnly === 'true',
    allowedBuildingIds: getAllowedBuildingIds(ctx),
  });
  return res.json({ success: true, events });
});

emergencyRouter.get('/emg/events/:id', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.view', res)) return;
  const detail = await getEventDetail(String(req.params.id));
  if (!detail) return res.status(404).json({ success: false, error: 'Emergency event not found' });
  const allowed = getAllowedBuildingIds(ctx);
  if (allowed && !allowed.includes(detail.event.buildingId)) {
    return res.status(403).json({ success: false, error: 'Building access denied' });
  }
  return res.json({ success: true, ...detail });
});

emergencyRouter.post('/emg/events', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  const declareNow = Boolean(req.body?.declareImmediately);
  if (declareNow) {
    if (!checkPerm(ctx, 'emergency.declare', res)) return;
  } else {
    if (!checkPerm(ctx, 'emergency.report', res)) return;
  }
  try {
    const event = reportEmergencyEvent(req.body, { userId: ctx.userId, fullName: ctx.fullName });
    recordEmgAudit({
      action: declareNow ? 'emg_declared' : 'emg_reported',
      title: `${declareNow ? 'Emergency DECLARED' : 'Emergency reported'}: ${event.referenceCode}`,
      details: `${event.title} (${event.category} / ${event.severity})${event.overrideReason ? ` | OVERRIDE: ${event.overrideReason}` : ''}`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      severity: event.severity === 'critical' || event.severity === 'high' ? 'critical' : 'warning',
      ipAddress: ctx.ipAddress,
    });
    if (declareNow) {
      emitSystemNotification({
        title: `وضعیت اضطراری اعلام شد: ${event.referenceCode}`,
        body: `${event.title} (${event.severity})`,
        severity: 'critical',
        sourceModule: 'emergency_management',
        targetUserIds: [ctx.userId],
      } as any).catch(() => {});
    }
    return res.json({ success: true, event });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Failed to report emergency' });
  }
});

emergencyRouter.post('/emg/events/:id/status', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  const targetStatus = String(req.body?.status || '');
  if (targetStatus === 'active' || req.body?.isOverride) {
    if (!checkPerm(ctx, 'emergency.declare', res)) return;
  } else if (targetStatus === 'all_clear' || targetStatus === 'closed') {
    if (!checkPerm(ctx, 'emergency.declare_all_clear', res)) return;
  } else {
    if (!checkPerm(ctx, 'emergency.manage_active_events', res)) return;
  }
  try {
    const event = transitionEventStatus(String(req.params.id), targetStatus as any, req.body || {}, {
      userId: ctx.userId,
      fullName: ctx.fullName,
    });
    recordEmgAudit({
      action:
        targetStatus === 'all_clear'
          ? 'emg_all_clear'
          : targetStatus === 'closed'
            ? 'emg_closed'
            : 'emg_status_changed',
      title: `Emergency ${event.referenceCode} → ${targetStatus}`,
      details: req.body?.note || event.title,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      severity: targetStatus === 'active' ? 'critical' : 'info',
      ipAddress: ctx.ipAddress,
    });
    return res.json({ success: true, event });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Transition failed' });
  }
});

emergencyRouter.post('/emg/events/:id/timeline', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.manage_active_events', res) && !checkPerm(ctx, 'emergency.manage_accountability', res)) {
    return;
  }
  try {
    const entry = addEventTimelineNote(String(req.params.id), req.body, {
      userId: ctx.userId,
      fullName: ctx.fullName,
    });
    return res.json({ success: true, entry });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Failed to add note' });
  }
});

emergencyRouter.post('/emg/events/:id/assignments', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.manage_active_events', res)) return;
  try {
    const assignment = assignTeamToEvent(String(req.params.id), req.body, {
      userId: ctx.userId,
      fullName: ctx.fullName,
    });
    recordEmgAudit({
      action: 'emg_team_assigned',
      title: `Response team assigned: ${assignment.teamName}`,
      details: assignment.roleInEvent || '',
      actorUsername: ctx.username,
      actorRole: ctx.role,
      ipAddress: ctx.ipAddress,
    });
    return res.json({ success: true, assignment });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Assignment failed' });
  }
});

emergencyRouter.post('/emg/assignments/:id/status', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.manage_active_events', res)) return;
  try {
    const assignment = updateAssignmentStatus(String(req.params.id), req.body?.status, req.body?.notes, {
      userId: ctx.userId,
      fullName: ctx.fullName,
    });
    return res.json({ success: true, assignment });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Update failed' });
  }
});

emergencyRouter.post('/emg/events/:id/link-incident', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.review_events', res) && !checkPerm(ctx, 'emergency.manage_active_events', res)) {
    return;
  }
  try {
    const result = await linkOrConvertEventToIncident(
      String(req.params.id),
      req.body?.incidentId,
      req.body?.incidentCode,
      { userId: ctx.userId, fullName: ctx.fullName, username: ctx.username }
    );
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Incident linking failed' });
  }
});

// Alerts & Acknowledgments
emergencyRouter.get('/emg/alerts', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.view', res)) return;
  const alerts = await listAlerts({
    eventId: req.query.eventId ? String(req.query.eventId) : undefined,
    drillId: req.query.drillId ? String(req.query.drillId) : undefined,
    isDrill: req.query.isDrill === 'true' ? true : req.query.isDrill === 'false' ? false : undefined,
  });
  return res.json({ success: true, alerts });
});

emergencyRouter.post('/emg/alerts', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.send_alerts', res)) return;
  try {
    const { alert, recipientUserIds } = await createEmergencyAlert(req.body, {
      userId: ctx.userId,
      fullName: ctx.fullName,
    });
    recordEmgAudit({
      action: alert.isDrill ? 'emg_drill_alert_created' : 'emg_alert_created',
      title: `Emergency alert created: ${alert.referenceCode}`,
      details: `${alert.title} (${recipientUserIds.length} recipients)`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      severity: alert.isDrill ? 'info' : 'critical',
      ipAddress: ctx.ipAddress,
    });
    if (recipientUserIds.length > 0 && (alert.channels || []).includes('in_app')) {
      emitSystemNotification({
        title: alert.title,
        body: alert.message,
        severity: alert.isDrill ? 'info' : 'critical',
        sourceModule: 'emergency_management',
        targetUserIds: recipientUserIds,
      } as any).catch(() => {});
    }
    return res.json({ success: true, alert });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Alert creation failed' });
  }
});

emergencyRouter.post('/emg/alerts/:id/ack', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  try {
    const ack = acknowledgeEmergencyAlert(
      String(req.params.id),
      { userId: ctx.userId, fullName: ctx.fullName },
      req.body?.note,
      req.body?.clientEventId
    );
    recordEmgAudit({
      action: 'emg_alert_acknowledged',
      title: `Alert acknowledged by ${ctx.fullName}`,
      details: req.body?.note || '',
      actorUsername: ctx.username,
      actorRole: ctx.role,
      ipAddress: ctx.ipAddress,
    });
    return res.json({ success: true, ack });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Ack failed' });
  }
});

// Evacuation & People Accountability
emergencyRouter.post('/emg/events/:id/accountability/import-vam', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.manage_accountability', res)) return;
  try {
    const result = await importAccountabilityEstimatesFromVam(String(req.params.id), {
      userId: ctx.userId,
      fullName: ctx.fullName,
    });
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Import failed' });
  }
});

emergencyRouter.post('/emg/events/:id/accountability', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.manage_accountability', res)) return;
  try {
    const record = upsertAccountabilityRecord(String(req.params.id), req.body, {
      userId: ctx.userId,
      fullName: ctx.fullName,
    });
    recordEmgAudit({
      action: 'emg_accountability_confirmed',
      title: `Accountability: ${record.personName} → ${record.status}`,
      details: `Source: ${record.confirmationSource}`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      ipAddress: ctx.ipAddress,
    });
    return res.json({ success: true, record });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Failed to update accountability' });
  }
});

// Drills (strictly separated)
emergencyRouter.get('/emg/drills', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.view', res)) return;
  const drills = await listDrills(getAllowedBuildingIds(ctx));
  return res.json({ success: true, drills });
});

emergencyRouter.post('/emg/drills', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.manage_drills', res)) return;
  try {
    const drill = upsertDrill(req.body, ctx.fullName);
    recordEmgAudit({
      action: drill.status === 'completed' ? 'emg_drill_completed' : 'emg_drill_scheduled',
      title: `Drill ${drill.status}: ${drill.referenceCode}`,
      details: `${drill.title} (${drill.category})`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      ipAddress: ctx.ipAddress,
    });
    return res.json({ success: true, drill });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Failed to save drill' });
  }
});

emergencyRouter.post('/emg/drills/:id/observations', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.manage_drills', res)) return;
  try {
    const result = addDrillObservation(String(req.params.id), req.body, ctx.fullName);
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Failed to record observation' });
  }
});

// Post-Emergency Reviews & Corrective Actions
emergencyRouter.get('/emg/reviews', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.view', res)) return;
  return res.json({ success: true, reviews: listReviews() });
});

emergencyRouter.post('/emg/reviews', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.review_events', res)) return;
  try {
    const review = upsertReview(req.body, ctx.fullName);
    recordEmgAudit({
      action: 'emg_review_saved',
      title: `Post-emergency review saved: ${review.eventCode || review.eventId}`,
      details: review.status,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      ipAddress: ctx.ipAddress,
    });
    return res.json({ success: true, review });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Failed to save review' });
  }
});

emergencyRouter.get('/emg/corrective-actions', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.view', res)) return;
  return res.json({ success: true, correctiveActions: listCorrectiveActions() });
});

emergencyRouter.post('/emg/corrective-actions', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.manage_corrective_actions', res)) return;
  try {
    const correctiveAction = upsertCorrectiveAction(req.body, ctx.fullName);
    recordEmgAudit({
      action: correctiveAction.status === 'closed' ? 'emg_ca_closed' : 'emg_ca_saved',
      title: `Corrective action ${correctiveAction.referenceCode} (${correctiveAction.status})`,
      details: correctiveAction.title,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      ipAddress: ctx.ipAddress,
    });
    return res.json({ success: true, correctiveAction });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Failed to save corrective action' });
  }
});

// Reports
emergencyRouter.get('/emg/reports/:type', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'emergency.view_reports', res)) return;
  const rows = getEmgReportData(String(req.params.type));
  return res.json({ success: true, rows });
});
