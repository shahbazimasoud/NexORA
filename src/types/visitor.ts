/**
 * NEXORA — Phase 2: Visitor & Access Management Types
 */

export type VamPermissionKey =
  | 'visitor.view'
  | 'visitor.create'
  | 'visitor.edit'
  | 'visitor.delete'
  | 'visitor.view_sensitive_fields'
  | 'visit_request.view'
  | 'visit_request.create'
  | 'visit_request.approve'
  | 'visit_request.reject'
  | 'visit_request.cancel'
  | 'visit_entry.register'
  | 'visit_exit.register'
  | 'visit_presence.view'
  | 'visit_history.view'
  | 'access_restriction.view'
  | 'access_restriction.create'
  | 'access_restriction.approve'
  | 'access_restriction.edit'
  | 'access_restriction.suspend'
  | 'access_restriction.cancel'
  | 'access_restriction.view_reason'
  | 'access_restriction.exception_authorize'
  | 'visitor_vehicle.view'
  | 'visitor_vehicle.create'
  | 'visitor_vehicle.edit'
  | 'visitor_vehicle.history.view';

export type VamPersonCategory =
  | 'visitor'
  | 'contractor'
  | 'vendor'
  | 'vip'
  | 'auditor'
  | 'former_employee'
  | 'delivery'
  | 'other';

export type VamVisitStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'expired'
  | 'checked_in'
  | 'checked_out';

export type VamApprovalStage = 'host' | 'department' | 'security';

export type VamRestrictionType = 'temporary' | 'permanent';
export type VamRestrictionScope = 'building' | 'organization';
export type VamRestrictionStatus =
  | 'pending_approval'
  | 'active'
  | 'suspended'
  | 'cancelled'
  | 'expired';

export type VamEventType =
  | 'visitor_entry'
  | 'visitor_exit'
  | 'qr_validation_success'
  | 'qr_validation_failed'
  | 'unauthorized_attempt'
  | 'restricted_access_attempt'
  | 'exceptional_access_granted'
  | 'exceptional_entry'
  | 'manual_correction'
  | 'vehicle_entry'
  | 'vehicle_exit'
  | 'plate_mismatch';

