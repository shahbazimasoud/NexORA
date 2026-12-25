import { Router, Request, Response } from 'express';
import QRCode from 'qrcode';
import { verifyToken } from './auth';
import { findUserById, findUserByUsername, getEffectivePolicyForUser } from './db';
import { emitSystemNotification } from './commsService';
import { hasVamPermission, getResolvedVamPermissions, isSuperAdminUser } from '../src/utils/vamPermissions';
import { VamPermissionKey } from '../src/types/visitor';
import {
  archivePerson,
  createExceptionalAuthorization,
  createPerson,
  createRestriction,
  createVisitRequest,
  decideVisitRequest,
  deleteBuilding,
  findDuplicatePersons,
  getDashboardSummary,
  getPassForRequest,
  getPersonDetails,
  getVamMetadataData,
  importPersonsBatch,
  listEvents,
  listExceptionalAuthorizations,
  listPersons,
  listRestrictionHistory,
  listRestrictions,
  listVehicles,
  listVisitRequests,
  recordVamAudit,
  recordVehicleAccess,
  registerVisitorEntry,
  registerVisitorExit,
  reissueAccessPass,
  saveVehicle,
  saveWorkflowConfig,
  transitionRestriction,
  updatePerson,
  updateVisitRequest,
  upsertBuilding,
  verifyQrOrReferenceToken,
} from './visitorDb';

export const visitorRouter = Router();

interface VamAuthCtx {
  userId: string;
  username: string;
  fullName: string;
  role: string;
  policy: any;
  isSuper: boolean;
  ipAddress: string;
}

async function resolveAuth(req: Request, res: Response): Promise<VamAuthCtx | null> {
  const rawIp =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.socket.remoteAddress ||
    '127.0.0.1';
  const ipAddress = rawIp.replace(/^::ffff:/, '') || '127.0.0.1';

  const authHeader = (req.headers.authorization as string) || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    res.status(401).json({ success: false, error: 'Authentication required' });
    return null;
  }

  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ success: false, error: 'Invalid or expired session token' });
    return null;
  }

  const userRecord = (await findUserById(payload.userId)) || (await findUserByUsername(payload.username));
  if (userRecord && userRecord.status === 'disabled') {
    res.status(403).json({ success: false, error: 'Account disabled' });
    return null;
  }

  const policy = await getEffectivePolicyForUser(userRecord || payload);
  const isSuper = isSuperAdminUser(userRecord || payload, policy);

  return {
    userId: userRecord?.id || payload.userId,
    username: userRecord?.username || payload.username,
    fullName: userRecord?.fullName || payload.fullName || payload.username,
    role: userRecord?.role || payload.role || 'User',
    policy,
    isSuper,
    ipAddress,
  };
}

function checkPerm(ctx: VamAuthCtx, perm: VamPermissionKey, res: Response): boolean {
  if (ctx.isSuper || hasVamPermission(perm, ctx.policy, { username: ctx.username, role: ctx.role })) {
    return true;
  }
  res.status(403).json({
    success: false,
    error: `Forbidden: Missing required permission (${perm})`,
  });
  return false;
}

function getAllowedBuildingIds(ctx: VamAuthCtx): string[] | undefined {
  if (ctx.isSuper) return undefined;
  const list = ctx.policy?.vamBuildingIds;
  return Array.isArray(list) && list.length > 0 ? list : undefined;
}

// ------------------------------------------------------------------------------
// Metadata, Buildings & Workflow Config
// ------------------------------------------------------------------------------
visitorRouter.get('/vam/metadata', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  try {
    const data = await getVamMetadataData();
    res.json({
      success: true,
      ...data,
      permissions: getResolvedVamPermissions(ctx.policy, { username: ctx.username, role: ctx.role }),
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed loading VAM metadata' });
  }
});

visitorRouter.put('/vam/workflow-config', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!ctx.isSuper && !checkPerm(ctx, 'visit_request.approve', res)) return;
  try {
    const updated = saveWorkflowConfig(req.body || {}, ctx.username);
    await recordVamAudit({
      action: 'VAM_WORKFLOW_CONFIG_UPDATED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: updated.organizationId,
      status: 'success',
      details: `Approval stages updated (host=${updated.requireHostApproval}, dept=${updated.requireDepartmentApproval}, sec=${updated.requireSecurityApproval})`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, config: updated });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed updating workflow config' });
  }
});

