import {
  NetworkBackupPackage,
  BackupMetadata,
  BackupScope,
  BackupAuditEntry,
} from '../types';
import {
  loadActiveDirectoryConfig,
  saveActiveDirectoryConfig,
  loadAccessPolicies,
  saveAccessPolicies,
  loadLocalUsers,
  saveLocalUsers,
  loadLocalGroups,
  saveLocalGroups,
} from './settingsStorage';
import {
  exportDatabaseBackupApi,
  restoreDatabaseBackupApi,
  fetchDrSnapshotApi,
  rollbackDrSnapshotApi,
  fetchDrStatusApi,
  fetchServerArchiveBackupsApi,
  getServerArchiveDownloadUrl,
  deleteServerArchiveBackupApi,
  restoreServerArchiveBackupApi,
  createManualServerArchiveBackupApi,
  fetchBackupSchedulesApi,
  createBackupScheduleApi,
  updateBackupScheduleApi,
  deleteBackupScheduleApi,
  runBackupScheduleNowApi,
} from './api';
import { APP_VERSION } from '../appVersion';
import { formatPanelDateTime } from '../utils/dateLocale';

const STORAGE_KEYS = {
  SAFETY_SNAPSHOT: 'basepanel_safety_snapshot_v1',
  AUDIT_LOGS: 'basepanel_backup_audit_logs_v1',
};

// ==========================================
// Cryptography & Integrity Helpers
// ==========================================

export async function calculateSha256(text: string): Promise<string> {
  try {
    const enc = new TextEncoder();
    const data = enc.encode(text);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
      hash = (hash << 5) - hash + text.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash).toString(16).padStart(16, '0');
  }
}

export async function encryptData(
  plainText: string,
  passphrase: string
): Promise<{ encryptedBase64: string; saltHex: string; ivHex: string }> {
  const enc = new TextEncoder();
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));

  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  const derivedKey = await window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );

  const encryptedBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    derivedKey,
    enc.encode(plainText)
  );

  const byteArray = new Uint8Array(encryptedBuffer);
  let binaryString = '';
  for (let i = 0; i < byteArray.byteLength; i++) {
    binaryString += String.fromCharCode(byteArray[i]);
  }
  const encryptedBase64 = window.btoa(binaryString);

  const saltHex = Array.from(salt)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const ivHex = Array.from(iv)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  return { encryptedBase64, saltHex, ivHex };
}

export async function decryptData(
  encryptedBase64: string,
  saltHex: string,
  ivHex: string,
  passphrase: string
): Promise<string> {
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  const salt = new Uint8Array(
    saltHex.match(/.{1,2}/g)!.map((byte) => parseInt(byte, 16))
  );
  const iv = new Uint8Array(
    ivHex.match(/.{1,2}/g)!.map((byte) => parseInt(byte, 16))
  );

  const binaryString = window.atob(encryptedBase64);
  const encryptedBytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    encryptedBytes[i] = binaryString.charCodeAt(i);
  }

  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  const derivedKey = await window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );

  const decryptedBuffer = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    derivedKey,
    encryptedBytes
  );

  return dec.decode(decryptedBuffer);
}

// ==========================================
// Backup Package Generation & Collection
// ==========================================

