import { Router, Request, Response } from 'express';
import { verifyToken } from './auth';
import {
  addPortalAuditLog,
  findUserById,
  findUserByUsername,
  getEffectivePolicyForUser,
  getUserGroups,
} from './db';
import {
  getSharedOrgMetadata,
  getWfSlice,
  listUnifiedDirectoryUsers,
  makeWfId,
  nowIso,
  persistWfStore,
} from './workflowDb';
import {
  annotateInstanceForActor,
  buildWfActorFromPolicy,
  canActorViewInstance,
  createDelegation,
  hasWfPerm,
  initiateWorkflow,
  migrateInstancePolicy,
  performWorkflowAction,
  queryMyWork,
  revokeDelegation,
  updateOperationalStatus,
  updateUserOrgAssignment,
  WfActor,
  WfError,
} from './workflowEngine';
import {
  MyWorkViewKey,
  WfAdAttributeMapping,
  WfApprovalPolicy,
  WfSlaConfig,
  WfStageConfig,
  WfTask,
  WfWorkflowDefinition,
  WfWorkflowVersion,
} from '../src/types/workflow';

export const workflowRouter = Router();

async function authenticateWfRequest(req: Request): Promise<{
  authenticated: boolean;
  statusCode?: number;
  error?: string;
  actor?: WfActor;
}> {
  const rawIp =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.socket.remoteAddress ||
    '127.0.0.1';
  const clientIp = rawIp.replace(/^::ffff:/, '') || '127.0.0.1';

  try {
    const authHeader = (req.headers.authorization as string) || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return { authenticated: false, statusCode: 401, error: 'Authentication required' };
    }
    const payload = verifyToken(token);
    if (!payload) {
      return { authenticated: false, statusCode: 401, error: 'Invalid or expired session token' };
    }
    const userRecord =
      (await findUserById(payload.userId)) || (await findUserByUsername(payload.username));
    if (userRecord && userRecord.status === 'disabled') {
      return { authenticated: false, statusCode: 403, error: 'Account disabled' };
    }

    const effectivePolicy = await getEffectivePolicyForUser(userRecord || payload);
    const directory = await listUnifiedDirectoryUsers();
    const dirUser =
      directory.find(
        (d) =>
          d.userId.toLowerCase() === String(userRecord?.id || payload.userId || '').toLowerCase() ||
          d.username.toLowerCase() === String(userRecord?.username || payload.username || '').toLowerCase()
      ) || null;

    const actor = buildWfActorFromPolicy({
      userId: userRecord?.id || payload.userId,
      username: userRecord?.username || payload.username,
      displayName: userRecord?.fullName || payload.fullName || payload.username,
      role: userRecord?.role || payload.role || 'Operator',
      userType: userRecord?.userType === 'ad' ? 'ad' : dirUser?.userType || 'local',
      effectivePolicy,
      directoryUser: dirUser,
      clientIp,
    });
    return { authenticated: true, actor };
  } catch (err: any) {
    console.error('[WF API auth error]', err?.message || err);
    return { authenticated: false, statusCode: 500, error: 'Internal authentication error' };
  }
}

function handleWfError(res: Response, err: any) {
  if (err instanceof WfError) {
    return res.status(err.statusCode).json({ success: false, code: err.code, error: err.message });
  }
  console.error('[WF API error]', err?.message || err);
  return res.status(500).json({ success: false, error: err?.message || 'Internal server error' });
}

function requireAdminPerm(actor: WfActor, perm: Parameters<typeof hasWfPerm>[1]): boolean {
  return actor.isSuperAdmin || hasWfPerm(actor, perm);
}

// GET /api/wf/me
workflowRouter.get('/wf/me', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  try {
    const summaryRes = queryMyWork(auth.actor, { view: 'inbox', page: 1, pageSize: 1 });
    return res.json({
      success: true,
      actor: auth.actor,
      summary: summaryRes.summary,
    });
  } catch (err) {
    return handleWfError(res, err);
  }
});

