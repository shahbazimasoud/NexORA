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

