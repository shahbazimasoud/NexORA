-- NEXORA Phase 5: Patrol Management & Key Management
-- Versioned idempotent PostgreSQL migration (005).
-- Reuses existing vam_organizations, vam_buildings, vam_departments, users, and inc_incidents.
-- Never creates duplicate databases, RBAC tables, or Audit centers.

-- ============================================================================
-- PART A: PATROL MANAGEMENT (pat_*)
-- ============================================================================

CREATE TABLE IF NOT EXISTS pat_checkpoints (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  organization_id TEXT NOT NULL,
  building_id TEXT NOT NULL,
  floor_zone TEXT NOT NULL DEFAULT '',
  location_description TEXT NOT NULL DEFAULT '',
  checkpoint_type TEXT NOT NULL DEFAULT 'door',
  verification_method TEXT NOT NULL DEFAULT 'qr',
  qr_token_hash TEXT NOT NULL,
  gps_lat DOUBLE PRECISION,
  gps_lng DOUBLE PRECISION,
  gps_radius_meters DOUBLE PRECISION,
  gps_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  nfc_supported BOOLEAN NOT NULL DEFAULT FALSE,
  guard_instructions TEXT NOT NULL DEFAULT '',
  operational_status TEXT NOT NULL DEFAULT 'active',
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pat_routes (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  organization_id TEXT NOT NULL,
  building_id TEXT NOT NULL,
  floor_zone TEXT NOT NULL DEFAULT '',
  route_type TEXT NOT NULL DEFAULT 'indoor',
  description TEXT NOT NULL DEFAULT '',
  start_point TEXT NOT NULL DEFAULT '',
  end_point TEXT NOT NULL DEFAULT '',
  checkpoint_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  estimated_duration_minutes INTEGER NOT NULL DEFAULT 30,
  operational_status TEXT NOT NULL DEFAULT 'active',
  history JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pat_templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  organization_id TEXT NOT NULL,
  building_id TEXT NOT NULL,
  route_id TEXT NOT NULL REFERENCES pat_routes(id),
  patrol_type TEXT NOT NULL DEFAULT 'indoor',
  expected_duration_minutes INTEGER NOT NULL DEFAULT 30,
  required_observations TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL DEFAULT 'normal',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pat_tolerance_rules (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  allowed_start_delay_minutes INTEGER NOT NULL DEFAULT 15,
  allowed_checkpoint_delay_minutes INTEGER NOT NULL DEFAULT 10,
  max_patrol_duration_minutes INTEGER NOT NULL DEFAULT 120,
  escalate_missed_after_minutes INTEGER NOT NULL DEFAULT 30,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pat_schedules (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  template_id TEXT REFERENCES pat_templates(id),
  route_id TEXT NOT NULL REFERENCES pat_routes(id),
  organization_id TEXT NOT NULL,
  building_id TEXT NOT NULL,
  assigned_user_id TEXT,
  assigned_user_name TEXT NOT NULL DEFAULT '',
  assigned_team TEXT NOT NULL DEFAULT '',
  scheduled_date DATE NOT NULL,
  start_time TEXT NOT NULL,
  expected_completion_time TEXT NOT NULL,
  recurrence_rule TEXT NOT NULL DEFAULT 'once',
  priority TEXT NOT NULL DEFAULT 'normal',
  status TEXT NOT NULL DEFAULT 'scheduled',
  override_conflict_reason TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pat_assignments (
  id TEXT PRIMARY KEY,
  schedule_id TEXT NOT NULL REFERENCES pat_schedules(id),
  organization_id TEXT NOT NULL,
  building_id TEXT NOT NULL,
  assigned_user_id TEXT,
  assigned_user_name TEXT NOT NULL DEFAULT '',
  assigned_team TEXT NOT NULL DEFAULT '',
  assignment_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'assigned',
  acknowledged BOOLEAN NOT NULL DEFAULT FALSE,
  acknowledged_at TIMESTAMPTZ,
  exception_reason TEXT NOT NULL DEFAULT '',
  assigned_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pat_executions (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  schedule_id TEXT REFERENCES pat_schedules(id),
  route_id TEXT NOT NULL REFERENCES pat_routes(id),
  organization_id TEXT NOT NULL,
  building_id TEXT NOT NULL,
  guard_user_id TEXT NOT NULL,
  guard_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'in_progress',
  actual_start_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actual_end_time TIMESTAMPTZ,
  start_location TEXT NOT NULL DEFAULT '',
  device_info TEXT NOT NULL DEFAULT '',
  is_late_start BOOLEAN NOT NULL DEFAULT FALSE,
  is_late_completion BOOLEAN NOT NULL DEFAULT FALSE,
  required_checkpoints INTEGER NOT NULL DEFAULT 0,
  verified_checkpoints INTEGER NOT NULL DEFAULT 0,
  cancellation_reason TEXT NOT NULL DEFAULT '',
  incomplete_reason TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pat_checkpoint_events (
  id TEXT PRIMARY KEY,
  execution_id TEXT NOT NULL REFERENCES pat_executions(id),
  checkpoint_id TEXT NOT NULL REFERENCES pat_checkpoints(id),
  checkpoint_order INTEGER NOT NULL DEFAULT 1,
  guard_user_id TEXT NOT NULL,
  guard_name TEXT NOT NULL,
  verification_method TEXT NOT NULL,
  result TEXT NOT NULL,
  is_late BOOLEAN NOT NULL DEFAULT FALSE,
  gps_lat DOUBLE PRECISION,
  gps_lng DOUBLE PRECISION,
  gps_accuracy_meters DOUBLE PRECISION,
  override_reason TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  event_time TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pat_observations (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  execution_id TEXT REFERENCES pat_executions(id),
  checkpoint_id TEXT REFERENCES pat_checkpoints(id),
  organization_id TEXT NOT NULL,
  building_id TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',
  severity TEXT NOT NULL DEFAULT 'low',
  description TEXT NOT NULL,
  follow_up_required BOOLEAN NOT NULL DEFAULT FALSE,
  reported_by_id TEXT,
  reported_by_name TEXT NOT NULL,
  linked_incident_id TEXT,
  linked_incident_ref TEXT,
  converted_by_name TEXT,
  converted_at TIMESTAMPTZ,
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  observed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- PART B: KEY MANAGEMENT (key_*)
-- ============================================================================

CREATE TABLE IF NOT EXISTS key_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_fa TEXT NOT NULL DEFAULT '',
  code TEXT NOT NULL UNIQUE,
  is_restricted_default BOOLEAN NOT NULL DEFAULT FALSE,
  requires_approval_default BOOLEAN NOT NULL DEFAULT FALSE,
  max_checkout_hours_default INTEGER NOT NULL DEFAULT 8,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS key_storage_locations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  organization_id TEXT NOT NULL,
  building_id TEXT NOT NULL,
  physical_location TEXT NOT NULL DEFAULT '',
  responsible_department_id TEXT,
  responsible_department_name TEXT NOT NULL DEFAULT '',
  authorized_custodians JSONB NOT NULL DEFAULT '[]'::jsonb,
  management_mode TEXT NOT NULL DEFAULT 'manual',
  operational_status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS key_items (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category_id TEXT NOT NULL REFERENCES key_categories(id),
  organization_id TEXT NOT NULL,
  building_id TEXT NOT NULL,
  floor_zone TEXT NOT NULL DEFAULT '',
  room_area TEXT NOT NULL DEFAULT '',
  access_point_description TEXT NOT NULL DEFAULT '',
  internal_id_code TEXT NOT NULL DEFAULT '',
  storage_location_id TEXT REFERENCES key_storage_locations(id),
  key_set_label TEXT NOT NULL DEFAULT '',
  is_master_key BOOLEAN NOT NULL DEFAULT FALSE,
  security_classification TEXT NOT NULL DEFAULT 'standard',
  allow_multiple_checkouts BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'available',
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS key_access_policies (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category_id TEXT NOT NULL REFERENCES key_categories(id),
  building_id TEXT,
  authorized_roles JSONB NOT NULL DEFAULT '[]'::jsonb,
  authorized_department_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  requires_approval BOOLEAN NOT NULL DEFAULT TRUE,
  requires_dual_auth BOOLEAN NOT NULL DEFAULT FALSE,
  max_checkout_hours INTEGER NOT NULL DEFAULT 8,
  allowed_start_hour TEXT NOT NULL DEFAULT '00:00',
  allowed_end_hour TEXT NOT NULL DEFAULT '23:59',
  emergency_access_allowed BOOLEAN NOT NULL DEFAULT TRUE,
  require_return_confirmation BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS key_requests (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  key_id TEXT NOT NULL REFERENCES key_items(id),
  organization_id TEXT NOT NULL,
  building_id TEXT NOT NULL,
  requester_user_id TEXT,
  requester_name TEXT NOT NULL,
  receiving_person_name TEXT NOT NULL,
  purpose TEXT NOT NULL,
  expected_return_at TIMESTAMPTZ NOT NULL,
  is_emergency BOOLEAN NOT NULL DEFAULT FALSE,
  emergency_justification TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending_approval',
  required_approvals INTEGER NOT NULL DEFAULT 1,
  approval_count INTEGER NOT NULL DEFAULT 0,
  approvals JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS key_checkouts (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  key_id TEXT NOT NULL REFERENCES key_items(id),
  request_id TEXT REFERENCES key_requests(id),
  organization_id TEXT NOT NULL,
  building_id TEXT NOT NULL,
  receiving_person_name TEXT NOT NULL,
  requesting_person_name TEXT NOT NULL,
  approver_name TEXT NOT NULL DEFAULT '',
  issuing_officer_id TEXT,
  issuing_officer_name TEXT NOT NULL,
  purpose TEXT NOT NULL DEFAULT '',
  condition_at_checkout TEXT NOT NULL DEFAULT 'good',
  dual_acknowledged BOOLEAN NOT NULL DEFAULT FALSE,
  is_emergency BOOLEAN NOT NULL DEFAULT FALSE,
  checked_out_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expected_return_at TIMESTAMPTZ NOT NULL,
  returned_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'active',
  return_condition TEXT,
  receiving_officer_name TEXT,
  return_notes TEXT NOT NULL DEFAULT '',
  escalated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enforce unique active checkout per physical key at DB level
CREATE UNIQUE INDEX IF NOT EXISTS idx_key_checkouts_unique_active
  ON key_checkouts (key_id)
  WHERE status = 'active';

CREATE TABLE IF NOT EXISTS key_events (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  key_id TEXT NOT NULL REFERENCES key_items(id),
  organization_id TEXT NOT NULL,
  building_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  description TEXT NOT NULL,
  last_known_custodian TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  reporter_id TEXT,
  reporter_name TEXT NOT NULL,
  investigation_status TEXT NOT NULL DEFAULT 'open',
  resolution TEXT NOT NULL DEFAULT '',
  lock_change_required BOOLEAN NOT NULL DEFAULT FALSE,
  lock_change_completed BOOLEAN NOT NULL DEFAULT FALSE,
  linked_incident_id TEXT,
  linked_incident_ref TEXT,
  converted_by_name TEXT,
  converted_at TIMESTAMPTZ,
  event_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