// GET /api/wf/metadata
workflowRouter.get('/wf/metadata', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  try {
    const { wf } = getWfSlice();
    const orgMeta = getSharedOrgMetadata();
    const directory = await listUnifiedDirectoryUsers();
    const groups = (await getUserGroups().catch(() => [])) || [];

    const safeUsers = directory.map((u) => ({
      userId: u.userId,
      username: u.username,
      displayName: u.displayName,
      email: u.email,
      userType: u.userType,
      role: u.role,
      status: u.status,
      departmentId: u.departmentId,
      departmentName: u.departmentName,
      positionTitle: u.positionTitle,
      managerUserId: u.managerUserId,
      managerUsername: u.managerUsername,
      managerDisplayName: u.managerDisplayName,
      buildingIds: u.buildingIds,
      isDepartmentHead: u.isDepartmentHead,
      allowMissingDepartmentException: u.allowMissingDepartmentException,
      missingDepartmentReason: u.missingDepartmentReason,
      adDistinguishedName: u.adDistinguishedName,
      adOrganizationalUnit: u.adOrganizationalUnit,
      adManagerRaw: u.adManagerRaw,
      locallyManagedFields: u.locallyManagedFields,
      isSuperAdmin: u.isSuperAdmin,
    }));

    return res.json({
      success: true,
      organizations: orgMeta.organizations,
      buildings: orgMeta.buildings,
      departments: orgMeta.departments,
      orgUnits: wf.orgUnits,
      departmentHeads: wf.departmentHeads,
      adMapping: wf.adMapping,
      slaConfig: wf.slaConfig,
      users: safeUsers,
      groups: groups.map((g: any) => ({ id: g.id, name: g.name, color: g.color })),
      definitions: wf.definitions,
      versions: wf.versions,
      policies: wf.policies,
      canManageTemplates: requireAdminPerm(auth.actor, 'wf.template.manage'),
      canManageMatrix: requireAdminPerm(auth.actor, 'wf.matrix.manage'),
      canManageOrg: requireAdminPerm(auth.actor, 'wf.org.manage'),
      canManageAdMapping: requireAdminPerm(auth.actor, 'wf.ad_mapping.manage'),
      canManageSla: requireAdminPerm(auth.actor, 'wf.sla.manage'),
    });
  } catch (err) {
    return handleWfError(res, err);
  }
});

// GET /api/wf/my-work
workflowRouter.get('/wf/my-work', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  try {
    const viewRaw = String(req.query.view || 'inbox') as MyWorkViewKey;
    const allowedViews: MyWorkViewKey[] = ['inbox', 'pending', 'tasks', 'submitted', 'completed', 'watching'];
    const view: MyWorkViewKey = allowedViews.includes(viewRaw) ? viewRaw : 'inbox';

    const result = queryMyWork(auth.actor, {
      view,
      search: req.query.search ? String(req.query.search) : undefined,
      sourceModule: req.query.sourceModule ? String(req.query.sourceModule) : undefined,
      requestType: req.query.requestType ? String(req.query.requestType) : undefined,
      departmentId: req.query.departmentId ? String(req.query.departmentId) : undefined,
      buildingId: req.query.buildingId ? String(req.query.buildingId) : undefined,
      priority: req.query.priority ? String(req.query.priority) : undefined,
      status: req.query.status ? String(req.query.status) : undefined,
      overdueOnly: req.query.overdueOnly === 'true' || req.query.overdueOnly === '1',
      assignee: req.query.assignee ? String(req.query.assignee) : undefined,
      dateFrom: req.query.dateFrom ? String(req.query.dateFrom) : undefined,
      dateTo: req.query.dateTo ? String(req.query.dateTo) : undefined,
      sortBy: (req.query.sortBy as any) || 'submittedAt',
      sortDir: req.query.sortDir === 'asc' ? 'asc' : 'desc',
      page: req.query.page ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize ? Math.min(200, Math.max(1, Number(req.query.pageSize))) : 25,
    });
    return res.json({ success: true, ...result });
  } catch (err) {
    return handleWfError(res, err);
  }
});

// GET /api/wf/instances/:id
workflowRouter.get('/wf/instances/:id', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  try {
    const { wf } = getWfSlice();
    const inst = wf.instances.find((i) => i.id === req.params.id);
    if (!inst) {
      return res.status(404).json({ success: false, error: 'Workflow instance not found' });
    }
    if (!canActorViewInstance(auth.actor, inst)) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'You are not authorized to view this workflow instance.' });
    }
    return res.json({
      success: true,
      instance: annotateInstanceForActor(inst, auth.actor, wf.delegations),
    });
  } catch (err) {
    return handleWfError(res, err);
  }
});

// POST /api/wf/instances
workflowRouter.post('/wf/instances', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  try {
    const b = req.body || {};
    const inst = await initiateWorkflow(auth.actor, {
      sourceModule: String(b.sourceModule || 'general'),
      sourceRecordId: String(b.sourceRecordId || makeWfId('rec')),
      sourceRecordRef: b.sourceRecordRef ? String(b.sourceRecordRef) : null,
      requestType: String(b.requestType || 'general_request'),
      title: String(b.title || ''),
      description: b.description ? String(b.description) : null,
      departmentId: b.departmentId ? String(b.departmentId) : null,
      buildingId: b.buildingId ? String(b.buildingId) : null,
      priority: b.priority,
      attributes: b.attributes && typeof b.attributes === 'object' ? b.attributes : {},
      attachments: Array.isArray(b.attachments) ? b.attachments : [],
      watcherUserIds: Array.isArray(b.watcherUserIds) ? b.watcherUserIds : [],
      operationalStatus: b.operationalStatus ? String(b.operationalStatus) : undefined,
      workflowDefinitionId: b.workflowDefinitionId ? String(b.workflowDefinitionId) : undefined,
    });
    return res.status(201).json({ success: true, instance: inst });
  } catch (err) {
    return handleWfError(res, err);
  }
});

