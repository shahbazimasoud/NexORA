export type PrkPermissionKey =
  | 'parking.dashboard.view'
  | 'parking.area.view'
  | 'parking.area.manage'
  | 'parking.space.view'
  | 'parking.space.manage'
  | 'parking.permission.view'
  | 'parking.permission.create'
  | 'parking.permission.approve'
  | 'parking.permission.revoke'
  | 'parking.assignment.manage'
  | 'parking.reservation.view'
  | 'parking.reservation.create'
  | 'parking.reservation.approve'
  | 'parking.occupancy.manage'
  | 'parking.entry.register'
  | 'parking.exit.register'
  | 'parking.violation.view'
  | 'parking.violation.create'
  | 'parking.violation.resolve'
  | 'parking.report.view';

export type PrkAreaType = 'dedicated' | 'general' | 'visitor' | 'mixed' | 'motorcycle' | 'ev' | (string & {});

export interface PrkParkingType {
  id: string;
  code: string;
  labelFa: string;
  labelEn: string;
  description?: string;
  isActive: boolean;
  isSystem?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type PrkOperationalStatus = 'active' | 'maintenance' | 'blocked' | 'closed' | 'inactive';
export type PrkSpaceCategory =
  | 'dedicated'
  | 'general'
  | 'visitor'
  | 'management'
  | 'accessible'
  | 'motorcycle'
  | 'ev_charging';

export type PrkOccupancyStatus = 'available' | 'occupied' | 'reserved' | 'unavailable';
export type PrkOccupancySource = 'manual_recorded' | 'gate_event' | 'sensor_confirmed';

export type PrkPermissionType = 'permanent' | 'temporary' | 'visitor' | 'shared' | 'special';
export type PrkPermissionStatus = 'pending' | 'active' | 'rejected' | 'suspended' | 'revoked' | 'expired';

export type PrkAssignmentStatus = 'pending' | 'active' | 'rejected' | 'released' | 'expired';
export type PrkReservationStatus = 'pending' | 'approved' | 'rejected' | 'cancelled' | 'expired' | 'completed';

export type PrkViolationType =
  | 'unauthorized_vehicle'
  | 'unauthorized_area'
  | 'wrong_space'
  | 'expired_permission'
  | 'vehicle_mismatch'
  | 'outside_permitted_hours'
  | 'blocking_access'
  | 'duration_exceeded'
  | 'other';

export type PrkViolationStatus = 'open' | 'under_review' | 'resolved' | 'dismissed';

export type PrkEventType =
  | 'entry'
  | 'exit'
  | 'manual_occupancy'
  | 'unauthorized_attempt'
  | 'validation_failed'
  | 'reservation_checkin';

export interface PrkArea {
  id: string;
  organizationId: string;
  organizationName?: string;
  buildingId: string;
  buildingName?: string;
  name: string;
  code: string;
  location: string;
  floorOrZone: string;
  totalCapacity: number;
  parkingType: PrkAreaType;
  operationalStatus: 'active' | 'maintenance' | 'closed';
  accessRestrictions: string;
  description: string;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
  // Computed metrics (never conflating assignment with occupancy)
  spacesDefined?: number;
  dedicatedCount?: number;
  generalCount?: number;
  visitorCount?: number;
  assignedCount?: number;
  recordedOccupiedCount?: number;
  recordedAvailableCount?: number;
  reservedCount?: number;
}

export interface PrkZone {
  id: string;
  areaId: string;
  name: string;
  levelLabel: string;
  rowLabel: string;
  capacity: number;
  description: string;
  createdAt: string;
}

export interface PrkSpace {
  id: string;
  areaId: string;
  areaName?: string;
  buildingId?: string;
  buildingName?: string;
  zoneId?: string | null;
  spaceNumber: string;
  floorOrZone: string;
  rowLabel: string;
  category: PrkSpaceCategory;
  operationalStatus: PrkOperationalStatus;
  // Concept C: Last recorded operational occupancy (NOT guaranteed real-time physical occupancy)
  recordedOccupancyStatus: PrkOccupancyStatus;
  occupancySource: PrkOccupancySource;
  lastOccupancyUpdatedAt?: string | null;
  lastOccupancyVehicleId?: string | null;
  lastOccupancyPlate?: string | null;
  vehicleRestrictions: string;
  notes: string;
  // Enriched active Concept B assignment (kept separate from occupancy!)
  activeAssignment?: PrkAssignment | null;
  createdAt: string;
  updatedAt: string;
}

// Concept A: Parking Entitlement
export interface PrkPermission {
  id: string;
  referenceNo: string;
  subjectType: 'employee' | 'visitor' | 'contractor';
  personId?: string | null;
  userId?: string | null;
  personName: string;
  vehicleIds: string[];
  vehiclePlates: string[];
  visitRequestId?: string | null;
  visitRefNo?: string | null;
  visitStatus?: string | null;
  visitDate?: string | null;
  organizationId: string;
  organizationName?: string;
  buildingId: string;
  buildingName?: string;
  areaId: string;
  areaName?: string;
  permissionType: PrkPermissionType;
  startDate: string;
  endDate?: string | null;
  allowedDays: number[];
  allowedTimeFrom: string;
  allowedTimeTo: string;
  maxSimultaneousVehicles: number;
  status: PrkPermissionStatus;
  allowVisitExpiryException: boolean;
  requestedById?: string;
  requestedByName?: string;
  approvedById?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  decisionReason: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

// Concept B: Parking Assignment
export interface PrkAssignment {
  id: string;
  spaceId: string;
  spaceNumber?: string;
  spaceCategory?: PrkSpaceCategory;
  areaId: string;
  areaName?: string;
  buildingId?: string;
  buildingName?: string;
  personId?: string | null;
  userId?: string | null;
  personName: string;
  vehicleId?: string | null;
  licensePlate: string;
  permissionId?: string | null;
  allocationMethod: 'admin_direct' | 'employee_request';
  startDate: string;
  endDate?: string | null;
  isTemporary: boolean;
  status: PrkAssignmentStatus;
  requestedById?: string;
  requestedByName?: string;
  approvedById?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  releasedAt?: string | null;
  releasedByName?: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface PrkReservation {
  id: string;
  referenceNo: string;
  organizationId: string;
  buildingId: string;
  buildingName?: string;
  areaId: string;
  areaName?: string;
  spaceId?: string | null;
  spaceNumber?: string | null;
  personId?: string | null;
  userId?: string | null;
  personName: string;
  vehicleId?: string | null;
  licensePlate: string;
  requestedDate: string;
  startTime: string;
  endTime: string;
  parkingType: 'dedicated' | 'shared' | 'visitor' | 'ev_charging' | 'accessible';
  status: PrkReservationStatus;
  approvedById?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

// Concept C Event Log
export interface PrkOccupancyEvent {
  id: string;
  eventType: PrkEventType;
  organizationId: string;
  buildingId: string;
  buildingName?: string;
  areaId: string;
  areaName?: string;
  spaceId?: string | null;
  spaceNumber?: string | null;
  vehicleId?: string | null;
  licensePlate: string;
  personId?: string | null;
  personName: string;
  permissionId?: string | null;
  assignmentId?: string | null;
  reservationId?: string | null;
  visitRequestId?: string | null;
  occupancyStatusAfter?: PrkOccupancyStatus | null;
  occupancySource: PrkOccupancySource;
  validationResult: 'allowed' | 'denied' | 'warning';
  validationReason: string;
  recordedById?: string;
  recordedByName?: string;
  eventTime: string;
  notes: string;
}

export interface PrkViolation {
  id: string;
  referenceNo: string;
  organizationId: string;
  buildingId: string;
  buildingName?: string;
  areaId: string;
  areaName?: string;
  spaceId?: string | null;
  spaceNumber?: string | null;
  vehicleId?: string | null;
  licensePlate: string;
  personId?: string | null;
  personName: string;
  permissionId?: string | null;
  assignmentId?: string | null;
  reservationId?: string | null;
  violationType: PrkViolationType;
  severity: 'low' | 'medium' | 'high' | 'critical';
  occurredAt: string;
  description: string;
  reporterId?: string;
  reporterName?: string;
  evidence: Array<{ name: string; note?: string; url?: string }>;
  status: PrkViolationStatus;
  followupAction: string;
  resolutionDetails: string;
  resolvedById?: string | null;
  resolvedByName?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PrkDashboardSummary {
  totalCapacity: number;
  spacesDefined: number;
  dedicatedSpaces: number;
  generalSpaces: number;
  visitorSpaces: number;
  assignedSpaces: number;
  recordedAvailableSpaces: number;
  recordedOccupiedSpaces: number;
  recordedReservedSpaces: number;
  unavailableSpaces: number;
  activePermissions: number;
  expiringPermissions: number;
  pendingPermissions: number;
  activeReservations: number;
  openViolations: number;
  visitorPermissionsActive: number;
  occupancyDataNotice: string;
  sensorConfirmedCount: number;
  manualRecordedCount: number;
}

export interface PrkMetadata {
  organizations: Array<{ id: string; name: string; nameFa?: string }>;
  buildings: Array<{ id: string; organizationId: string; name: string; nameFa?: string }>;
  persons: Array<{ id: string; fullName: string; nationalId?: string; phone?: string; organizationId?: string; category?: string }>;
  vehicles: Array<{ id: string; licensePlate: string; personId?: string; ownerName?: string; vehicleType?: string; model?: string; color?: string }>;
  visitRequests: Array<{ id: string; referenceNo: string; personId: string; visitorName: string; buildingId: string; visitDate: string; status: string; vehiclePlate?: string }>;
  users: Array<{ id: string; username: string; fullName: string; role: string }>;
  areas: PrkArea[];
  parkingTypes?: PrkParkingType[];
  permissions: Record<PrkPermissionKey, boolean>;
}
