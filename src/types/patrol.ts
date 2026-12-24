export type PatPermissionKey =
  | 'patrol.dashboard.view'
  | 'patrol.route.view'
  | 'patrol.route.manage'
  | 'patrol.checkpoint.view'
  | 'patrol.checkpoint.manage'
  | 'patrol.schedule.view'
  | 'patrol.schedule.create'
  | 'patrol.schedule.manage'
  | 'patrol.assignment.create'
  | 'patrol.assignment.manage'
  | 'patrol.execute'
  | 'patrol.checkpoint.verify'
  | 'patrol.observation.create'
  | 'patrol.history.view'
  | 'patrol.report.view';

export type PatRouteType =
  | 'indoor'
  | 'outdoor'
  | 'perimeter'
  | 'parking'
  | 'building_specific'
  | 'custom';

export type PatVerificationMethod = 'qr' | 'nfc' | 'gps' | 'manual';

export type PatExecutionStatus =
  | 'scheduled'
  | 'assigned'
  | 'acknowledged'
  | 'in_progress'
  | 'completed'
  | 'incomplete'
  | 'missed'
  | 'cancelled';

export type PatCheckpointResult =
  | 'not_visited'
  | 'verified'
  | 'verified_late'
  | 'failed'
  | 'manual_exception';

export type PatObservationCategory =
  | 'door_open'
  | 'damaged_equipment'
  | 'suspicious_activity'
  | 'lighting_failure'
  | 'water_leakage'
  | 'unauthorized_presence'
  | 'fire_safety'
  | 'unusual_noise'
  | 'equipment_malfunction'
  | 'other';

export interface PatCheckpoint {
  id: string;
  referenceCode: string;
  name: string;
  organizationId: string;
  buildingId: string;
  buildingName?: string;
  floorZone: string;
  locationDescription: string;
  checkpointType: string;
  verificationMethod: PatVerificationMethod;
  qrIssuedToken?: string;
  gpsLat?: number | null;
  gpsLng?: number | null;
  gpsRadiusMeters?: number | null;
  gpsEnabled: boolean;
  nfcSupported: boolean;
  guardInstructions: string;
  operationalStatus: 'active' | 'inactive' | 'maintenance';
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PatRouteHistoryEntry {
  at: string;
  actor: string;
  action: string;
  details: string;
}

export interface PatRoute {
  id: string;
  referenceCode: string;
  name: string;
  organizationId: string;
  buildingId: string;
  buildingName?: string;
  floorZone: string;
  routeType: PatRouteType;
  description: string;
  startPoint: string;
  endPoint: string;
  checkpointIds: string[];
  estimatedDurationMinutes: number;
  operationalStatus: 'active' | 'inactive';
  history: PatRouteHistoryEntry[];
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PatTemplate {
  id: string;
  name: string;
  organizationId: string;
  buildingId: string;
  routeId: string;
  routeName?: string;
  patrolType: PatRouteType;
  expectedDurationMinutes: number;
  requiredObservations: string;
  priority: 'low' | 'normal' | 'high' | 'critical';
  isActive: boolean;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PatToleranceRule {
  id: string;
  organizationId: string;
  allowedStartDelayMinutes: number;
  allowedCheckpointDelayMinutes: number;
  maxPatrolDurationMinutes: number;
  escalateMissedAfterMinutes: number;
  updatedBy?: string;
  updatedAt: string;
}

export interface PatSchedule {
  id: string;
  referenceCode: string;
  templateId?: string | null;
  routeId: string;
  routeName?: string;
  organizationId: string;
  buildingId: string;
  buildingName?: string;
  assignedUserId?: string | null;
  assignedUserName: string;
  assignedTeam: string;
  scheduledDate: string;
  startTime: string;
  expectedCompletionTime: string;
  recurrenceRule: 'once' | 'daily' | 'weekly' | 'custom';
  priority: 'low' | 'normal' | 'high' | 'critical';
  status: PatExecutionStatus;
  overrideConflictReason: string;
  notes: string;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PatAssignment {
  id: string;
  scheduleId: string;
  scheduleRefCode?: string;
  organizationId: string;
  buildingId: string;
  assignedUserId?: string | null;
  assignedUserName: string;
  assignedTeam: string;
  assignmentDate: string;
  status: 'assigned' | 'reassigned' | 'acknowledged' | 'cancelled' | 'completed';
  acknowledged: boolean;
  acknowledgedAt?: string | null;
  exceptionReason: string;
  assignedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PatCheckpointEvent {
  id: string;
  executionId: string;
  checkpointId: string;
  checkpointName?: string;
  checkpointRefCode?: string;
  checkpointOrder: number;
  guardUserId: string;
  guardName: string;
  verificationMethod: PatVerificationMethod;
  result: PatCheckpointResult;
  isLate: boolean;
  gpsLat?: number | null;
  gpsLng?: number | null;
  gpsAccuracyMeters?: number | null;
  overrideReason: string;
  notes: string;
  eventTime: string;
}

export interface PatExecution {
  id: string;
  referenceCode: string;
  scheduleId?: string | null;
  scheduleRefCode?: string;
  routeId: string;
  routeName?: string;
  organizationId: string;
  buildingId: string;
  buildingName?: string;
  guardUserId: string;
  guardName: string;
  status: PatExecutionStatus;
  actualStartTime: string;
  actualEndTime?: string | null;
  startLocation: string;
  deviceInfo: string;
  isLateStart: boolean;
  isLateCompletion: boolean;
  requiredCheckpoints: number;
  verifiedCheckpoints: number;
  missedCheckpoints?: number;
  cancellationReason: string;
  incompleteReason: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface PatObservation {
  id: string;
  referenceCode: string;
  executionId?: string | null;
  executionRefCode?: string;
  checkpointId?: string | null;
  checkpointName?: string;
  organizationId: string;
  buildingId: string;
  buildingName?: string;
  category: PatObservationCategory;
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  followUpRequired: boolean;
  reportedById?: string;
  reportedByName: string;
  linkedIncidentId?: string | null;
  linkedIncidentRef?: string | null;
  convertedByName?: string | null;
  convertedAt?: string | null;
  observedAt: string;
  createdAt: string;
}

export interface PatDashboardSummary {
  scheduledToday: number;
  activePatrols: number;
  completedPatrols: number;
  missedPatrols: number;
  incompletePatrols: number;
  delayedPatrols: number;
  cancelledPatrols: number;
  totalRequiredCheckpoints: number;
  totalVerifiedCheckpoints: number;
  checkpointComplianceRate: number;
  patrolCompletionRate: number;
  observationsCount: number;
  linkedIncidentsCount: number;
  byBuilding: Array<{ buildingId: string; buildingName: string; count: number; completed: number }>;
  byGuard: Array<{ guardName: string; count: number; completed: number }>;
  byRoute: Array<{ routeId: string; routeName: string; count: number; completed: number }>;
}

export interface PatMetadata {
  organizations: Array<{ id: string; name: string; nameFa?: string }>;
  buildings: Array<{ id: string; organizationId: string; name: string; nameFa?: string }>;
  users: Array<{ id: string; username: string; fullName: string; role: string }>;
  tolerance: PatToleranceRule;
  permissions: Record<PatPermissionKey, boolean>;
}
