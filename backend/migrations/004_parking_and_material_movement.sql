-- NEXORA Phase 4: Parking Management & Material Movement Management
-- Migration: 004_parking_and_material_movement.sql
-- Reuses existing vam_organizations, vam_buildings, vam_departments, vam_persons, vam_vehicles, vam_visit_requests.
-- Does NOT create any duplicate RBAC, Audit Center, Notification, User, Person, Building, Department, or Vehicle table.

-- ============================================================================
-- PART A: PARKING MANAGEMENT
-- ============================================================================

CREATE TABLE IF NOT EXISTS prk_areas (
    id VARCHAR(128) PRIMARY KEY,
    organization_id VARCHAR(128) NOT NULL REFERENCES vam_organizations(id) ON DELETE RESTRICT,
    building_id VARCHAR(128) NOT NULL REFERENCES vam_buildings(id) ON DELETE RESTRICT,
    name VARCHAR(200) NOT NULL,
    code VARCHAR(64),
    location VARCHAR(255) DEFAULT '',
    floor_or_zone VARCHAR(128) DEFAULT '',
    total_capacity INTEGER NOT NULL DEFAULT 0,
    parking_type VARCHAR(64) NOT NULL DEFAULT 'mixed', -- dedicated | general | visitor | mixed | motorcycle | ev
    operational_status VARCHAR(32) NOT NULL DEFAULT 'active', -- active | maintenance | closed
    access_restrictions TEXT DEFAULT '',
    description TEXT DEFAULT '',
    created_by VARCHAR(128),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prk_areas_org_bldg ON prk_areas(organization_id, building_id);

CREATE TABLE IF NOT EXISTS prk_zones (
    id VARCHAR(128) PRIMARY KEY,
    area_id VARCHAR(128) NOT NULL REFERENCES prk_areas(id) ON DELETE CASCADE,
    name VARCHAR(128) NOT NULL,
    level_label VARCHAR(128) DEFAULT '', -- floor / zone / row label
    row_label VARCHAR(64) DEFAULT '',
    capacity INTEGER NOT NULL DEFAULT 0,
    description TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prk_zones_area ON prk_zones(area_id);

CREATE TABLE IF NOT EXISTS prk_spaces (
    id VARCHAR(128) PRIMARY KEY,
    area_id VARCHAR(128) NOT NULL REFERENCES prk_areas(id) ON DELETE RESTRICT,
    zone_id VARCHAR(128) REFERENCES prk_zones(id) ON DELETE SET NULL,
    space_number VARCHAR(64) NOT NULL,
    floor_or_zone VARCHAR(128) DEFAULT '',
    row_label VARCHAR(64) DEFAULT '',
    category VARCHAR(64) NOT NULL DEFAULT 'general', -- dedicated | general | visitor | management | accessible | motorcycle | ev_charging
    operational_status VARCHAR(32) NOT NULL DEFAULT 'active', -- active | maintenance | blocked | inactive
    -- Concept C (Occupancy): last recorded operational status, NOT guaranteed real-time sensor state
    recorded_occupancy_status VARCHAR(32) NOT NULL DEFAULT 'available', -- available | occupied | reserved | unavailable
    occupancy_source VARCHAR(32) NOT NULL DEFAULT 'manual_recorded', -- manual_recorded | gate_event | sensor_confirmed
    last_occupancy_updated_at TIMESTAMPTZ,
    last_occupancy_vehicle_id VARCHAR(128) REFERENCES vam_vehicles(id) ON DELETE SET NULL,
    vehicle_restrictions TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (area_id, space_number)
);

CREATE INDEX IF NOT EXISTS idx_prk_spaces_area_cat ON prk_spaces(area_id, category);

-- Concept A: Parking Entitlement (separate from Assignment & Occupancy)
CREATE TABLE IF NOT EXISTS prk_permissions (
    id VARCHAR(128) PRIMARY KEY,
    reference_no VARCHAR(64) UNIQUE NOT NULL,
    subject_type VARCHAR(32) NOT NULL DEFAULT 'employee', -- employee | visitor | contractor
    person_id VARCHAR(128) REFERENCES vam_persons(id) ON DELETE SET NULL,
    user_id VARCHAR(128),
    person_name VARCHAR(255) NOT NULL,
    vehicle_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    vehicle_plates_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    visit_request_id VARCHAR(128) REFERENCES vam_visit_requests(id) ON DELETE SET NULL,
    organization_id VARCHAR(128) NOT NULL REFERENCES vam_organizations(id) ON DELETE RESTRICT,
    building_id VARCHAR(128) NOT NULL REFERENCES vam_buildings(id) ON DELETE RESTRICT,
    area_id VARCHAR(128) NOT NULL REFERENCES prk_areas(id) ON DELETE RESTRICT,
    permission_type VARCHAR(64) NOT NULL DEFAULT 'permanent', -- permanent | temporary | visitor | shared | special
    start_date VARCHAR(32) NOT NULL,
    end_date VARCHAR(32),
    allowed_days_json JSONB NOT NULL DEFAULT '[0,1,2,3,4,5,6]'::jsonb,
    allowed_time_from VARCHAR(16) DEFAULT '00:00',
    allowed_time_to VARCHAR(16) DEFAULT '23:59',
    max_simultaneous_vehicles INTEGER NOT NULL DEFAULT 1,
    status VARCHAR(32) NOT NULL DEFAULT 'pending', -- pending | active | rejected | suspended | revoked | expired
    allow_visit_expiry_exception BOOLEAN NOT NULL DEFAULT FALSE,
    requested_by_id VARCHAR(128),
    requested_by_name VARCHAR(255),
    approved_by_id VARCHAR(128),
    approved_by_name VARCHAR(255),
    approved_at TIMESTAMPTZ,
    decision_reason TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    qr_token_hash VARCHAR(128),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prk_permissions_area_status ON prk_permissions(area_id, status);
CREATE INDEX IF NOT EXISTS idx_prk_permissions_visit ON prk_permissions(visit_request_id);

-- Concept B: Parking Assignment (dedicated space allocation, separate from Entitlement & Occupancy)
CREATE TABLE IF NOT EXISTS prk_assignments (
    id VARCHAR(128) PRIMARY KEY,
    space_id VARCHAR(128) NOT NULL REFERENCES prk_spaces(id) ON DELETE RESTRICT,
    area_id VARCHAR(128) NOT NULL REFERENCES prk_areas(id) ON DELETE RESTRICT,
    person_id VARCHAR(128) REFERENCES vam_persons(id) ON DELETE SET NULL,
    user_id VARCHAR(128),
    person_name VARCHAR(255) NOT NULL,
    vehicle_id VARCHAR(128) REFERENCES vam_vehicles(id) ON DELETE SET NULL,
    license_plate VARCHAR(64) DEFAULT '',
    permission_id VARCHAR(128) REFERENCES prk_permissions(id) ON DELETE SET NULL,
    allocation_method VARCHAR(32) NOT NULL DEFAULT 'admin_direct', -- admin_direct | employee_request
    start_date VARCHAR(32) NOT NULL,
    end_date VARCHAR(32),
    is_temporary BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(32) NOT NULL DEFAULT 'active', -- pending | active | rejected | released | expired
    requested_by_id VARCHAR(128),
    requested_by_name VARCHAR(255),
    approved_by_id VARCHAR(128),
    approved_by_name VARCHAR(255),
    approved_at TIMESTAMPTZ,
    released_at TIMESTAMPTZ,
    released_by_name VARCHAR(255),
    notes TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enforce uniqueness: prevent duplicate active assignments to the same parking space
CREATE UNIQUE INDEX IF NOT EXISTS idx_prk_assignments_unique_active_space
    ON prk_assignments(space_id) WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_prk_assignments_area_status ON prk_assignments(area_id, status);

CREATE TABLE IF NOT EXISTS prk_reservations (
    id VARCHAR(128) PRIMARY KEY,
    reference_no VARCHAR(64) UNIQUE NOT NULL,
    organization_id VARCHAR(128) NOT NULL REFERENCES vam_organizations(id) ON DELETE RESTRICT,
    building_id VARCHAR(128) NOT NULL REFERENCES vam_buildings(id) ON DELETE RESTRICT,
    area_id VARCHAR(128) NOT NULL REFERENCES prk_areas(id) ON DELETE RESTRICT,
    space_id VARCHAR(128) REFERENCES prk_spaces(id) ON DELETE SET NULL,
    person_id VARCHAR(128) REFERENCES vam_persons(id) ON DELETE SET NULL,
    user_id VARCHAR(128),
    person_name VARCHAR(255) NOT NULL,
    vehicle_id VARCHAR(128) REFERENCES vam_vehicles(id) ON DELETE SET NULL,
    license_plate VARCHAR(64) DEFAULT '',
    requested_date VARCHAR(32) NOT NULL,
    start_time VARCHAR(16) NOT NULL,
    end_time VARCHAR(16) NOT NULL,
    parking_type VARCHAR(64) NOT NULL DEFAULT 'shared', -- dedicated | shared | visitor | ev_charging | accessible
    status VARCHAR(32) NOT NULL DEFAULT 'pending', -- pending | approved | rejected | cancelled | expired | completed
    approved_by_id VARCHAR(128),
    approved_by_name VARCHAR(255),
    approved_at TIMESTAMPTZ,
    notes TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prk_reservations_area_date ON prk_reservations(area_id, requested_date, status);

-- Concept C event log: manual/gate occupancy updates, entry/exit & unauthorized attempts
CREATE TABLE IF NOT EXISTS prk_occupancy_events (
    id VARCHAR(128) PRIMARY KEY,
    event_type VARCHAR(64) NOT NULL, -- entry | exit | manual_occupancy | unauthorized_attempt | validation_failed | reservation_checkin
    organization_id VARCHAR(128) NOT NULL REFERENCES vam_organizations(id) ON DELETE RESTRICT,
    building_id VARCHAR(128) NOT NULL REFERENCES vam_buildings(id) ON DELETE RESTRICT,
    area_id VARCHAR(128) NOT NULL REFERENCES prk_areas(id) ON DELETE RESTRICT,
    space_id VARCHAR(128) REFERENCES prk_spaces(id) ON DELETE SET NULL,
    vehicle_id VARCHAR(128) REFERENCES vam_vehicles(id) ON DELETE SET NULL,
    license_plate VARCHAR(64) DEFAULT '',
    person_id VARCHAR(128) REFERENCES vam_persons(id) ON DELETE SET NULL,
    person_name VARCHAR(255) DEFAULT '',
    permission_id VARCHAR(128) REFERENCES prk_permissions(id) ON DELETE SET NULL,
    assignment_id VARCHAR(128) REFERENCES prk_assignments(id) ON DELETE SET NULL,
    reservation_id VARCHAR(128) REFERENCES prk_reservations(id) ON DELETE SET NULL,
    visit_request_id VARCHAR(128) REFERENCES vam_visit_requests(id) ON DELETE SET NULL,
    occupancy_status_after VARCHAR(32), -- available | occupied | reserved | unavailable
    occupancy_source VARCHAR(32) NOT NULL DEFAULT 'manual_recorded', -- manual_recorded | gate_event | sensor_confirmed
    validation_result VARCHAR(32) NOT NULL DEFAULT 'allowed', -- allowed | denied | warning
    validation_reason TEXT DEFAULT '',
    recorded_by_id VARCHAR(128),
    recorded_by_name VARCHAR(255),
    event_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    notes TEXT DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_prk_events_area_time ON prk_occupancy_events(area_id, event_time DESC);
CREATE INDEX IF NOT EXISTS idx_prk_events_plate ON prk_occupancy_events(UPPER(license_plate));

CREATE TABLE IF NOT EXISTS prk_violations (
    id VARCHAR(128) PRIMARY KEY,
    reference_no VARCHAR(64) UNIQUE NOT NULL,
    organization_id VARCHAR(128) NOT NULL REFERENCES vam_organizations(id) ON DELETE RESTRICT,
    building_id VARCHAR(128) NOT NULL REFERENCES vam_buildings(id) ON DELETE RESTRICT,
    area_id VARCHAR(128) NOT NULL REFERENCES prk_areas(id) ON DELETE RESTRICT,
    space_id VARCHAR(128) REFERENCES prk_spaces(id) ON DELETE SET NULL,
    vehicle_id VARCHAR(128) REFERENCES vam_vehicles(id) ON DELETE SET NULL,
    license_plate VARCHAR(64) NOT NULL,
    person_id VARCHAR(128) REFERENCES vam_persons(id) ON DELETE SET NULL,
    person_name VARCHAR(255) DEFAULT '',
    permission_id VARCHAR(128) REFERENCES prk_permissions(id) ON DELETE SET NULL,
    assignment_id VARCHAR(128) REFERENCES prk_assignments(id) ON DELETE SET NULL,
    reservation_id VARCHAR(128) REFERENCES prk_reservations(id) ON DELETE SET NULL,
    violation_type VARCHAR(64) NOT NULL,
    severity VARCHAR(32) NOT NULL DEFAULT 'medium', -- low | medium | high | critical
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    description TEXT NOT NULL,
    reporter_id VARCHAR(128),
    reporter_name VARCHAR(255),
    evidence_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    status VARCHAR(32) NOT NULL DEFAULT 'open', -- open | under_review | resolved | dismissed
    followup_action TEXT DEFAULT '',
    resolution_details TEXT DEFAULT '',
    resolved_by_id VARCHAR(128),
    resolved_by_name VARCHAR(255),
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prk_violations_area_status ON prk_violations(area_id, status);

-- ============================================================================
-- PART B: MATERIAL MOVEMENT MANAGEMENT
-- ============================================================================

CREATE TABLE IF NOT EXISTS mov_requests (
    id VARCHAR(128) PRIMARY KEY,
    reference_no VARCHAR(64) UNIQUE NOT NULL,
    movement_type VARCHAR(64) NOT NULL, -- internal_transfer | department_transfer | temporary_exit | permanent_exit | contractor_handover | return_to_org | other
    organization_id VARCHAR(128) NOT NULL REFERENCES vam_organizations(id) ON DELETE RESTRICT,
    requester_user_id VARCHAR(128),
    requester_person_id VARCHAR(128) REFERENCES vam_persons(id) ON DELETE SET NULL,
    requester_name VARCHAR(255) NOT NULL,
    department_id VARCHAR(128) REFERENCES vam_departments(id) ON DELETE SET NULL,
    department_name VARCHAR(255) DEFAULT '',
    source_building_id VARCHAR(128) NOT NULL REFERENCES vam_buildings(id) ON DELETE RESTRICT,
    source_location VARCHAR(255) DEFAULT '',
    destination_building_id VARCHAR(128) REFERENCES vam_buildings(id) ON DELETE SET NULL,
    destination_location VARCHAR(255) DEFAULT '',
    external_recipient VARCHAR(255) DEFAULT '',
    carrier_name VARCHAR(255) DEFAULT '',
    carrier_contact VARCHAR(128) DEFAULT '',
    current_custodian_id VARCHAR(128),
    current_custodian_name VARCHAR(255) DEFAULT '',
    request_date VARCHAR(32) NOT NULL,
    planned_movement_date VARCHAR(32) NOT NULL,
    expected_arrival_time VARCHAR(32) DEFAULT '',
    expected_return_date VARCHAR(32) DEFAULT '',
    return_conditions TEXT DEFAULT '',
    reason TEXT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'draft',
    -- draft | pending_approval | approved | rejected | ready_for_dispatch | released | in_transit | arrived | awaiting_receipt | received | partially_received | disputed | return_pending | returned | closed | cancelled
    current_approval_stage_order INTEGER NOT NULL DEFAULT 1,
    qr_token_hash VARCHAR(128),
    qr_nonce VARCHAR(64),
    qr_expires_at TIMESTAMPTZ,
    qr_used_stages_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    released_at TIMESTAMPTZ,
    arrived_at TIMESTAMPTZ,
    closed_at TIMESTAMPTZ,
    closed_by_name VARCHAR(255),
    override_reason TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mov_requests_status ON mov_requests(status, planned_movement_date);
CREATE INDEX IF NOT EXISTS idx_mov_requests_src_bldg ON mov_requests(source_building_id);

CREATE TABLE IF NOT EXISTS mov_items (
    id VARCHAR(128) PRIMARY KEY,
    movement_id VARCHAR(128) NOT NULL REFERENCES mov_requests(id) ON DELETE RESTRICT,
    item_name VARCHAR(255) NOT NULL,
    category VARCHAR(128) DEFAULT '',
    description TEXT DEFAULT '',
    quantity NUMERIC(12,2) NOT NULL DEFAULT 1,
    dispatched_quantity NUMERIC(12,2) NOT NULL DEFAULT 0,
    received_quantity NUMERIC(12,2) NOT NULL DEFAULT 0,
    returned_quantity NUMERIC(12,2) NOT NULL DEFAULT 0,
    unit VARCHAR(64) NOT NULL DEFAULT 'pcs',
    asset_record_id VARCHAR(128), -- optional link to existing ManageEngine/external asset cache
    asset_tag VARCHAR(128) DEFAULT '',
    serial_number VARCHAR(128) DEFAULT '',
    condition_before VARCHAR(128) DEFAULT 'good',
    estimated_value NUMERIC(14,2),
    currency VARCHAR(16) DEFAULT 'IRR',
    attachment_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    return_required BOOLEAN NOT NULL DEFAULT FALSE,
    expected_return_date VARCHAR(32) DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mov_items_movement ON mov_items(movement_id);

CREATE TABLE IF NOT EXISTS mov_approvals (
    id VARCHAR(128) PRIMARY KEY,
    movement_id VARCHAR(128) NOT NULL REFERENCES mov_requests(id) ON DELETE RESTRICT,
    stage_order INTEGER NOT NULL,
    stage_key VARCHAR(64) NOT NULL, -- department_manager | asset_owner | management | security | dispatch_auth
    stage_label_fa VARCHAR(128) NOT NULL,
    stage_label_en VARCHAR(128) NOT NULL,
    required_role VARCHAR(128) DEFAULT '',
    decision VARCHAR(32) NOT NULL DEFAULT 'pending', -- pending | approved | rejected | skipped
    approver_id VARCHAR(128),
    approver_name VARCHAR(255),
    approver_role VARCHAR(128),
    comments TEXT DEFAULT '',
    rejection_reason TEXT DEFAULT '',
    decided_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mov_approvals_movement ON mov_approvals(movement_id, stage_order);

-- Immutable Chain of Custody ledger (never overwrite prior custody records)
CREATE TABLE IF NOT EXISTS mov_custody_transfers (
    id VARCHAR(128) PRIMARY KEY,
    movement_id VARCHAR(128) NOT NULL REFERENCES mov_requests(id) ON DELETE RESTRICT,
    item_id VARCHAR(128) REFERENCES mov_items(id) ON DELETE RESTRICT,
    item_scope_label VARCHAR(255) DEFAULT 'All Items',
    stage_label VARCHAR(128) NOT NULL,
    previous_custodian_id VARCHAR(128),
    previous_custodian_name VARCHAR(255) NOT NULL,
    new_custodian_id VARCHAR(128),
    new_custodian_name VARCHAR(255) NOT NULL,
    handover_location VARCHAR(255) DEFAULT '',
    quantity NUMERIC(12,2),
    item_condition VARCHAR(128) DEFAULT 'good',
    verification_method VARCHAR(32) NOT NULL DEFAULT 'digital_ack', -- digital_ack | otp | qr_plus_ack | exception_override
    otp_verified BOOLEAN NOT NULL DEFAULT FALSE,
    qr_verified BOOLEAN NOT NULL DEFAULT FALSE,
    acknowledged BOOLEAN NOT NULL DEFAULT FALSE,
    acknowledged_by_id VARCHAR(128),
    acknowledged_by_name VARCHAR(255),
    acknowledged_at TIMESTAMPTZ,
    recorded_by_id VARCHAR(128),
    recorded_by_name VARCHAR(255),
    evidence_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    notes TEXT DEFAULT '',
    handover_time TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mov_custody_movement ON mov_custody_transfers(movement_id, handover_time);

CREATE TABLE IF NOT EXISTS mov_events (
    id VARCHAR(128) PRIMARY KEY,
    movement_id VARCHAR(128) NOT NULL REFERENCES mov_requests(id) ON DELETE RESTRICT,
    event_type VARCHAR(64) NOT NULL,
    from_status VARCHAR(32),
    to_status VARCHAR(32),
    location VARCHAR(255) DEFAULT '',
    actor_id VARCHAR(128),
    actor_name VARCHAR(255),
    actor_role VARCHAR(128),
    details TEXT DEFAULT '',
    metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    event_time TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mov_events_movement ON mov_events(movement_id, event_time DESC);

CREATE TABLE IF NOT EXISTS mov_receipts (
    id VARCHAR(128) PRIMARY KEY,
    movement_id VARCHAR(128) NOT NULL REFERENCES mov_requests(id) ON DELETE RESTRICT,
    receipt_type VARCHAR(32) NOT NULL DEFAULT 'full', -- full | partial
    received_by_id VARCHAR(128),
    received_by_name VARCHAR(255) NOT NULL,
    received_location VARCHAR(255) DEFAULT '',
    items_json JSONB NOT NULL DEFAULT '[]'::jsonb, -- [{ itemId, itemName, expectedQty, receivedQty, outstandingQty, condition, notes }]
    evidence_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    notes TEXT DEFAULT '',
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mov_receipts_movement ON mov_receipts(movement_id);

CREATE TABLE IF NOT EXISTS mov_returns (
    id VARCHAR(128) PRIMARY KEY,
    movement_id VARCHAR(128) NOT NULL REFERENCES mov_requests(id) ON DELETE RESTRICT,
    item_id VARCHAR(128) NOT NULL REFERENCES mov_items(id) ON DELETE RESTRICT,
    returned_quantity NUMERIC(12,2) NOT NULL,
    condition_on_return VARCHAR(128) NOT NULL DEFAULT 'good',
    returned_by_name VARCHAR(255) DEFAULT '',
    verified_by_id VARCHAR(128),
    verified_by_name VARCHAR(255),
    verification_status VARCHAR(32) NOT NULL DEFAULT 'verified', -- pending_verification | verified | damaged | missing | exception
    exception_reason TEXT DEFAULT '',
    evidence_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    notes TEXT DEFAULT '',
    returned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mov_returns_movement ON mov_returns(movement_id);

CREATE TABLE IF NOT EXISTS mov_discrepancies (
    id VARCHAR(128) PRIMARY KEY,
    reference_no VARCHAR(64) UNIQUE NOT NULL,
    movement_id VARCHAR(128) NOT NULL REFERENCES mov_requests(id) ON DELETE RESTRICT,
    item_id VARCHAR(128) REFERENCES mov_items(id) ON DELETE SET NULL,
    discrepancy_type VARCHAR(64) NOT NULL, -- missing_item | quantity_mismatch | damaged_item | wrong_item | serial_mismatch | delivery_not_confirmed | custody_dispute | other
    severity VARCHAR(32) NOT NULL DEFAULT 'high', -- low | medium | high | critical
    description TEXT NOT NULL,
    reported_by_id VARCHAR(128),
    reported_by_name VARCHAR(255),
    assigned_investigator_id VARCHAR(128),
    assigned_investigator_name VARCHAR(255) DEFAULT '',
    evidence_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    status VARCHAR(32) NOT NULL DEFAULT 'open', -- open | investigating | resolved | closed
    resolution TEXT DEFAULT '',
    closure_approved_by_id VARCHAR(128),
    closure_approved_by_name VARCHAR(255),
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mov_discrepancies_movement_status ON mov_discrepancies(movement_id, status);
