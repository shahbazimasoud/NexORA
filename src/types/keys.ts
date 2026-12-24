export type KeyPermissionKey =
  | 'key.dashboard.view'
  | 'key.view'
  | 'key.create'
  | 'key.edit'
  | 'key.category.manage'
  | 'key.storage.manage'
  | 'key.policy.manage'
  | 'key.request'
  | 'key.approve'
  | 'key.checkout'
  | 'key.return'
  | 'key.overdue.view'
  | 'key.incident.create'
  | 'key.restricted.view'
  | 'key.report.view';

export type KeyStatus =
  | 'available'
  | 'checked_out'
  | 'under_investigation'
  | 'restricted'
  | 'lost'
  | 'damaged'
  | 'decommissioned';

export type KeyClassification = 'standard' | 'restricted' | 'high_security' | 'master';

export type KeyEventType =
  | 'lost'
  | 'damaged'
  | 'unauthorized_use'
  | 'unauthorized_return'
  | 'missing_from_storage'
  | 'suspicious_activity'
  | 'emergency_access'
  | 'lock_replaced';

export interface KeyCategory {
  id: string;
  name: string;
  nameFa: string;
  code: string;
  isRestrictedDefault: boolean;
  requiresApprovalDefault: boolean;
  maxCheckoutHoursDefault: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface KeyStorageLocation {
  id: string;
  name: string;
  organizationId: string;
  buildingId: string;
  buildingName?: string;
  physicalLocation: string;
  responsibleDepartmentId?: string | null;
  responsibleDepartmentName: string;
  authorizedCustodians: string[];
  managementMode: 'manual';
  operationalStatus: 'active' | 'inactive' | 'maintenance';
  createdAt: string;
  updatedAt: string;
}

export interface KeyItem {
  id: string;
  referenceCode: string;
  name: string;
  categoryId: string;
  categoryName?: string;
  categoryNameFa?: string;
  organizationId: string;
  buildingId: string;
  buildingName?: string;
  floorZone: string;
  roomArea: string;
  accessPointDescription: string;
  internalIdCode: string;
  storageLocationId?: string | null;
  storageLocationName?: string;
  keySetLabel: string;
  isMasterKey: boolean;
  securityClassification: KeyClassification;
  allowMultipleCheckouts: boolean;
  status: KeyStatus;
  notes: string;
  activeCheckoutId?: string | null;
  currentCustodianName?: string | null;
  expectedReturnAt?: string | null;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface KeyAccessPolicy {
  id: string;
  name: string;
  categoryId: string;
  categoryName?: string;
  buildingId?: string | null;
  authorizedRoles: string[];
  authorizedDepartmentIds: string[];
  requiresApproval: boolean;
  requiresDualAuth: boolean;
  maxCheckoutHours: number;
  allowedStartHour: string;
  allowedEndHour: string;
  emergencyAccessAllowed: boolean;
  requireReturnConfirmation: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface KeyApprovalEntry {
  approverId: string;
  approverName: string;
  approverRole: string;
  decision: 'approved' | 'rejected';
  comments: string;
  decidedAt: string;
}

export interface KeyRequest {
  id: string;
  referenceCode: string;
  keyId: string;
  keyRefCode?: string;
  keyName?: string;
  isMasterKey?: boolean;
  organizationId: string;
  buildingId: string;
  requesterUserId?: string;
  requesterName: string;
  receivingPersonName: string;
  purpose: string;
  expectedReturnAt: string;
  isEmergency: boolean;
  emergencyJustification: string;
  status: 'pending_approval' | 'approved' | 'rejected' | 'issued' | 'cancelled';
  requiredApprovals: number;
  approvalCount: number;
  approvals: KeyApprovalEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface KeyCheckout {
  id: string;
  referenceCode: string;
  keyId: string;
  keyRefCode?: string;
  keyName?: string;
  isMasterKey?: boolean;
  requestId?: string | null;
  organizationId: string;
  buildingId: string;
  buildingName?: string;
  receivingPersonName: string;
  requestingPersonName: string;
  approverName: string;
  issuingOfficerId?: string;
  issuingOfficerName: string;
  purpose: string;
  conditionAtCheckout: string;
  dualAcknowledged: boolean;
  isEmergency: boolean;
  checkedOutAt: string;
  expectedReturnAt: string;
  returnedAt?: string | null;
  status: 'active' | 'returned' | 'partially_returned' | 'not_returned';
  returnCondition?: string | null;
  receivingOfficerName?: string | null;
  returnNotes: string;
  escalatedAt?: string | null;
  isOverdue?: boolean;
  overdueMinutes?: number;
  createdAt: string;
  updatedAt: string;
}

export interface KeyEvent {
  id: string;
  referenceCode: string;
  keyId: string;
  keyRefCode?: string;
  keyName?: string;
  isMasterKey?: boolean;
  organizationId: string;
  buildingId: string;
  eventType: KeyEventType;
  description: string;
  lastKnownCustodian: string;
  location: string;
  reporterId?: string;
  reporterName: string;
  investigationStatus: 'open' | 'investigating' | 'resolved' | 'closed';
  resolution: string;
  lockChangeRequired: boolean;
  lockChangeCompleted: boolean;
  linkedIncidentId?: string | null;
  linkedIncidentRef?: string | null;
  convertedByName?: string | null;
  convertedAt?: string | null;
  eventTime: string;
  createdAt: string;
}

export interface KeyDashboardSummary {
  totalKeys: number;
  availableKeys: number;
  issuedKeys: number;
  overdueKeys: number;
  restrictedKeys: number;
  masterKeys: number;
  lostOrDamagedKeys: number;
  pendingRequests: number;
  emergencyCheckouts: number;
  openKeyEvents: number;
  storageLocationsCount: number;
  cabinetIntegrationNotice: string;
}

export interface KeyMetadata {
  organizations: Array<{ id: string; name: string; nameFa?: string }>;
  buildings: Array<{ id: string; organizationId: string; name: string; nameFa?: string }>;
  departments: Array<{ id: string; organizationId: string; name: string; nameFa?: string }>;
  users: Array<{ id: string; username: string; fullName: string; role: string }>;
  categories: KeyCategory[];
  storageLocations: KeyStorageLocation[];
  permissions: Record<KeyPermissionKey, boolean>;
}