visitorRouter.post('/vam/buildings', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!ctx.isSuper) {
    res.status(403).json({ success: false, error: 'Only administrators can manage buildings' });
    return;
  }
  try {
    const isUpdate = Boolean(req.body?.id);
    const bldg = upsertBuilding(req.body || {});
    await recordVamAudit({
      action: isUpdate ? 'VAM_BUILDING_UPDATED' : 'VAM_BUILDING_CREATED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: bldg.name,
      targetId: bldg.id,
      buildingName: bldg.name,
      status: 'success',
      details: `${isUpdate ? 'Updated' : 'Created'} building: ${bldg.name} (${bldg.code}) active=${bldg.isActive}`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, building: bldg });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed saving building' });
  }
});

visitorRouter.delete('/vam/buildings/:id', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!ctx.isSuper) {
    res.status(403).json({ success: false, error: 'Only administrators can delete buildings' });
    return;
  }
  try {
    const removed = deleteBuilding(req.params.id);
    await recordVamAudit({
      action: 'VAM_BUILDING_DELETED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: removed.name,
      targetId: removed.id,
      status: 'success',
      details: `Deleted building: ${removed.name} (${removed.code})`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, building: removed });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({ success: false, error: err?.message || 'Failed deleting building' });
  }
});

// ------------------------------------------------------------------------------
// Dashboard Summary
// ------------------------------------------------------------------------------
visitorRouter.get('/vam/dashboard', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  const canViewAny =
    ctx.isSuper ||
    hasVamPermission('visit_request.view', ctx.policy, ctx) ||
    hasVamPermission('visit_presence.view', ctx.policy, ctx) ||
    hasVamPermission('visitor.view', ctx.policy, ctx);
  if (!canViewAny) {
    res.status(403).json({ success: false, error: 'Forbidden' });
    return;
  }
  const canViewSensitive = ctx.isSuper || hasVamPermission('visitor.view_sensitive_fields', ctx.policy, ctx);
  const summary = getDashboardSummary({
    dateFrom: req.query.dateFrom as string,
    dateTo: req.query.dateTo as string,
    localToday: req.query.localToday as string,
    buildingId: req.query.buildingId as string,
    departmentId: req.query.departmentId as string,
    host: req.query.host as string,
    status: req.query.status as string,
    allowedBuildingIds: getAllowedBuildingIds(ctx),
    canViewSensitive,
  });
  res.json({ success: true, summary });
});

// ------------------------------------------------------------------------------
// Persons / Visitors Registry
// ------------------------------------------------------------------------------
visitorRouter.get('/vam/persons', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'visitor.view', res)) return;
  const canViewSensitive = ctx.isSuper || hasVamPermission('visitor.view_sensitive_fields', ctx.policy, ctx);
  const persons = listPersons({
    search: req.query.search as string,
    category: req.query.category as string,
    includeArchived: req.query.includeArchived === 'true',
    canViewSensitive,
  });
  res.json({ success: true, persons });
});

visitorRouter.post('/vam/persons/search-duplicates', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'visitor.view', res)) return;
  const matches = findDuplicatePersons(req.body || {});
  res.json({ success: true, matches });
});

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Protect Excel / LibreOffice against CSV formula injection
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