export interface VamOrganization {
  id: string;
  name: string;
  code: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VamBuilding {
  id: string;
  organizationId: string;
  name: string;
  code: string;
  address?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VamDepartment {
  id: string;
  organizationId: string;
  buildingId?: string | null;
  name: string;
  code?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VamEntrance {
  id: string;
  buildingId: string;
  name: string;
  code?: string;
  supportsVehicle: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VamWorkflowConfig {
  organizationId: string;
  requireHostApproval: boolean;
  requireDepartmentApproval: boolean;
  requireSecurityApproval: boolean;
  allowUnscheduledVisits: boolean;
  defaultPassBufferMinutes: number;
  updatedBy?: string;
  updatedAt: string;
}

export interface VamPerson {
  id: string;
  organizationId: string;
  fullName: string;
  nationalId?: string | null;
  nationalIdMasked?: boolean;
  idType: 'national_id' | 'passport' | 'employee_card' | 'driver_license' | 'other';
  phone?: string | null;
  phoneMasked?: boolean;
  company?: string;
  category: VamPersonCategory;
  avatarUrl?: string;
  hasVehicle?: boolean;
  defaultVehiclePlate?: string | null;
  notes?: string | null;
  linkedUserId?: string | null;
  isArchived: boolean;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
  // Computed operational summary
  hasActiveRestriction?: boolean;
  currentlyInside?: boolean;
  totalVisits?: number;
  lastVisitDate?: string | null;
}

export interface VamVisitApproval {
  id: string;
  visitRequestId: string;
  stage: VamApprovalStage;
  decision: 'pending' | 'approved' | 'rejected';
  decidedBy?: string | null;
  decidedByName?: string | null;
  comment?: string | null;
  decidedAt?: string | null;
  createdAt: string;
}

export interface VamAccessPass {
  id: string;
  visitRequestId: string;
  personId: string;
  referenceCode: string;
  tokenPreview: string;
  authorizedBuildingId: string;
  authorizedBuildingName?: string;
  validFrom: string;
  validUntil: string;
  status: 'active' | 'used' | 'revoked' | 'expired';
  useCount: number;
  maxUses: number;
  issuedBy?: string;
  revokedBy?: string | null;
  revokedAt?: string | null;
  createdAt: string;
  qrDataUrl?: string;
  rawToken?: string;
}

export interface VamVisitRequest {
  id: string;
  referenceCode: string;
  organizationId: string;
  personId: string;
  personName?: string;
  personCompany?: string;
  personCategory?: VamPersonCategory;
  personPhone?: string | null;
  personNationalId?: string | null;
  hostUserId?: string | null;
  hostName: string;
  departmentId?: string | null;
  departmentName?: string | null;
  buildingId: string;
  buildingName?: string;
  entranceId?: string | null;
  visitDate: string;
  expectedArrival: string;
  expectedDeparture: string;
  purpose: string;
  notes?: string | null;
  hasVehicle?: boolean;
  vehiclePlate?: string | null;
  vehicleId?: string | null;
  isUnscheduled: boolean;
  isExceptional: boolean;
  exceptionAuthId?: string | null;
  status: VamVisitStatus;
  currentStage?: VamApprovalStage | null;
  requiredStages: VamApprovalStage[];
  rejectionReason?: string | null;
  createdBy: string;
  createdByName?: string;
  checkedInAt?: string | null;
  checkedOutAt?: string | null;
  createdAt: string;
  updatedAt: string;
  approvals?: VamVisitApproval[];
  hasActivePass?: boolean;
  activePassStatus?: string | null;
  hasActiveRestriction?: boolean;
  restrictionAction?: string | null;
}

export interface VamAccessRestriction {
  id: string;
  organizationId: string;
  personId: string;
  personName?: string;
  personCompany?: string;
  restrictionType: VamRestrictionType;
  scope: VamRestrictionScope;
  buildingIds: string[];
  buildingNames?: string[];
  startDate: string;
  endDate?: string | null;
  reasonCategory: string;
  confidentialReason?: string | null; // Stripped by backend if user lacks access_restriction.view_reason
  reasonRedacted?: boolean;
  operationalAction: string;
  supportingDocs: Array<{ name: string; ref?: string }>;
  requestedBy: string;
  requestedByName?: string;
  approvedBy?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  status: VamRestrictionStatus;
  createdAt: string;
  updatedAt: string;
}

export interface VamRestrictionHistoryEntry {
  id: string;
  restrictionId: string;
  personId: string;
  personName?: string;
  action:
    | 'created'
    | 'approved'
    | 'edited'
    | 'suspended'
    | 'resumed'
    | 'cancelled'
    | 'extended'
    | 'expired'
    | 'exception_authorized';
  previousStatus?: VamRestrictionStatus | null;
  newStatus?: VamRestrictionStatus | null;
  notes?: string | null; // Redacted if confidential and user lacks permission
  actorUserId?: string;
  actorName?: string;
  createdAt: string;
}

export interface VamExceptionalAuthorization {
  id: string;
  restrictionId: string;
  personId: string;
  personName?: string;
  buildingId: string;
  buildingName?: string;
  validFrom: string;
  validUntil: string;
  purpose: string;
  conditions?: string | null;
  requestedBy: string;
  approvedBy: string;
  approvedByName?: string;
  status: 'active' | 'used' | 'revoked' | 'expired';
  usedAt?: string | null;
  createdAt: string;
}

export interface VamVehicle {
  id: string;
  organizationId: string;
  licensePlate: string;
  normalizedPlate: string;
  makeModel?: string;
  color?: string;
  personId?: string | null;
  personName?: string | null;
  parkingAuthorized: boolean;
  notes?: string | null;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
  visitCount?: number;
  lastAccessAt?: string | null;
}

export interface VamVisitEvent {
  id: string;
  organizationId: string;
  eventType: VamEventType;
  visitRequestId?: string | null;
  referenceCode?: string | null;
  personId?: string | null;
  personName?: string | null;
  buildingId?: string | null;
  buildingName?: string | null;
  entranceId?: string | null;
  entranceName?: string | null;
  vehicleId?: string | null;
  expectedPlate?: string | null;
  observedPlate?: string | null;
  plateMismatch: boolean;
  passId?: string | null;
  restrictionId?: string | null;
  exceptionAuthId?: string | null;
  result: 'success' | 'denied' | 'warning';
  details?: string | null;
  isManualCorrection: boolean;
  correctionNote?: string | null;
  actorUserId?: string | null;
  actorName?: string | null;
  ipAddress?: string | null;
  createdAt: string;
}

export interface VamDashboardSummary {
  todayTotalVisits: number;
  todayVehiclesCount: number;
  todayVehiclesWithPlateCount: number;
  todayVehiclesWithoutPlateCount: number;
  currentlyInside: number;
  pendingApprovals: number;
  approvedVisits: number;
  rejectedVisits: number;
  expiredPasses: number;
  activeRestrictions: number;
  unscheduledVisits: number;
  missingExitRecords: number;
  byBuilding: Array<{ buildingId: string; buildingName: string; total: number; inside: number }>;
  byStatus: Array<{ status: string; count: number }>;
  byDepartment: Array<{ departmentName: string; count: number }>;
  recentEvents: VamVisitEvent[];
  peopleInsideList: VamVisitRequest[];
}

export interface VamMetadata {
  organizations: VamOrganization[];
  buildings: VamBuilding[];
  departments: VamDepartment[];
  entrances: VamEntrance[];
  workflowConfigs: VamWorkflowConfig[];
  hosts: Array<{ id: string; username: string; fullName: string; role?: string }>;
  permissions: Record<VamPermissionKey, boolean>;
}
