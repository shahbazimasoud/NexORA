-- ==============================================================================
-- Migration: 002_visitor_access_management.sql
-- Product: NEXORA — Phase 2: Visitor & Access Management
-- Versioned & reversible schema extension for the existing PostgreSQL database.
-- Does NOT create a new database, duplicate RBAC, or duplicate Audit Center.
-- ==============================================================================

-- +migrate UP

-- Organizational Locations (Buildings, Departments, Entrances)
CREATE TABLE IF NOT EXISTS vam_organizations (
    id VARCHAR(128) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    code VARCHAR(64) UNIQUE NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS vam_buildings (
    id VARCHAR(128) PRIMARY KEY,
    organization_id VARCHAR(128) NOT NULL REFERENCES vam_organizations(id) ON DELETE RESTRICT,
    name VARCHAR(255) NOT NULL,
    code VARCHAR(64) NOT NULL,
    address TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_vam_buildings_org ON vam_buildings(organization_id);

CREATE TABLE IF NOT EXISTS vam_departments (
    id VARCHAR(128) PRIMARY KEY,
    organization_id VARCHAR(128) NOT NULL REFERENCES vam_organizations(id) ON DELETE RESTRICT,
    building_id VARCHAR(128) REFERENCES vam_buildings(id) ON DELETE SET NULL,
    name VARCHAR(255) NOT NULL,
    code VARCHAR(64),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS vam_entrances (
    id VARCHAR(128) PRIMARY KEY,
    building_id VARCHAR(128) NOT NULL REFERENCES vam_buildings(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    code VARCHAR(64),
    supports_vehicle BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Workflow Approval Policy Configuration (per Organization)
CREATE TABLE IF NOT EXISTS vam_workflow_configs (
    organization_id VARCHAR(128) PRIMARY KEY REFERENCES vam_organizations(id) ON DELETE CASCADE,
    require_host_approval BOOLEAN NOT NULL DEFAULT TRUE,
    require_department_approval BOOLEAN NOT NULL DEFAULT FALSE,
    require_security_approval BOOLEAN NOT NULL DEFAULT TRUE,
    allow_unscheduled_visits BOOLEAN NOT NULL DEFAULT TRUE,
    default_pass_buffer_minutes INTEGER NOT NULL DEFAULT 30,
    updated_by VARCHAR(128),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Centralized Reusable Person Registry (Prevents duplicate visitor records)
CREATE TABLE IF NOT EXISTS vam_persons (
    id VARCHAR(128) PRIMARY KEY,
    organization_id VARCHAR(128) REFERENCES vam_organizations(id) ON DELETE SET NULL,
    full_name VARCHAR(255) NOT NULL,
    national_id VARCHAR(128),
    id_type VARCHAR(64) DEFAULT 'national_id',
    phone VARCHAR(64),
    company VARCHAR(255),
    category VARCHAR(64) NOT NULL DEFAULT 'visitor',
    avatar_url TEXT,
    notes TEXT,
    linked_user_id VARCHAR(128),
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    created_by VARCHAR(128),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_vam_persons_name ON vam_persons(LOWER(full_name));
CREATE INDEX IF NOT EXISTS idx_vam_persons_natid ON vam_persons(LOWER(national_id));
CREATE INDEX IF NOT EXISTS idx_vam_persons_phone ON vam_persons(phone);

-- Visit Requests
CREATE TABLE IF NOT EXISTS vam_visit_requests (
    id VARCHAR(128) PRIMARY KEY,
    reference_code VARCHAR(64) UNIQUE NOT NULL,
    organization_id VARCHAR(128) NOT NULL,
    person_id VARCHAR(128) NOT NULL REFERENCES vam_persons(id) ON DELETE RESTRICT,
    host_user_id VARCHAR(128),
    host_name VARCHAR(255) NOT NULL,
    department_id VARCHAR(128),
    department_name VARCHAR(255),
    building_id VARCHAR(128) NOT NULL,
    building_name VARCHAR(255),
    entrance_id VARCHAR(128),
    visit_date VARCHAR(32) NOT NULL,
    expected_arrival VARCHAR(32) NOT NULL,
    expected_departure VARCHAR(32) NOT NULL,
    purpose TEXT NOT NULL,
    notes TEXT,
    vehicle_plate VARCHAR(64),
    vehicle_id VARCHAR(128),
    is_unscheduled BOOLEAN NOT NULL DEFAULT FALSE,
    is_exceptional BOOLEAN NOT NULL DEFAULT FALSE,
    exception_auth_id VARCHAR(128),
    status VARCHAR(32) NOT NULL DEFAULT 'pending_approval',
    current_stage VARCHAR(32),
    required_stages JSONB NOT NULL DEFAULT '[]'::jsonb,
    rejection_reason TEXT,
    created_by VARCHAR(128) NOT NULL,
    created_by_name VARCHAR(255),
    checked_in_at TIMESTAMP WITH TIME ZONE,
    checked_out_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_vam_requests_status ON vam_visit_requests(status, visit_date);
CREATE INDEX IF NOT EXISTS idx_vam_requests_person ON vam_visit_requests(person_id);
CREATE INDEX IF NOT EXISTS idx_vam_requests_building ON vam_visit_requests(building_id);

-- Multi-Stage Visit Approvals
CREATE TABLE IF NOT EXISTS vam_visit_approvals (
    id VARCHAR(128) PRIMARY KEY,
    visit_request_id VARCHAR(128) NOT NULL REFERENCES vam_visit_requests(id) ON DELETE CASCADE,
    stage VARCHAR(32) NOT NULL,
    decision VARCHAR(24) NOT NULL DEFAULT 'pending',
    decided_by VARCHAR(128),
    decided_by_name VARCHAR(255),
    comment TEXT,
    decided_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_vam_approvals_request ON vam_visit_approvals(visit_request_id);

-- Secure Visitor Access Passes (stores ONLY SHA-256 hash of opaque QR token)
CREATE TABLE IF NOT EXISTS vam_access_passes (
    id VARCHAR(128) PRIMARY KEY,
    visit_request_id VARCHAR(128) NOT NULL REFERENCES vam_visit_requests(id) ON DELETE CASCADE,
    person_id VARCHAR(128) NOT NULL REFERENCES vam_persons(id) ON DELETE RESTRICT,
    reference_code VARCHAR(64) NOT NULL,
    token_hash VARCHAR(128) UNIQUE NOT NULL,
    token_preview VARCHAR(32) NOT NULL,
    authorized_building_id VARCHAR(128) NOT NULL,
    authorized_building_name VARCHAR(255),
    valid_from TIMESTAMP WITH TIME ZONE NOT NULL,
    valid_until TIMESTAMP WITH TIME ZONE NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'active',
    use_count INTEGER NOT NULL DEFAULT 0,
    max_uses INTEGER NOT NULL DEFAULT 1,
    issued_by VARCHAR(128),
    revoked_by VARCHAR(128),
    revoked_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_vam_passes_hash ON vam_access_passes(token_hash);
CREATE INDEX IF NOT EXISTS idx_vam_passes_req ON vam_access_passes(visit_request_id);

-- Access Restrictions (SEPARATE from terminated employees & blocked app users/IPs)
CREATE TABLE IF NOT EXISTS vam_access_restrictions (
    id VARCHAR(128) PRIMARY KEY,
    organization_id VARCHAR(128) NOT NULL,
    person_id VARCHAR(128) NOT NULL REFERENCES vam_persons(id) ON DELETE RESTRICT,
    restriction_type VARCHAR(32) NOT NULL,
    scope VARCHAR(32) NOT NULL,
    building_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    start_date VARCHAR(32) NOT NULL,
    end_date VARCHAR(32),
    reason_category VARCHAR(64) NOT NULL,
    confidential_reason TEXT,
    operational_action TEXT NOT NULL,
    supporting_docs JSONB NOT NULL DEFAULT '[]'::jsonb,
    requested_by VARCHAR(128) NOT NULL,
    requested_by_name VARCHAR(255),
    approved_by VARCHAR(128),
    approved_by_name VARCHAR(255),
    approved_at TIMESTAMP WITH TIME ZONE,
    status VARCHAR(32) NOT NULL DEFAULT 'pending_approval',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_vam_restrictions_person ON vam_access_restrictions(person_id, status);

-- Restriction Lifecycle History (Immutable audit trail for restrictions)
CREATE TABLE IF NOT EXISTS vam_restriction_history (
    id VARCHAR(128) PRIMARY KEY,
    restriction_id VARCHAR(128) NOT NULL REFERENCES vam_access_restrictions(id) ON DELETE CASCADE,
    person_id VARCHAR(128) NOT NULL,
    action VARCHAR(48) NOT NULL,
    previous_status VARCHAR(32),
    new_status VARCHAR(32),
    notes TEXT,
    actor_user_id VARCHAR(128),
    actor_name VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Exceptional Access Authorizations for Restricted Individuals
CREATE TABLE IF NOT EXISTS vam_exceptional_authorizations (
    id VARCHAR(128) PRIMARY KEY,
    restriction_id VARCHAR(128) NOT NULL REFERENCES vam_access_restrictions(id) ON DELETE RESTRICT,
    person_id VARCHAR(128) NOT NULL REFERENCES vam_persons(id) ON DELETE RESTRICT,
    building_id VARCHAR(128) NOT NULL,
    valid_from TIMESTAMP WITH TIME ZONE NOT NULL,
    valid_until TIMESTAMP WITH TIME ZONE NOT NULL,
    purpose TEXT NOT NULL,
    conditions TEXT,
    requested_by VARCHAR(128) NOT NULL,
    approved_by VARCHAR(128) NOT NULL,
    approved_by_name VARCHAR(255),
    status VARCHAR(24) NOT NULL DEFAULT 'active',
    used_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Visitor Vehicles Registry
CREATE TABLE IF NOT EXISTS vam_vehicles (
    id VARCHAR(128) PRIMARY KEY,
    organization_id VARCHAR(128) NOT NULL,
    license_plate VARCHAR(64) NOT NULL,
    normalized_plate VARCHAR(64) NOT NULL,
    make_model VARCHAR(128),
    color VARCHAR(64),
    person_id VARCHAR(128) REFERENCES vam_persons(id) ON DELETE SET NULL,
    parking_authorized BOOLEAN NOT NULL DEFAULT FALSE,
    notes TEXT,
    created_by VARCHAR(128),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_vam_vehicles_plate ON vam_vehicles(normalized_plate);

-- Visit Entry / Exit / Verification / Vehicle Operational Events
CREATE TABLE IF NOT EXISTS vam_visit_events (
    id VARCHAR(128) PRIMARY KEY,
    organization_id VARCHAR(128) NOT NULL,
    event_type VARCHAR(48) NOT NULL,
    visit_request_id VARCHAR(128),
    person_id VARCHAR(128),
    person_name VARCHAR(255),
    building_id VARCHAR(128),
    building_name VARCHAR(255),
    entrance_id VARCHAR(128),
    entrance_name VARCHAR(255),
    vehicle_id VARCHAR(128),
    expected_plate VARCHAR(64),
    observed_plate VARCHAR(64),
    plate_mismatch BOOLEAN NOT NULL DEFAULT FALSE,
    pass_id VARCHAR(128),
    restriction_id VARCHAR(128),
    exception_auth_id VARCHAR(128),
    result VARCHAR(24) NOT NULL DEFAULT 'success',
    details TEXT,
    is_manual_correction BOOLEAN NOT NULL DEFAULT FALSE,
    correction_note TEXT,
    actor_user_id VARCHAR(128),
    actor_name VARCHAR(255),
    ip_address VARCHAR(128),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_vam_events_created ON vam_visit_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vam_events_type ON vam_visit_events(event_type);
CREATE INDEX IF NOT EXISTS idx_vam_events_person ON vam_visit_events(person_id);

-- +migrate DOWN (Manual rollback reference)
-- DROP TABLE IF EXISTS vam_visit_events;
-- DROP TABLE IF EXISTS vam_vehicles;
-- DROP TABLE IF EXISTS vam_exceptional_authorizations;
-- DROP TABLE IF EXISTS vam_restriction_history;
-- DROP TABLE IF EXISTS vam_access_restrictions;
-- DROP TABLE IF EXISTS vam_access_passes;
-- DROP TABLE IF EXISTS vam_visit_approvals;
-- DROP TABLE IF EXISTS vam_visit_requests;
-- DROP TABLE IF EXISTS vam_persons;
-- DROP TABLE IF EXISTS vam_workflow_configs;
-- DROP TABLE IF EXISTS vam_entrances;
-- DROP TABLE IF EXISTS vam_departments;
-- DROP TABLE IF EXISTS vam_buildings;
-- DROP TABLE IF EXISTS vam_organizations;
