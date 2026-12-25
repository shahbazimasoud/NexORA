import { Router, Request, Response } from 'express';
import { verifyToken } from './auth';
import { findUserById, findUserByUsername, getEffectivePolicyForUser } from './db';
import { getResolvedSccPermissions, hasSccPermission } from '../src/utils/sccPermissions';
import { isSuperAdminUser } from '../src/utils/vamPermissions';
import { SccPermissionKey } from '../src/types/commandCenter';
import {
  computeRiskIndicators,
  deleteEscalationRule,
  getActiveOperationsList,
  getBuildingOverviews,
  getDashboardConfigForUser,
  getOperationalTimeline,
  getSccAlertById,
  getSccAnalyticsBundle,
  getSccDashboardPayload,
  getSccMetadata,
  listAiInteractionLogs,
  listAiRecommendations,
  listAiReports,
  listEscalationRules,
  listRiskAssessments,
  listSccAlerts,
  recordSccAudit,
  reviewAiRecommendation,
  runAndSaveRiskAssessment,
  saveAiInteractionLog,
  saveAiRecommendations,
  saveAiReportRecord,
  saveDashboardConfig,
  syncAlertsFromModules,
  transitionSccAlert,
  upsertEscalationRule,
} from './commandCenterDb';
import {
  askSecurityAssistant,
  generateSecurityAiReport,
  generateSecurityRecommendations,
  getSccAiStatus,
} from './commandCenterAi';

export const commandCenterRouter = Router();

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

function checkPerm(ctx: AuthCtx, perm: SccPermissionKey, res: Response): boolean {
  if (ctx.isSuper || hasSccPermission(perm, ctx.policy, ctx)) return true;
  res.status(403).json({ success: false, error: `Permission denied: ${perm}` });
  return false;
}

function getAllowedBuildingIds(ctx: AuthCtx): string[] | null {
  if (ctx.isSuper || hasSccPermission('command_center.view_all_buildings', ctx.policy, ctx)) {
    return null;
  }
  const ids = ctx.policy?.vamBuildingIds;
  return Array.isArray(ids) && ids.length > 0 ? ids : null;
}

function toCsvCell(val: any): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

// Metadata & Permissions
commandCenterRouter.get('/scc/metadata', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.view', res)) return;
  const meta = await getSccMetadata(getAllowedBuildingIds(ctx));
  return res.json({
    success: true,
    ...meta,
    permissions: getResolvedSccPermissions(ctx.policy, ctx),
    aiStatus: getSccAiStatus(),
  });
});

// Executive Dashboard
commandCenterRouter.get('/scc/dashboard', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.view', res)) return;
  const payload = getSccDashboardPayload({
    userId: ctx.userId,
    allowedBuildingIds: getAllowedBuildingIds(ctx),
  });
  return res.json({ success: true, dashboard: payload });
});

commandCenterRouter.get('/scc/dashboard/config', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.view', res)) return;
  return res.json({ success: true, config: getDashboardConfigForUser(ctx.userId) });
});

commandCenterRouter.post('/scc/dashboard/config', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.configure_dashboards', res)) return;
  const widgets = Array.isArray(req.body?.widgets) ? req.body.widgets : [];
  const scope = req.body?.scope === 'org_default' && ctx.isSuper ? 'org_default' : 'user';
  const saved = saveDashboardConfig(ctx.userId, widgets, scope);
  recordSccAudit({
    action: 'SCC_DASHBOARD_CONFIG_UPDATED',
    title: 'به‌روزرسانی چیدمان داشبورد مرکز فرماندهی',
    titleEn: 'Command Center Dashboard Config Updated',
    details: `scope=${scope}, widgets=${saved.widgets.length}`,
    actorUsername: ctx.username,
    actorRole: ctx.role,
    ipAddress: ctx.ipAddress,
  });
  return res.json({ success: true, config: saved });
});

// Building Monitoring & Location Intelligence
commandCenterRouter.get('/scc/buildings', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.view', res)) return;
  return res.json({ success: true, buildings: getBuildingOverviews(getAllowedBuildingIds(ctx)) });
});