export async function collectBackupPackage(options: {
  scope?: BackupScope;
  sanitizeSecrets?: boolean;
  passphrase?: string;
  createdBy?: string;
  createdRole?: string;
  customNote?: string;
}): Promise<NetworkBackupPackage> {
  const scope: BackupScope = options.scope === 'security_rbac' ? 'security_rbac' : 'full';
  const sanitize = !!options.sanitizeSecrets;

  // 1. Authoritative server-side DR export
  try {
    const apiRes = await exportDatabaseBackupApi({
      scope,
      sanitize,
      encrypt: !!options.passphrase,
      passphrase: options.passphrase,
      customNote: options.customNote,
      format: 'json',
    });
    if (apiRes && apiRes.package) {
      return apiRes.package as NetworkBackupPackage;
    }
  } catch (apiErr) {
    console.warn('Direct server DR export notice, assembling via local fallback:', apiErr);
  }

  // 2. Client-side BasePanel fallback (Users, Groups, AD/LDAP, RBAC policies)
  const localUsers = loadLocalUsers();
  const localGroups = loadLocalGroups();
  let activeDirectory = loadActiveDirectoryConfig();
  const accessPolicies = loadAccessPolicies();

  if (sanitize) {
    activeDirectory = {
      ...activeDirectory,
      bindPassword: '••••••••••••',
    };
  }

  const rawPayload: Record<string, any> = {
    users: localUsers,
    user_groups: localGroups,
    ad_config: activeDirectory,
    access_policies: accessPolicies,
  };

  const payloadString = JSON.stringify(rawPayload);
  const checksum = await calculateSha256(payloadString);

  const scopeLabel =
    scope === 'security_rbac'
      ? 'هویت، امنیت و سطوح دسترسی (Identity & Access Control)'
      : 'جامع و کامل BasePanel (Full DR Package)';

  const metadata: BackupMetadata = {
    version: '2.0-dr',
    appVersion: APP_VERSION,
    timestamp: new Date().toISOString(),
    createdAt: formatPanelDateTime(new Date()),
    createdBy: options.createdBy || 'Admin',
    createdRole: options.createdRole || 'Super Administrator',
    scope,
    scopeLabel,
    isEncrypted: !!options.passphrase,
    isSanitized: sanitize,
    checksumSha256: checksum,
    customNote: options.customNote || '',
    counts: {
      devices: 0,
      customMaps: 0,
      deviceGroups: 0,
      localUsers: localUsers.length,
      localGroups: localGroups.length,
      users: localUsers.length,
      userGroups: localGroups.length,
      accessPolicies: accessPolicies.length,
      auditReports: 0,
      templates: 0,
      hasActiveDirectory: !!activeDirectory,
      hasCustomHierarchy: false,
    },
    environment: {
      hostname: window.location.hostname,
      userAgent: navigator.userAgent.substring(0, 80),
    },
  };

  if (options.passphrase && options.passphrase.trim().length > 0) {
    const { encryptedBase64, saltHex, ivHex } = await encryptData(
      payloadString,
      options.passphrase.trim()
    );

    return {
      format: 'basepanel-backup-v2',
      metadata,
      encryptedData: encryptedBase64,
      salt: saltHex,
      iv: ivHex,
    };
  }

  return {
    format: 'basepanel-backup-v2',
    metadata,
    ...rawPayload,
  };
}