// POST /api/wf/instances/:id/action
workflowRouter.post('/wf/instances/:id/action', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  try {
    const b = req.body || {};
    const updated = await performWorkflowAction(auth.actor, req.params.id, {
      action: b.action,
      reason: b.reason !== undefined ? String(b.reason) : undefined,
      comment: b.comment !== undefined ? String(b.comment) : undefined,
      expectedVersion: typeof b.expectedVersion === 'number' ? b.expectedVersion : undefined,
      idempotencyKey: b.idempotencyKey ? String(b.idempotencyKey) : undefined,
      targetUserId: b.targetUserId ? String(b.targetUserId) : undefined,
      targetUsername: b.targetUsername ? String(b.targetUsername) : undefined,
      delegateStartDate: b.delegateStartDate ? String(b.delegateStartDate) : undefined,
      delegateEndDate: b.delegateEndDate ? String(b.delegateEndDate) : undefined,
    });
    return res.json({ success: true, instance: updated });
  } catch (err) {
    return handleWfError(res, err);
  }
});

// POST /api/wf/instances/:id/operational-status
workflowRouter.post('/wf/instances/:id/operational-status', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  try {
    const { wf } = getWfSlice();
    const inst = wf.instances.find((i) => i.id === req.params.id);
    if (!inst) return res.status(404).json({ success: false, error: 'Workflow instance not found' });
    if (!auth.actor.isSuperAdmin && !canActorViewInstance(auth.actor, inst)) {
      return res.status(403).json({ success: false, error: 'Forbidden' });
    }
    const opStatus = String(req.body?.operationalStatus || '').trim();
    if (!opStatus) {
      return res.status(400).json({ success: false, error: 'operationalStatus is required' });
    }
    const updated = await updateOperationalStatus(
      auth.actor,
      req.params.id,
      opStatus,
      req.body?.note ? String(req.body.note) : undefined
    );
    return res.json({ success: true, instance: updated });
  } catch (err) {
    return handleWfError(res, err);
  }
});

// POST /api/wf/instances/:id/migrate
workflowRouter.post('/wf/instances/:id/migrate', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  try {
    const reason = String(req.body?.reason || '').trim();
    if (!reason) {
      return res.status(400).json({ success: false, error: 'Migration reason is required.' });
    }
    const updated = await migrateInstancePolicy(auth.actor, req.params.id, reason);
    return res.json({ success: true, instance: updated });
  } catch (err) {
    return handleWfError(res, err);
  }
});

// TASKS
workflowRouter.get('/wf/tasks', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  try {
    const result = queryMyWork(auth.actor, { view: 'tasks', page: 1, pageSize: 200 });
    return res.json({ success: true, tasks: result.tasks });
  } catch (err) {
    return handleWfError(res, err);
  }
});

workflowRouter.post('/wf/tasks', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  try {
    const b = req.body || {};
    if (!b.title?.trim() || !b.assigneeUserId) {
      return res.status(400).json({ success: false, error: 'title and assigneeUserId are required' });
    }
    const directory = await listUnifiedDirectoryUsers();
    const assignee = directory.find(
      (u) => u.userId === b.assigneeUserId || u.username.toLowerCase() === String(b.assigneeUserId).toLowerCase()
    );
    if (!assignee) {
      return res.status(404).json({ success: false, error: 'Assignee user not found' });
    }
    const { store, wf } = getWfSlice();
    const ts = nowIso();
    const task: WfTask = {
      id: makeWfId('wft'),
      instanceId: b.instanceId || null,
      requestNumber: b.requestNumber || null,
      sourceModule: String(b.sourceModule || 'general'),
      title: String(b.title).trim(),
      description: b.description ? String(b.description) : undefined,
      assigneeUserId: assignee.userId,
      assigneeUsername: assignee.username,
      assigneeDisplayName: assignee.displayName,
      priority: b.priority || 'medium',
      status: 'open',
      dueAt: b.dueAt || null,
      createdBy: auth.actor.username,
      createdAt: ts,
    };
    wf.tasks.unshift(task);
    persistWfStore(store);
    return res.status(201).json({ success: true, task });
  } catch (err) {
    return handleWfError(res, err);
  }
});

workflowRouter.post('/wf/tasks/:id/complete', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  try {
    const { store, wf } = getWfSlice();
    const task = wf.tasks.find((t) => t.id === req.params.id);
    if (!task) return res.status(404).json({ success: false, error: 'Task not found' });
    const isOwner =
      task.assigneeUserId.toLowerCase() === auth.actor.userId.toLowerCase() ||
      task.assigneeUsername.toLowerCase() === auth.actor.username.toLowerCase();
    if (!auth.actor.isSuperAdmin && !isOwner) {
      return res.status(403).json({ success: false, error: 'Only the assignee can complete this task' });
    }
    task.status = 'completed';
    task.completedAt = nowIso();
    task.completedBy = auth.actor.username;
    persistWfStore(store);
    return res.json({ success: true, task });
  } catch (err) {
    return handleWfError(res, err);
  }
});