// Consolidated Timeline
commandCenterRouter.get('/scc/timeline', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.view', res)) return;
  const events = getOperationalTimeline({
    allowedBuildingIds: getAllowedBuildingIds(ctx),
    buildingId: req.query.buildingId ? String(req.query.buildingId) : undefined,
    module: req.query.module ? String(req.query.module) : undefined,
    category: req.query.category ? String(req.query.category) : undefined,
    severity: req.query.severity ? String(req.query.severity) : undefined,
    status: req.query.status ? String(req.query.status) : undefined,
    responsible: req.query.responsible ? String(req.query.responsible) : undefined,
    search: req.query.search ? String(req.query.search) : undefined,
    days: req.query.days ? Number(req.query.days) : undefined,
    limit: req.query.limit ? Math.min(300, Number(req.query.limit)) : 150,
  });
  return res.json({ success: true, events });
});

// Active Operations Command View
commandCenterRouter.get('/scc/operations', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.view', res)) return;
  return res.json({ success: true, items: getActiveOperationsList(getAllowedBuildingIds(ctx)) });
});

// Alerts Lifecycle & Escalation
commandCenterRouter.post('/scc/alerts/sync', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.manage_alerts', res)) return;
  const result = syncAlertsFromModules();
  return res.json({ success: true, ...result });
});

commandCenterRouter.get('/scc/alerts', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.view', res)) return;
  const viewRaw = String(req.query.view || 'all');
  const view = viewRaw === 'critical' || viewRaw === 'mine' ? viewRaw : 'all';
  const alerts = listSccAlerts({
    allowedBuildingIds: getAllowedBuildingIds(ctx),
    currentUserId: ctx.userId,
    view,
    status: req.query.status ? String(req.query.status) : undefined,
    severity: req.query.severity ? String(req.query.severity) : undefined,
    priority: req.query.priority ? String(req.query.priority) : undefined,
    module: req.query.module ? String(req.query.module) : undefined,
    buildingId: req.query.buildingId ? String(req.query.buildingId) : undefined,
    search: req.query.search ? String(req.query.search) : undefined,
  });
  return res.json({ success: true, alerts });
});

commandCenterRouter.get('/scc/alerts/:id', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.view', res)) return;
  const alert = getSccAlertById(req.params.id, getAllowedBuildingIds(ctx));
  if (!alert) return res.status(404).json({ success: false, error: 'Alert not found' });
  return res.json({ success: true, alert });
});

commandCenterRouter.post('/scc/alerts/:id/transition', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  const action = String(req.body?.action || '');
  const validActions = ['acknowledge', 'assign', 'in_progress', 'escalate', 'resolve', 'close', 'reopen', 'note'];
  if (!validActions.includes(action)) {
    return res.status(400).json({ success: false, error: 'Invalid alert action' });
  }
  const requiredPerm: SccPermissionKey =
    action === 'assign'
      ? 'command_center.assign_alerts'
      : action === 'escalate'
      ? 'command_center.escalate_alerts'
      : 'command_center.manage_alerts';
  if (!checkPerm(ctx, requiredPerm, res)) return;

  try {
    const alert = await transitionSccAlert({
      id: req.params.id,
      action: action as any,
      actorId: ctx.userId,
      actorName: ctx.fullName,
      allowedBuildingIds: getAllowedBuildingIds(ctx),
      note: req.body?.note ? String(req.body.note) : undefined,
      assignedUserId: req.body?.assignedUserId ? String(req.body.assignedUserId) : undefined,
      assignedUserName: req.body?.assignedUserName ? String(req.body.assignedUserName) : undefined,
      priority: req.body?.priority,
    });
    recordSccAudit({
      action: `SCC_ALERT_${action.toUpperCase()}`,
      title: `اقدام روی هشدار امنیتی (${alert.referenceCode})`,
      titleEn: `Alert Action: ${action} (${alert.referenceCode})`,
      details: `${alert.referenceCode} → ${alert.status}${req.body?.note ? ` | ${String(req.body.note).slice(0, 120)}` : ''}`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      severity: action === 'escalate' ? 'warning' : 'info',
      ipAddress: ctx.ipAddress,
    });
    return res.json({ success: true, alert });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Failed to update alert' });
  }
});

// Escalation Rules
commandCenterRouter.get('/scc/escalation-rules', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.view', res)) return;
  return res.json({ success: true, rules: listEscalationRules() });
});

