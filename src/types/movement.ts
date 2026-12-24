export type MovPermissionKey =
  | 'movement.dashboard.view'
  | 'movement.request.view'
  | 'movement.request.create'
  | 'movement.request.edit'
  | 'movement.request.cancel'
  | 'movement.request.approve'
  | 'movement.dispatch.authorize'
  | 'movement.dispatch.confirm'
  | 'movement.custody.transfer'
  | 'movement.arrival.confirm'
  | 'movement.receipt.confirm'
  | 'movement.return.confirm'
  | 'movement.discrepancy.create'
  | 'movement.discrepancy.manage'
  | 'movement.close'
  | 'movement.report.view';

export type MovType =
  | 'internal_transfer'
  | 'department_transfer'
  | 'temporary_exit'
  | 'permanent_exit'
  | 'contractor_handover'
  | 'return_to_org'
  | 'other';

export type MovStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'ready_for_dispatch'
  | 'released'
  | 'in_transit'
  | 'arrived'
  | 'awaiting_receipt'
  | 'received'
  | 'partially_received'
  | 'disputed'
  | 'return_pending'
  | 'returned'
  | 'closed'
  | 'cancelled';

export type MovApprovalStageKey =
  | 'department_manager'
  | 'asset_owner'
  | 'management'
  | 'security'
  | 'dispatch_auth';

export type MovDiscrepancyType =
  | 'missing_item'
  | 'quantity_mismatch'
  | 'damaged_item'
  | 'wrong_item'
  | 'serial_mismatch'
  | 'delivery_not_confirmed'
  | 'custody_dispute'
  | 'other';

export type MovDiscrepancyStatus = 'open' | 'investigating' | 'resolved' | 'closed';

export interface MovItem {
  id: string;
  movementId: string;
  itemName: string;
  category: string;
  description: string;
  quantity: number;
  dispatchedQuantity: number;
  receivedQuantity: number;
  returnedQuantity: number;
  unit: string;
  assetRecordId?: string | null;
  assetTag: string;
  serialNumber: string;
  conditionBefore: string;
  estimatedValue?: number | null;
  currency: string;
  attachments: Array<{ name: string; url?: string; note?: string }>;
  returnRequired: boolean;
  expectedReturnDate: string;
  createdAt: string;
}

export interface MovApproval {
  id: string;
  movementId: string;
  stageOrder: number;
  stageKey: MovApprovalStageKey;
  stageLabelFa: string;
  stageLabelEn: string;
  requiredRole: string;
  decision: 'pending' | 'approved' | 'rejected' | 'skipped';
  approverId?: string | null;
  approverName?: string | null;
  approverRole?: string | null;
  comments: string;
  rejectionReason: string;
  decidedAt?: string | null;
  createdAt: string;
}

export interface MovCustodyTransfer {
  id: string;
  movementId: string;
  itemId?: string | null;
  itemScopeLabel: string;
  stageLabel: string;
  previousCustodianId?: string | null;
  previousCustodianName: string;
  newCustodianId?: string | null;
  newCustodianName: string;
  handoverLocation: string;
  quantity?: number | null;
  itemCondition: string;
  verificationMethod: 'digital_ack' | 'otp' | 'qr_plus_ack' | 'exception_override';
  otpVerified: boolean;
  qrVerified: boolean;
  acknowledged: boolean;
  acknowledgedById?: string | null;
  acknowledgedByName?: string | null;
  acknowledgedAt?: string | null;
  recordedById?: string;
  recordedByName?: string;
  evidence: Array<{ name: string; url?: string; note?: string }>;
  notes: string;
  handoverTime: string;
}

export interface MovEvent {
  id: string;
  movementId: string;
  eventType: string;
  fromStatus?: MovStatus | null;
  toStatus?: MovStatus | null;
  location: string;
  actorId?: string;
  actorName?: string;
  actorRole?: string;
  details: string;
  metadata?: Record<string, any>;
  eventTime: string;
}