// DEFINITIONS & VERSIONS
workflowRouter.get('/wf/definitions', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  try {
    const { wf } = getWfSlice();
    return res.json({ success: true, definitions: wf.definitions, versions: wf.versions });
  } catch (err) {
    return handleWfError(res, err);
  }
});

workflowRouter.post('/wf/definitions', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  if (!requireAdminPerm(auth.actor, 'wf.template.manage')) {
    return res.status(403).json({ success: false, error: 'Permission denied: wf.template.manage required' });
  }
  try {
    const b = req.body || {};
    const stages: WfStageConfig[] = Array.isArray(b.stages) ? b.stages : [];
    if (!b.code?.trim() || !b.nameEn?.trim() || stages.length === 0) {
      return res.status(400).json({ success: false, error: 'code, nameEn, and at least one stage are required' });
    }
    const { store, wf } = getWfSlice();
    const ts = nowIso();
    const defId = makeWfId('wfdef');
    const verId = `${defId}-v1`;
    const definition: WfWorkflowDefinition = {
      id: defId,
      code: String(b.code).trim().toUpperCase(),
      nameFa: String(b.nameFa || b.nameEn).trim(),
      nameEn: String(b.nameEn).trim(),
      description: String(b.description || ''),
      sourceModule: String(b.sourceModule || 'general'),
      requestType: String(b.requestType || 'general_request'),
      isActive: b.isActive !== false,
      activeVersionId: verId,
      activeVersionNumber: 1,
      createdBy: auth.actor.username,
      createdAt: ts,
      updatedAt: ts,
    };
    const version: WfWorkflowVersion = {
      id: verId,
      definitionId: defId,
      versionNumber: 1,
      isActive: true,
      stages: stages.map((st, idx) => ({
        ...st,
        id: st.id || makeWfId('st'),
        order: idx + 1,
        approverRules: Array.isArray(st.approverRules) ? st.approverRules : [],
      })),
      defaultSlaHours: Number(b.defaultSlaHours) || 24,
      slaCalendarMode: b.slaCalendarMode === 'calendar' ? 'calendar' : 'business',
      reminderHoursBefore: Number(b.reminderHoursBefore) || 4,
      resubmissionPolicy: b.resubmissionPolicy || 'resume_returned_stage',
      allowSelfApproval: Boolean(b.allowSelfApproval),
      effectiveDate: ts,
      changeNote: String(b.changeNote || 'Initial version'),
      createdBy: auth.actor.username,
      createdAt: ts,
    };
    wf.definitions.push(definition);
    wf.versions.push(version);
    persistWfStore(store);

    await addPortalAuditLog({
      category: 'workflow',
      action: 'WF_DEFINITION_CREATED',
      title: `ایجاد قالب گردش کار: ${definition.nameFa}`,
      title_en: `Workflow Template Created: ${definition.code}`,
      actor: { username: auth.actor.username, role: auth.actor.role, ipAddress: auth.actor.clientIp || '127.0.0.1' },
      target: { type: 'workflow_definition', id: definition.id, name: definition.code },
      severity: 'info',
      status: 'success',
      details: `قالب با ${version.stages.length} مرحله ثبت شد.`,
      details_en: `Created template with ${version.stages.length} stages.`,
    }).catch(() => {});

    return res.status(201).json({ success: true, definition, version });
  } catch (err) {
    return handleWfError(res, err);
  }
});

// Create new immutable version of an existing definition (does NOT mutate historical snapshots!)
workflowRouter.post('/wf/definitions/:id/versions', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  if (!requireAdminPerm(auth.actor, 'wf.template.manage')) {
    return res.status(403).json({ success: false, error: 'Permission denied: wf.template.manage required' });
  }
  try {
    const { store, wf } = getWfSlice();
    const def = wf.definitions.find((d) => d.id === req.params.id);
    if (!def) return res.status(404).json({ success: false, error: 'Workflow definition not found' });

    const b = req.body || {};
    const stages: WfStageConfig[] = Array.isArray(b.stages) ? b.stages : [];
    if (stages.length === 0) {
      return res.status(400).json({ success: false, error: 'At least one stage is required' });
    }
    const existingVers = wf.versions.filter((v) => v.definitionId === def.id);
    const nextNum = existingVers.reduce((mx, v) => Math.max(mx, v.versionNumber), 0) + 1;
    const ts = nowIso();
    const newVer: WfWorkflowVersion = {
      id: `${def.id}-v${nextNum}`,
      definitionId: def.id,
      versionNumber: nextNum,
      isActive: true,
      stages: stages.map((st, idx) => ({
        ...st,
        id: st.id || makeWfId('st'),
        order: idx + 1,
        approverRules: Array.isArray(st.approverRules) ? st.approverRules : [],
      })),
      defaultSlaHours: Number(b.defaultSlaHours) || 24,
      slaCalendarMode: b.slaCalendarMode === 'calendar' ? 'calendar' : 'business',
      reminderHoursBefore: Number(b.reminderHoursBefore) || 4,
      resubmissionPolicy: b.resubmissionPolicy || 'resume_returned_stage',
      allowSelfApproval: Boolean(b.allowSelfApproval),
      effectiveDate: b.effectiveDate || ts,
      changeNote: String(b.changeNote || `Version ${nextNum}`),
      createdBy: auth.actor.username,
      createdAt: ts,
    };

    for (const v of existingVers) v.isActive = false;
    wf.versions.push(newVer);
    def.activeVersionId = newVer.id;
    def.activeVersionNumber = nextNum;
    def.updatedAt = ts;
    persistWfStore(store);

    await addPortalAuditLog({
      category: 'workflow',
      action: 'WF_DEFINITION_VERSIONED',
      title: `انتشار نسخه جدید قالب ${def.code} (v${nextNum})`,
      title_en: `Workflow Template Version Published (${def.code} v${nextNum})`,
      actor: { username: auth.actor.username, role: auth.actor.role, ipAddress: auth.actor.clientIp || '127.0.0.1' },
      target: { type: 'workflow_version', id: newVer.id, name: `${def.code} v${nextNum}` },
      severity: 'info',
      status: 'success',
      details: `نسخه v${nextNum} با ${newVer.stages.length} مرحله منتشر شد. درخواست‌های باز با اسنپ‌شات قبلی باقی می‌مانند.`,
      details_en: `Published v${nextNum} with ${newVer.stages.length} stages. Existing instances keep historical snapshots.`,
    }).catch(() => {});

    return res.status(201).json({ success: true, definition: def, version: newVer });
  } catch (err) {
    return handleWfError(res, err);
  }
});

