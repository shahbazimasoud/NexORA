/**
 * NEXORA — Phase 3: Incident Management & Occurrence Logbook Types
 */

export type IncPermissionKey =
  | 'incident.view'
  | 'incident.create'
  | 'incident.edit'
  | 'incident.assign'
  | 'incident.reassign'
  | 'incident.reject'
  | 'incident.resolve'
  | 'incident.close'
  | 'incident.reopen'
  | 'incident.view_confidential'
  | 'incident.investigation.view'
  | 'incident.investigation.manage'
  | 'incident.evidence.view'
  | 'incident.evidence.upload'
  | 'incident.evidence.manage'
  | 'incident.action.view'
  | 'incident.action.create'
  | 'incident.action.assign'
  | 'incident.action.complete'
  | 'incident.action.review'
  | 'logbook.view'
  | 'logbook.create'
  | 'logbook.edit'
  | 'logbook.followup'
  | 'logbook.convert_to_incident'
  | 'logbook.delete'
  | 'shift_handover.view'
  | 'shift_handover.create'
  | 'shift_handover.acknowledge';

export type IncSeverity = 'low' | 'medium' | 'high' | 'critical';
export type IncPriority = 'low' | 'normal' | 'high' | 'urgent';
export type IncImpact = 'minor' | 'moderate' | 'major' | 'severe';
export type IncConfidentiality = 'internal' | 'restricted' | 'confidential';

export type IncStatus =
  | 'draft'
  | 'reported'
  | 'pending_assessment'
  | 'accepted'
  | 'assigned'
  | 'under_investigation'
  | 'action_required'
  | 'pending_review'
  | 'resolved'
  | 'closed'
  | 'rejected'
  | 'reopened';

export type IncSource =
  | 'manual_security'
  | 'guard_report'
  | 'employee_report'
  | 'manager_report'
  | 'logbook_conversion'
  | 'visitor_management'
  | 'access_restriction';

export type IncActionType = 'immediate' | 'corrective' | 'preventive';
export type IncActionStatus =
  | 'pending'
  | 'assigned'
  | 'in_progress'
  | 'completed'
  | 'rejected'
  | 'overdue'
  | 'cancelled';

export type IncTimelineKind = 'operational' | 'status_change' | 'administrative' | 'system';

export type IncShift = 'morning' | 'afternoon' | 'night';

