-- ==============================================================================
-- Migration: 003_incident_management.sql
-- Product: NEXORA — Phase 3: Incident Management & Occurrence Logbook
-- Versioned & reversible schema extension for the existing PostgreSQL database.
-- Reuses existing users, vam_organizations, vam_buildings, vam_departments,
-- vam_persons, vam_visit_requests, and vam_vehicles tables.
-- ==============================================================================

-- +migrate UP

CREATE TABLE IF NOT EXISTS inc_categories (
    id VARCHAR(128) PRIMARY KEY,
    organization_id VARCHAR(128) NOT NULL REFERENCES vam_organizations(id) ON DELETE RESTRICT,
    name VARCHAR(160) NOT NULL,
    name_fa VARCHAR(160),
    code VARCHAR(64) NOT NULL,
    default_severity VARCHAR(24) NOT NULL DEFAULT 'medium',
    default_priority VARCHAR(24) NOT NULL DEFAULT 'normal',
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_inc_categories_org_code ON inc_categories(organization_id, code);

CREATE TABLE IF NOT EXISTS inc_types (
    id VARCHAR(128) PRIMARY KEY,
    category_id VARCHAR(128) NOT NULL REFERENCES inc_categories(id) ON DELETE CASCADE,
    name VARCHAR(160) NOT NULL,
    name_fa VARCHAR(160),
    code VARCHAR(64) NOT NULL,
    requires_witness_field BOOLEAN NOT NULL DEFAULT FALSE,
    requires_asset_field BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS inc_priority_rules (
    id VARCHAR(128) PRIMARY KEY,
    organization_id VARCHAR(128) NOT NULL REFERENCES vam_organizations(id) ON DELETE CASCADE,
    severity VARCHAR(24) NOT NULL,
    impact VARCHAR(24) NOT NULL DEFAULT 'any',
    suggested_priority VARCHAR(24) NOT NULL,
    response_guidance TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS inc_incidents (
    id VARCHAR(128) PRIMARY KEY,
    reference_code VARCHAR(64) UNIQUE NOT NULL,
    organization_id VARCHAR(128) NOT NULL REFERENCES vam_organizations(id) ON DELETE RESTRICT,
    building_id VARCHAR(128) NOT NULL REFERENCES vam_buildings(id) ON DELETE RESTRICT,
    department_id VARCHAR(128) REFERENCES vam_departments(id) ON DELETE SET NULL,
    floor_location VARCHAR(255),
    title VARCHAR(300) NOT NULL,
    category_id VARCHAR(128) NOT NULL REFERENCES inc_categories(id) ON DELETE RESTRICT,
    type_id VARCHAR(128) REFERENCES inc_types(id) ON DELETE SET NULL,
    description TEXT NOT NULL,
    incident_date VARCHAR(16) NOT NULL,
    incident_time VARCHAR(16) NOT NULL,
    severity VARCHAR(24) NOT NULL DEFAULT 'medium',
    priority VARCHAR(24) NOT NULL DEFAULT 'normal',
    suggested_priority VARCHAR(24),
    priority_override_reason TEXT,
    impact VARCHAR(24) NOT NULL DEFAULT 'moderate',
    confidentiality VARCHAR(24) NOT NULL DEFAULT 'internal',
    status VARCHAR(32) NOT NULL DEFAULT 'reported',
    source VARCHAR(48) NOT NULL DEFAULT 'manual_security',
    source_ref_type VARCHAR(64),
    source_ref_id VARCHAR(128),
    reporter_user_id VARCHAR(128),
    reporter_name VARCHAR(200),
    affected_person TEXT,
    witnesses TEXT,
    suspected_individual TEXT,
    responsible_department_id VARCHAR(128) REFERENCES vam_departments(id) ON DELETE SET NULL,
    assigned_to_user_id VARCHAR(128),
    assigned_to_name VARCHAR(200),
    expected_resolution_date VARCHAR(32),
    related_person_id VARCHAR(128) REFERENCES vam_persons(id) ON DELETE SET NULL,
    related_visit_request_id VARCHAR(128) REFERENCES vam_visit_requests(id) ON DELETE SET NULL,
    related_vehicle_id VARCHAR(128) REFERENCES vam_vehicles(id) ON DELETE SET NULL,
    related_asset_ref VARCHAR(200),
    notes TEXT,
    resolution_summary TEXT,
    closure_notes TEXT,
    closure_exception_reason TEXT,
    rejection_reason TEXT,
    acknowledged_at TIMESTAMP WITH TIME ZONE,
    first_assigned_at TIMESTAMP WITH TIME ZONE,
    resolved_at TIMESTAMP WITH TIME ZONE,
    closed_at TIMESTAMP WITH TIME ZONE,
    reopened_count INTEGER NOT NULL DEFAULT 0,
    created_by VARCHAR(128) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_inc_incidents_org_status ON inc_incidents(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_inc_incidents_building ON inc_incidents(building_id);
CREATE INDEX IF NOT EXISTS idx_inc_incidents_assigned ON inc_incidents(assigned_to_user_id);
CREATE INDEX IF NOT EXISTS idx_inc_incidents_severity ON inc_incidents(severity);
CREATE INDEX IF NOT EXISTS idx_inc_incidents_date ON inc_incidents(incident_date);

CREATE TABLE IF NOT EXISTS inc_assignments (
    id VARCHAR(128) PRIMARY KEY,
    incident_id VARCHAR(128) NOT NULL REFERENCES inc_incidents(id) ON DELETE CASCADE,
    previous_assignee_id VARCHAR(128),
    previous_assignee_name VARCHAR(200),
    new_assignee_id VARCHAR(128),
    new_assignee_name VARCHAR(200),
    department_id VARCHAR(128) REFERENCES vam_departments(id) ON DELETE SET NULL,
    expected_resolution_date VARCHAR(32),
    reason TEXT,
    assigned_by_user_id VARCHAR(128) NOT NULL,
    assigned_by_name VARCHAR(200),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_inc_assignments_incident ON inc_assignments(incident_id);

CREATE TABLE IF NOT EXISTS inc_status_history (
    id VARCHAR(128) PRIMARY KEY,
    incident_id VARCHAR(128) NOT NULL REFERENCES inc_incidents(id) ON DELETE CASCADE,
    previous_status VARCHAR(32),
    new_status VARCHAR(32) NOT NULL,
    reason TEXT,
    actor_user_id VARCHAR(128) NOT NULL,
    actor_name VARCHAR(200),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_inc_status_history_incident ON inc_status_history(incident_id);

CREATE TABLE IF NOT EXISTS inc_timeline_events (
    id VARCHAR(128) PRIMARY KEY,
    incident_id VARCHAR(128) NOT NULL REFERENCES inc_incidents(id) ON DELETE CASCADE,
    event_kind VARCHAR(32) NOT NULL, -- operational | status_change | administrative | system
    event_type VARCHAR(64) NOT NULL,
    summary TEXT NOT NULL,
    details TEXT,
    actor_user_id VARCHAR(128),
    actor_name VARCHAR(200),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_inc_timeline_incident ON inc_timeline_events(incident_id);

CREATE TABLE IF NOT EXISTS inc_investigations (
    id VARCHAR(128) PRIMARY KEY,
    incident_id VARCHAR(128) NOT NULL REFERENCES inc_incidents(id) ON DELETE CASCADE,
    entry_type VARCHAR(32) NOT NULL, -- note | witness_statement | finding | suspected_cause
    title VARCHAR(255),
    content TEXT NOT NULL,
    is_confidential BOOLEAN NOT NULL DEFAULT FALSE,
    author_user_id VARCHAR(128) NOT NULL,
    author_name VARCHAR(200),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_inc_investigations_incident ON inc_investigations(incident_id);

CREATE TABLE IF NOT EXISTS inc_evidence (
    id VARCHAR(128) PRIMARY KEY,
    incident_id VARCHAR(128) NOT NULL REFERENCES inc_incidents(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    evidence_type VARCHAR(32) NOT NULL, -- document | image | video_ref | other
    description TEXT,
    file_name VARCHAR(255),
    file_ref TEXT,
    checksum_sha256 VARCHAR(128),
    collected_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    collector_user_id VARCHAR(128) NOT NULL,
    collector_name VARCHAR(200),
    is_confidential BOOLEAN NOT NULL DEFAULT FALSE,
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_inc_evidence_incident ON inc_evidence(incident_id);

CREATE TABLE IF NOT EXISTS inc_actions (
    id VARCHAR(128) PRIMARY KEY,
    incident_id VARCHAR(128) NOT NULL REFERENCES inc_incidents(id) ON DELETE CASCADE,
    action_type VARCHAR(32) NOT NULL DEFAULT 'corrective', -- immediate | corrective | preventive
    title VARCHAR(255) NOT NULL,
    description TEXT,
    responsible_user_id VARCHAR(128),
    responsible_name VARCHAR(200),
    responsible_department_id VARCHAR(128) REFERENCES vam_departments(id) ON DELETE SET NULL,
    due_date VARCHAR(32),
    priority VARCHAR(24) NOT NULL DEFAULT 'normal',
    is_mandatory BOOLEAN NOT NULL DEFAULT TRUE,
    status VARCHAR(24) NOT NULL DEFAULT 'pending', -- pending | assigned | in_progress | completed | rejected | overdue | cancelled
    completion_evidence TEXT,
    completed_at TIMESTAMP WITH TIME ZONE,
    reviewer_user_id VARCHAR(128),
    reviewer_name VARCHAR(200),
    review_result TEXT,
    reviewed_at TIMESTAMP WITH TIME ZONE,
    created_by VARCHAR(128) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_inc_actions_incident ON inc_actions(incident_id);
CREATE INDEX IF NOT EXISTS idx_inc_actions_status ON inc_actions(status);

CREATE TABLE IF NOT EXISTS inc_logbook_categories (
    id VARCHAR(128) PRIMARY KEY,
    organization_id VARCHAR(128) NOT NULL REFERENCES vam_organizations(id) ON DELETE RESTRICT,
    name VARCHAR(160) NOT NULL,
    name_fa VARCHAR(160),
    code VARCHAR(64) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS inc_logbook_entries (
    id VARCHAR(128) PRIMARY KEY,
    reference_code VARCHAR(64) UNIQUE NOT NULL,
    organization_id VARCHAR(128) NOT NULL REFERENCES vam_organizations(id) ON DELETE RESTRICT,
    building_id VARCHAR(128) NOT NULL REFERENCES vam_buildings(id) ON DELETE RESTRICT,
    location VARCHAR(255),
    shift VARCHAR(32) NOT NULL DEFAULT 'morning', -- morning | afternoon | night
    category_id VARCHAR(128) NOT NULL REFERENCES inc_logbook_categories(id) ON DELETE RESTRICT,
    entry_date VARCHAR(16) NOT NULL,
    entry_time VARCHAR(16) NOT NULL,
    title VARCHAR(300) NOT NULL,
    description TEXT NOT NULL,
    related_people TEXT,
    linked_incident_id VARCHAR(128) REFERENCES inc_incidents(id) ON DELETE SET NULL,
    converted_incident_id VARCHAR(128) REFERENCES inc_incidents(id) ON DELETE SET NULL,
    converted_by VARCHAR(128),
    converted_at TIMESTAMP WITH TIME ZONE,
    requires_followup BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(24) NOT NULL DEFAULT 'recorded', -- recorded | followup_required | followup_completed | converted | archived
    registered_by_user_id VARCHAR(128) NOT NULL,
    registered_by_name VARCHAR(200),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_inc_logbook_date ON inc_logbook_entries(entry_date);
CREATE INDEX IF NOT EXISTS idx_inc_logbook_building ON inc_logbook_entries(building_id);

CREATE TABLE IF NOT EXISTS inc_logbook_history (
    id VARCHAR(128) PRIMARY KEY,
    entry_id VARCHAR(128) NOT NULL REFERENCES inc_logbook_entries(id) ON DELETE CASCADE,
    change_type VARCHAR(32) NOT NULL, -- created | edited | followup_added | linked_incident | converted_to_incident | archived
    previous_snapshot JSONB,
    note TEXT,
    actor_user_id VARCHAR(128) NOT NULL,
    actor_name VARCHAR(200),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_inc_logbook_history_entry ON inc_logbook_history(entry_id);

CREATE TABLE IF NOT EXISTS inc_shift_handovers (
    id VARCHAR(128) PRIMARY KEY,
    reference_code VARCHAR(64) UNIQUE NOT NULL,
    organization_id VARCHAR(128) NOT NULL REFERENCES vam_organizations(id) ON DELETE RESTRICT,
    building_id VARCHAR(128) NOT NULL REFERENCES vam_buildings(id) ON DELETE RESTRICT,
    outgoing_shift VARCHAR(32) NOT NULL,
    incoming_shift VARCHAR(32) NOT NULL,
    handover_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    outgoing_user_id VARCHAR(128) NOT NULL,
    outgoing_user_name VARCHAR(200),
    incoming_user_id VARCHAR(128),
    incoming_user_name VARCHAR(200),
    ongoing_issues TEXT,
    open_incident_ids JSONB DEFAULT '[]'::jsonb,
    outstanding_tasks TEXT,
    facility_observations TEXT,
    notes_for_next_shift TEXT,
    status VARCHAR(24) NOT NULL DEFAULT 'pending_ack', -- pending_ack | acknowledged
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS inc_shift_handover_acks (
    id VARCHAR(128) PRIMARY KEY,
    handover_id VARCHAR(128) NOT NULL REFERENCES inc_shift_handovers(id) ON DELETE CASCADE,
    acknowledged_by_user_id VARCHAR(128) NOT NULL,
    acknowledged_by_name VARCHAR(200),
    notes TEXT,
    acknowledged_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- +migrate DOWN
-- DROP TABLE IF EXISTS inc_shift_handover_acks;
-- DROP TABLE IF EXISTS inc_shift_handovers;
-- DROP TABLE IF EXISTS inc_logbook_history;
-- DROP TABLE IF EXISTS inc_logbook_entries;
-- DROP TABLE IF EXISTS inc_logbook_categories;
-- DROP TABLE IF EXISTS inc_actions;
-- DROP TABLE IF EXISTS inc_evidence;
-- DROP TABLE IF EXISTS inc_investigations;
-- DROP TABLE IF EXISTS inc_timeline_events;
-- DROP TABLE IF EXISTS inc_status_history;
-- DROP TABLE IF EXISTS inc_assignments;
-- DROP TABLE IF EXISTS inc_incidents;
-- DROP TABLE IF EXISTS inc_priority_rules;
-- DROP TABLE IF EXISTS inc_types;
-- DROP TABLE IF EXISTS inc_categories;