visitorRouter.get('/vam/persons/export', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'visitor.view', res)) return;

  const format = String(req.query.format || 'csv').toLowerCase() === 'json' ? 'json' : 'csv';
  const includeArchived = req.query.includeArchived === 'true';
  const canViewSensitive = ctx.isSuper || hasVamPermission('visitor.view_sensitive_fields', ctx.policy, ctx);
  const persons = listPersons({
    search: req.query.search as string,
    category: req.query.category as string,
    includeArchived,
    canViewSensitive,
  });

  const dateStamp = new Date().toISOString().slice(0, 10);

  try {
    await recordVamAudit({
      action: 'VAM_PERSONS_EXPORTED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: `persons.${format}`,
      status: 'success',
      details: `Exported ${persons.length} person record(s) as ${format.toUpperCase()} (sensitive=${canViewSensitive}, archived=${includeArchived})`,
      ipAddress: ctx.ipAddress,
    });
  } catch {
    // Non-fatal: still return the export file
  }

  if (format === 'json') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="nexora-persons-${dateStamp}.json"`);
    res.send(
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          count: persons.length,
          includeArchived,
          sensitiveIncluded: canViewSensitive,
          persons: persons.map((p) => ({
            fullName: p.fullName,
            idType: p.idType,
            nationalId: p.nationalId || '',
            phone: p.phone || '',
            company: p.company || '',
            category: p.category,
            notes: p.notes || '',
            totalVisits: p.totalVisits ?? 0,
            lastVisitDate: p.lastVisitDate || null,
            hasActiveRestriction: Boolean(p.hasActiveRestriction),
            isArchived: Boolean(p.isArchived),
          })),
        },
        null,
        2
      )
    );
    return;
  }

  const headers = [
    'fullName',
    'idType',
    'nationalId',
    'phone',
    'company',
    'category',
    'notes',
    'totalVisits',
    'lastVisitDate',
    'hasActiveRestriction',
    'isArchived',
  ];
  const lines = [headers.join(',')];
  for (const p of persons) {
    lines.push(
      [
        p.fullName,
        p.idType,
        p.nationalId || '',
        p.phone || '',
        p.company || '',
        p.category,
        p.notes || '',
        p.totalVisits ?? 0,
        p.lastVisitDate || '',
        p.hasActiveRestriction ? 'true' : 'false',
        p.isArchived ? 'true' : 'false',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  const csvBody = '\uFEFF' + lines.join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="nexora-persons-${dateStamp}.csv"`);
  res.send(csvBody);
});

visitorRouter.post('/vam/persons/import', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'visitor.create', res)) return;

  const rawRows = req.body?.persons;
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    res.status(400).json({ success: false, error: 'No person records provided for import' });
    return;
  }

  const canEdit = ctx.isSuper || hasVamPermission('visitor.edit', ctx.policy, ctx);
  const canViewSensitive = ctx.isSuper || hasVamPermission('visitor.view_sensitive_fields', ctx.policy, ctx);
  const updateExisting = Boolean(req.body?.updateExisting && canEdit);

  try {
    const result = importPersonsBatch(rawRows, {
      updateExisting,
      actorId: ctx.userId,
      canViewSensitive,
      canEdit,
    });

    await recordVamAudit({
      action: 'VAM_PERSONS_IMPORTED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: 'persons_import',
      status: 'success',
      details: `Imported persons: created=${result.created}, updated=${result.updated}, skipped=${result.skipped}, errors=${result.errors.length} (updateExisting=${updateExisting})`,
      ipAddress: ctx.ipAddress,
    });

    res.json({ success: true, result });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed importing persons' });
  }
});

visitorRouter.get('/vam/persons/:id', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'visitor.view', res)) return;
  const canViewSensitive = ctx.isSuper || hasVamPermission('visitor.view_sensitive_fields', ctx.policy, ctx);
  const canViewReason = ctx.isSuper || hasVamPermission('access_restriction.view_reason', ctx.policy, ctx);
  const canViewVisits = ctx.isSuper || hasVamPermission('visit_request.view', ctx.policy, ctx);
  const allowedBuildings = getAllowedBuildingIds(ctx);
  const data = getPersonDetails(req.params.id, canViewSensitive, canViewReason);
  if (!data) {
    res.status(404).json({ success: false, error: 'Person not found' });
    return;
  }
  const visits = canViewVisits
    ? (allowedBuildings
        ? data.visits.filter((v) => allowedBuildings.includes(v.buildingId))
        : data.visits)
    : [];
  res.json({ success: true, ...data, visits });
});

visitorRouter.post('/vam/persons', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'visitor.create', res)) return;
  try {
    const canViewSensitive = ctx.isSuper || hasVamPermission('visitor.view_sensitive_fields', ctx.policy, ctx);
    const person = createPerson(req.body || {}, ctx.userId, canViewSensitive);
    await recordVamAudit({
      action: 'VAM_PERSON_CREATED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: person.fullName,
      targetId: person.id,
      status: 'success',
      details: `Registered person record: ${person.fullName} (${person.category})`,
      ipAddress: ctx.ipAddress,
    });
    res.status(201).json({ success: true, person });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({
      success: false,
      error: err?.message || 'Failed creating person',
      existingPersonId: err?.existingPersonId,
    });
  }
});