// APPROVAL POLICIES MATRIX
workflowRouter.get('/wf/policies', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  const { wf } = getWfSlice();
  return res.json({ success: true, policies: wf.policies });
});

workflowRouter.post('/wf/policies', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  if (!requireAdminPerm(auth.actor, 'wf.matrix.manage')) {
    return res.status(403).json({ success: false, error: 'Permission denied: wf.matrix.manage required' });
  }
  try {
    const b = req.body || {};
    if (!b.nameEn?.trim() || !b.sourceModule || !b.requestType || !b.workflowDefinitionId) {
      return res.status(400).json({ success: false, error: 'nameEn, sourceModule, requestType, and workflowDefinitionId are required' });
    }
    const { store, wf } = getWfSlice();
    const ts = nowIso();
    const policy: WfApprovalPolicy = {
      id: makeWfId('wfpol'),
      nameFa: String(b.nameFa || b.nameEn).trim(),
      nameEn: String(b.nameEn).trim(),
      description: String(b.description || ''),
      sourceModule: String(b.sourceModule),
      requestType: String(b.requestType),
      departmentId: b.departmentId || null,
      positionTitle: b.positionTitle || null,
      buildingId: b.buildingId || null,
      priority: b.priority || null,
      conditions: Array.isArray(b.conditions) ? b.conditions : [],
      workflowDefinitionId: String(b.workflowDefinitionId),
      workflowVersionId: b.workflowVersionId || null,
      priorityOrder: Number(b.priorityOrder) || 50,
      version: 1,
      isActive: b.isActive !== false,
      allowSelfApproval: Boolean(b.allowSelfApproval),
      resubmissionPolicy: b.resubmissionPolicy || 'resume_returned_stage',
      effectiveDate: b.effectiveDate || ts,
      createdBy: auth.actor.username,
      createdAt: ts,
      updatedAt: ts,
    };
    wf.policies.unshift(policy);
    persistWfStore(store);

    await addPortalAuditLog({
      category: 'workflow',
      action: 'WF_POLICY_CREATED',
      title: `ایجاد سیاست تایید: ${policy.nameFa}`,
      title_en: `Approval Policy Created: ${policy.nameEn}`,
      actor: { username: auth.actor.username, role: auth.actor.role, ipAddress: auth.actor.clientIp || '127.0.0.1' },
      target: { type: 'workflow_policy', id: policy.id, name: policy.nameEn },
      severity: 'info',
      status: 'success',
      details: `سیاست برای ${policy.sourceModule}/${policy.requestType} ایجاد شد.`,
      details_en: `Policy created for ${policy.sourceModule}/${policy.requestType}.`,
    }).catch(() => {});

    return res.status(201).json({ success: true, policy });
  } catch (err) {
    return handleWfError(res, err);
  }
});

