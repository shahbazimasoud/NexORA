export type EmgPermissionKey =
  | 'emergency.view'
  | 'emergency.view_all_buildings'
  | 'emergency.manage_plans'
  | 'emergency.manage_scenarios'
  | 'emergency.manage_assembly_points'
  | 'emergency.manage_response_teams'
  | 'emergency.report'
  | 'emergency.declare'
  | 'emergency.manage_active_events'
  | 'emergency.send_alerts'
  | 'emergency.manage_evacuation'
  | 'emergency.manage_accountability'
  | 'emergency.declare_all_clear'
  | 'emergency.manage_drills'
  | 'emergency.review_events'
  | 'emergency.manage_corrective_actions'
  | 'emergency.view_reports'
  | 'emergency.export_reports';

export type EmgCategory =
  | 'fire_smoke'
  | 'earthquake'
  | 'medical'
  | 'power_outage'
  | 'flooding'
  | 'hazmat'
  | 'security_threat'
  | 'evacuation'
  | 'lockdown'
  | 'shelter_in_place'
  | 'infrastructure_outage';

export type EmgResponseMode =
  | 'evacuation'
  | 'lockdown'
  | 'shelter_in_place'
  | 'containment'
  | 'infrastructure';

export type EmgPlanStatus =
  | 'draft'
  | 'under_review'
  | 'approved'
  | 'active'
  | 'superseded'
  | 'archived';

export interface EmgPlanVersion {
  id: string;
  planId: string;
  versionNumber: number;
  title: string;
  status: EmgPlanStatus;
  instructions: string;
  changeSummary: string;
  approvedBy?: string | null;
  approvedAt?: string | null;
  effectiveDate?: string | null;
  reviewDate?: string | null;
  documents: string[];
  evacuationMapRef?: string | null;
  createdBy: string;
  createdAt: string;
}

export interface EmgPlan {
  id: string;
  referenceCode: string;
  title: string;
  category: EmgCategory;
  organizationId: string;
  buildingId: string;
  buildingName?: string;
  floors: string[];
  zones: string[];
  ownerUserId?: string | null;
  ownerName?: string | null;
  departmentId?: string | null;
  approvalAuthority?: string | null;
  currentVersionNumber: number;
  status: EmgPlanStatus;
  effectiveDate?: string | null;
  reviewDate?: string | null;
  instructions: string;
  documents: string[];
  evacuationMapRef?: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  versions?: EmgPlanVersion[];
}