export interface MovReceiptItemLine {
  itemId: string;
  itemName: string;
  expectedQty: number;
  receivedQty: number;
  outstandingQty: number;
  condition: string;
  notes?: string;
}

export interface MovReceipt {
  id: string;
  movementId: string;
  receiptType: 'full' | 'partial';
  receivedById?: string;
  receivedByName: string;
  receivedLocation: string;
  items: MovReceiptItemLine[];
  evidence: Array<{ name: string; url?: string; note?: string }>;
  notes: string;
  receivedAt: string;
}

export interface MovReturn {
  id: string;
  movementId: string;
  movementRefNo?: string;
  itemId: string;
  itemName?: string;
  returnedQuantity: number;
  conditionOnReturn: string;
  returnedByName: string;
  verifiedById?: string;
  verifiedByName?: string;
  verificationStatus: 'pending_verification' | 'verified' | 'damaged' | 'missing' | 'exception';
  exceptionReason: string;
  evidence: Array<{ name: string; url?: string; note?: string }>;
  notes: string;
  returnedAt: string;
}

export interface MovDiscrepancy {
  id: string;
  referenceNo: string;
  movementId: string;
  movementRefNo?: string;
  itemId?: string | null;
  itemName?: string | null;
  discrepancyType: MovDiscrepancyType;
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  reportedById?: string;
  reportedByName?: string;
  assignedInvestigatorId?: string | null;
  assignedInvestigatorName: string;
  evidence: Array<{ name: string; url?: string; note?: string }>;
  status: MovDiscrepancyStatus;
  resolution: string;
  closureApprovedById?: string | null;
  closureApprovedByName?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MovRequest {
  id: string;
  referenceNo: string;
  movementType: MovType;
  organizationId: string;
  organizationName?: string;
  requesterUserId?: string;
  requesterPersonId?: string | null;
  requesterName: string;
  departmentId?: string | null;
  departmentName: string;
  sourceBuildingId: string;
  sourceBuildingName?: string;
  sourceLocation: string;
  destinationBuildingId?: string | null;
  destinationBuildingName?: string;
  destinationLocation: string;
  externalRecipient: string;
  carrierName: string;
  carrierContact: string;
  currentCustodianId?: string | null;
  currentCustodianName: string;
  requestDate: string;
  plannedMovementDate: string;
  expectedArrivalTime: string;
  expectedReturnDate: string;
  returnConditions: string;
  reason: string;
  status: MovStatus;
  currentApprovalStageOrder: number;
  qrExpiresAt?: string | null;
  qrIssuedToken?: string | null; // only returned on authorized issuance/detail view
  releasedAt?: string | null;
  arrivedAt?: string | null;
  closedAt?: string | null;
  closedByName?: string | null;
  overrideReason: string;
  notes: string;
  itemCount?: number;
  returnRequired?: boolean;
  isOverdueReturn?: boolean;
  openDiscrepancyCount?: number;
  criticalDiscrepancyCount?: number;
  items?: MovItem[];
  createdAt: string;
  updatedAt: string;
}

export interface MovDashboardSummary {
  totalRequests: number;
  pendingApprovals: number;
  approvedMovements: number;
  readyForDispatch: number;
  inTransit: number;
  awaitingReceipt: number;
  partiallyReceived: number;
  overdueReturns: number;
  openDiscrepancies: number;
  completedMovements: number;
}

export interface MovMetadata {
  organizations: Array<{ id: string; name: string; nameFa?: string }>;
  buildings: Array<{ id: string; organizationId: string; name: string; nameFa?: string }>;
  departments: Array<{ id: string; organizationId: string; buildingId?: string | null; name: string; nameFa?: string }>;
  persons: Array<{ id: string; fullName: string; phone?: string; organizationId?: string }>;
  users: Array<{ id: string; username: string; fullName: string; role: string }>;
  cachedAssets: Array<{ id: string; name: string; assetTag: string; serialNumber: string; category: string }>;
  permissions: Record<MovPermissionKey, boolean>;
}