visitorRouter.put('/vam/persons/:id', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'visitor.edit', res)) return;
  try {
    const canViewSensitive = ctx.isSuper || hasVamPermission('visitor.view_sensitive_fields', ctx.policy, ctx);
    const { before, after } = updatePerson(req.params.id, req.body || {}, canViewSensitive);
    await recordVamAudit({
      action: 'VAM_PERSON_UPDATED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: after.fullName,
      targetId: after.id,
      status: 'success',
      details: `Updated person profile: ${after.fullName}`,
      ipAddress: ctx.ipAddress,
      before: { fullName: before.fullName, company: before.company, category: before.category },
      after: { fullName: after.fullName, company: after.company, category: after.category },
    });
    res.json({ success: true, person: after });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed updating person' });
  }
});

visitorRouter.delete('/vam/persons/:id', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'visitor.delete', res)) return;
  try {
    const archived = archivePerson(req.params.id);
    await recordVamAudit({
      action: 'VAM_PERSON_ARCHIVED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: archived.fullName,
      targetId: archived.id,
      status: 'success',
      details: `Archived person record (history preserved): ${archived.fullName}`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, person: archived });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed archiving person' });
  }
});

// ------------------------------------------------------------------------------
// Visit Requests, Approvals & Secure QR Passes
// ------------------------------------------------------------------------------
visitorRouter.get('/vam/requests', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'visit_request.view', res)) return;
  const canViewSensitive = ctx.isSuper || hasVamPermission('visitor.view_sensitive_fields', ctx.policy, ctx);
  const requests = listVisitRequests({
    status: req.query.status as string,
    buildingId: req.query.buildingId as string,
    departmentId: req.query.departmentId as string,
    hostName: req.query.host as string,
    date: req.query.date as string,
    dateFrom: req.query.dateFrom as string,
    dateTo: req.query.dateTo as string,
    search: req.query.search as string,
    allowedBuildingIds: getAllowedBuildingIds(ctx),
    canViewSensitive,
  });
  res.json({ success: true, requests });
});

visitorRouter.post('/vam/requests', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  const isUnscheduled = Boolean(req.body?.isUnscheduled);
  if (isUnscheduled) {
    if (!checkPerm(ctx, 'visit_entry.register', res)) return;
  } else {
    if (!checkPerm(ctx, 'visit_request.create', res)) return;
  }
  try {
    const canViewSensitive = ctx.isSuper || hasVamPermission('visitor.view_sensitive_fields', ctx.policy, ctx);
    const result = createVisitRequest(
      req.body || {},
      { id: ctx.userId, fullName: ctx.fullName },
      canViewSensitive
    );

    let passOut = result.pass;
    if (passOut?.rawToken) {
      const qrDataUrl = await QRCode.toDataURL(passOut.rawToken, { width: 280, margin: 2 });
      passOut = { ...passOut, qrDataUrl } as any;
    }

    await recordVamAudit({
      action: isUnscheduled ? 'VAM_UNSCHEDULED_VISIT_CREATED' : 'VAM_VISIT_REQUEST_CREATED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: result.request.referenceCode,
      targetId: result.request.id,
      buildingName: result.request.buildingName,
      status: 'success',
      details: `Visit request ${result.request.referenceCode} for ${result.request.personName} to ${result.request.buildingName} (${result.request.visitDate})`,
      ipAddress: ctx.ipAddress,
    });

    await emitSystemNotification({
      category: 'system_alert',
      severity: result.request.hasActiveRestriction ? 'warning' : 'info',
      senderName: 'NEXORA Visitor Management',
      senderRole: 'Access Control',
      title: `درخواست ملاقات جدید: ${result.request.referenceCode}`,
      titleEn: `New Visit Request: ${result.request.referenceCode}`,
      body: `مراجع: ${result.request.personName} | ساختمان: ${result.request.buildingName} | تاریخ: ${result.request.visitDate}`,
      bodyEn: `Visitor: ${result.request.personName} | Building: ${result.request.buildingName} | Date: ${result.request.visitDate}`,
      linkedEntityType: 'visit_request',
      linkedEntityId: result.request.id,
      linkedEntityName: result.request.referenceCode,
      actionTab: 'vam-requests',
      skipEmail: true,
    });

    res.status(201).json({ success: true, request: result.request, pass: passOut });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed creating visit request' });
  }
});