workflowRouter.put('/wf/policies/:id', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  if (!requireAdminPerm(auth.actor, 'wf.matrix.manage')) {
    return res.status(403).json({ success: false, error: 'Permission denied: wf.matrix.manage required' });
  }
  try {
    const { store, wf } = getWfSlice();
    const pol = wf.policies.find((p) => p.id === req.params.id);
    if (!pol) return res.status(404).json({ success: false, error: 'Policy not found' });

    const b = req.body || {};
    const prevVersion = pol.version;
    pol.nameFa = b.nameFa !== undefined ? String(b.nameFa).trim() : pol.nameFa;
    pol.nameEn = b.nameEn !== undefined ? String(b.nameEn).trim() : pol.nameEn;
    pol.description = b.description !== undefined ? String(b.description) : pol.description;
    pol.sourceModule = b.sourceModule !== undefined ? String(b.sourceModule) : pol.sourceModule;
    pol.requestType = b.requestType !== undefined ? String(b.requestType) : pol.requestType;
    pol.departmentId = b.departmentId !== undefined ? b.departmentId || null : pol.departmentId;
    pol.positionTitle = b.positionTitle !== undefined ? b.positionTitle || null : pol.positionTitle;
    pol.buildingId = b.buildingId !== undefined ? b.buildingId || null : pol.buildingId;
    pol.priority = b.priority !== undefined ? b.priority || null : pol.priority;
    pol.conditions = Array.isArray(b.conditions) ? b.conditions : pol.conditions;
    pol.workflowDefinitionId = b.workflowDefinitionId !== undefined ? String(b.workflowDefinitionId) : pol.workflowDefinitionId;
    pol.workflowVersionId = b.workflowVersionId !== undefined ? b.workflowVersionId || null : pol.workflowVersionId;
    pol.priorityOrder = b.priorityOrder !== undefined ? Number(b.priorityOrder) : pol.priorityOrder;
    pol.isActive = b.isActive !== undefined ? Boolean(b.isActive) : pol.isActive;
    pol.allowSelfApproval = b.allowSelfApproval !== undefined ? Boolean(b.allowSelfApproval) : pol.allowSelfApproval;
    pol.resubmissionPolicy = b.resubmissionPolicy || pol.resubmissionPolicy;
    pol.effectiveDate = b.effectiveDate || nowIso();
    // Always bump policy version on edit; existing pending instances keep immutable snapshot!
    pol.version = prevVersion + 1;
    pol.updatedAt = nowIso();
    persistWfStore(store);

    await addPortalAuditLog({
      category: 'workflow',
      action: 'WF_POLICY_UPDATED',
      title: `ویرایش سیاست تایید ${pol.nameFa} (v${pol.version})`,
      title_en: `Approval Policy Updated: ${pol.nameEn} (v${pol.version})`,
      actor: { username: auth.actor.username, role: auth.actor.role, ipAddress: auth.actor.clientIp || '127.0.0.1' },
      target: { type: 'workflow_policy', id: pol.id, name: pol.nameEn },
      severity: 'warning',
      status: 'success',
      details: `نسخه از v${prevVersion} به v${pol.version} ارتقاء یافت (درخواست‌های قبلی دست‌نخورده ماندند).`,
      details_en: `Policy bumped v${prevVersion} -> v${pol.version} (existing snapshots preserved).`,
    }).catch(() => {});

    return res.json({ success: true, policy: pol });
  } catch (err) {
    return handleWfError(res, err);
  }
});

workflowRouter.delete('/wf/policies/:id', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  if (!requireAdminPerm(auth.actor, 'wf.matrix.manage')) {
    return res.status(403).json({ success: false, error: 'Permission denied: wf.matrix.manage required' });
  }
  const { store, wf } = getWfSlice();
  const idx = wf.policies.findIndex((p) => p.id === req.params.id);
  if (idx < 0) return res.status(404).json({ success: false, error: 'Policy not found' });
  const [removed] = wf.policies.splice(idx, 1);
  persistWfStore(store);
  return res.json({ success: true, deletedId: removed.id });
});

// ORG EXTENSIONS & DEPT HEADS (reuses vam_organizations/buildings/departments)
workflowRouter.post('/wf/org/units', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  if (!requireAdminPerm(auth.actor, 'wf.org.manage')) {
    return res.status(403).json({ success: false, error: 'Permission denied: wf.org.manage required' });
  }
  const b = req.body || {};
  if (!b.name?.trim() || !b.unitType) {
    return res.status(400).json({ success: false, error: 'unitType and name are required' });
  }
  const { store, wf } = getWfSlice();
  const ts = nowIso();
  const orgMeta = getSharedOrgMetadata();
  const unit = {
    id: makeWfId('wfo'),
    organizationId: b.organizationId || b.linkedVamOrgId || orgMeta.organizations[0]?.id || 'default-org',
    unitType: b.unitType,
    parentDepartmentId: b.parentDepartmentId || b.linkedVamDeptId || null,
    parentBuildingId: b.parentBuildingId || null,
    name: String(b.name).trim(),
    code: b.code ? String(b.code).trim() : undefined,
    headUserId: b.headUserId || null,
    isActive: b.isActive !== false,
    createdAt: ts,
    updatedAt: ts,
  };
  wf.orgUnits.push(unit);
  persistWfStore(store);
  return res.status(201).json({ success: true, unit });
});