export interface EmgScenario {
  id: string;
  referenceCode: string;
  name: string;
  category: EmgCategory;
  responseMode: EmgResponseMode;
  buildingIds: string[];
  locationsNote?: string | null;
  checklist: string[];
  responsibleRoles: string[];
  requiredTeamTypes: EmgTeamType[];
  alertTemplate: string;
  instructions: string;
  assemblyPointIds: string[];
  escalationConditions: string;
  closureRequirements: string;
  safetyReviewed: boolean;
  safetyReviewedBy?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type EmgAssemblyPointStatus = 'active' | 'unavailable' | 'restricted' | 'maintenance';

export interface EmgAssemblyPoint {
  id: string;
  referenceCode: string;
  name: string;
  organizationId: string;
  buildingId: string;
  buildingName?: string;
  locationDescription: string;
  capacity?: number | null;
  accessibilityInfo?: string | null;
  coordinatorUserId?: string | null;
  coordinatorName?: string | null;
  status: EmgAssemblyPointStatus;
  relatedPlanIds: string[];
  mapReference?: string | null;
  coordinates?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type EmgRouteType = 'primary' | 'alternative' | 'accessible';
export type EmgRouteAvailability = 'unverified' | 'confirmed_clear' | 'blocked' | 'restricted';

export interface EmgEvacuationRoute {
  id: string;
  referenceCode: string;
  name: string;
  buildingId: string;
  buildingName?: string;
  floor?: string | null;
  zone?: string | null;
  routeType: EmgRouteType;
  emergencyExits?: string | null;
  restrictedZones?: string | null;
  assemblyPointId?: string | null;
  assemblyPointName?: string | null;
  availabilityStatus: EmgRouteAvailability;
  verifiedBy?: string | null;
  verifiedAt?: string | null;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type EmgTeamType =
  | 'incident_commander'
  | 'security_response'
  | 'floor_warden'
  | 'evacuation_coordinator'
  | 'first_aid'
  | 'facilities'
  | 'communications'
  | 'support';

export interface EmgTeamMember {
  id: string;
  teamId: string;
  userId: string;
  userName: string;
  roleTitle?: string | null;
  contactPhone?: string | null;
  availability: 'available' | 'on_duty' | 'deployed' | 'unavailable';
  addedAt: string;
}

export interface EmgResponseTeam {
  id: string;
  referenceCode: string;
  name: string;
  teamType: EmgTeamType;
  leaderUserId?: string | null;
  leaderName?: string | null;
  departmentId?: string | null;
  buildingId?: string | null;
  buildingName?: string;
  contactInfo?: string | null;
  shiftAssignment?: string | null;
  responsibilities?: string | null;
  isActive: boolean;
  members: EmgTeamMember[];
  createdAt: string;
  updatedAt: string;
}

export type EmgSeverity = 'low' | 'medium' | 'high' | 'critical';
export type EmgEventStatus =
  | 'reported'
  | 'under_validation'
  | 'active'
  | 'response_in_progress'
  | 'contained'
  | 'all_clear'
  | 'closed';

export type EmgEvacuationStatus =
  | 'not_required'
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'halted';

export interface EmgEvent {
  id: string;
  referenceCode: string;
  title: string;
  description: string;
  category: EmgCategory;
  responseMode: EmgResponseMode;
  severity: EmgSeverity;
  status: EmgEventStatus;
  organizationId: string;
  buildingId: string;
  buildingName?: string;
  affectedFloors: string[];
  affectedZones: string[];
  scenarioId?: string | null;
  scenarioName?: string | null;
  planId?: string | null;
  reportedByUserId?: string | null;
  reportedByName: string;
  reportedAt: string;
  declaredByUserId?: string | null;
  declaredByName?: string | null;
  declaredAt?: string | null;
  firstResponseAt?: string | null;
  containedAt?: string | null;
  allClearByName?: string | null;
  allClearAt?: string | null;
  closedByName?: string | null;
  closedAt?: string | null;
  commanderUserId?: string | null;
  commanderName?: string | null;
  isOverrideActivation: boolean;
  overrideReason?: string | null;
  linkedIncidentId?: string | null;
  linkedIncidentCode?: string | null;
  evacuationStatus: EmgEvacuationStatus;
  evacuationStartedAt?: string | null;
  evacuationCompletedAt?: string | null;
  attachments: string[];
  closureSummary?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type EmgAssignmentStatus =
  | 'assigned'
  | 'acknowledged'
  | 'en_route'
  | 'on_scene'
  | 'completed'
  | 'released';

export interface EmgAssignment {
  id: string;
  eventId: string;
  teamId?: string | null;
  teamName: string;
  assignedUserId?: string | null;
  assignedUserName?: string | null;
  roleInEvent?: string | null;
  status: EmgAssignmentStatus;
  notes?: string | null;
  assignedBy: string;
  assignedAt: string;
  updatedAt: string;
}

export type EmgAlertAudience =
  | 'all_employees'
  | 'building_employees'
  | 'floor_zone'
  | 'response_teams'
  | 'security'
  | 'managers'
  | 'custom';

export type EmgAlertChannel = 'in_app' | 'email' | 'sms' | 'mobile_push';
export type EmgDeliveryStatus = 'sent' | 'delivered' | 'unknown' | 'failed';
export type EmgAckStatus = 'acknowledged' | 'not_acknowledged' | 'escalated';

export interface EmgAlertAck {
  id: string;
  alertId: string;
  userId: string;
  userName: string;
  channel: EmgAlertChannel;
  deliveryStatus: EmgDeliveryStatus;
  ackStatus: EmgAckStatus;
  acknowledgedAt?: string | null;
  note?: string | null;
  clientEventId?: string | null;
}

export interface EmgAlert {
  id: string;
  referenceCode: string;
  eventId?: string | null;
  eventCode?: string | null;
  drillId?: string | null;
  drillCode?: string | null;
  isDrill: boolean;
  title: string;
  severity: EmgSeverity;
  organizationId?: string | null;
  buildingId?: string | null;
  buildingName?: string;
  zone?: string | null;
  targetAudience: EmgAlertAudience;
  targetRecipientIds: string[];
  message: string;
  instructions?: string | null;
  channels: EmgAlertChannel[];
  channelAvailabilityNote: string;
  ackDeadlineAt?: string | null;
  escalationMinutes?: number | null;
  sentBy: string;
  sentAt: string;
  acks: EmgAlertAck[];
  stats: {
    total: number;
    sent: number;
    deliveredConfirmed: number;
    deliveryUnknown: number;
    failed: number;
    acknowledged: number;
    notAcknowledged: number;
    escalated: number;
  };
}

export type EmgPersonSource = 'employee' | 'visitor' | 'contractor' | 'manual';
export type EmgAccountabilityStatus =
  | 'expected'
  | 'evacuating'
  | 'at_assembly_point'
  | 'confirmed_safe'
  | 'not_yet_accounted_for'
  | 'location_unknown'
  | 'exempted';

export type EmgConfirmationSource =
  | 'access_estimate'
  | 'physical_verification'
  | 'self_report'
  | 'warden_manual'
  | 'offline_sync';

export interface EmgAccountabilityRecord {
  id: string;
  eventId: string;
  personSource: EmgPersonSource;
  personId: string;
  personName: string;
  personRoleOrCompany?: string | null;
  lastRecordedBuildingId?: string | null;
  lastRecordedLocation?: string | null;
  lastRecordedAt?: string | null;
  expectedAssemblyPointId?: string | null;
  expectedAssemblyPointName?: string | null;
  status: EmgAccountabilityStatus;
  isSystemEstimate: boolean;
  confirmationSource: EmgConfirmationSource;
  confirmedBy?: string | null;
  confirmedAt?: string | null;
  notes?: string | null;
  clientEventId?: string | null;
  updatedAt: string;
}

export interface EmgTimelineEntry {
  id: string;
  eventId: string;
  entryType:
    | 'status_change'
    | 'action'
    | 'note'
    | 'alert'
    | 'team'
    | 'evacuation'
    | 'accountability'
    | 'override'
    | 'handover'
    | 'incident_link';
  message: string;
  actorName: string;
  actorUserId?: string | null;
  source: 'panel' | 'offline_sync' | 'integration';
  clientEventId?: string | null;
  createdAt: string;
}

export type EmgDrillStatus = 'scheduled' | 'in_progress' | 'completed' | 'cancelled';

export type EmgDrillFindingType =
  | 'delayed_evacuation'
  | 'incomplete_accountability'
  | 'communication_failure'
  | 'unclear_responsibilities'
  | 'inaccessible_route'
  | 'insufficient_team_coverage'
  | 'outdated_documentation'
  | 'other';

export interface EmgDrillObservation {
  id: string;
  drillId: string;
  findingType: EmgDrillFindingType;
  severity: EmgSeverity;
  description: string;
  recordedBy: string;
  correctiveActionId?: string | null;
  createdAt: string;
}

export interface EmgDrill {
  id: string;
  referenceCode: string;
  title: string;
  scenarioId?: string | null;
  scenarioName?: string | null;
  category: EmgCategory;
  organizationId: string;
  buildingId: string;
  buildingName?: string;
  zones: string[];
  plannedStartAt: string;
  plannedEndAt?: string | null;
  actualStartAt?: string | null;
  actualEndAt?: string | null;
  expectedParticipantsCount: number;
  actualParticipantsCount: number;
  coordinatorUserId?: string | null;
  coordinatorName?: string | null;
  teamIds: string[];
  objectives?: string | null;
  evaluationCriteria?: string | null;
  status: EmgDrillStatus;
  evacuationDurationMinutes?: number | null;
  assemblyPointPerformance?: string | null;
  communicationEffectiveness?: string | null;
  teamPerformance?: string | null;
  delaysNotes?: string | null;
  deviationsNotes?: string | null;
  summary?: string | null;
  observations: EmgDrillObservation[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmgReview {
  id: string;
  eventId: string;
  eventCode?: string;
  eventTitle?: string;
  summary: string;
  teamPerformance?: string | null;
  alertEffectiveness?: string | null;
  accountabilityResults?: string | null;
  evacuationOrShelterPerformance?: string | null;
  injuriesOrDamageNotes?: string | null;
  operationalFailures?: string | null;
  lessonsLearned?: string | null;
  status: 'draft' | 'submitted' | 'approved';
  reviewedBy: string;
  approvedBy?: string | null;
  approvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type EmgCorrectiveActionStatus = 'open' | 'in_progress' | 'pending_verification' | 'closed';

export interface EmgCorrectiveAction {
  id: string;
  referenceCode: string;
  sourceType: 'event_review' | 'drill';
  sourceId: string;
  sourceCode?: string | null;
  title: string;
  description: string;
  priority: EmgSeverity;
  responsibleUserId?: string | null;
  responsibleName: string;
  dueDate?: string | null;
  status: EmgCorrectiveActionStatus;
  evidenceNote?: string | null;
  verificationNote?: string | null;
  verifiedBy?: string | null;
  closureApprovedBy?: string | null;
  closedAt?: string | null;
  linkedIncidentId?: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmgDashboardSummary {
  activeEmergencies: number;
  totalLiveEvents: number;
  awaitingValidation: number;
  byBuilding: Array<{ buildingId: string; buildingName: string; count: number; activeCount: number }>;
  bySeverity: Record<EmgSeverity, number>;
  byCategory: Record<string, number>;
  alertsAwaitingAck: number;
  totalTeams: number;
  activeTeams: number;
  availableMembers: number;
  accountability: {
    expected: number;
    confirmedSafe: number;
    atAssemblyPoint: number;
    notYetAccountedFor: number;
    locationUnknown: number;
    systemEstimateOnly: number;
    progressPercent: number | null;
  };
  evacuationInProgressCount: number;
  upcomingDrills: number;
  completedDrills: number;
  outstandingCorrectiveActions: number;
  overdueCorrectiveActions: number;
  plansPendingReview: number;
  plansDueForReview: number;
  averageResponseTimeMinutes: number | null;
  responseTimeSamplesCount: number;
  averageEvacuationMinutes: number | null;
  evacuationSamplesCount: number;
  supportedChannels: Array<{ channel: EmgAlertChannel; enabled: boolean; reasonFa: string; reasonEn: string }>;
  safetySystemDisclaimer: {
    fa: string;
    en: string;
  };
}
