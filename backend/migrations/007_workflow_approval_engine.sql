-- ==============================================================================
-- Migration: 007_workflow_approval_engine.sql
-- Product: NEXORA — Phase 1 Foundational Extension
-- Unified Workflow Engine, Approval & Delegation Engine,
-- My Work (Unified Inbox), and Organization & Approval Matrix
--
-- Reuses existing organizations/buildings/departments (vam_*), users,
-- user_groups, access_policies, portal_audit_logs, and comms_notifications.
-- Does NOT duplicate RBAC, Audit Center, Notifications, or Department tables.
-- ==============================================================================

-- +migrate UP

-- 1. Workflow Definitions & Versions
CREATE TABLE IF NOT EXISTS wf_workflow_definitions (
    id VARCHAR(128) PRIMARY KEY,
    code VARCHAR(96) UNIQUE NOT NULL,
    name_fa VARCHAR(255) NOT NULL,
    name_en VARCHAR(255) NOT NULL,
    description TEXT,
    source_module VARCHAR(64) NOT NULL,
    request_type VARCHAR(96) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    active_version_id VARCHAR(128),
    active_version_number INTEGER NOT NULL DEFAULT 1,
    created_by VARCHAR(128) NOT NULL,
    updated_by VARCHAR(128),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_wf_def_module_type ON wf_workflow_definitions(source_module, request_type);

CREATE TABLE IF NOT EXISTS wf_workflow_versions (
    id VARCHAR(128) PRIMARY KEY,
    definition_id VARCHAR(128) NOT NULL REFERENCES wf_workflow_definitions(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    stages_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    default_sla_hours INTEGER NOT NULL DEFAULT 24,
    sla_calendar_mode VARCHAR(16) NOT NULL DEFAULT 'business',
    reminder_hours_before INTEGER NOT NULL DEFAULT 4,
    resubmission_policy VARCHAR(32) NOT NULL DEFAULT 'resume_returned_stage',
    allow_self_approval BOOLEAN NOT NULL DEFAULT FALSE,
    effective_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    change_note TEXT,
    created_by VARCHAR(128) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (definition_id, version_number)
);
CREATE INDEX IF NOT EXISTS idx_wf_ver_def ON wf_workflow_versions(definition_id);

-- 2. Approval Policies (Organization & Approval Matrix)
CREATE TABLE IF NOT EXISTS wf_approval_policies (
    id VARCHAR(128) PRIMARY KEY,
    name_fa VARCHAR(255) NOT NULL,
    name_en VARCHAR(255) NOT NULL,
    description TEXT,
    source_module VARCHAR(64) NOT NULL,
    request_type VARCHAR(96) NOT NULL,
    department_id VARCHAR(128),
    position_title VARCHAR(128),
    building_id VARCHAR(128),
    priority VARCHAR(24),
    conditions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    workflow_definition_id VARCHAR(128) NOT NULL REFERENCES wf_workflow_definitions(id) ON DELETE RESTRICT,
    workflow_version_id VARCHAR(128) REFERENCES wf_workflow_versions(id) ON DELETE SET NULL,
    priority_order INTEGER NOT NULL DEFAULT 100,
    version INTEGER NOT NULL DEFAULT 1,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    allow_self_approval BOOLEAN NOT NULL DEFAULT FALSE,
    resubmission_policy VARCHAR(32) NOT NULL DEFAULT 'resume_returned_stage',
    effective_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(128) NOT NULL,
    updated_by VARCHAR(128),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_wf_policy_lookup ON wf_approval_policies(source_module, request_type, is_active, priority_order);

-- 3. Organizational Extensions & Unified User Org Assignments (Local + AD)
CREATE TABLE IF NOT EXISTS wf_org_units (
    id VARCHAR(128) PRIMARY KEY,
    organization_id VARCHAR(128) NOT NULL,
    unit_type VARCHAR(32) NOT NULL, -- company | business_unit | sub_department | position
    parent_department_id VARCHAR(128),
    parent_building_id VARCHAR(128),
    name VARCHAR(255) NOT NULL,
    code VARCHAR(64),
    head_user_id VARCHAR(128),
    head_username VARCHAR(128),
    head_display_name VARCHAR(255),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS wf_department_heads (
    department_id VARCHAR(128) PRIMARY KEY,
    department_name VARCHAR(255),
    head_user_id VARCHAR(128) NOT NULL,
    head_username VARCHAR(128) NOT NULL,
    head_display_name VARCHAR(255),
    backup_user_id VARCHAR(128),
    backup_username VARCHAR(128),
    updated_by VARCHAR(128),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS wf_user_org_assignments (
    user_id VARCHAR(128) PRIMARY KEY,
    username VARCHAR(128) NOT NULL,
    display_name VARCHAR(255),
    email VARCHAR(255),
    user_type VARCHAR(16) NOT NULL DEFAULT 'local', -- local | ad
    organization_id VARCHAR(128),
    company_name VARCHAR(255),
    business_unit VARCHAR(255),
    department_id VARCHAR(128),
    department_name VARCHAR(255),
    sub_department VARCHAR(255),
    position_title VARCHAR(255),
    manager_user_id VARCHAR(128),
    manager_username VARCHAR(128),
    manager_display_name VARCHAR(255),
    is_department_head BOOLEAN NOT NULL DEFAULT FALSE,
    building_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    allow_missing_dept_exception BOOLEAN NOT NULL DEFAULT FALSE,
    missing_dept_reason TEXT,
    missing_dept_routing_mode VARCHAR(32) DEFAULT 'manual_queue',
    ad_dn TEXT,
    ad_ou TEXT,
    ad_manager_raw TEXT,
    locally_managed_fields_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    status VARCHAR(24) NOT NULL DEFAULT 'active',
    history_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_by VARCHAR(128),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_wf_user_org_dept ON wf_user_org_assignments(department_id);
CREATE INDEX IF NOT EXISTS idx_wf_user_org_username ON wf_user_org_assignments(LOWER(username));

-- 4. Workflow Instances (Preserves Immutable Policy & Approver Snapshot)
CREATE TABLE IF NOT EXISTS wf_instances (
    id VARCHAR(128) PRIMARY KEY,
    request_number VARCHAR(64) UNIQUE NOT NULL,
    source_module VARCHAR(64) NOT NULL,
    source_record_id VARCHAR(128) NOT NULL,
    source_record_ref VARCHAR(128),
    request_type VARCHAR(96) NOT NULL,
    title VARCHAR(500) NOT NULL,
    description TEXT,
    requester_user_id VARCHAR(128) NOT NULL,
    requester_username VARCHAR(128) NOT NULL,
    requester_display_name VARCHAR(255),
    requester_user_type VARCHAR(16) NOT NULL DEFAULT 'local',
    requester_department_id VARCHAR(128),
    requester_department_name VARCHAR(255),
    requester_position VARCHAR(255),
    building_id VARCHAR(128),
    building_name VARCHAR(255),
    priority VARCHAR(24) NOT NULL DEFAULT 'medium',
    attributes_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    attachments_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    watcher_user_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    workflow_status VARCHAR(32) NOT NULL DEFAULT 'pending',
    operational_status VARCHAR(64) NOT NULL DEFAULT 'not_started',
    current_stage_order INTEGER,
    snapshot_json JSONB NOT NULL,
    submitted_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    due_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    sla_status VARCHAR(24) NOT NULL DEFAULT 'on_track',
    version INTEGER NOT NULL DEFAULT 1, -- Optimistic concurrency lock
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_wf_inst_status ON wf_instances(workflow_status);
CREATE INDEX IF NOT EXISTS idx_wf_inst_source ON wf_instances(source_module, source_record_id);
CREATE INDEX IF NOT EXISTS idx_wf_inst_requester ON wf_instances(requester_user_id);
CREATE INDEX IF NOT EXISTS idx_wf_inst_dept ON wf_instances(requester_department_id);
CREATE INDEX IF NOT EXISTS idx_wf_inst_building ON wf_instances(building_id);

CREATE TABLE IF NOT EXISTS wf_stage_instances (
    id VARCHAR(128) PRIMARY KEY,
    instance_id VARCHAR(128) NOT NULL REFERENCES wf_instances(id) ON DELETE CASCADE,
    stage_id VARCHAR(128) NOT NULL,
    stage_order INTEGER NOT NULL,
    name_fa VARCHAR(255) NOT NULL,
    name_en VARCHAR(255) NOT NULL,
    mode VARCHAR(24) NOT NULL,
    quorum_count INTEGER,
    task_only BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(24) NOT NULL DEFAULT 'waiting',
    started_at TIMESTAMP WITH TIME ZONE,
    due_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    approvals_received INTEGER NOT NULL DEFAULT 0,
    approvals_required INTEGER NOT NULL DEFAULT 1,
    reminder_sent_at TIMESTAMP WITH TIME ZONE,
    escalated_at TIMESTAMP WITH TIME ZONE
);
CREATE INDEX IF NOT EXISTS idx_wf_stage_inst ON wf_stage_instances(instance_id, stage_order);

CREATE TABLE IF NOT EXISTS wf_assignments (
    id VARCHAR(128) PRIMARY KEY,
    instance_id VARCHAR(128) NOT NULL REFERENCES wf_instances(id) ON DELETE CASCADE,
    stage_instance_id VARCHAR(128) NOT NULL REFERENCES wf_stage_instances(id) ON DELETE CASCADE,
    stage_order INTEGER NOT NULL,
    assignee_user_id VARCHAR(128) NOT NULL,
    assignee_username VARCHAR(128) NOT NULL,
    assignee_display_name VARCHAR(255),
    assignment_type VARCHAR(24) NOT NULL DEFAULT 'approval',
    status VARCHAR(24) NOT NULL DEFAULT 'pending',
    delegated_from_user_id VARCHAR(128),
    delegated_from_username VARCHAR(128),
    delegation_id VARCHAR(128),
    is_escalated BOOLEAN NOT NULL DEFAULT FALSE,
    assigned_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    due_at TIMESTAMP WITH TIME ZONE,
    acted_at TIMESTAMP WITH TIME ZONE
);
CREATE INDEX IF NOT EXISTS idx_wf_assign_user ON wf_assignments(assignee_user_id, status);
CREATE INDEX IF NOT EXISTS idx_wf_assign_inst ON wf_assignments(instance_id);

-- 5. Immutable Decisions, Comments, Tasks & Delegations
CREATE TABLE IF NOT EXISTS wf_decisions (
    id VARCHAR(128) PRIMARY KEY,
    instance_id VARCHAR(128) NOT NULL REFERENCES wf_instances(id) ON DELETE CASCADE,
    stage_instance_id VARCHAR(128),
    stage_order INTEGER,
    actor_user_id VARCHAR(128) NOT NULL,
    actor_username VARCHAR(128) NOT NULL,
    actor_display_name VARCHAR(255),
    on_behalf_of_user_id VARCHAR(128),
    on_behalf_of_username VARCHAR(128),
    delegation_id VARCHAR(128),
    action VARCHAR(32) NOT NULL,
    previous_status VARCHAR(32) NOT NULL,
    new_status VARCHAR(32) NOT NULL,
    reason TEXT,
    comment TEXT,
    idempotency_key VARCHAR(128),
    metadata_json JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_wf_dec_inst ON wf_decisions(instance_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_wf_dec_idem ON wf_decisions(instance_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS wf_comments (
    id VARCHAR(128) PRIMARY KEY,
    instance_id VARCHAR(128) NOT NULL REFERENCES wf_instances(id) ON DELETE CASCADE,
    author_user_id VARCHAR(128) NOT NULL,
    author_username VARCHAR(128) NOT NULL,
    author_display_name VARCHAR(255),
    body TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS wf_tasks (
    id VARCHAR(128) PRIMARY KEY,
    instance_id VARCHAR(128) REFERENCES wf_instances(id) ON DELETE SET NULL,
    request_number VARCHAR(64),
    source_module VARCHAR(64) NOT NULL,
    title VARCHAR(500) NOT NULL,
    description TEXT,
    assignee_user_id VARCHAR(128) NOT NULL,
    assignee_username VARCHAR(128) NOT NULL,
    assignee_display_name VARCHAR(255),
    priority VARCHAR(24) NOT NULL DEFAULT 'medium',
    status VARCHAR(24) NOT NULL DEFAULT 'open',
    due_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    completed_by VARCHAR(128),
    created_by VARCHAR(128) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_wf_tasks_assignee ON wf_tasks(assignee_user_id, status);

CREATE TABLE IF NOT EXISTS wf_delegations (
    id VARCHAR(128) PRIMARY KEY,
    delegator_user_id VARCHAR(128) NOT NULL,
    delegator_username VARCHAR(128) NOT NULL,
    delegator_display_name VARCHAR(255),
    delegate_user_id VARCHAR(128) NOT NULL,
    delegate_username VARCHAR(128) NOT NULL,
    delegate_display_name VARCHAR(255),
    start_date TIMESTAMP WITH TIME ZONE NOT NULL,
    end_date TIMESTAMP WITH TIME ZONE NOT NULL,
    scope VARCHAR(32) NOT NULL DEFAULT 'all',
    source_modules_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    request_types_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    reason TEXT,
    status VARCHAR(24) NOT NULL DEFAULT 'active',
    created_by VARCHAR(128) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    revoked_by VARCHAR(128),
    revoked_at TIMESTAMP WITH TIME ZONE,
    revoke_reason TEXT,
    audit_trail_json JSONB NOT NULL DEFAULT '[]'::jsonb
);
CREATE INDEX IF NOT EXISTS idx_wf_deleg_users ON wf_delegations(delegator_user_id, delegate_user_id, status);

CREATE TABLE IF NOT EXISTS wf_settings (
    key VARCHAR(64) PRIMARY KEY,
    value_json JSONB NOT NULL,
    updated_by VARCHAR(128),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Extend existing users table safely (idempotent) for organizational metadata
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'users') THEN
        ALTER TABLE users ADD COLUMN IF NOT EXISTS department_id VARCHAR(128);
        ALTER TABLE users ADD COLUMN IF NOT EXISTS department_name VARCHAR(255);
        ALTER TABLE users ADD COLUMN IF NOT EXISTS job_title VARCHAR(255);
        ALTER TABLE users ADD COLUMN IF NOT EXISTS manager_user_id VARCHAR(128);
        ALTER TABLE users ADD COLUMN IF NOT EXISTS building_ids JSONB DEFAULT '[]'::jsonb;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS allow_missing_dept_exception BOOLEAN DEFAULT FALSE;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS missing_dept_reason TEXT;
    END IF;
END $$;

-- +migrate DOWN
-- Non-destructive down migration intentionally preserves audit & decision history.
