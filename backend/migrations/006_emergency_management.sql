-- Phase 6: Emergency Management (Preparedness, Response, Evacuation & Accountability)
-- Reuses existing vam_organizations, vam_buildings, vam_departments, vam_persons, users, incidents, and notifications.
-- Versioned idempotent migration.

CREATE TABLE IF NOT EXISTS emg_plans (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  organization_id TEXT NOT NULL,
  building_id TEXT NOT NULL,
  floors_json TEXT NOT NULL DEFAULT '[]',
  zones_json TEXT NOT NULL DEFAULT '[]',
  owner_user_id TEXT,
  owner_name TEXT,
  department_id TEXT,
  approval_authority TEXT,
  current_version_number INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'draft',
  effective_date TEXT,
  review_date TEXT,
  instructions TEXT NOT NULL DEFAULT '',
  documents_json TEXT NOT NULL DEFAULT '[]',
  evacuation_map_ref TEXT,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS emg_plan_versions (
  id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL REFERENCES emg_plans(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL,
  instructions TEXT NOT NULL DEFAULT '',
  change_summary TEXT NOT NULL DEFAULT '',
  approved_by TEXT,
  approved_at TIMESTAMPTZ,
  effective_date TEXT,
  review_date TEXT,
  documents_json TEXT NOT NULL DEFAULT '[]',
  evacuation_map_ref TEXT,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(plan_id, version_number)
);

CREATE TABLE IF NOT EXISTS emg_scenarios (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  response_mode TEXT NOT NULL DEFAULT 'evacuation', -- evacuation | lockdown | shelter_in_place | containment | infrastructure
  building_ids_json TEXT NOT NULL DEFAULT '[]',
  locations_note TEXT,
  checklist_json TEXT NOT NULL DEFAULT '[]',
  responsible_roles_json TEXT NOT NULL DEFAULT '[]',
  required_team_types_json TEXT NOT NULL DEFAULT '[]',
  alert_template TEXT NOT NULL DEFAULT '',
  instructions TEXT NOT NULL DEFAULT '',
  assembly_point_ids_json TEXT NOT NULL DEFAULT '[]',
  escalation_conditions TEXT NOT NULL DEFAULT '',
  closure_requirements TEXT NOT NULL DEFAULT '',
  safety_reviewed BOOLEAN NOT NULL DEFAULT FALSE,
  safety_reviewed_by TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS emg_assembly_points (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  organization_id TEXT NOT NULL,
  building_id TEXT NOT NULL,
  location_description TEXT NOT NULL,
  capacity INTEGER,
  accessibility_info TEXT,
  coordinator_user_id TEXT,
  coordinator_name TEXT,
  status TEXT NOT NULL DEFAULT 'active', -- active | unavailable | restricted | maintenance
  related_plan_ids_json TEXT NOT NULL DEFAULT '[]',
  map_reference TEXT,
  coordinates TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS emg_evacuation_routes (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  building_id TEXT NOT NULL,
  floor TEXT,
  zone TEXT,
  route_type TEXT NOT NULL DEFAULT 'primary', -- primary | alternative | accessible
  emergency_exits TEXT,
  restricted_zones TEXT,
  assembly_point_id TEXT REFERENCES emg_assembly_points(id) ON DELETE SET NULL,
  availability_status TEXT NOT NULL DEFAULT 'unverified', -- unverified | confirmed_clear | blocked | restricted
  verified_by TEXT,
  verified_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS emg_response_teams (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  team_type TEXT NOT NULL, -- incident_commander | security_response | floor_warden | evacuation_coordinator | first_aid | facilities | communications | support
  leader_user_id TEXT,
  leader_name TEXT,
  department_id TEXT,
  building_id TEXT,
  contact_info TEXT,
  shift_assignment TEXT,
  responsibilities TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS emg_team_members (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES emg_response_teams(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL,
  role_title TEXT,
  contact_phone TEXT,
  availability TEXT NOT NULL DEFAULT 'available', -- available | on_duty | deployed | unavailable
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(team_id, user_id)
);

CREATE TABLE IF NOT EXISTS emg_events (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  response_mode TEXT NOT NULL DEFAULT 'evacuation',
  severity TEXT NOT NULL DEFAULT 'medium', -- low | medium | high | critical
  status TEXT NOT NULL DEFAULT 'reported', -- reported | under_validation | active | response_in_progress | contained | all_clear | closed
  organization_id TEXT NOT NULL,
  building_id TEXT NOT NULL,
  affected_floors_json TEXT NOT NULL DEFAULT '[]',
  affected_zones_json TEXT NOT NULL DEFAULT '[]',
  scenario_id TEXT,
  plan_id TEXT,
  reported_by_user_id TEXT,
  reported_by_name TEXT NOT NULL,
  reported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  declared_by_user_id TEXT,
  declared_by_name TEXT,
  declared_at TIMESTAMPTZ,
  first_response_at TIMESTAMPTZ,
  contained_at TIMESTAMPTZ,
  all_clear_by_name TEXT,
  all_clear_at TIMESTAMPTZ,
  closed_by_name TEXT,
  closed_at TIMESTAMPTZ,
  commander_user_id TEXT,
  commander_name TEXT,
  is_override_activation BOOLEAN NOT NULL DEFAULT FALSE,
  override_reason TEXT,
  linked_incident_id TEXT,
  linked_incident_code TEXT,
  evacuation_status TEXT NOT NULL DEFAULT 'not_required', -- not_required | pending | in_progress | completed | halted
  evacuation_started_at TIMESTAMPTZ,
  evacuation_completed_at TIMESTAMPTZ,
  attachments_json TEXT NOT NULL DEFAULT '[]',
  closure_summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS emg_assignments (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES emg_events(id) ON DELETE CASCADE,
  team_id TEXT REFERENCES emg_response_teams(id) ON DELETE SET NULL,
  team_name TEXT NOT NULL,
  assigned_user_id TEXT,
  assigned_user_name TEXT,
  role_in_event TEXT,
  status TEXT NOT NULL DEFAULT 'assigned', -- assigned | acknowledged | en_route | on_scene | completed | released
  notes TEXT,
  assigned_by TEXT NOT NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS emg_alerts (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  event_id TEXT,
  drill_id TEXT,
  is_drill BOOLEAN NOT NULL DEFAULT FALSE,
  title TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'medium',
  organization_id TEXT,
  building_id TEXT,
  zone TEXT,
  target_audience TEXT NOT NULL, -- all_employees | building_employees | floor_zone | response_teams | security | managers | custom
  target_recipient_ids_json TEXT NOT NULL DEFAULT '[]',
  message TEXT NOT NULL,
  instructions TEXT,
  channels_json TEXT NOT NULL DEFAULT '["in_app"]',
  delivery_summary_json TEXT NOT NULL DEFAULT '{}',
  ack_deadline_at TIMESTAMPTZ,
  escalation_minutes INTEGER,
  sent_by TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS emg_alert_acks (
  id TEXT PRIMARY KEY,
  alert_id TEXT NOT NULL REFERENCES emg_alerts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'in_app',
  delivery_status TEXT NOT NULL DEFAULT 'unknown', -- sent | delivered | unknown | failed
  ack_status TEXT NOT NULL DEFAULT 'not_acknowledged', -- acknowledged | not_acknowledged | escalated
  acknowledged_at TIMESTAMPTZ,
  note TEXT,
  client_event_id TEXT,
  UNIQUE(alert_id, user_id)
);

CREATE TABLE IF NOT EXISTS emg_accountability (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES emg_events(id) ON DELETE CASCADE,
  person_source TEXT NOT NULL, -- employee | visitor | contractor | manual
  person_id TEXT NOT NULL,
  person_name TEXT NOT NULL,
  person_role_or_company TEXT,
  last_recorded_building_id TEXT,
  last_recorded_location TEXT,
  last_recorded_at TIMESTAMPTZ,
  expected_assembly_point_id TEXT,
  status TEXT NOT NULL DEFAULT 'expected', -- expected | evacuating | at_assembly_point | confirmed_safe | not_yet_accounted_for | location_unknown | exempted
  is_system_estimate BOOLEAN NOT NULL DEFAULT TRUE,
  confirmation_source TEXT NOT NULL DEFAULT 'access_estimate', -- access_estimate | physical_verification | self_report | warden_manual | offline_sync
  confirmed_by TEXT,
  confirmed_at TIMESTAMPTZ,
  notes TEXT,
  client_event_id TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(event_id, person_source, person_id)
);

CREATE TABLE IF NOT EXISTS emg_timeline (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES emg_events(id) ON DELETE CASCADE,
  entry_type TEXT NOT NULL, -- status_change | action | note | alert | team | evacuation | accountability | override | handover | incident_link
  message TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_user_id TEXT,
  source TEXT NOT NULL DEFAULT 'panel', -- panel | offline_sync | integration
  client_event_id TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Drills are strictly separated from live emg_events!
CREATE TABLE IF NOT EXISTS emg_drills (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  scenario_id TEXT,
  category TEXT NOT NULL,
  organization_id TEXT NOT NULL,
  building_id TEXT NOT NULL,
  zones_json TEXT NOT NULL DEFAULT '[]',
  planned_start_at TIMESTAMPTZ NOT NULL,
  planned_end_at TIMESTAMPTZ,
  actual_start_at TIMESTAMPTZ,
  actual_end_at TIMESTAMPTZ,
  expected_participants_count INTEGER DEFAULT 0,
  actual_participants_count INTEGER DEFAULT 0,
  coordinator_user_id TEXT,
  coordinator_name TEXT,
  team_ids_json TEXT NOT NULL DEFAULT '[]',
  objectives TEXT,
  evaluation_criteria TEXT,
  status TEXT NOT NULL DEFAULT 'scheduled', -- scheduled | in_progress | completed | cancelled
  evacuation_duration_minutes NUMERIC,
  assembly_point_performance TEXT,
  communication_effectiveness TEXT,
  team_performance TEXT,
  delays_notes TEXT,
  deviations_notes TEXT,
  summary TEXT,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS emg_drill_observations (
  id TEXT PRIMARY KEY,
  drill_id TEXT NOT NULL REFERENCES emg_drills(id) ON DELETE CASCADE,
  finding_type TEXT NOT NULL, -- delayed_evacuation | incomplete_accountability | communication_failure | unclear_responsibilities | inaccessible_route | insufficient_team_coverage | outdated_documentation | other
  severity TEXT NOT NULL DEFAULT 'medium',
  description TEXT NOT NULL,
  recorded_by TEXT NOT NULL,
  corrective_action_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS emg_reviews (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL UNIQUE REFERENCES emg_events(id) ON DELETE CASCADE,
  summary TEXT NOT NULL,
  team_performance TEXT,
  alert_effectiveness TEXT,
  accountability_results TEXT,
  evacuation_or_shelter_performance TEXT,
  injuries_or_damage_notes TEXT,
  operational_failures TEXT,
  lessons_learned TEXT,
  status TEXT NOT NULL DEFAULT 'draft', -- draft | submitted | approved
  reviewed_by TEXT NOT NULL,
  approved_by TEXT,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS emg_corrective_actions (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  source_type TEXT NOT NULL, -- event_review | drill
  source_id TEXT NOT NULL,
  source_code TEXT,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'medium', -- low | medium | high | critical
  responsible_user_id TEXT,
  responsible_name TEXT NOT NULL,
  due_date TEXT,
  status TEXT NOT NULL DEFAULT 'open', -- open | in_progress | pending_verification | closed
  evidence_note TEXT,
  verification_note TEXT,
  verified_by TEXT,
  closure_approved_by TEXT,
  closed_at TIMESTAMPTZ,
  linked_incident_id TEXT,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_emg_events_status ON emg_events(status);
CREATE INDEX IF NOT EXISTS idx_emg_events_building ON emg_events(building_id);
CREATE INDEX IF NOT EXISTS idx_emg_accountability_event ON emg_accountability(event_id);
CREATE INDEX IF NOT EXISTS idx_emg_alerts_event ON emg_alerts(event_id);
CREATE INDEX IF NOT EXISTS idx_emg_alerts_drill ON emg_alerts(drill_id);
CREATE INDEX IF NOT EXISTS idx_emg_drills_status ON emg_drills(status);
CREATE INDEX IF NOT EXISTS idx_emg_ca_status ON emg_corrective_actions(status);