workflowRouter.delete('/wf/org/units/:id', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  if (!requireAdminPerm(auth.actor, 'wf.org.manage')) {
    return res.status(403).json({ success: false, error: 'Permission denied: wf.org.manage required' });
  }
  const { store, wf } = getWfSlice();
  const idx = wf.orgUnits.findIndex((u) => u.id === req.params.id);
  if (idx < 0) return res.status(404).json({ success: false, error: 'Org unit not found' });
  wf.orgUnits.splice(idx, 1);
  persistWfStore(store);
  return res.json({ success: true });
});

workflowRouter.put('/wf/org/department-heads/:deptId', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  if (!requireAdminPerm(auth.actor, 'wf.org.manage')) {
    return res.status(403).json({ success: false, error: 'Permission denied: wf.org.manage required' });
  }
  try {
    const deptId = req.params.deptId;
    const orgMeta = getSharedOrgMetadata();
    const dept = orgMeta.departments.find((d) => d.id === deptId);
    if (!dept) return res.status(404).json({ success: false, error: 'Department not found in shared org tables' });

    const { store, wf } = getWfSlice();
    const b = req.body || {};
    const directory = await listUnifiedDirectoryUsers();
    const headUser = b.headUserId
      ? directory.find((u) => u.userId === b.headUserId || u.username.toLowerCase() === String(b.headUserId).toLowerCase())
      : null;

    const existingIdx = wf.departmentHeads.findIndex((h) => h.departmentId === deptId);
    const config = {
      departmentId: deptId,
      departmentName: dept.name,
      headUserId: headUser?.userId || null,
      headUsername: headUser?.username || null,
      headDisplayName: headUser?.displayName || null,
      backupApproverUserIds: Array.isArray(b.backupApproverUserIds) ? b.backupApproverUserIds : [],
      approvalGroupId: b.approvalGroupId || null,
      updatedBy: auth.actor.username,
      updatedAt: nowIso(),
    };
    if (existingIdx >= 0) wf.departmentHeads[existingIdx] = config;
    else wf.departmentHeads.push(config);
    persistWfStore(store);

    await addPortalAuditLog({
      category: 'workflow',
      action: 'WF_DEPT_HEAD_UPDATED',
      title: `تعیین مسئول دپارتمان ${dept.name}`,
      title_en: `Department Head Updated (${dept.name})`,
      actor: { username: auth.actor.username, role: auth.actor.role, ipAddress: auth.actor.clientIp || '127.0.0.1' },
      target: { type: 'department', id: deptId, name: dept.name },
      severity: 'info',
      status: 'success',
      details: `مسئول جدید: ${config.headDisplayName || '—'}`,
      details_en: `New head: ${config.headUsername || 'none'}`,
    }).catch(() => {});

    return res.json({ success: true, config });
  } catch (err) {
    return handleWfError(res, err);
  }
});

// USER ORG ASSIGNMENTS (Unified Local + AD)
workflowRouter.get('/wf/org/users', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  try {
    const directory = await listUnifiedDirectoryUsers();
    const { wf } = getWfSlice();
    const users = directory.map((u) => {
      const pendingCount = wf.instances.filter(
        (i) =>
          (i.requesterUserId.toLowerCase() === u.userId.toLowerCase() ||
            i.requesterUsername.toLowerCase() === u.username.toLowerCase()) &&
          ['pending', 'in_review', 'returned'].includes(i.workflowStatus)
      ).length;
      const existing = wf.userOrgAssignments.find(
        (a) => a.userId.toLowerCase() === u.userId.toLowerCase() || a.username.toLowerCase() === u.username.toLowerCase()
      );
      return {
        ...u,
        effectivePolicy: undefined, // Never leak full policy blobs unnecessarily
        pendingCount,
        history: existing?.history || [],
      };
    });
    return res.json({ success: true, users });
  } catch (err) {
    return handleWfError(res, err);
  }
});

workflowRouter.put('/wf/org/users/:userId', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  try {
    const b = req.body || {};
    const directory = await listUnifiedDirectoryUsers();
    const target = directory.find(
      (u) => u.userId === req.params.userId || u.username.toLowerCase() === req.params.userId.toLowerCase()
    );
    const result = await updateUserOrgAssignment(auth.actor, {
      ...b,
      userId: target?.userId || req.params.userId,
      username: target?.username || b.username || req.params.userId,
      displayName: target?.displayName || b.displayName || req.params.userId,
      userType: target?.userType || b.userType || 'local',
    });
    return res.json({ success: true, ...result });
  } catch (err) {
    return handleWfError(res, err);
  }
});

// AD ATTRIBUTE MAPPING SETTINGS
workflowRouter.get('/wf/settings/ad-mapping', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  const { wf } = getWfSlice();
  return res.json({ success: true, adMapping: wf.adMapping });
});