visitorRouter.put('/vam/requests/:id', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;

  const canApprove = ctx.isSuper || hasVamPermission('visit_request.approve', ctx.policy, ctx);
  const canCreate = ctx.isSuper || hasVamPermission('visit_request.create', ctx.policy, ctx);
  if (!canApprove && !canCreate) {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Missing required permission (visit_request.create or visit_request.approve)',
    });
    return;
  }

  // Verify existing request building scope and ownership for non-approvers
  const allowedBuildings = getAllowedBuildingIds(ctx);
  const existingList = listVisitRequests({
    canViewSensitive: false,
    allowedBuildingIds: allowedBuildings,
  });
  const existing = existingList.find((v) => v.id === req.params.id);
  if (!existing) {
    res.status(404).json({ success: false, error: 'Visit request not found or outside authorized building scope' });
    return;
  }
  const canEditPerson = hasVamPermission('visitor.edit', ctx.policy, ctx);
  if (!canApprove && existing.createdBy !== ctx.userId && !canEditPerson) {
    res.status(403).json({
      success: false,
      error: 'Forbidden: You do not have permission to edit this visit request',
    });
    return;
  }
  if (allowedBuildings && req.body?.buildingId && !allowedBuildings.includes(String(req.body.buildingId))) {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Target building is outside your authorized scope',
    });
    return;
  }

  try {
    const canViewSensitive = ctx.isSuper || hasVamPermission('visitor.view_sensitive_fields', ctx.policy, ctx);
    const { before, after } = updateVisitRequest(
      req.params.id,
      req.body || {},
      { id: ctx.userId, fullName: ctx.fullName },
      canViewSensitive
    );
    await recordVamAudit({
      action: 'VAM_VISIT_REQUEST_UPDATED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: after.referenceCode,
      targetId: after.id,
      buildingName: after.buildingName,
      status: 'success',
      details: `Updated visit request ${after.referenceCode} (${after.visitDate} ${after.expectedArrival}-${after.expectedDeparture})`,
      ipAddress: ctx.ipAddress,
      before: {
        visitDate: before.visitDate,
        expectedArrival: before.expectedArrival,
        expectedDeparture: before.expectedDeparture,
        buildingId: before.buildingId,
        hostName: before.hostName,
      },
      after: {
        visitDate: after.visitDate,
        expectedArrival: after.expectedArrival,
        expectedDeparture: after.expectedDeparture,
        buildingId: after.buildingId,
        hostName: after.hostName,
      },
    });
    res.json({ success: true, request: after });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({ success: false, error: err?.message || 'Failed updating visit request' });
  }
});

visitorRouter.post('/vam/requests/:id/decide', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  const decision = String(req.body?.decision || '');
  if (!['approved', 'rejected', 'cancelled'].includes(decision)) {
    res.status(400).json({ success: false, error: 'Invalid decision' });
    return;
  }
  const requiredPerm: VamPermissionKey =
    decision === 'approved'
      ? 'visit_request.approve'
      : decision === 'rejected'
      ? 'visit_request.reject'
      : 'visit_request.cancel';
  if (!checkPerm(ctx, requiredPerm, res)) return;

  try {
    const canViewSensitive = ctx.isSuper || hasVamPermission('visitor.view_sensitive_fields', ctx.policy, ctx);
    const result = decideVisitRequest(
      req.params.id,
      decision as any,
      req.body?.comment,
      { id: ctx.userId, fullName: ctx.fullName },
      canViewSensitive
    );
    let passOut = result.pass;
    if (passOut?.rawToken) {
      const qrDataUrl = await QRCode.toDataURL(passOut.rawToken, { width: 280, margin: 2 });
      passOut = { ...passOut, qrDataUrl } as any;
    }

    await recordVamAudit({
      action: `VAM_VISIT_REQUEST_${decision.toUpperCase()}`,
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: result.request.referenceCode,
      targetId: result.request.id,
      buildingName: result.request.buildingName,
      status: 'success',
      details: `Visit ${result.request.referenceCode} ${decision} by ${ctx.fullName}${req.body?.comment ? `: ${req.body.comment}` : ''}`,
      ipAddress: ctx.ipAddress,
    });

    await emitSystemNotification({
      category: 'system_alert',
      severity: decision === 'rejected' ? 'warning' : 'info',
      senderName: 'NEXORA Visitor Management',
      senderRole: 'Access Control',
      title: `وضعیت درخواست ${result.request.referenceCode}: ${decision === 'approved' ? 'تایید شد' : decision === 'rejected' ? 'رد شد' : 'لغو شد'}`,
      titleEn: `Visit Request ${result.request.referenceCode}: ${decision.toUpperCase()}`,
      body: `مراجع: ${result.request.personName} | ساختمان: ${result.request.buildingName}`,
      bodyEn: `Visitor: ${result.request.personName} | Building: ${result.request.buildingName}`,
      linkedEntityType: 'visit_request',
      linkedEntityId: result.request.id,
      linkedEntityName: result.request.referenceCode,
      actionTab: 'vam-requests',
      skipEmail: true,
    });

    res.json({ success: true, request: result.request, pass: passOut });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed processing decision' });
  }
});

