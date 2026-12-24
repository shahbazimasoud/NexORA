import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { PoolClient } from 'pg';
import {
  getPgPool,
  isPostgresConnected,
  ensurePostgresConnection,
  loadFallbackStore,
  saveFallbackStore,
  FallbackStore,
  addAuditLog,
  getDbStatus,
} from './db';
import { APP_VERSION } from '../src/version';

export type ServerBackupScope =
  | 'full'
  | 'security_rbac';

export type ServerRestoreMode = 'overwrite' | 'merge';

export interface BackupExportOptions {
  scope?: ServerBackupScope;
  sanitize?: boolean;
  encrypt?: boolean;
  passphrase?: string;
  format?: 'json' | 'sql';
  customNote?: string;
  requestedBy?: {
    username: string;
    role: string;
    ip?: string;
    userAgent?: string;
  };
}

export interface BackupRestoreOptions {
  package: any;
  passphrase?: string;
  mode?: ServerRestoreMode;
  selectedScopes?: string[];
  performedBy?: {
    username: string;
    role: string;
    ip?: string;
    userAgent?: string;
  };
}

export interface SafetySnapshot {
  id: string;
  timestamp: string;
  appVersion: string;
  store: FallbackStore;
  reason: string;
  counts: Record<string, number>;
}

// In-memory latest safety snapshot holder & persistent directory
let latestSafetySnapshot: SafetySnapshot | null = null;
const SNAPSHOT_DIR = path.join(process.cwd(), 'backend', 'snapshots');

function ensureSnapshotDir() {
  try {
    if (!fs.existsSync(SNAPSHOT_DIR)) {
      fs.mkdirSync(SNAPSHOT_DIR, { recursive: true });
    }
  } catch (e) {
    console.warn('[DR Engine] Could not create snapshot directory:', e);
  }
}

// ============================================================
// Cryptography & Integrity Utilities (AES-256-GCM + PBKDF2)
// WebCrypto / Browser Compatible
// ============================================================

export function calculateSha256(data: string): string {
  return crypto.createHash('sha256').update(data, 'utf8').digest('hex');
}

export function encryptPayload(
  plainText: string,
  passphrase: string
): { encryptedBase64: string; saltHex: string; ivHex: string } {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);

  // PBKDF2-SHA256, 100,000 iterations, 32 bytes (256-bit key)
  const key = crypto.pbkdf2Sync(passphrase, salt, 100000, 32, 'sha256');

  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(plainText, 'utf8'),
    cipher.final(),
    cipher.getAuthTag(), // WebCrypto appends 16-byte tag to the ciphertext
  ]);

  return {
    encryptedBase64: ciphertext.toString('base64'),
    saltHex: salt.toString('hex'),
    ivHex: iv.toString('hex'),
  };
}

export function decryptPayload(
  encryptedBase64: string,
  saltHex: string,
  ivHex: string,
  passphrase: string
): string {
  const salt = Buffer.from(saltHex, 'hex');
  const iv = Buffer.from(ivHex, 'hex');
  const rawCiphertext = Buffer.from(encryptedBase64, 'base64');

  if (rawCiphertext.length < 16) {
    throw new Error('Invalid encrypted package payload: payload length too short');
  }

  // The last 16 bytes is the GCM authentication tag
  const tag = rawCiphertext.subarray(rawCiphertext.length - 16);
  const ciphertext = rawCiphertext.subarray(0, rawCiphertext.length - 16);

  const key = crypto.pbkdf2Sync(passphrase, salt, 100000, 32, 'sha256');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);

  return decrypted.toString('utf8');
}

// ============================================================
// Core Data Extraction (PostgreSQL First, Fallback Store Aware)
// ============================================================