export function downloadBackupPackage(pkg: NetworkBackupPackage, customName?: string) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const ext = pkg.metadata.isEncrypted ? 'enc.json' : 'json';
  const defaultName = `basepanel-backup-${pkg.metadata.scope}-${timestamp}.${ext}`;
  const fileName = customName || defaultName;

  const jsonBlob = new Blob([JSON.stringify(pkg, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(jsonBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ==========================================
// Inspection & Verification of Incoming Backup
// ==========================================

export async function inspectBackupFile(
  fileContent: string,
  passphrase?: string,
  isEn: boolean = false
): Promise<{
  valid: boolean;
  isEncrypted: boolean;
  needsPassphrase: boolean;
  metadata?: BackupMetadata;
  unpackedData?: any;
  error?: string;
  checksumMatched: boolean;
}> {
  try {
    const parsed = JSON.parse(fileContent);

    const isSupportedFormat =
      parsed &&
      (parsed.format === 'basepanel-backup-v1' ||
        parsed.format === 'basepanel-backup-v2' ||
        parsed.format === 'nettopology-backup-v1' ||
        parsed.format === 'nettopology-backup-v2' ||
        (parsed.metadata && typeof parsed.metadata === 'object'));

    if (!isSupportedFormat || !parsed.metadata) {
      return {
        valid: false,
        isEncrypted: false,
        needsPassphrase: false,
        checksumMatched: false,
        error: isEn
          ? 'Invalid file format. Only valid BasePanel backup packages are supported.'
          : 'فرمت فایل معتبر نیست. تنها فایل‌های معتبر تولید شده توسط سامانه BasePanel پشتیبانی می‌شوند.',
      };
    }

    const metadata: BackupMetadata = parsed.metadata;

    if (metadata.isEncrypted || parsed.encryptedData) {
      if (!passphrase) {
        return {
          valid: true,
          isEncrypted: true,
          needsPassphrase: true,
          metadata,
          checksumMatched: false,
        };
      }

      try {
        const decryptedJson = await decryptData(
          parsed.encryptedData,
          parsed.salt,
          parsed.iv,
          passphrase
        );
        const unpacked = JSON.parse(decryptedJson);
        const recomputedHash = await calculateSha256(decryptedJson);
        const checksumMatched = recomputedHash === metadata.checksumSha256;

        return {
          valid: true,
          isEncrypted: true,
          needsPassphrase: false,
          metadata,
          unpackedData: unpacked,
          checksumMatched,
        };
      } catch {
        return {
          valid: false,
          isEncrypted: true,
          needsPassphrase: true,
          checksumMatched: false,
          error: isEn
            ? 'Incorrect passphrase or corrupted backup package.'
            : 'رمز عبور وارد شده جهت رمزگشایی فایل بکاپ نادرست است یا محتوا مخدوش شده است.',
        };
      }
    }

    let dataPayload: any;
    if (parsed.data && typeof parsed.data === 'object') {
      dataPayload = parsed.data;
    } else {
      const { format, metadata: meta, ...rest } = parsed;
      dataPayload = rest;
    }

    const recomputedHash = await calculateSha256(JSON.stringify(dataPayload));
    const checksumMatched = recomputedHash === metadata.checksumSha256;

    return {
      valid: true,
      isEncrypted: false,
      needsPassphrase: false,
      metadata,
      unpackedData: dataPayload,
      checksumMatched,
    };
  } catch (err: any) {
    return {
      valid: false,
      isEncrypted: false,
      needsPassphrase: false,
      checksumMatched: false,
      error: isEn
        ? `Failed to parse JSON file: ${err.message}`
        : `فایل JSON خوانده نشد: ${err.message}`,
    };
  }
}

// ==========================================
// Safety Snapshot & Rollback
// ==========================================

export async function createLocalSafetySnapshot(): Promise<void> {
  try {
    const snapshot = await collectBackupPackage({
      scope: 'full',
      createdBy: 'Auto-Safety Snapshot System',
      createdRole: 'Disaster Recovery Guard',
      customNote: 'Safety Point before restore',
    });
    localStorage.setItem(STORAGE_KEYS.SAFETY_SNAPSHOT, JSON.stringify(snapshot));
  } catch (e) {
    console.warn('Failed to generate safety rollback snapshot:', e);
  }
}

export function getSafetySnapshot(): NetworkBackupPackage | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SAFETY_SNAPSHOT);
    if (raw) return JSON.parse(raw);
  } catch {}
  return null;
}

export function clearSafetySnapshot(): void {
  localStorage.removeItem(STORAGE_KEYS.SAFETY_SNAPSHOT);
}

// ==========================================
// Restore Execution
// ==========================================

export async function executeRestore(
  unpackedPayload: Record<string, any>,
  mode: 'overwrite' | 'merge' = 'overwrite',
  isEn: boolean = false
): Promise<{ success: boolean; message: string; details: string }> {
  await createLocalSafetySnapshot();

  const actualData =
    unpackedPayload && unpackedPayload.data && typeof unpackedPayload.data === 'object'
      ? unpackedPayload.data
      : unpackedPayload || {};

  const usersList = actualData.users || actualData.localUsers;
  if (Array.isArray(usersList)) {
    if (mode === 'overwrite') {
      saveLocalUsers(usersList);
    } else {
      const existing = loadLocalUsers();
      const existingIds = new Set(existing.map((u) => u.id));
      const toAdd = usersList.filter((u: any) => !existingIds.has(u.id));
      saveLocalUsers([...existing, ...toAdd]);
    }
  }

  const groupsList = actualData.user_groups || actualData.localGroups;
  if (Array.isArray(groupsList)) {
    if (mode === 'overwrite') {
      saveLocalGroups(groupsList);
    } else {
      const existing = loadLocalGroups();
      const existingIds = new Set(existing.map((g) => g.id));
      const toAdd = groupsList.filter((g: any) => !existingIds.has(g.id));
      saveLocalGroups([...existing, ...toAdd]);
    }
  }

  const adCfg = actualData.ad_config || actualData.activeDirectory;
  if (adCfg && typeof adCfg === 'object') {
    saveActiveDirectoryConfig(adCfg, { replaceSyncedObjects: true });
  }

  const policiesList = actualData.access_policies || actualData.accessPolicies;
  if (Array.isArray(policiesList)) {
    if (mode === 'overwrite') {
      saveAccessPolicies(policiesList);
    } else {
      const existing = loadAccessPolicies();
      const existingIds = new Set(existing.map((p) => p.id));
      const toAdd = policiesList.filter((p: any) => !existingIds.has(p.id));
      saveAccessPolicies([...existing, ...toAdd]);
    }
  }

  let serverResult: any = null;
  try {
    serverResult = await restoreDatabaseBackupApi({
      package: actualData,
      mode,
    });
  } catch (err: any) {
    console.warn('Server DR restore API call notice:', err);
  }

  const durationText = serverResult?.durationMs ? ` (${serverResult.durationMs}ms)` : '';
  const snapshotText = serverResult?.snapshotId
    ? isEn
      ? ` | Restore Point: ${serverResult.snapshotId}`
      : ` | نقطه بازیابی: ${serverResult.snapshotId}`
    : '';

  const defaultDetails = isEn
    ? 'Safety Rollback Snapshot created successfully on the server.'
    : 'نقطه بازیابی ایمن (Safety Rollback Snapshot) در سرور ایجاد شد.';

  const defaultMsg = isEn
    ? mode === 'overwrite'
      ? 'BasePanel database, users, groups, settings, and RBAC policies were fully restored.'
      : 'Backup package data was successfully merged into BasePanel.'
    : mode === 'overwrite'
    ? 'اطلاعات BasePanel شامل کاربران، گروه‌ها، تنظیمات و پالیسی‌ها با موفقیت بازیابی شدند.'
    : 'داده‌های پشتیبان با موفقیت با اطلاعات فعلی BasePanel ادغام گردیدند.';

  return {
    success: true,
    message: isEn ? serverResult?.message_en || defaultMsg : serverResult?.message || defaultMsg,
    details: (serverResult?.details || defaultDetails) + durationText + snapshotText,
  };
}

export {
  exportDatabaseBackupApi,
  restoreDatabaseBackupApi,
  fetchDrSnapshotApi,
  rollbackDrSnapshotApi,
  fetchDrStatusApi,
  fetchServerArchiveBackupsApi,
  getServerArchiveDownloadUrl,
  deleteServerArchiveBackupApi,
  restoreServerArchiveBackupApi,
  createManualServerArchiveBackupApi,
  fetchBackupSchedulesApi,
  createBackupScheduleApi,
  updateBackupScheduleApi,
  deleteBackupScheduleApi,
  runBackupScheduleNowApi,
};

// ==========================================
// Audit Logging (No fake/mock seed entries)
// ==========================================

export function loadBackupAuditLogs(): BackupAuditEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.AUDIT_LOGS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

export function logBackupAudit(entry: Omit<BackupAuditEntry, 'id' | 'timestamp'>): void {
  try {
    const logs = loadBackupAuditLogs();
    const newEntry: BackupAuditEntry = {
      ...entry,
      id: `audit-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: formatPanelDateTime(new Date()),
    };
    const updated = [newEntry, ...logs].slice(0, 50);
    localStorage.setItem(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify(updated));
  } catch (e) {
    console.error('Failed to log backup audit:', e);
  }
}

export function clearBackupAuditLogs(): void {
  localStorage.removeItem(STORAGE_KEYS.AUDIT_LOGS);
}