visitorRouter.get('/vam/requests/:id/pass', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'visit_request.view', res)) return;
  const pass = getPassForRequest(req.params.id);
  if (!pass) {
    res.status(404).json({ success: false, error: 'No access pass issued for this visit' });
    return;
  }
  res.json({ success: true, pass });
});

visitorRouter.post('/vam/requests/:id/pass/reissue', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'visit_request.approve', res)) return;
  try {
    const pass = reissueAccessPass(req.params.id, ctx.userId);
    const qrDataUrl = await QRCode.toDataURL(pass.rawToken, { width: 280, margin: 2 });
    await recordVamAudit({
      action: 'VAM_ACCESS_PASS_ISSUED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: pass.referenceCode,
      targetId: pass.id,
      buildingName: pass.authorizedBuildingName,
      status: 'success',
      details: `Issued/rotated secure QR access pass (${pass.tokenPreview})`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, pass: { ...pass, qrDataUrl } });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({ success: false, error: err?.message || 'Failed issuing pass' });
  }
});

// ------------------------------------------------------------------------------
// Guard Operations: QR Verification, Entry, Exit, History
// ------------------------------------------------------------------------------
visitorRouter.post('/vam/verify-pass', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'visit_entry.register', res)) return;
  try {
    const canViewSensitive = ctx.isSuper || hasVamPermission('visitor.view_sensitive_fields', ctx.policy, ctx);
    const result = verifyQrOrReferenceToken(
      req.body?.token,
      req.body?.buildingId,
      { id: ctx.userId, fullName: ctx.fullName, ipAddress: ctx.ipAddress },
      canViewSensitive
    );
    await recordVamAudit({
      action: result.valid ? 'VAM_QR_VALIDATED' : 'VAM_QR_VALIDATION_FAILED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: result.request?.referenceCode || 'UNKNOWN_TOKEN',
      status: result.valid ? 'success' : 'denied',
      severity: result.reason === 'restricted' ? 'critical' : result.valid ? 'info' : 'warning',
      details: result.message,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Verification failed' });
  }
});

visitorRouter.post('/vam/entry', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'visit_entry.register', res)) return;
  try {
    const canViewSensitive = ctx.isSuper || hasVamPermission('visitor.view_sensitive_fields', ctx.policy, ctx);
    const result = registerVisitorEntry(
      req.body || {},
      { id: ctx.userId, fullName: ctx.fullName, ipAddress: ctx.ipAddress },
      canViewSensitive
    );
    await recordVamAudit({
      action: result.event.isManualCorrection ? 'VAM_MANUAL_ENTRY_CORRECTION' : 'VAM_VISITOR_ENTRY',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: `${result.request.referenceCode} (${result.request.personName})`,
      targetId: result.request.id,
      buildingName: result.request.buildingName,
      status: result.plateMismatch ? 'warning' : 'success',
      severity: result.plateMismatch ? 'warning' : 'info',
      details: result.event.details || 'Visitor entry registered',
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    await recordVamAudit({
      action: 'VAM_VISITOR_ENTRY_DENIED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: req.body?.visitRequestId || 'unknown',
      status: 'denied',
      severity: 'critical',
      details: err?.message || 'Entry denied',
      ipAddress: ctx.ipAddress,
    });
    res.status(err?.statusCode || 400).json({
      success: false,
      error: err?.message || 'Failed registering entry',
      operationalAction: err?.operationalAction,
    });
  }
});

visitorRouter.post('/vam/exit', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'visit_exit.register', res)) return;
  try {
    const canViewSensitive = ctx.isSuper || hasVamPermission('visitor.view_sensitive_fields', ctx.policy, ctx);
    const result = registerVisitorExit(
      req.body || {},
      { id: ctx.userId, fullName: ctx.fullName, ipAddress: ctx.ipAddress },
      canViewSensitive
    );
    await recordVamAudit({
      action: result.event.isManualCorrection ? 'VAM_MANUAL_EXIT_CORRECTION' : 'VAM_VISITOR_EXIT',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: `${result.request.referenceCode} (${result.request.personName})`,
      targetId: result.request.id,
      buildingName: result.request.buildingName,
      status: 'success',
      details: result.event.details || 'Visitor exit registered',
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed registering exit' });
  }
});