commandCenterRouter.post('/scc/escalation-rules', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.escalate_alerts', res)) return;
  if (!req.body?.name) {
    return res.status(400).json({ success: false, error: 'Rule name is required' });
  }
  const rule = upsertEscalationRule(req.body, ctx.username);
  recordSccAudit({
    action: 'SCC_ESCALATION_RULE_SAVED',
    title: 'ذخیره قانون ارتقاء هشدار',
    titleEn: 'Escalation Rule Saved',
    details: `${rule.nameEn} (${rule.unacknowledgedAfterMinutes}m)`,
    actorUsername: ctx.username,
    actorRole: ctx.role,
    ipAddress: ctx.ipAddress,
  });
  return res.json({ success: true, rule });
});

commandCenterRouter.delete('/scc/escalation-rules/:id', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.escalate_alerts', res)) return;
  const ok = deleteEscalationRule(req.params.id);
  if (!ok) return res.status(404).json({ success: false, error: 'Rule not found' });
  return res.json({ success: true });
});

// Risk Intelligence & Pattern Detection
commandCenterRouter.get('/scc/risks', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.view_risk_analysis', res)) return;
  const days = req.query.days ? Math.min(180, Math.max(7, Number(req.query.days))) : 30;
  const indicators = computeRiskIndicators(getAllowedBuildingIds(ctx), days);
  const overallScore =
    indicators.length === 0
      ? 0
      : Math.round(
          Math.min(
            100,
            Math.max(...indicators.map((i) => i.score)) * 0.65 +
              (indicators.reduce((s, i) => s + i.score, 0) / indicators.length) * 0.35
          )
        );
  return res.json({
    success: true,
    periodDays: days,
    overallScore,
    indicators,
    history: listRiskAssessments(getAllowedBuildingIds(ctx)),
  });
});

commandCenterRouter.post('/scc/risks/assess', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.view_risk_analysis', res)) return;
  const assessment = runAndSaveRiskAssessment({
    actorName: ctx.fullName,
    allowedBuildingIds: getAllowedBuildingIds(ctx),
    periodDays: req.body?.periodDays ? Number(req.body.periodDays) : 30,
  });
  recordSccAudit({
    action: 'SCC_RISK_ASSESSED',
    title: 'اجرای ارزیابی ریسک مرکز فرماندهی',
    titleEn: 'Command Center Risk Assessment Executed',
    details: `score=${assessment.overallScore}, indicators=${assessment.indicatorCount}`,
    actorUsername: ctx.username,
    actorRole: ctx.role,
    ipAddress: ctx.ipAddress,
  });
  return res.json({ success: true, assessment });
});

// Analytics & Exports
commandCenterRouter.get('/scc/analytics', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.view_analytics', res)) return;
  const bundle = getSccAnalyticsBundle({
    allowedBuildingIds: getAllowedBuildingIds(ctx),
    periodDays: req.query.days ? Number(req.query.days) : 30,
    buildingId: req.query.buildingId ? String(req.query.buildingId) : null,
  });
  return res.json({ success: true, analytics: bundle });
});

commandCenterRouter.get('/scc/analytics/export', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.export_reports', res)) return;
  const format = String(req.query.format || 'csv').toLowerCase();
  const bundle = getSccAnalyticsBundle({
    allowedBuildingIds: getAllowedBuildingIds(ctx),
    periodDays: req.query.days ? Number(req.query.days) : 30,
    buildingId: req.query.buildingId ? String(req.query.buildingId) : null,
  });
  recordSccAudit({
    action: 'SCC_ANALYTICS_EXPORTED',
    title: 'خروجی گزارش تحلیلی مرکز فرماندهی',
    titleEn: 'Command Center Analytics Exported',
    details: `format=${format}, periodDays=${bundle.periodDays}`,
    actorUsername: ctx.username,
    actorRole: ctx.role,
    ipAddress: ctx.ipAddress,
  });

  if (format === 'json') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="nexora-scc-analytics.json"');
    return res.send(JSON.stringify(bundle, null, 2));
  }

  const header = [
    'Building',
    'Incidents',
    'Missed Patrols',
    'Denied Access',
    'Overdue Keys',
    'Movement Discrepancies',
    'Parking Violations',
    'Open Alerts',
  ];
  const rows = bundle.buildingComparison.map((r) =>
    [
      r.buildingName,
      r.incidents,
      r.missedPatrols,
      r.deniedAccess,
      r.overdueKeys,
      r.movementDiscrepancies,
      r.parkingViolations,
      r.openAlerts,
    ]
      .map(toCsvCell)
      .join(',')
  );
  const csv = '\uFEFF' + [header.join(','), ...rows].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="nexora-scc-analytics.csv"');
  return res.send(csv);
});