export async function fetchFullDatabaseDataset(): Promise<FallbackStore> {
  const isPg = await ensurePostgresConnection();
  const pool = getPgPool();

  if (isPg && pool) {
    try {
      const client = await pool.connect();
      try {
        const [
          usersRes,
          groupsRes,
          policiesRes,
          vaultRes,
          adConfigRes,
          generalSettingsRes,
          auditReportsRes,
          logRetentionRes,
          backupJobsRes,
          blocklistRes,
          commsChannelsRes,
          commsMembersRes,
          commsMessagesRes,
          commsNotifsRes,
          secProfilesRes,
          externalApisRes,
        ] = await Promise.all([
          client.query('SELECT * FROM users ORDER BY created_at ASC').catch(() => ({ rows: [] })),
          client.query('SELECT * FROM user_groups ORDER BY created_at ASC').catch(() => ({ rows: [] })),
          client.query('SELECT * FROM access_policies ORDER BY priority ASC, created_at ASC').catch(() => ({ rows: [] })),
          client.query('SELECT * FROM user_password_vault ORDER BY created_at ASC').catch(() => ({ rows: [] })),
          client.query("SELECT config_data FROM ad_config WHERE id = 'primary' LIMIT 1").catch(() => ({ rows: [] })),
          client.query("SELECT settings FROM panel_general_settings WHERE id = 'default' LIMIT 1").catch(() => ({ rows: [] })),
          client.query("SELECT id, config_data, updated_at, updated_by FROM audit_report_schedule ORDER BY updated_at DESC").catch(() => ({ rows: [] })),
          client.query("SELECT config_data FROM log_retention_config WHERE id = 'primary' LIMIT 1").catch(() => ({ rows: [] })),
          client.query('SELECT * FROM scheduled_backup_jobs ORDER BY created_at ASC').catch(() => ({ rows: [] })),
          client.query('SELECT * FROM auth_blocklist ORDER BY created_at DESC').catch(() => ({ rows: [] })),
          client.query('SELECT * FROM comms_channels ORDER BY created_at ASC').catch(() => ({ rows: [] })),
          client.query('SELECT * FROM comms_channel_members').catch(() => ({ rows: [] })),
          client.query('SELECT * FROM comms_messages ORDER BY created_at ASC LIMIT 5000').catch(() => ({ rows: [] })),
          client.query('SELECT * FROM comms_notifications ORDER BY created_at ASC LIMIT 5000').catch(() => ({ rows: [] })),
          client.query('SELECT * FROM user_security_profiles').catch(() => ({ rows: [] })),
          client.query('SELECT * FROM external_api_integrations ORDER BY created_at ASC').catch(() => ({ rows: [] })),
        ]);

        const adConfig = adConfigRes.rows[0]?.config_data || null;
        const generalSettings = generalSettingsRes.rows[0]?.settings || undefined;
        const logRetentionConfig = logRetentionRes.rows[0]?.config_data || undefined;

        const auditEmailReports = auditReportsRes.rows.map((r: any) => {
          const cfg = typeof r.config_data === 'string' ? JSON.parse(r.config_data) : r.config_data;
          return { ...cfg, id: r.id, updated_at: r.updated_at, updated_by: r.updated_by };
        });

        return {
          users: usersRes.rows,
          user_groups: groupsRes.rows,
          access_policies: policiesRes.rows,
          devices: [],
          device_groups: [],
          custom_maps: [],
          topology_hierarchy: [],
          device_placements: [],
          device_sticky_notes: [],
          remote_servers: [],
          server_categories: [],
          user_password_vault: vaultRes.rows,
          bulk_server_reports: [],
          ad_config: adConfig,
          general_settings: generalSettings,
          log_retention_config: logRetentionConfig,
          scheduled_backup_jobs: backupJobsRes.rows,
          auth_blocklist: blocklistRes.rows,
          comms_channels: commsChannelsRes.rows,
          comms_channel_members: commsMembersRes.rows,
          comms_messages: commsMessagesRes.rows,
          comms_notifications: commsNotifsRes.rows,
          user_security_profiles: secProfilesRes.rows,
          external_api_integrations: externalApisRes.rows,
          node_positions: {},
          audit_logs: [],
          audit_email_reports: auditEmailReports,
        };
      } finally {
        client.release();
      }
    } catch (pgErr) {
      console.warn('[DR Engine] Error fetching from PostgreSQL, using fallback store:', pgErr);
    }
  }

  // Fallback to local persistent JSON store
  return loadFallbackStore();
}

// ============================================================
// Sanitization Helper
// ============================================================