export interface IncCategory {
  id: string;
  organizationId: string;
  name: string;
  nameFa: string;
  code: string;
  defaultSeverity: IncSeverity;
  defaultPriority: IncPriority;
  description?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface IncType {
  id: string;
  categoryId: string;
  name: string;
  nameFa: string;
  code: string;
  requiresWitnessField?: boolean;
  requiresAssetField?: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface IncPriorityRule {
  id: string;
  organizationId: string;
  severity: IncSeverity;
  impact: IncImpact | 'any';
  suggestedPriority: IncPriority;
  responseGuidance?: string;
}

export interface IncIncident {
  id: string;
  referenceCode: string;
  organizationId: string;
  buildingId: string;
  buildingName?: string;
  departmentId?: string | null;
  departmentName?: string | null;
  floorLocation?: string;
  title: string;
  categoryId: string;
  categoryName?: string;
  categoryNameFa?: string;
  typeId?: string | null;
  typeName?: string | null;
  description: string;
  incidentDate: string;
  incidentTime: string;
  severity: IncSeverity;
  priority: IncPriority;
  suggestedPriority?: IncPriority;
  priorityOverrideReason?: string | null;
  impact: IncImpact;
  confidentiality: IncConfidentiality;
  isRedacted?: boolean;
  status: IncStatus;
  source: IncSource;
  sourceRefType?: string | null;
  sourceRefId?: string | null;
  sourceRefCode?: string | null;
  reporterUserId?: string | null;
  reporterName?: string;
  affectedPerson?: string | null;
  witnesses?: string | null;
  suspectedIndividual?: string | null;
  responsibleDepartmentId?: string | null;
  responsibleDepartmentName?: string | null;
  assignedToUserId?: string | null;
  assignedToName?: string | null;
  expectedResolutionDate?: string | null;
  relatedPersonId?: string | null;
  relatedPersonName?: string | null;
  relatedVisitRequestId?: string | null;
  relatedVisitRef?: string | null;
  relatedVehicleId?: string | null;
  relatedVehiclePlate?: string | null;
  relatedAssetRef?: string | null;
  notes?: string | null;
  resolutionSummary?: string | null;
  closureNotes?: string | null;
  closureExceptionReason?: string | null;
  rejectionReason?: string | null;
  acknowledgedAt?: string | null;
  firstAssignedAt?: string | null;
  resolvedAt?: string | null;
  closedAt?: string | null;
  reopenedCount: number;
  createdBy: string;
  createdByName?: string;
  createdAt: string;
  updatedAt: string;
  // Computed helpers
  isOverdue?: boolean;
  openActionsCount?: number;
  mandatoryOpenActionsCount?: number;
  evidenceCount?: number;
}

export interface IncAssignment {
  id: string;
  incidentId: string;
  previousAssigneeId?: string | null;
  previousAssigneeName?: string | null;
  newAssigneeId?: string | null;
  newAssigneeName?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
  expectedResolutionDate?: string | null;
  reason?: string | null;
  assignedByUserId: string;
  assignedByName: string;
  createdAt: string;
}

export interface IncStatusHistory {
  id: string;
  incidentId: string;
  previousStatus?: IncStatus | null;
  newStatus: IncStatus;
  reason?: string | null;
  actorUserId: string;
  actorName: string;
  createdAt: string;
}

export interface IncTimelineEvent {
  id: string;
  incidentId: string;
  eventKind: IncTimelineKind;
  eventType: string;
  summary: string;
  details?: string | null;
  actorUserId?: string | null;
  actorName: string;
  createdAt: string;
}

export interface IncInvestigationEntry {
  id: string;
  incidentId: string;
  entryType: 'note' | 'witness_statement' | 'finding' | 'suspected_cause';
  title?: string;
  content: string;
  isConfidential: boolean;
  isRedacted?: boolean;
  authorUserId: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
}

export interface IncEvidenceItem {
  id: string;
  incidentId: string;
  title: string;
  evidenceType: 'document' | 'image' | 'video_ref' | 'other';
  description?: string | null;
  fileName?: string | null;
  fileRef?: string | null;
  checksumSha256?: string | null;
  collectedAt: string;
  collectorUserId: string;
  collectorName: string;
  isConfidential: boolean;
  isArchived: boolean;
  accessHistory?: Array<{ action: string; actorName: string; at: string }>;
  createdAt: string;
}

export interface IncCorrectiveAction {
  id: string;
  incidentId: string;
  incidentRefCode?: string;
  incidentTitle?: string;
  actionType: IncActionType;
  title: string;
  description?: string | null;
  responsibleUserId?: string | null;
  responsibleName?: string | null;
  responsibleDepartmentId?: string | null;
  responsibleDepartmentName?: string | null;
  dueDate?: string | null;
  priority: IncPriority;
  isMandatory: boolean;
  status: IncActionStatus;
  isOverdue?: boolean;
  completionEvidence?: string | null;
  completedAt?: string | null;
  reviewerUserId?: string | null;
  reviewerName?: string | null;
  reviewResult?: string | null;
  reviewedAt?: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface IncLogbookCategory {
  id: string;
  organizationId: string;
  name: string;
  nameFa: string;
  code: string;
  isActive: boolean;
  createdAt: string;
}

export interface IncLogbookHistoryEntry {
  id: string;
  entryId: string;
  changeType:
    | 'created'
    | 'edited'
    | 'followup_added'
    | 'linked_incident'
    | 'converted_to_incident'
    | 'archived';
  previousSnapshot?: Record<string, any> | null;
  note?: string | null;
  actorUserId: string;
  actorName: string;
  createdAt: string;
}

export interface IncLogbookEntry {
  id: string;
  referenceCode: string;
  organizationId: string;
  buildingId: string;
  buildingName?: string;
  location?: string;
  shift: IncShift;
  categoryId: string;
  categoryName?: string;
  categoryNameFa?: string;
  entryDate: string;
  entryTime: string;
  title: string;
  description: string;
  relatedPeople?: string | null;
  linkedIncidentId?: string | null;
  linkedIncidentRef?: string | null;
  convertedIncidentId?: string | null;
  convertedIncidentRef?: string | null;
  convertedBy?: string | null;
  convertedAt?: string | null;
  requiresFollowup: boolean;
  status: 'recorded' | 'followup_required' | 'followup_completed' | 'converted' | 'archived';
  registeredByUserId: string;
  registeredByName: string;
  followupNotes?: Array<{ text: string; actorName: string; createdAt: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface IncShiftHandover {
  id: string;
  referenceCode: string;
  organizationId: string;
  buildingId: string;
  buildingName?: string;
  outgoingShift: IncShift;
  incomingShift: IncShift;
  handoverAt: string;
  outgoingUserId: string;
  outgoingUserName: string;
  incomingUserId?: string | null;
  incomingUserName?: string | null;
  ongoingIssues?: string | null;
  openIncidentIds: string[];
  openIncidentsSummary?: Array<{ id: string; referenceCode: string; title: string; severity: IncSeverity; status: IncStatus }>;
  outstandingTasks?: string | null;
  facilityObservations?: string | null;
  notesForNextShift?: string | null;
  status: 'pending_ack' | 'acknowledged';
  acks: Array<{
    id: string;
    acknowledgedByUserId: string;
    acknowledgedByName: string;
    notes?: string | null;
    acknowledgedAt: string;
  }>;
  createdAt: string;
}

export interface IncDashboardSummary {
  totalIncidents: number;
  newIncidents: number;
  openIncidents: number;
  underInvestigation: number;
  highAndCritical: number;
  awaitingAssignment: number;
  awaitingReview: number;
  overdueIncidents: number;
  resolvedIncidents: number;
  closedIncidents: number;
  byBuilding: Array<{ buildingId: string; buildingName: string; count: number }>;
  byCategory: Array<{ categoryId: string; categoryName: string; count: number }>;
  bySeverity: Array<{ severity: IncSeverity; count: number }>;
  byTrend: Array<{ date: string; count: number }>;
  openActionsCount: number;
  overdueActionsCount: number;
  todayLogbookEntries: number;
  pendingHandovers: number;
}

export interface IncAnalyticsReport {
  totalIncidents: number;
  byCategory: Array<{ name: string; count: number }>;
  byBuilding: Array<{ name: string; count: number }>;
  bySeverity: Array<{ severity: string; count: number }>;
  byTrend: Array<{ date: string; count: number }>;
  avgAckMinutes: number | null;
  avgAssignMinutes: number | null;
  avgResolveHours: number | null;
  avgCloseHours: number | null;
  overduePercentage: number;
  reopenedPercentage: number;
  actionCompletionRate: number;
  logbookByShift: Array<{ shift: string; count: number }>;
  incidentsFromLogbook: number;
  recurringCategories: Array<{ name: string; count: number }>;
  metricDefinitions: Array<{ key: string; en: string; fa: string }>;
}

export interface IncMetadata {
  organizations: Array<{ id: string; name: string; code: string }>;
  buildings: Array<{ id: string; name: string; code: string; organizationId: string }>;
  departments: Array<{ id: string; name: string; buildingId?: string | null }>;
  users: Array<{ id: string; username: string; fullName: string; role?: string }>;
  categories: IncCategory[];
  types: IncType[];
  priorityRules: IncPriorityRule[];
  logbookCategories: IncLogbookCategory[];
  permissions: Record<IncPermissionKey, boolean>;
}
