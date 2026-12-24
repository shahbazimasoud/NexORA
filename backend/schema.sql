-- BasePanel v1.0.0 PostgreSQL Schema
-- Cleaned: includes only core authentication, RBAC, audit logs, security, comms, backup, and settings tables.

CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(64) PRIMARY KEY,
    username VARCHAR(64) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    password_salt VARCHAR(64) NOT NULL,
    full_name VARCHAR(128) NOT NULL,
    email VARCHAR(128) NOT NULL,
    role VARCHAR(64) NOT NULL DEFAULT 'Super Administrator',
    user_type VARCHAR(32) NOT NULL DEFAULT 'local', -- 'local' | 'ad'
    status VARCHAR(32) NOT NULL DEFAULT 'active',   -- 'active' | 'disabled'
    group_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_builtin BOOLEAN NOT NULL DEFAULT FALSE,
    last_login TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);

-- Ensure migration for users existing columns
DO $$ BEGIN
    ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name VARCHAR(128) DEFAULT '';
    ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR(128) DEFAULT '';
    ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(64) DEFAULT 'Super Administrator';
    ALTER TABLE users ADD COLUMN IF NOT EXISTS user_type VARCHAR(32) DEFAULT 'local';
    ALTER TABLE users ADD COLUMN IF NOT EXISTS status VARCHAR(32) DEFAULT 'active';
    ALTER TABLE users ADD COLUMN IF NOT EXISTS group_ids JSONB DEFAULT '[]'::jsonb;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS is_builtin BOOLEAN DEFAULT FALSE;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login TIMESTAMP WITH TIME ZONE;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
EXCEPTION WHEN OTHERS THEN
    NULL;
END $$;

-- 2. Local User Groups / Roles