// AI Assistant (Read-Only, Advisory, RBAC-Scoped)
commandCenterRouter.get('/scc/ai/status', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.view', res)) return;
  return res.json({ success: true, status: getSccAiStatus() });
});

commandCenterRouter.post('/scc/ai/ask', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.use_ai_assistant', res)) return;

  const question = String(req.body?.question || '').trim();
  const language: 'fa' | 'en' = req.body?.language === 'en' ? 'en' : 'fa';
  const buildingId = req.body?.buildingId ? String(req.body.buildingId) : null;
  const periodDays = req.body?.periodDays ? Number(req.body.periodDays) : 14;
  const scope = getAllowedBuildingIds(ctx);

  try {
    const result = await askSecurityAssistant({
      question,
      language,
      allowedBuildingIds: scope,
      buildingId,
      periodDays,
    });
    saveAiInteractionLog({
      kind: 'qa',
      userId: ctx.userId,
      username: ctx.username,
      userRole: ctx.role,
      buildingScopeIds: scope,
      prompt: question.slice(0, 600),
      responsePreview: result.answer.slice(0, 400),
      model: result.model,
      status: 'success',
      errorMessage: null,
    });
    recordSccAudit({
      action: 'SCC_AI_QUERY',
      title: 'پرسش از دستیار هوشمند امنیت',
      titleEn: 'AI Security Assistant Query',
      details: `period=${periodDays}d, building=${buildingId || 'all'}`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      ipAddress: ctx.ipAddress,
    });
    return res.json({ success: true, ...result });
  } catch (err: any) {
    saveAiInteractionLog({
      kind: 'qa',
      userId: ctx.userId,
      username: ctx.username,
      userRole: ctx.role,
      buildingScopeIds: scope,
      prompt: question.slice(0, 600),
      responsePreview: '',
      model: getSccAiStatus().model,
      status: 'error',
      errorMessage: String(err?.message || 'AI error'),
    });
    return res.status(err?.statusCode || 502).json({
      success: false,
      error: err?.message || 'AI assistant failed',
    });
  }
});

commandCenterRouter.get('/scc/ai/logs', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.use_ai_assistant', res)) return;
  return res.json({ success: true, logs: listAiInteractionLogs(getAllowedBuildingIds(ctx)) });
});

commandCenterRouter.get('/scc/ai/reports', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.view', res)) return;
  return res.json({ success: true, reports: listAiReports(getAllowedBuildingIds(ctx)) });
});

commandCenterRouter.post('/scc/ai/reports/generate', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.generate_ai_reports', res)) return;
  const scope = getAllowedBuildingIds(ctx);
  const reportType = ['daily_brief', 'weekly_security', 'building_risk', 'incident_summary', 'custom'].includes(
    req.body?.reportType
  )
    ? req.body.reportType
    : 'daily_brief';
  const periodDays = Math.min(90, Math.max(1, Number(req.body?.periodDays || 7)));
  const buildingId = req.body?.buildingId && req.body.buildingId !== 'all' ? String(req.body.buildingId) : null;
  const language: 'fa' | 'en' = req.body?.language === 'en' ? 'en' : 'fa';

  try {
    const generated = await generateSecurityAiReport({
      reportType,
      customFocus: req.body?.customFocus ? String(req.body.customFocus) : '',
      language,
      allowedBuildingIds: scope,
      buildingId,
      periodDays,
    });
    const record = saveAiReportRecord({
      title: generated.title,
      reportType,
      periodDays,
      buildingId,
      buildingName: req.body?.buildingName ? String(req.body.buildingName) : null,
      generatedAt: generated.contextGeneratedAt,
      generatedBy: ctx.fullName,
      model: generated.model,
      dataSources: generated.dataSources,
      executiveSummary: generated.executiveSummary,
      facts: generated.facts,
      interpretations: generated.interpretations,
      missingData: generated.missingData,
      recommendations: generated.recommendations,
      referencedRecords: generated.referencedRecords,
      isAdvisoryOnly: true,
      promptNotice:
        language === 'en'
          ? 'Advisory AI-generated summary based strictly on permitted recorded data. Review before acting.'
          : 'گزارش مشورتی تولیدشده توسط هوش مصنوعی بر اساس داده‌های مجاز ثبت‌شده؛ پیش از اقدام توسط کاربر بررسی شود.',
    });
    saveAiInteractionLog({
      kind: 'report',
      userId: ctx.userId,
      username: ctx.username,
      userRole: ctx.role,
      buildingScopeIds: scope,
      prompt: `report:${reportType} (${periodDays}d)`,
      responsePreview: record.executiveSummary.slice(0, 400),
      model: generated.model,
      status: 'success',
      errorMessage: null,
    });
    recordSccAudit({
      action: 'SCC_AI_REPORT_GENERATED',
      title: `تولید گزارش هوشمند: ${record.title}`,
      titleEn: `AI Security Report Generated: ${reportType}`,
      details: `period=${periodDays}d, building=${buildingId || 'all'}`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      ipAddress: ctx.ipAddress,
    });
    return res.json({ success: true, report: record });
  } catch (err: any) {
    saveAiInteractionLog({
      kind: 'report',
      userId: ctx.userId,
      username: ctx.username,
      userRole: ctx.role,
      buildingScopeIds: scope,
      prompt: `report:${reportType}`,
      responsePreview: '',
      model: getSccAiStatus().model,
      status: 'error',
      errorMessage: String(err?.message || 'AI report error'),
    });
    return res.status(err?.statusCode || 502).json({
      success: false,
      error: err?.message || 'Failed to generate AI report',
    });
  }
});