visitorRouter.get('/vam/events', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  const vehicleOnly = req.query.vehicleOnly === 'true';
  if (vehicleOnly) {
    if (!checkPerm(ctx, 'visitor_vehicle.history.view', res)) return;
  } else {
    if (!checkPerm(ctx, 'visit_history.view', res)) return;
  }
  const events = listEvents({
    eventType: req.query.eventType as string,
    buildingId: req.query.buildingId as string,
    vehicleOnly,
    search: req.query.search as string,
    limit: Number(req.query.limit || 250),
  });
  res.json({ success: true, events });
});

// ------------------------------------------------------------------------------
// Access Restrictions & Exceptional Authorizations
// ------------------------------------------------------------------------------
visitorRouter.get('/vam/restrictions', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'access_restriction.view', res)) return;
  const canViewReason = ctx.isSuper || hasVamPermission('access_restriction.view_reason', ctx.policy, ctx);
  const restrictions = listRestrictions({
    status: req.query.status as string,
    search: req.query.search as string,
    canViewReason,
  });
  res.json({ success: true, restrictions, canViewReason });
});

visitorRouter.get('/vam/restrictions/history', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'access_restriction.view', res)) return;
  const canViewReason = ctx.isSuper || hasVamPermission('access_restriction.view_reason', ctx.policy, ctx);
  res.json({
    success: true,
    history: listRestrictionHistory(canViewReason),
    exceptions: listExceptionalAuthorizations(),
  });
});

visitorRouter.post('/vam/restrictions', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'access_restriction.create', res)) return;
  try {
    const canApprove = ctx.isSuper || hasVamPermission('access_restriction.approve', ctx.policy, ctx);
    const canViewReason = ctx.isSuper || hasVamPermission('access_restriction.view_reason', ctx.policy, ctx);
    const restriction = createRestriction(
      { ...req.body, autoApprove: Boolean(req.body?.autoApprove && canApprove) },
      { id: ctx.userId, fullName: ctx.fullName },
      canViewReason
    );
    await recordVamAudit({
      action: 'VAM_RESTRICTION_CREATED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: restriction.personName || restriction.personId,
      targetId: restriction.id,
      status: 'success',
      severity: 'warning',
      // Never write confidential HR reason text into general audit summary
      details: `Access restriction created (${restriction.restrictionType}, scope=${restriction.scope}, status=${restriction.status})`,
      ipAddress: ctx.ipAddress,
    });
    await emitSystemNotification({
      category: 'system_alert',
      severity: 'warning',
      senderName: 'NEXORA Security Management',
      senderRole: 'Access Restriction Engine',
      title: `ثبت محدودیت دسترسی: ${restriction.personName}`,
      titleEn: `Access Restriction Created: ${restriction.personName}`,
      body: `نوع: ${restriction.restrictionType} | محدوده: ${restriction.scope} | وضعیت: ${restriction.status}`,
      bodyEn: `Type: ${restriction.restrictionType} | Scope: ${restriction.scope} | Status: ${restriction.status}`,
      linkedEntityType: 'access_restriction',
      linkedEntityId: restriction.id,
      linkedEntityName: restriction.personName,
      actionTab: 'vam-restrictions',
      skipEmail: true,
    });
    res.status(201).json({ success: true, restriction });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed creating restriction' });
  }
});

visitorRouter.post('/vam/restrictions/:id/transition', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  const action = String(req.body?.action || '') as 'approve' | 'suspend' | 'resume' | 'cancel' | 'extend';
  const permMap: Record<string, VamPermissionKey> = {
    approve: 'access_restriction.approve',
    suspend: 'access_restriction.suspend',
    resume: 'access_restriction.suspend',
    cancel: 'access_restriction.cancel',
    extend: 'access_restriction.edit',
  };
  if (!permMap[action]) {
    res.status(400).json({ success: false, error: 'Invalid transition action' });
    return;
  }
  if (!checkPerm(ctx, permMap[action], res)) return;
  try {
    const canViewReason = ctx.isSuper || hasVamPermission('access_restriction.view_reason', ctx.policy, ctx);
    const restriction = transitionRestriction(
      req.params.id,
      action,
      { endDate: req.body?.endDate, notes: req.body?.notes },
      { id: ctx.userId, fullName: ctx.fullName },
      canViewReason
    );
    await recordVamAudit({
      action: `VAM_RESTRICTION_${action.toUpperCase()}`,
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: restriction.personName || restriction.personId,
      targetId: restriction.id,
      status: 'success',
      severity: 'warning',
      details: `Access restriction ${action} -> status=${restriction.status}`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, restriction });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed updating restriction' });
  }
});

