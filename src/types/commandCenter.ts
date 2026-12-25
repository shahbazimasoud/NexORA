export type SccPermissionKey =
  | 'command_center.view'
  | 'command_center.view_all_buildings'
  | 'command_center.view_analytics'
  | 'command_center.manage_alerts'
  | 'command_center.assign_alerts'
  | 'command_center.escalate_alerts'
  | 'command_center.view_risk_analysis'
  | 'command_center.use_ai_assistant'
  | 'command_center.generate_ai_reports'
  | 'command_center.export_reports'
  | 'command_center.configure_dashboards';

export type SccAlertSeverity = 'critical' | 'high' | 'medium' | 'low' | 'informational';
export type SccAlertPriority = 'urgent' | 'high' | 'medium' | 'low';
export type SccAlertStatus =
  | 'new'
  | 'acknowledged'
  | 'assigned'
  | 'in_progress'
  | 'resolved'
  | 'closed';

export type SccSourceModule =
  | 'visitor'
  | 'incident'
  | 'parking'
  | 'movement'
  | 'patrol'
  | 'keys'
  | 'emergency'
  | 'command_center';

export type SccDataKind =
  | 'confirmed_event'
  | 'rule_warning'
  | 'statistical_anomaly'
  | 'ai_suggestion';

export type SccFreshnessState = 'fresh' | 'delayed' | 'stale' | 'no_data' | 'unavailable';

export interface SccAlertHistoryEntry {
  id: string;
  at: string;
  actorId: string;
  actorName: string;
  action:
    | 'created'
    | 'acknowledged'
    | 'assigned'
    | 'status_changed'
    | 'escalated'
    | 'reassigned'
    | 'note_added'
    | 'resolved'
    | 'closed'
    | 'reopened'
    | 'source_updated';
  fromStatus?: SccAlertStatus | null;
  toStatus?: SccAlertStatus | null;
  note?: string | null;
}

export interface SccAlert {
  id: string;
  referenceCode: string;
  fingerprint: string; // stable source-reference deduplication key
  title: string;
  titleEn: string;
  description: string;
  descriptionEn: string;
  sourceModule: SccSourceModule;
  sourceRecordType: string;
  sourceRecordId: string;
  sourceRefCode?: string | null;
  sourceTab: string;
  sourceStatus?: string | null; // snapshot of upstream record status; NEVER auto-closes alert
  sourceUpdatedAt?: string | null;
  buildingId?: string | null;
  buildingName?: string | null;
  category: string;
  severity: SccAlertSeverity;
  priority: SccAlertPriority;
  status: SccAlertStatus;
  dataKind: SccDataKind;
  assignedUserId?: string | null;
  assignedUserName?: string | null;
  escalationLevel: number;
  escalatedAt?: string | null;
  acknowledgedByName?: string | null;
  acknowledgedAt?: string | null;
  resolvedByName?: string | null;
  resolvedAt?: string | null;
  resolutionNote?: string | null;
  closedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  history: SccAlertHistoryEntry[];
}