commandCenterRouter.get('/scc/ai/recommendations', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.view', res)) return;
  return res.json({ success: true, recommendations: listAiRecommendations(getAllowedBuildingIds(ctx)) });
});

commandCenterRouter.post('/scc/ai/recommendations/generate', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.generate_ai_reports', res)) return;
  const scope = getAllowedBuildingIds(ctx);
  const periodDays = Math.min(90, Math.max(1, Number(req.body?.periodDays || 14)));
  const buildingId = req.body?.buildingId && req.body.buildingId !== 'all' ? String(req.body.buildingId) : null;
  const language: 'fa' | 'en' = req.body?.language === 'en' ? 'en' : 'fa';

  try {
    const out = await generateSecurityRecommendations({
      language,
      allowedBuildingIds: scope,
      buildingId,
      periodDays,
    });
    const ts = new Date().toISOString();
    const saved = saveAiRecommendations(
      out.items.map((x) => ({
        ...x,
        buildingId,
        buildingName: req.body?.buildingName ? String(req.body.buildingName) : null,
        generatedAt: ts,
        generatedBy: ctx.fullName,
        model: out.model,
      }))
    );
    recordSccAudit({
      action: 'SCC_AI_RECOMMENDATIONS_GENERATED',
      title: 'تولید توصیه‌های مشورتی هوش مصنوعی',
      titleEn: 'Advisory AI Recommendations Generated',
      details: `count=${saved.length}, period=${periodDays}d`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      ipAddress: ctx.ipAddress,
    });
    return res.json({ success: true, recommendations: saved });
  } catch (err: any) {
    return res.status(err?.statusCode || 502).json({
      success: false,
      error: err?.message || 'Failed to generate recommendations',
    });
  }
});

commandCenterRouter.post('/scc/ai/recommendations/:id/review', async (req: Request, res: Response) => {
  const ctx = await resolveAuth(req, res);
  if (!ctx) return;
  if (!checkPerm(ctx, 'command_center.manage_alerts', res)) return;
  const reviewStatus = req.body?.reviewStatus;
  if (!['approved_for_followup', 'dismissed', 'pending_review'].includes(reviewStatus)) {
    return res.status(400).json({ success: false, error: 'Invalid reviewStatus' });
  }
  try {
    const rec = reviewAiRecommendation({
      id: req.params.id,
      reviewStatus,
      reviewNote: req.body?.reviewNote ? String(req.body.reviewNote) : undefined,
      reviewerName: ctx.fullName,
      allowedBuildingIds: getAllowedBuildingIds(ctx),
    });
    recordSccAudit({
      action: 'SCC_AI_RECOMMENDATION_REVIEWED',
      title: 'بررسی انسانی توصیه هوش مصنوعی',
      titleEn: 'AI Recommendation Reviewed',
      details: `${rec.id} → ${reviewStatus}`,
      actorUsername: ctx.username,
      actorRole: ctx.role,
      ipAddress: ctx.ipAddress,
    });
    return res.json({ success: true, recommendation: rec });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Failed to review recommendation' });
  }
});