CREATE TABLE IF NOT EXISTS user_groups (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    description TEXT,
    color VARCHAR(32) DEFAULT 'indigo',
    member_user_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_builtin BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Granular Access Policies (RBAC)

CREATE TABLE IF NOT EXISTS access_policies (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    description TEXT,
    priority INT NOT NULL DEFAULT 100,
    is_builtin BOOLEAN NOT NULL DEFAULT FALSE,
    policy_data JSONB NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. Network Devices

CREATE TABLE IF NOT EXISTS audit_logs (
    id VARCHAR(64) PRIMARY KEY,
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    user_name VARCHAR(64) NOT NULL,
    action VARCHAR(128) NOT NULL,
    category VARCHAR(64) DEFAULT 'security',
    target VARCHAR(128),
    status VARCHAR(32) DEFAULT 'success', -- 'success' | 'warning' | 'error' | 'info'
    details TEXT,
    ip_address VARCHAR(64),
    user_agent TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(user_name);

-- 10. Active Directory Configuration

CREATE TABLE IF NOT EXISTS ad_config (
    id VARCHAR(32) PRIMARY KEY DEFAULT 'primary',
    config_data JSONB NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 11. User Auth Sessions & Revocation Tokens

CREATE TABLE IF NOT EXISTS sessions (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(255) UNIQUE NOT NULL,
    ip_address VARCHAR(64),
    user_agent TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

-- 12. Device Sticky Notes (Schematic Map & Inventory Integration)

CREATE TABLE IF NOT EXISTS user_password_vault (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    name VARCHAR(150) NOT NULL,
    username VARCHAR(128),
    encrypted_password TEXT NOT NULL,
    iv VARCHAR(64) NOT NULL,
    tag VARCHAR(64) NOT NULL,
    password_hash VARCHAR(128),
    password_salt VARCHAR(64),
    category VARCHAR(64) DEFAULT 'general',
    target_host VARCHAR(150),
    notes TEXT,
    tags JSONB NOT NULL DEFAULT '[]'::jsonb,
    strength VARCHAR(32) DEFAULT 'strong',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_user_vault_user_id ON user_password_vault(user_id);
CREATE INDEX IF NOT EXISTS idx_user_vault_category ON user_password_vault(category);

-- Ensure migration for user_password_vault hash columns
DO $$ BEGIN
    ALTER TABLE user_password_vault ADD COLUMN IF NOT EXISTS password_hash VARCHAR(128);
    ALTER TABLE user_password_vault ADD COLUMN IF NOT EXISTS password_salt VARCHAR(64);
EXCEPTION WHEN OTHERS THEN
    NULL;
END $$;

-- Dynamic Alterations for Seamless Upgrades
ALTER TABLE devices ADD COLUMN IF NOT EXISTS winbox_port INT DEFAULT 8291;

-- 16. Bulk Server Execution Reports & Fleet Audit History

CREATE TABLE IF NOT EXISTS scheduled_backup_jobs (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    schedule_type VARCHAR(32) NOT NULL DEFAULT 'daily', -- 'hourly' | 'daily' | 'weekly' | 'custom_interval'
    run_time VARCHAR(16) DEFAULT '02:00',
    days_of_week JSONB DEFAULT '[0,1,2,3,4,5,6]'::jsonb,
    interval_minutes INT DEFAULT 1440,
    scope VARCHAR(64) NOT NULL DEFAULT 'full',
    encrypt BOOLEAN NOT NULL DEFAULT FALSE,
    passphrase TEXT DEFAULT '',
    sanitize BOOLEAN NOT NULL DEFAULT FALSE,
    retention_count INT NOT NULL DEFAULT 10,
    retention_days INT NOT NULL DEFAULT 30,
    last_run_at TIMESTAMP WITH TIME ZONE,
    next_run_at TIMESTAMP WITH TIME ZONE,
    last_status VARCHAR(32) DEFAULT 'idle', -- 'idle' | 'running' | 'success' | 'failed'
    last_result_details TEXT,
    last_backup_file VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_backup_jobs_enabled ON scheduled_backup_jobs(enabled);

-- 18. Network Equipment Configuration Templates & Patterns

CREATE TABLE IF NOT EXISTS system_security_keys (
    key_name VARCHAR(64) PRIMARY KEY,
    master_key TEXT NOT NULL,
    legacy_keys JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 20. Remote Servers & Automation Fleet Command and Audit Logs

CREATE TABLE IF NOT EXISTS audit_report_schedule (
    id VARCHAR(64) PRIMARY KEY,
    config_data JSONB NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_by VARCHAR(128)
);

-- 21. Device Command Audit Logs (Cisco, MikroTik, Linux Network Devices)

CREATE TABLE IF NOT EXISTS portal_audit_logs (
    id VARCHAR(128) PRIMARY KEY,
    category VARCHAR(64) NOT NULL,
    action VARCHAR(128) NOT NULL,
    title VARCHAR(255) NOT NULL,
    title_en VARCHAR(255) NOT NULL,
    user_name VARCHAR(128) NOT NULL,
    user_role VARCHAR(128) DEFAULT 'Super Administrator',
    client_ip VARCHAR(64) DEFAULT '127.0.0.1',
    target_type VARCHAR(64),
    target_id VARCHAR(64),
    target_name VARCHAR(255),
    target_location TEXT,
    target_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    severity VARCHAR(32) DEFAULT 'info', -- 'info' | 'notice' | 'warning' | 'critical'
    status VARCHAR(32) DEFAULT 'success', -- 'success' | 'failed' | 'denied'
    details TEXT,
    details_en TEXT,
    changes_diff JSONB NOT NULL DEFAULT '[]'::jsonb,
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_portal_audit_timestamp ON portal_audit_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_portal_audit_category ON portal_audit_logs(category);
CREATE INDEX IF NOT EXISTS idx_portal_audit_user ON portal_audit_logs(user_name);

-- 23. Database Log Retention, Automated Purge & Storage Policy Config

CREATE TABLE IF NOT EXISTS log_retention_config (
    id VARCHAR(32) PRIMARY KEY DEFAULT 'primary',
    config_data JSONB NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_by VARCHAR(128)
);

-- 24. Organization Contracts & SLA Maintenance Agreements

CREATE TABLE IF NOT EXISTS auth_blocklist (
    id VARCHAR(64) PRIMARY KEY,
    target_type VARCHAR(16) NOT NULL, -- 'ip' | 'user'
    target_value VARCHAR(255) NOT NULL,
    display_value VARCHAR(255) NOT NULL,
    reason TEXT DEFAULT '',
    blocked_by VARCHAR(128) NOT NULL,
    blocked_by_role VARCHAR(128) DEFAULT 'Administrator',
    blocked_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP WITH TIME ZONE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    hit_count INT NOT NULL DEFAULT 0,
    last_hit_at TIMESTAMP WITH TIME ZONE,
    unblocked_by VARCHAR(128),
    unblocked_at TIMESTAMP WITH TIME ZONE,
    unblock_reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_auth_blocklist_active ON auth_blocklist(is_active, target_type, target_value);
CREATE INDEX IF NOT EXISTS idx_auth_blocklist_expires ON auth_blocklist(expires_at);
CREATE INDEX IF NOT EXISTS idx_auth_blocklist_blocked_at ON auth_blocklist(blocked_at DESC);

-- 27. Encrypted System Update Channel Configuration (AES-256-GCM Protected Credentials)

CREATE TABLE IF NOT EXISTS update_channel_config (
    id VARCHAR(64) PRIMARY KEY,
    config_data JSONB NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_by VARCHAR(128)
);

-- 28. Remote Session Recording Settings (SSH / RDP / VNC)

CREATE TABLE IF NOT EXISTS user_security_profiles (
    user_id VARCHAR(128) PRIMARY KEY,
    username VARCHAR(128) NOT NULL,
    display_title VARCHAR(255),
    phone_ext VARCHAR(64),
    preferred_2fa_method VARCHAR(32) DEFAULT 'none',
    totp_secret_enc TEXT,
    totp_verified BOOLEAN DEFAULT FALSE,
    backup_codes_hash JSONB NOT NULL DEFAULT '[]'::jsonb,
    notify_channels JSONB NOT NULL DEFAULT '{}'::jsonb,
    email_channels JSONB NOT NULL DEFAULT '{}'::jsonb,
    quiet_hours JSONB NOT NULL DEFAULT '{}'::jsonb,
    session_timeout_minutes INTEGER,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE user_security_profiles ADD COLUMN IF NOT EXISTS email_channels JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE user_security_profiles ADD COLUMN IF NOT EXISTS session_timeout_minutes INTEGER;
CREATE INDEX IF NOT EXISTS idx_user_sec_profiles_username ON user_security_profiles(username);

-- 32. Authoritative Panel User Sessions & Lifecycle Management

CREATE TABLE IF NOT EXISTS panel_user_sessions (
    session_id VARCHAR(128) PRIMARY KEY,
    session_key VARCHAR(32) NOT NULL,
    user_id VARCHAR(128) NOT NULL,
    username VARCHAR(128) NOT NULL,
    full_name VARCHAR(255),
    role VARCHAR(128),
    user_type VARCHAR(32) DEFAULT 'local',
    ip_address VARCHAR(128) DEFAULT '127.0.0.1',
    user_agent TEXT,
    device_type VARCHAR(32) DEFAULT 'unknown',
    browser_label VARCHAR(128) DEFAULT 'Unknown',
    os_label VARCHAR(128) DEFAULT 'Unknown',
    remember_me BOOLEAN DEFAULT FALSE,
    timeout_minutes INTEGER DEFAULT 60,
    timeout_mode VARCHAR(16) DEFAULT 'idle',
    status VARCHAR(24) NOT NULL DEFAULT 'active',
    logged_in_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    last_activity_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP WITH TIME ZONE,
    closed_at TIMESTAMP WITH TIME ZONE,
    closed_by VARCHAR(128),
    close_reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_panel_user_sessions_user ON panel_user_sessions(LOWER(username), logged_in_at DESC);
CREATE INDEX IF NOT EXISTS idx_panel_user_sessions_uid ON panel_user_sessions(LOWER(user_id), logged_in_at DESC);
CREATE INDEX IF NOT EXISTS idx_panel_user_sessions_status ON panel_user_sessions(status, expires_at);

-- 33. Per-User Home Dashboard Collected Telemetry Snapshot Cache (Persistent across Logins)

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