export interface SccEscalationRule {
  id: string;
  name: string;
  nameEn: string;
  enabled: boolean;
  severities: SccAlertSeverity[];
  categories: string[];
  unacknowledgedAfterMinutes: number;
  escalateToPriority: SccAlertPriority;
  notifySuperAdmins: boolean;
  notifyUserIds: string[];
  messageTemplate?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface SccWidgetConfig {
  id: string;
  enabled: boolean;
  order: number;
  size: 'sm' | 'md' | 'lg';
}

export interface SccDashboardConfig {
  userId: string;
  scope: 'user' | 'org_default';
  widgets: SccWidgetConfig[];
  updatedAt: string;
}

export interface SccKpiItem {
  id: string;
  labelFa: string;
  labelEn: string;
  value: number;
  subLabelFa?: string;
  subLabelEn?: string;
  severity: 'normal' | 'warning' | 'critical';
  sourceModule: SccSourceModule;
  sourceLabelFa: string;
  sourceLabelEn: string;
  targetTab: string;
  targetFilter?: string;
  lastUpdatedAt: string;
  freshness: SccFreshnessState;
  dataCaveatFa?: string;
  dataCaveatEn?: string;
}

export interface SccModuleSourceStatus {
  module: SccSourceModule;
  labelFa: string;
  labelEn: string;
  operational: boolean;
  lastEventAt: string | null;
  freshness: SccFreshnessState;
  recordCount: number;
  noteFa?: string;
  noteEn?: string;
}

export interface SccDashboardPayload {
  generatedAt: string;
  allowedBuildingCount: number;
  totalBuildingCount: number;
  isAllBuildingsScope: boolean;
  kpis: SccKpiItem[];
  sourceStatuses: SccModuleSourceStatus[];
  alertBreakdown: {
    totalOpen: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
    informational: number;
    unacknowledged: number;
    escalated: number;
    assignedToMe: number;
  };
  recentAlerts: SccAlert[];
  recentTimeline: SccTimelineEvent[];
  topRisks: SccRiskIndicator[];
  widgetConfig: SccDashboardConfig;
  dataCompletenessNoticeFa: string;
  dataCompletenessNoticeEn: string;
}

export interface SccBuildingZoneNode {
  id: string;
  kind: 'parking_area' | 'patrol_checkpoint' | 'assembly_point' | 'key_storage';
  name: string;
  floorOrZone: string;
  status: string;
  sourceModule: SccSourceModule;
  sourceRecordId: string;
  targetTab: string;
  lastUpdatedAt: string | null;
}

export interface SccBuildingOverview {
  buildingId: string;
  buildingCode: string;
  buildingName: string;
  organizationId: string;
  emergencyStatus: 'normal' | 'elevated' | 'active_emergency';
  activeEmergencies: number;
  activeIncidents: number;
  criticalIncidents: number;
  visitorsRecordedPresent: number;
  missingExitVisitors: number;
  activePatrols: number;
  missedPatrols: number;
  overdueKeys: number;
  parkingViolations: number;
  movementDiscrepancies: number;
  outstandingAlerts: number;
  unresolvedCorrectiveActions: number;
  riskScore: number;
  riskLevel: 'low' | 'moderate' | 'elevated' | 'high' | 'critical';
  sourceSummaryFa: string;
  sourceSummaryEn: string;
  lastUpdatedAt: string | null;
  freshness: SccFreshnessState;
  occupancyCaveatFa: string;
  occupancyCaveatEn: string;
  zones: SccBuildingZoneNode[];
  activeEvents: Array<{
    id: string;
    refCode: string;
    title: string;
    severity: string;
    sourceModule: SccSourceModule;
    targetTab: string;
    at: string;
  }>;
}

export interface SccTimelineEvent {
  id: string;
  timestamp: string;
  sourceModule: SccSourceModule;
  category: string;
  severity: SccAlertSeverity;
  status: string;
  title: string;
  titleEn: string;
  summary: string;
  summaryEn: string;
  buildingId?: string | null;
  buildingName?: string | null;
  responsibleName?: string | null;
  sourceRecordId: string;
  sourceRefCode?: string | null;
  targetTab: string;
  dataKind: SccDataKind;
}

export interface SccRiskEvidenceRef {
  sourceModule: SccSourceModule;
  recordId: string;
  refCode?: string | null;
  label: string;
  at: string;
  targetTab: string;
}

export interface SccRiskScoreFactor {
  labelFa: string;
  labelEn: string;
  points: number;
  explanationFa: string;
  explanationEn: string;
}

export interface SccRiskIndicator {
  id: string;
  ruleCode: string;
  titleFa: string;
  titleEn: string;
  descriptionFa: string;
  descriptionEn: string;
  buildingId?: string | null;
  buildingName?: string | null;
  score: number; // 0..100
  level: 'low' | 'moderate' | 'elevated' | 'high' | 'critical';
  dataKind: Exclude<SccDataKind, 'ai_suggestion'>;
  confidence: 'high' | 'medium' | 'low';
  detectionMethodFa: string;
  detectionMethodEn: string;
  observationPeriodLabel: string;
  evidenceCount: number;
  evidenceRefs: SccRiskEvidenceRef[];
  factors: SccRiskScoreFactor[];
  detectedAt: string;
}

export interface SccRiskAssessment {
  id: string;
  assessedAt: string;
  assessedBy: string;
  periodDays: number;
  buildingScopeIds: string[] | null;
  overallScore: number;
  overallLevel: 'low' | 'moderate' | 'elevated' | 'high' | 'critical';
  indicatorCount: number;
  highOrCriticalCount: number;
  indicators: SccRiskIndicator[];
  noteFa: string;
  noteEn: string;
}

export interface SccAnalyticsBundle {
  generatedAt: string;
  periodDays: number;
  startDate: string;
  endDate: string;
  buildingId: string | null;
  incidents: {
    total: number;
    open: number;
    closed: number;
    bySeverity: Array<{ key: string; count: number }>;
    byCategory: Array<{ key: string; count: number }>;
    byBuilding: Array<{ buildingId: string; buildingName: string; count: number }>;
    byDay: Array<{ date: string; count: number }>;
    avgResolutionHours: number | null;
    resolutionSampleSize: number;
    dataNoticeFa: string;
    dataNoticeEn: string;
  };
  patrols: {
    totalExecutions: number;
    completed: number;
    missed: number;
    incomplete: number;
    delayed: number;
    checkpointComplianceRate: number | null;
    observationsCount: number;
    byBuilding: Array<{ buildingId: string; buildingName: string; total: number; missed: number; completed: number }>;
  };
  access: {
    totalVisitRequests: number;
    approved: number;
    rejected: number;
    pending: number;
    entryEvents: number;
    exitEvents: number;
    deniedEvents: number;
    recordedPresent: number;
    missingExitRecords: number;
    restrictionViolations: number;
    byBuilding: Array<{ buildingId: string; buildingName: string; visits: number; denied: number }>;
    presenceCaveatFa: string;
    presenceCaveatEn: string;
  };
  emergency: {
    totalEvents: number;
    activeEvents: number;
    drillsCount: number;
    openCorrectiveActions: number;
    overdueCorrectiveActions: number;
    alertsAwaitingAck: number;
  };
  keysAndMovement: {
    overdueKeys: number;
    lostOrDamagedKeys: number;
    openKeyEvents: number;
    totalMovements: number;
    activeMovements: number;
    openDiscrepancies: number;
    overdueReturns: number;
    parkingViolationsOpen: number;
  };
  buildingComparison: Array<{
    buildingId: string;
    buildingName: string;
    incidents: number;
    missedPatrols: number;
    deniedAccess: number;
    overdueKeys: number;
    movementDiscrepancies: number;
    parkingViolations: number;
    openAlerts: number;
  }>;
}

export interface SccAiReportRecord {
  id: string;
  title: string;
  reportType: 'daily_brief' | 'weekly_security' | 'building_risk' | 'incident_summary' | 'custom';
  periodDays: number;
  buildingId: string | null;
  buildingName?: string | null;
  generatedAt: string;
  generatedBy: string;
  model: string;
  dataSources: string[];
  executiveSummary: string;
  facts: string[];
  interpretations: string[];
  missingData: string[];
  recommendations: string[];
  referencedRecords: string[];
  isAdvisoryOnly: true;
  promptNotice: string;
}

export interface SccAiRecommendation {
  id: string;
  title: string;
  rationale: string;
  suggestedAction: string;
  priority: SccAlertPriority;
  sourceModule: SccSourceModule;
  relatedRef?: string | null;
  buildingId?: string | null;
  buildingName?: string | null;
  generatedAt: string;
  generatedBy: string;
  model: string;
  isAutonomousAllowed: false;
  reviewStatus: 'pending_review' | 'approved_for_followup' | 'dismissed';
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  reviewNote?: string | null;
}

export interface SccAiInteractionLog {
  id: string;
  kind: 'qa' | 'report' | 'recommendations';
  userId: string;
  username: string;
  userRole: string;
  buildingScopeIds: string[] | null;
  prompt: string;
  responsePreview: string;
  model: string;
  status: 'success' | 'error';
  errorMessage?: string | null;
  createdAt: string;
}

export interface SccAiStatus {
  configured: boolean;
  provider: string;
  model: string;
  readOnlyContext: true;
  autonomousActionsDisabled: true;
}

export interface SccOperationsItem {
  id: string;
  refCode: string;
  title: string;
  category: string;
  sourceModule: SccSourceModule;
  severity: SccAlertSeverity;
  status: string;
  buildingId?: string | null;
  buildingName?: string | null;
  assignedTo?: string | null;
  targetTab: string;
  updatedAt: string;
}