visitorRouter.post('/vam/restrictions/:id/exception', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'access_restriction.exception_authorize', res)) return;
  try {
    const auth = createExceptionalAuthorization(
      { ...(req.body || {}), restrictionId: req.params.id },
      { id: ctx.userId, fullName: ctx.fullName, ipAddress: ctx.ipAddress }
    );
    await recordVamAudit({
      action: 'VAM_EXCEPTIONAL_ACCESS_AUTHORIZED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: auth.personName || auth.personId,
      targetId: auth.id,
      buildingName: auth.buildingName,
      status: 'warning',
      severity: 'warning',
      details: `Exceptional access granted for ${auth.buildingName} until ${auth.validUntil}`,
      ipAddress: ctx.ipAddress,
    });
    await emitSystemNotification({
      category: 'system_alert',
      severity: 'warning',
      senderName: 'NEXORA Security Management',
      senderRole: 'Exceptional Access',
      title: `صدور مجوز ورود استثنایی: ${auth.personName}`,
      titleEn: `Exceptional Access Authorized: ${auth.personName}`,
      body: `ساختمان: ${auth.buildingName} | هدف: ${auth.purpose}`,
      bodyEn: `Building: ${auth.buildingName} | Purpose: ${auth.purpose}`,
      linkedEntityType: 'exception_auth',
      linkedEntityId: auth.id,
      linkedEntityName: auth.personName,
      actionTab: 'vam-restrictions',
      skipEmail: true,
    });
    res.status(201).json({ success: true, authorization: auth });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed authorizing exceptional access' });
  }
});

// ------------------------------------------------------------------------------
// Visitor Vehicles
// ------------------------------------------------------------------------------
visitorRouter.get('/vam/vehicles', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'visitor_vehicle.view', res)) return;
  res.json({ success: true, vehicles: listVehicles(req.query.search as string) });
});

visitorRouter.post('/vam/vehicles', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'visitor_vehicle.create', res)) return;
  try {
    const vehicle = saveVehicle(req.body || {}, ctx.userId);
    await recordVamAudit({
      action: 'VAM_VEHICLE_REGISTERED',
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: vehicle.licensePlate,
      targetId: vehicle.id,
      status: 'success',
      details: `Registered visitor vehicle: ${vehicle.licensePlate} (${vehicle.makeModel || '-'})`,
      ipAddress: ctx.ipAddress,
    });
    res.status(201).json({ success: true, vehicle });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed saving vehicle' });
  }
});

visitorRouter.put('/vam/vehicles/:id', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'visitor_vehicle.edit', res)) return;
  try {
    const vehicle = saveVehicle({ ...(req.body || {}), id: req.params.id }, ctx.userId);
    res.json({ success: true, vehicle });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed updating vehicle' });
  }
});

visitorRouter.post('/vam/vehicles/:id/access', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  const dir = req.body?.direction === 'exit' ? 'exit' : 'entry';
  if (!checkPerm(ctx, dir === 'entry' ? 'visit_entry.register' : 'visit_exit.register', res)) return;
  try {
    const result = recordVehicleAccess(
      { ...(req.body || {}), vehicleId: req.params.id, direction: dir },
      { id: ctx.userId, fullName: ctx.fullName, ipAddress: ctx.ipAddress }
    );
    await recordVamAudit({
      action: result.plateMismatch ? 'VAM_VEHICLE_PLATE_MISMATCH' : `VAM_VEHICLE_${dir.toUpperCase()}`,
      actorId: ctx.userId,
      actorUsername: ctx.username,
      actorName: ctx.fullName,
      actorRole: ctx.role,
      target: result.event.expectedPlate || req.params.id,
      status: result.plateMismatch ? 'warning' : 'success',
      severity: result.plateMismatch ? 'warning' : 'info',
      details: result.event.details || `Vehicle ${dir}`,
      ipAddress: ctx.ipAddress,
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed recording vehicle access' });
  }
});