function sanitizeStoreDataset(data: FallbackStore): FallbackStore {
  const cloned: FallbackStore = JSON.parse(JSON.stringify(data));

  // Sanitize Users
  if (Array.isArray(cloned.users)) {
    cloned.users = cloned.users.map((u) => ({
      ...u,
      password_hash: '[MASKED_HASH_FOR_EXPORT]',
      password_salt: '[MASKED_SALT_FOR_EXPORT]',
    }));
  }

  // Sanitize Devices
  if (Array.isArray(cloned.devices)) {
    cloned.devices = cloned.devices.map((d) => ({
      ...d,
      ssh_password: d.ssh_password ? '••••••••' : undefined,
      enable_password: d.enable_password ? '••••••••' : undefined,
      snmp_community: d.snmp_community ? '••••' : undefined,
      connection_data: d.connection_data ? { ...d.connection_data, password: '••••' } : {},
    }));
  }

  // Sanitize Remote Servers
  if (Array.isArray(cloned.remote_servers)) {
    cloned.remote_servers = cloned.remote_servers.map((s) => ({
      ...s,
      ssh_password: s.ssh_password ? '••••••••' : undefined,
      win_password: s.win_password ? '••••••••' : undefined,
      postgres_password: s.postgres_password ? '••••••••' : undefined,
      mysql_password: s.mysql_password ? '••••••••' : undefined,
    }));
  }

  // Sanitize Active Directory
  if (cloned.ad_config) {
    cloned.ad_config = {
      ...cloned.ad_config,
      bindPassword: '••••••••••••',
    };
  }

  // Sanitize Password Vault
  if (Array.isArray(cloned.user_password_vault)) {
    cloned.user_password_vault = cloned.user_password_vault.map((v) => ({
      ...v,
      encrypted_password: '[REDACTED_PASSWORD]',
      iv: '[REDACTED]',
      tag: '[REDACTED]',
      password_hash: undefined,
      password_salt: undefined,
    }));
  }

  return cloned;
}

// ============================================================
// SQL Script Generator (format = 'sql')
// ============================================================