workflowRouter.put('/wf/settings/ad-mapping', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  if (!requireAdminPerm(auth.actor, 'wf.ad_mapping.manage')) {
    return res.status(403).json({ success: false, error: 'Permission denied: wf.ad_mapping.manage required' });
  }
  const { store, wf } = getWfSlice();
  const b = req.body || {};
  const next: WfAdAttributeMapping = {
    ...wf.adMapping,
    ...b,
    authoritativeSources: {
      ...wf.adMapping.authoritativeSources,
      ...(b.authoritativeSources || {}),
    },
    // Enforce mandatory security rule unless explicitly documented otherwise
    adManagerGrantsApproval: false,
    updatedBy: auth.actor.username,
    updatedAt: nowIso(),
  };
  wf.adMapping = next;
  persistWfStore(store);

  await addPortalAuditLog({
    category: 'workflow',
    action: 'WF_AD_MAPPING_UPDATED',
    title: 'بروزرسانی نگاشت ویژگی‌های اکتیو دایرکتوری',
    title_en: 'AD Attribute Mapping Updated',
    actor: { username: auth.actor.username, role: auth.actor.role, ipAddress: auth.actor.clientIp || '127.0.0.1' },
    target: { type: 'ad_mapping', id: 'ad_mapping', name: 'Active Directory Mapping' },
    severity: 'warning',
    status: 'success',
    details: 'منبع مرجع ویژگی‌ها ذخیره شد. فیلد Manager در AD مجوز تایید خودکار اعطا نمی‌کند.',
    details_en: 'Authoritative field mapping saved. AD Manager does NOT auto-grant approval authority.',
  }).catch(() => {});

  return res.json({ success: true, adMapping: next });
});

// SLA CONFIG (Business hours & holidays)
workflowRouter.get('/wf/settings/sla', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  const { wf } = getWfSlice();
  return res.json({ success: true, slaConfig: wf.slaConfig });
});

workflowRouter.put('/wf/settings/sla', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  if (!requireAdminPerm(auth.actor, 'wf.sla.manage')) {
    return res.status(403).json({ success: false, error: 'Permission denied: wf.sla.manage required' });
  }
  const { store, wf } = getWfSlice();
  const b = req.body || {};
  const next: WfSlaConfig = {
    timezone: String(b.timezone || wf.slaConfig.timezone || 'Asia/Tehran'),
    workDays: Array.isArray(b.workDays) ? b.workDays.map(Number).filter((n: number) => n >= 0 && n <= 6) : wf.slaConfig.workDays,
    workStartHour: Math.max(0, Math.min(23, Number(b.workStartHour ?? wf.slaConfig.workStartHour))),
    workEndHour: Math.max(1, Math.min(24, Number(b.workEndHour ?? wf.slaConfig.workEndHour))),
    holidays: Array.isArray(b.holidays) ? b.holidays.map(String) : wf.slaConfig.holidays,
    defaultCalendarMode: b.defaultCalendarMode === 'calendar' ? 'calendar' : 'business',
    updatedBy: auth.actor.username,
    updatedAt: nowIso(),
  };
  wf.slaConfig = next;
  persistWfStore(store);
  return res.json({ success: true, slaConfig: next });
});

// DELEGATIONS
workflowRouter.get('/wf/delegations', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  const { wf } = getWfSlice();
  const canAll = auth.actor.isSuperAdmin || hasWfPerm(auth.actor, 'wf.delegation.manage_all');
  const nowMs = Date.now();
  const list = wf.delegations
    .map((d) => ({
      ...d,
      status: d.status === 'active' && Date.parse(d.endDate) < nowMs ? 'expired' : d.status,
    }))
    .filter((d) => {
      if (canAll) return true;
      const meU = auth.actor!.username.toLowerCase();
      const meI = auth.actor!.userId.toLowerCase();
      return (
        d.delegatorUsername.toLowerCase() === meU ||
        d.delegatorUserId.toLowerCase() === meI ||
        d.delegateUsername.toLowerCase() === meU ||
        d.delegateUserId.toLowerCase() === meI
      );
    });
  return res.json({ success: true, delegations: list });
});

workflowRouter.post('/wf/delegations', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  try {
    const b = req.body || {};
    const d = await createDelegation(auth.actor, {
      delegatorUserId: b.delegatorUserId,
      delegatorUsername: b.delegatorUsername,
      delegateUserId: String(b.delegateUserId || ''),
      delegateUsername: b.delegateUsername,
      startDate: String(b.startDate || ''),
      endDate: String(b.endDate || ''),
      scope: b.scope || 'all',
      sourceModules: Array.isArray(b.sourceModules) ? b.sourceModules : [],
      requestTypes: Array.isArray(b.requestTypes) ? b.requestTypes : [],
      reason: b.reason ? String(b.reason) : '',
    });
    return res.status(201).json({ success: true, delegation: d });
  } catch (err) {
    return handleWfError(res, err);
  }
});

workflowRouter.post('/wf/delegations/:id/revoke', async (req: Request, res: Response) => {
  const auth = await authenticateWfRequest(req);
  if (!auth.authenticated || !auth.actor) {
    return res.status(auth.statusCode || 401).json({ success: false, error: auth.error });
  }
  try {
    const d = await revokeDelegation(auth.actor, req.params.id, req.body?.reason ? String(req.body.reason) : undefined);
    return res.json({ success: true, delegation: d });
  } catch (err) {
    return handleWfError(res, err);
  }
});