export function generatePostgreSqlScript(payload: Record<string, any>): string {
  const lines: string[] = [
    '-- ==============================================================================',
    `-- BasePanel Enterprise - Automated Disaster Recovery PostgreSQL Dump`,
    `-- Export Generated At: ${new Date().toISOString()}`,
    `-- App Version: ${APP_VERSION}`,
    '-- ==============================================================================',
    'BEGIN;',
    'SET client_encoding = \'UTF8\';',
    'SET standard_conforming_strings = on;',
    '',
  ];

  const escapeLiteral = (val: any): string => {
    if (val === null || val === undefined) return 'NULL';
    if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
    if (typeof val === 'number') return String(val);
    if (typeof val === 'object') {
      const jsonStr = JSON.stringify(val).replace(/'/g, "''");
      return `'${jsonStr}'::jsonb`;
    }
    const str = String(val).replace(/'/g, "''");
    return `'${str}'`;
  };

  const dumpTable = (tableName: string, rows: any[]) => {
    if (!Array.isArray(rows) || rows.length === 0) return;
    lines.push(`-- Data for Name: ${tableName}; Type: TABLE DATA; Rows: ${rows.length}`);
    for (const row of rows) {
      const cols = Object.keys(row);
      const vals = cols.map((col) => escapeLiteral(row[col]));
      lines.push(
        `INSERT INTO ${tableName} (${cols.join(', ')}) VALUES (${vals.join(', ')}) ON CONFLICT DO NOTHING;`
      );
    }
    lines.push('');
  };

  if (payload.user_groups) dumpTable('user_groups', payload.user_groups);
  if (payload.access_policies) dumpTable('access_policies', payload.access_policies);
  if (payload.users) dumpTable('users', payload.users);
  if (payload.auth_blocklist) dumpTable('auth_blocklist', payload.auth_blocklist);
  if (payload.scheduled_backup_jobs) dumpTable('scheduled_backup_jobs', payload.scheduled_backup_jobs);
  if (payload.comms_channels) dumpTable('comms_channels', payload.comms_channels);
  if (payload.comms_channel_members) dumpTable('comms_channel_members', payload.comms_channel_members);
  if (payload.comms_messages) dumpTable('comms_messages', payload.comms_messages);
  if (payload.comms_notifications) dumpTable('comms_notifications', payload.comms_notifications);
  if (payload.user_security_profiles) dumpTable('user_security_profiles', payload.user_security_profiles);
  if (payload.audit_email_reports && Array.isArray(payload.audit_email_reports)) {
    const rows = payload.audit_email_reports.map((r: any) => ({
      id: r.id || 'primary',
      config_data: JSON.stringify(r),
      updated_at: r.updated_at || new Date().toISOString(),
      updated_by: r.updated_by || 'admin',
    }));
    dumpTable('audit_report_schedule', rows);
  }

  lines.push('COMMIT;');
  lines.push('-- End of Disaster Recovery PostgreSQL Dump');
  return lines.join('\n');
}

// ============================================================
// 1. Export Engine: GET /api/backup/export
// ============================================================

export async function exportDatabaseBackup(options: BackupExportOptions = {}): Promise<{
  package?: any;
  sqlContent?: string;
  filename: string;
  contentType: string;
  metadata: any;
}> {
  const scope: ServerBackupScope = options.scope || 'full';
  const sanitize = !!options.sanitize;
  const isEncrypt = !!options.encrypt && !!options.passphrase && options.passphrase.trim().length > 0;
  const format = options.format || 'json';

  // 1. Fetch live full dataset
  let fullData = await fetchFullDatabaseDataset();

  // 2. Sanitize if requested
  if (sanitize) {
    fullData = sanitizeStoreDataset(fullData);
  }

  // 3. Assemble target scoped payload
  const rawPayload: Record<string, any> = {};

  const isFull = scope === 'full';
  const isSecRbac = scope === 'security_rbac';

  if (isFull || isSecRbac) {
    rawPayload.users = fullData.users || [];
    rawPayload.user_groups = fullData.user_groups || [];
    rawPayload.access_policies = fullData.access_policies || [];
    rawPayload.ad_config = fullData.ad_config || null;
    rawPayload.auth_blocklist = fullData.auth_blocklist || [];
    rawPayload.user_password_vault = fullData.user_password_vault || [];
  }

  if (isFull) {
    rawPayload.panel_general_settings = fullData.general_settings || null;
    rawPayload.audit_email_reports = fullData.audit_email_reports || [];
    rawPayload.audit_report_schedule = fullData.audit_report_schedule || null;
    rawPayload.log_retention_config = fullData.log_retention_config || null;
    rawPayload.scheduled_backup_jobs = fullData.scheduled_backup_jobs || [];
    rawPayload.comms_channels = fullData.comms_channels || [];
    rawPayload.comms_channel_members = fullData.comms_channel_members || [];
    rawPayload.comms_messages = fullData.comms_messages || [];
    rawPayload.comms_notifications = fullData.comms_notifications || [];
    rawPayload.user_security_profiles = fullData.user_security_profiles || [];
    rawPayload.external_api_integrations = fullData.external_api_integrations || [];
  }

  const payloadString = JSON.stringify(rawPayload);
  const checksum = calculateSha256(payloadString);
  const timestampIso = new Date().toISOString();
  const dateFormatted = new Date().toLocaleDateString('fa-IR');

  const scopeLabels: Record<ServerBackupScope, { fa: string; en: string }> = {
    full: {
      fa: 'جامع و کامل BasePanel (Full DR Package)',
      en: 'Full BasePanel Disaster Recovery Package',
    },
    security_rbac: {
      fa: 'کاربران، امنیت و سطوح دسترسی (Identity & RBAC)',
      en: 'Identity & Access Control (RBAC)',
    },
  };

  const dbStatus = await getDbStatus();

  const metadata = {
    version: '2.0-dr',
    appVersion: APP_VERSION,
    timestamp: timestampIso,
    createdAt: dateFormatted,
    createdBy: options.requestedBy?.username || 'admin',
    createdRole: options.requestedBy?.role || 'Super Administrator',
    scope: isSecRbac ? 'security_rbac' : 'full',
    scopeLabel: scopeLabels[isSecRbac ? 'security_rbac' : 'full'].fa,
    scopeLabel_en: scopeLabels[isSecRbac ? 'security_rbac' : 'full'].en,
    isEncrypted: isEncrypt,
    isSanitized: sanitize,
    checksumSha256: checksum,
    storageEngine: dbStatus.engine,
    customNote: options.customNote || '',
    counts: {
      servers: 0,
      serverCategories: 0,
      devices: 0,
      devicePlacements: 0,
      deviceGroups: 0,
      stickyNotes: 0,
      customMaps: 0,
      users: rawPayload.users?.length || 0,
      userGroups: rawPayload.user_groups?.length || 0,
      accessPolicies: rawPayload.access_policies?.length || 0,
      hasAdConfig: !!rawPayload.ad_config,
      hasGeneralSettings: !!rawPayload.panel_general_settings,
      auditReports: rawPayload.audit_email_reports?.length || 0,
    },
  };

  // Record audit log
  await addAuditLog({
    user_name: options.requestedBy?.username || 'admin',
    action: 'BACKUP_EXPORT',
    category: 'disaster_recovery',
    target: `Scope: ${metadata.scope} (Engine: ${dbStatus.engine})`,
    status: 'success',
    details: `Exported ${metadata.scope} backup. Users: ${metadata.counts.users}, Groups: ${metadata.counts.userGroups}, Policies: ${metadata.counts.accessPolicies}. Encrypted: ${isEncrypt}, Sanitized: ${sanitize}`,
    ip_address: options.requestedBy?.ip || '127.0.0.1',
    user_agent: options.requestedBy?.userAgent || 'BasePanel-DR-Engine',
  }).catch(() => {});

  const filePrefix = `basepanel_backup_${metadata.scope}_${new Date().toISOString().replace(/[:.]/g, '-')}`;

  if (format === 'sql') {
    const sqlContent = generatePostgreSqlScript(rawPayload);
    return {
      sqlContent,
      filename: `${filePrefix}.sql`,
      contentType: 'application/sql',
      metadata,
    };
  }

  // Encrypted JSON
  if (isEncrypt && options.passphrase) {
    const { encryptedBase64, saltHex, ivHex } = encryptPayload(payloadString, options.passphrase.trim());
    const pkg = {
      format: 'basepanel-backup-v2',
      metadata,
      encryptedData: encryptedBase64,
      salt: saltHex,
      iv: ivHex,
    };
    return {
      package: pkg,
      filename: `${filePrefix}.enc.json`,
      contentType: 'application/json',
      metadata,
    };
  }

  // Plain JSON package
  const pkg = {
    format: 'basepanel-backup-v2',
    metadata,
    data: rawPayload,
  };

  return {
    package: pkg,
    filename: `${filePrefix}.json`,
    contentType: 'application/json',
    metadata,
  };
}

// ============================================================
// 2. Safety Snapshot & Rollback Engine
// ============================================================

export async function createPreRestoreSafetySnapshot(reason: string = 'Pre-Restore Auto Snapshot'): Promise<SafetySnapshot> {
  ensureSnapshotDir();
  const currentData = await fetchFullDatabaseDataset();
  const timestamp = new Date().toISOString();
  const snapshotId = `snap_${Date.now()}`;

  const counts = {
    users: currentData.users?.length || 0,
    userGroups: currentData.user_groups?.length || 0,
    accessPolicies: currentData.access_policies?.length || 0,
  };

  const snapshot: SafetySnapshot = {
    id: snapshotId,
    timestamp,
    appVersion: APP_VERSION,
    store: currentData,
    reason,
    counts,
  };

  latestSafetySnapshot = snapshot;

  // Persist snapshot to file
  try {
    const snapshotFilePath = path.join(SNAPSHOT_DIR, `${snapshotId}.json`);
    fs.writeFileSync(snapshotFilePath, JSON.stringify(snapshot, null, 2), 'utf-8');

    // Also maintain a 'latest.json' pointer
    const latestPath = path.join(SNAPSHOT_DIR, 'safety_snapshot_latest.json');
    fs.writeFileSync(latestPath, JSON.stringify(snapshot, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[DR Engine] Warning saving safety snapshot to disk:', err);
  }

  return snapshot;
}

export function getLatestSafetySnapshot(): SafetySnapshot | null {
  if (latestSafetySnapshot) return latestSafetySnapshot;
  try {
    const latestPath = path.join(SNAPSHOT_DIR, 'safety_snapshot_latest.json');
    if (fs.existsSync(latestPath)) {
      const raw = fs.readFileSync(latestPath, 'utf-8');
      latestSafetySnapshot = JSON.parse(raw);
      return latestSafetySnapshot;
    }
  } catch {}
  return null;
}

// ============================================================
// 3. Restore Engine: POST /api/backup/restore
// ============================================================

export async function restoreDatabaseBackup(options: BackupRestoreOptions): Promise<{
  success: boolean;
  mode: ServerRestoreMode;
  snapshotId: string;
  restoredCounts: Record<string, number>;
  durationMs: number;
  message: string;
  message_en: string;
}> {
  const startTime = Date.now();
  const mode: ServerRestoreMode = options.mode || 'overwrite';
  const pkg = options.package;

  if (!pkg) {
    throw new Error('No backup package payload provided');
  }

  // 1. Unpack & Decrypt if needed
  let rawData: Record<string, any> = {};

  if (pkg.encryptedData) {
    if (!options.passphrase || options.passphrase.trim().length === 0) {
      throw new Error('This backup package is encrypted. A decryption passphrase is required.');
    }
    if (!pkg.salt || !pkg.iv) {
      throw new Error('Invalid encrypted package format: salt or iv missing');
    }

    const decryptedStr = decryptPayload(
      pkg.encryptedData,
      pkg.salt,
      pkg.iv,
      options.passphrase.trim()
    );

    // Verify SHA-256 integrity checksum if metadata present
    if (pkg.metadata?.checksumSha256) {
      const actualChecksum = calculateSha256(decryptedStr);
      if (actualChecksum !== pkg.metadata.checksumSha256) {
        throw new Error('Checksum verification failed: Corrupted backup package or incorrect passphrase.');
      }
    }

    rawData = JSON.parse(decryptedStr);
  } else if (pkg.data) {
    rawData = pkg.data;
  } else {
    // Legacy format or direct object
    rawData = pkg;
  }

  // Support both snake_case and camelCase keys for active BasePanel entities
  const normalizedData: {
    users: any[];
    userGroups: any[];
    accessPolicies: any[];
    adConfig: any;
    generalSettings: any;
    auditEmailReports: any[];
    authBlocklist: any[];
  } = {
    users: rawData.users || rawData.localUsers || [],
    userGroups: rawData.user_groups || rawData.localGroups || [],
    accessPolicies: rawData.access_policies || rawData.accessPolicies || [],
    adConfig: rawData.ad_config || rawData.activeDirectory || null,
    generalSettings: rawData.panel_general_settings || rawData.generalSettings || null,
    auditEmailReports: rawData.audit_email_reports || rawData.auditEmailReports || [],
    authBlocklist: rawData.auth_blocklist || [],
  };

  // 2. Create Pre-Restore Safety Snapshot (Atomic Rollback Guarantee)
  const snapshot = await createPreRestoreSafetySnapshot(`Auto Snapshot prior to ${mode} restore`);

  const isPg = await ensurePostgresConnection();
  const pool = getPgPool();

  const restoredCounts = {
    users: normalizedData.users.length,
    userGroups: normalizedData.userGroups.length,
    accessPolicies: normalizedData.accessPolicies.length,
    auditEmailReports: normalizedData.auditEmailReports.length,
  };

  // 3. Atomic Execution in PostgreSQL (with Transaction BEGIN / COMMIT / ROLLBACK)
  if (isPg && pool) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      if (mode === 'overwrite') {
        if (normalizedData.accessPolicies.length > 0) {
          await client.query('DELETE FROM access_policies WHERE is_builtin = FALSE');
        }
        if (normalizedData.userGroups.length > 0) {
          await client.query('DELETE FROM user_groups WHERE is_builtin = FALSE');
        }
        if (normalizedData.users.length > 0) {
          // Keep root admin user to prevent lockout if not included in backup
          await client.query("DELETE FROM users WHERE LOWER(username) != 'admin'");
        }
      }

      // User Groups
      for (const ug of normalizedData.userGroups) {
        if (!ug.id || !ug.name) continue;
        await client.query(
          `INSERT INTO user_groups (id, name, description, color, member_user_ids, is_builtin, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7, CURRENT_TIMESTAMP), CURRENT_TIMESTAMP)
           ON CONFLICT (id) DO UPDATE SET
             name = EXCLUDED.name,
             description = EXCLUDED.description,
             color = EXCLUDED.color,
             member_user_ids = EXCLUDED.member_user_ids,
             is_builtin = EXCLUDED.is_builtin,
             updated_at = CURRENT_TIMESTAMP`,
          [
            ug.id,
            ug.name,
            ug.description || '',
            ug.color || 'indigo',
            JSON.stringify(ug.member_user_ids || ug.memberIds || []),
            !!(ug.is_builtin ?? ug.isBuiltin),
            ug.created_at || null,
          ]
        );
      }

      // Access Policies
      for (const pol of normalizedData.accessPolicies) {
        if (!pol.id || !pol.name) continue;
        const policyData = pol.policy_data || pol;
        await client.query(
          `INSERT INTO access_policies (id, name, description, priority, is_builtin, policy_data, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7, CURRENT_TIMESTAMP), CURRENT_TIMESTAMP)
           ON CONFLICT (id) DO UPDATE SET
             name = EXCLUDED.name,
             description = EXCLUDED.description,
             priority = EXCLUDED.priority,
             is_builtin = EXCLUDED.is_builtin,
             policy_data = EXCLUDED.policy_data,
             updated_at = CURRENT_TIMESTAMP`,
          [
            pol.id,
            pol.name,
            pol.description || '',
            pol.priority || 100,
            !!(pol.is_builtin ?? pol.isBuiltin),
            JSON.stringify(policyData),
            pol.created_at || null,
          ]
        );
      }

      // Users
      for (const u of normalizedData.users) {
        if (!u.id || !u.username) continue;
        await client.query(
          `INSERT INTO users (
             id, username, password_hash, password_salt, full_name, email, role,
             user_type, status, group_ids, is_builtin, created_at, updated_at
           ) VALUES (
             $1, $2, $3, $4, $5, $6, $7,
             $8, $9, $10, $11, COALESCE($12, CURRENT_TIMESTAMP), CURRENT_TIMESTAMP
           ) ON CONFLICT (id) DO UPDATE SET
             username = EXCLUDED.username,
             full_name = EXCLUDED.full_name,
             email = EXCLUDED.email,
             role = EXCLUDED.role,
             user_type = EXCLUDED.user_type,
             status = EXCLUDED.status,
             group_ids = EXCLUDED.group_ids,
             is_builtin = EXCLUDED.is_builtin,
             updated_at = CURRENT_TIMESTAMP`,
          [
            u.id,
            u.username,
            u.password_hash || '[MIGRATED_HASH]',
            u.password_salt || 'salt',
            u.full_name || u.name || '',
            u.email || '',
            u.role || 'Super Administrator',
            u.user_type || 'local',
            u.status || 'active',
            JSON.stringify(u.group_ids || []),
            !!u.is_builtin,
            u.created_at || null,
          ]
        );
      }

      // Active Directory Config
      if (normalizedData.adConfig) {
        await client.query(
          `INSERT INTO ad_config (id, config_data, updated_at)
           VALUES ('primary', $1, CURRENT_TIMESTAMP)
           ON CONFLICT (id) DO UPDATE SET
             config_data = EXCLUDED.config_data,
             updated_at = CURRENT_TIMESTAMP`,
          [JSON.stringify(normalizedData.adConfig)]
        );
      }

      // General Settings
      if (normalizedData.generalSettings) {
        await client.query(
          `INSERT INTO panel_general_settings (id, settings, updated_at, updated_by)
           VALUES ('default', $1, CURRENT_TIMESTAMP, $2)
           ON CONFLICT (id) DO UPDATE SET
             settings = EXCLUDED.settings,
             updated_at = CURRENT_TIMESTAMP,
             updated_by = EXCLUDED.updated_by`,
          [JSON.stringify(normalizedData.generalSettings), options.performedBy?.username || 'admin']
        );
      }

      // Audit Email Reports
      if (Array.isArray(normalizedData.auditEmailReports) && normalizedData.auditEmailReports.length > 0) {
        if (mode === 'overwrite') {
          await client.query('DELETE FROM audit_report_schedule');
        }
        for (const rep of normalizedData.auditEmailReports) {
          const repId = rep.id || `report-${Date.now()}`;
          await client.query(
            `INSERT INTO audit_report_schedule (id, config_data, updated_at, updated_by)
             VALUES ($1, $2, CURRENT_TIMESTAMP, $3)
             ON CONFLICT (id) DO UPDATE SET
               config_data = EXCLUDED.config_data,
               updated_at = CURRENT_TIMESTAMP,
               updated_by = EXCLUDED.updated_by`,
            [repId, JSON.stringify(rep), options.performedBy?.username || 'admin']
          );
        }
      }

      await client.query('COMMIT');
    } catch (txErr) {
      await client.query('ROLLBACK');
      console.error('[DR Engine] Transaction failed in PostgreSQL, rolled back successfully:', txErr);
      throw txErr;
    } finally {
      client.release();
    }
  }

  // 4. Also synchronize / update local fallback store to keep 100% parity
  try {
    const currentStore = loadFallbackStore();
    const updatedStore: FallbackStore = {
      ...currentStore,
    };

    if (mode === 'overwrite') {
      if (normalizedData.users.length > 0) updatedStore.users = normalizedData.users;
      if (normalizedData.userGroups.length > 0) updatedStore.user_groups = normalizedData.userGroups;
      if (normalizedData.accessPolicies.length > 0) updatedStore.access_policies = normalizedData.accessPolicies;
      if (normalizedData.adConfig) updatedStore.ad_config = normalizedData.adConfig;
      if (normalizedData.generalSettings) updatedStore.general_settings = normalizedData.generalSettings;
      if (normalizedData.auditEmailReports.length > 0) updatedStore.audit_email_reports = normalizedData.auditEmailReports;
    } else {
      const mergeArraysById = (orig: any[] = [], incoming: any[] = []) => {
        const map = new Map<string, any>();
        for (const item of orig) if (item?.id) map.set(item.id, item);
        for (const item of incoming) if (item?.id) map.set(item.id, { ...(map.get(item.id) || {}), ...item });
        return Array.from(map.values());
      };

      updatedStore.users = mergeArraysById(updatedStore.users, normalizedData.users);
      updatedStore.user_groups = mergeArraysById(updatedStore.user_groups, normalizedData.userGroups);
      updatedStore.access_policies = mergeArraysById(updatedStore.access_policies, normalizedData.accessPolicies);
      if (normalizedData.adConfig) updatedStore.ad_config = { ...(updatedStore.ad_config || {}), ...normalizedData.adConfig };
      if (normalizedData.generalSettings) updatedStore.general_settings = { ...(updatedStore.general_settings || {}), ...normalizedData.generalSettings };
      if (normalizedData.auditEmailReports.length > 0) {
        updatedStore.audit_email_reports = mergeArraysById(updatedStore.audit_email_reports, normalizedData.auditEmailReports);
      }
    }

    saveFallbackStore(updatedStore);
  } catch (storeErr) {
    console.warn('[DR Engine] Warning updating fallback store:', storeErr);
  }

  const durationMs = Date.now() - startTime;

  // 5. Audit Logging
  await addAuditLog({
    user_name: options.performedBy?.username || 'admin',
    action: 'BACKUP_RESTORE',
    category: 'disaster_recovery',
    target: `Mode: ${mode} (Snapshot: ${snapshot.id})`,
    status: 'success',
    details: `Restored ${mode} DR package in ${durationMs}ms. Restored: ${restoredCounts.users} users, ${restoredCounts.userGroups} groups, ${restoredCounts.accessPolicies} policies.`,
    ip_address: options.performedBy?.ip || '127.0.0.1',
    user_agent: options.performedBy?.userAgent || 'BasePanel-DR-Engine',
  }).catch(() => {});

  const message = `عملیات بازگردانی بازیابی از فاجعه (${mode === 'overwrite' ? 'جایگزینی کامل' : 'ادغام هوشمند'}) با موفقیت انجام شد. اسنپ‌شات ایمنی پیش از بازگردانی: ${snapshot.id}`;
  const message_en = `Disaster recovery restore (${mode === 'overwrite' ? 'Full Overwrite' : 'Smart Merge'}) executed successfully. Pre-restore safety snapshot: ${snapshot.id}`;

  return {
    success: true,
    mode,
    snapshotId: snapshot.id,
    restoredCounts,
    durationMs,
    message,
    message_en,
  };
}

// ============================================================
// 4. Rollback to Safety Snapshot
// ============================================================

export async function rollbackSafetySnapshot(snapshotId?: string): Promise<{
  success: boolean;
  message: string;
  message_en: string;
}> {
  let targetSnapshot: SafetySnapshot | null = null;

  if (snapshotId) {
    const specificPath = path.join(SNAPSHOT_DIR, `${snapshotId}.json`);
    if (fs.existsSync(specificPath)) {
      targetSnapshot = JSON.parse(fs.readFileSync(specificPath, 'utf-8'));
    }
  }

  if (!targetSnapshot) {
    targetSnapshot = getLatestSafetySnapshot();
  }

  if (!targetSnapshot || !targetSnapshot.store) {
    throw new Error('No valid safety snapshot found for rollback.');
  }

  // Restore the snapshot store using overwrite mode
  await restoreDatabaseBackup({
    package: {
      format: 'basepanel-backup-v2',
      metadata: {
        scope: 'full',
      },
      data: targetSnapshot.store,
    },
    mode: 'overwrite',
    performedBy: {
      username: 'admin',
      role: 'Super Administrator',
    },
  });

  return {
    success: true,
    message: `سامانه با موفقیت به نقطه بازیابی ${targetSnapshot.id} (${new Date(targetSnapshot.timestamp).toLocaleString('fa-IR')}) بازگردانده شد.`,
    message_en: `System successfully rolled back to safety checkpoint ${targetSnapshot.id} (${targetSnapshot.timestamp}).`,
  };
}

// ============================================================
// 5. DR Status
// ============================================================

export async function getDisasterRecoveryStatus(): Promise<{
  engine: string;
  isPostgresReady: boolean;
  tablesCount: number;
  recordsCount: Record<string, number>;
  latestSnapshot: {
    id: string;
    timestamp: string;
    reason: string;
    counts: Record<string, number>;
  } | null;
}> {
  const isPg = isPostgresConnected();
  const fullData = await fetchFullDatabaseDataset();
  const snap = getLatestSafetySnapshot();

  const recordsCount = {
    users: fullData.users?.length || 0,
    userGroups: fullData.user_groups?.length || 0,
    accessPolicies: fullData.access_policies?.length || 0,
    auditEmailReports: fullData.audit_email_reports?.length || 0,
  };

  return {
    engine: isPg ? 'postgresql' : 'fallback_json',
    isPostgresReady: isPg,
    tablesCount: Object.keys(recordsCount).length,
    recordsCount,
    latestSnapshot: snap
      ? {
          id: snap.id,
          timestamp: snap.timestamp,
          reason: snap.reason,
          counts: snap.counts,
        }
      : null,
  };
}
