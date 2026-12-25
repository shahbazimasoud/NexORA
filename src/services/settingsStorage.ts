import {
  ActiveDirectoryConfig,
  AccessPolicy,
  LocalUser,
  LocalGroup,
  PanelGeneralSettings
} from '../types';
import { hasVamPermission, hasAnyVamPermission } from '../utils/vamPermissions';
import { hasIncPermission, hasAnyIncPermission } from '../utils/incPermissions';
import { hasPrkPermission, hasAnyPrkPermission } from '../utils/prkPermissions';
import { hasMovPermission, hasAnyMovPermission } from '../utils/movPermissions';
import { hasPatPermission, hasAnyPatPermission } from '../utils/patPermissions';
import { hasKeyPermission, hasAnyKeyPermission } from '../utils/keyPermissions';
import { hasEmgPermission, hasAnyEmgPermission } from '../utils/emgPermissions';
import { hasSccPermission, hasAnySccPermission } from '../utils/sccPermissions';
import { hasWfPermission, hasAnyWfPermission } from '../utils/wfPermissions';

export const STORAGE_KEYS = {
  AD_CONFIG: 'nettopology_ad_config_v1',
  ACCESS_POLICIES: 'nettopology_access_policies_v1',
  ACTIVE_SIMULATED_ROLE: 'nettopology_simulated_role_v1',
  LOCAL_USERS: 'nettopology_local_users_v1',
  LOCAL_GROUPS: 'nettopology_local_groups_v1',
  GENERAL_SETTINGS: 'nettopology_general_settings_v1',
  LOGIN_VISUAL_MODE: 'nettopology_login_visual_mode_v1',
  LOGIN_ANIMATION_TYPE: 'nettopology_login_anim_type_v1',
  LOGIN_IMAGE_MODE: 'nettopology_login_image_mode_v1',
  LOGIN_SELECTED_IMAGE_ID: 'nettopology_login_selected_image_id_v1',
  LOGIN_ACTIVE_IMAGE_CACHE: 'nettopology_login_active_image_cache_v1',
};

// Initial Seed: Local Groups
export const DEFAULT_LOCAL_GROUPS: LocalGroup[] = [
  {
    id: 'group-admin',
    name: 'مدیران ارشد سیستم (Administrators)',
    description: 'دسترسی کامل به تنظیمات، کاربران، کنترل دسترسی (RBAC)، بکاپ و لاگ‌های ممیزی',
    color: 'indigo',
    memberUserIds: ['admin'],
    createdAt: '2026-03-01 08:00:00',
    updatedAt: '2026-03-09 12:00:00',
    isBuiltin: true,
  },
];

// Initial Seed: Local Users
export const DEFAULT_LOCAL_USERS: LocalUser[] = [
  {
    id: 'admin',
    username: 'admin',
    fullName: 'مدیر ارشد سیستم (System Administrator)',
    email: 'admin@basepanel.local',
    status: 'active',
    role: 'Super Administrator',
    groupIds: ['group-admin'],
    createdAt: '2026-01-01 00:00:00',
    lastLogin: '2026-09-09 17:15:00',
    isBuiltin: true,
  },
];

// Backward-compatibility export
export const LOCAL_USERS: LocalUser[] = DEFAULT_LOCAL_USERS;

// Clean Initial State: Active Directory Config & Synced Objects (Authoritative in PostgreSQL)
export const DEFAULT_AD_CONFIG: ActiveDirectoryConfig = {
  enabled: false,
  server: '',
  port: 389,
  useSsl: false,
  domain: '',
  baseDn: '',
  bindUser: '',
  bindPassword: '',
  userSearchBase: '',
  groupSearchBase: '',
  lastSyncStatus: 'idle',
  lastSyncMessage: '',
  lastSyncTime: null,
  syncedGroups: [],
  syncedUsers: [],
};

// Clean zero-out initial state: no pre-seeded RBAC policies
export const DEFAULT_ACCESS_POLICIES: AccessPolicy[] = [];

// ==========================================
// Persistence & Data Access Functions
// ==========================================

export function getAuthHeaders(): HeadersInit {
  const token =
    typeof window !== 'undefined'
      ? (sessionStorage.getItem('nettopology_auth_token_v1') || localStorage.getItem('nettopology_auth_token_v1'))
      : null;
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

let inMemoryUsers: LocalUser[] = [];

export function loadLocalUsers(): LocalUser[] {
  if (inMemoryUsers.length > 0) return inMemoryUsers;
  return DEFAULT_LOCAL_USERS;
}

export function saveLocalUsers(users: LocalUser[]): void {
  inMemoryUsers = users;
  fetch('/api/settings/users', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(users),
  }).catch(() => {});
}

export function updateInMemoryLocalUsers(users: LocalUser[]): void {
  inMemoryUsers = users;
}

export async function saveUserToDatabase(
  userPayload: Partial<LocalUser> & { password?: string }
): Promise<{ success: boolean; user?: LocalUser; error?: string }> {
  try {
    const res = await fetch('/api/settings/users', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(userPayload),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success && data.user) {
      const current = loadLocalUsers().slice();
      const idx = current.findIndex(
        (u) =>
          (data.user.id && u.id === data.user.id) ||
          u.username.toLowerCase() === data.user.username.toLowerCase()
      );
      if (idx >= 0) {
        current[idx] = { ...current[idx], ...data.user };
      } else {
        current.push(data.user);
      }
      inMemoryUsers = current;
      return { success: true, user: data.user };
    }
    return {
      success: false,
      error: data.message || data.error || 'Failed to save user in database',
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Connection error to backend database' };
  }
}

export async function deleteUserFromDatabase(
  userId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await fetch(`/api/settings/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success) {
      inMemoryUsers = loadLocalUsers().filter(
        (u) => u.id !== userId && u.username.toLowerCase() !== userId.toLowerCase()
      );
      return { success: true };
    }
    return {
      success: false,
      error: data.message || data.error || 'Failed to delete user',
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Connection error' };
  }
}

export async function syncLocalUsersFromDatabase(): Promise<LocalUser[]> {
  try {
    const res = await fetch('/api/settings/users', {
      headers: getAuthHeaders(),
    });
    if (res.ok) {
      const data = await res.json();
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.users)
        ? data.users
        : [];
      if (list.length > 0) {
        inMemoryUsers = list;
        return list;
      }
    }
  } catch (e) {
    // Offline or fallback
  }
  return loadLocalUsers();
}

let inMemoryGroups: LocalGroup[] = [];
let inMemoryGroupsLoaded = false;

export function loadLocalGroups(): LocalGroup[] {
  if (inMemoryGroupsLoaded || inMemoryGroups.length > 0) return inMemoryGroups;
  return DEFAULT_LOCAL_GROUPS;
}

export function saveLocalGroups(groups: LocalGroup[]): void {
  inMemoryGroups = groups;
  inMemoryGroupsLoaded = true;
  fetch('/api/settings/user-groups', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ groups }),
  }).catch(() => {});
}

export async function saveLocalGroupsToDatabase(
  groups: LocalGroup[]
): Promise<{ success: boolean; error?: string }> {
  try {
    inMemoryGroups = groups;
    inMemoryGroupsLoaded = true;
    const res = await fetch('/api/settings/user-groups', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ groups }),
    });
    if (res.ok) {
      return { success: true };
    }
    const data = await res.json().catch(() => ({}));
    return { success: false, error: data.error || 'Failed to persist groups in database' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Connection error to backend database' };
  }
}

export async function syncLocalGroupsFromDatabase(): Promise<LocalGroup[]> {
  try {
    const res = await fetch('/api/settings/user-groups', {
      headers: getAuthHeaders(),
    });
    if (res.ok) {
      const data = await res.json();
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.groups)
        ? data.groups
        : [];
      const normalized = list.map((g: any) => ({
        ...g,
        memberUserIds: Array.isArray(g.memberUserIds)
          ? g.memberUserIds
          : Array.isArray(g.member_user_ids)
          ? g.member_user_ids
          : [],
      }));
      inMemoryGroups = normalized;
      inMemoryGroupsLoaded = true;
      return normalized;
    }
  } catch (e) {
    // Offline or fallback
  }
  return loadLocalGroups();
}

let inMemoryAdConfig: ActiveDirectoryConfig | null = null;

export function loadActiveDirectoryConfig(): ActiveDirectoryConfig {
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(STORAGE_KEYS.AD_CONFIG);
    }
  } catch {}
  return inMemoryAdConfig || DEFAULT_AD_CONFIG;
}

export function updateInMemoryAdConfig(config: ActiveDirectoryConfig): void {
  inMemoryAdConfig = config;
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(STORAGE_KEYS.AD_CONFIG);
      window.dispatchEvent(new CustomEvent('nettopology_ad_config_changed', { detail: { config } }));
    }
  } catch {}
}

export function saveActiveDirectoryConfig(
  config: ActiveDirectoryConfig,
  options?: { skipBackendPost?: boolean; replaceSyncedObjects?: boolean }
): void {
  updateInMemoryAdConfig(config);
  if (options?.skipBackendPost) return;

  fetch('/api/settings/active-directory', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({
      config,
      replaceSyncedObjects: options?.replaceSyncedObjects === true,
    }),
  }).catch((e) => {
    console.error('Failed to persist AD config to PostgreSQL backend:', e);
  });
}

export async function syncActiveDirectoryConfigFromDatabase(): Promise<ActiveDirectoryConfig> {
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(STORAGE_KEYS.AD_CONFIG);
    }
  } catch {}

  try {
    const res = await fetch('/api/settings/active-directory', {
      headers: getAuthHeaders(),
      cache: 'no-store',
    });
    if (res.ok) {
      const data = await res.json();
      const cfg = data?.config;
      if (cfg && typeof cfg === 'object') {
        const users = Array.isArray(cfg.syncedUsers) ? cfg.syncedUsers : [];
        const groups = Array.isArray(cfg.syncedGroups) ? cfg.syncedGroups : [];
        const merged: ActiveDirectoryConfig = {
          ...DEFAULT_AD_CONFIG,
          ...cfg,
          syncedUsers: users,
          syncedGroups: groups,
        };
        inMemoryAdConfig = merged;
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('nettopology_ad_config_changed', { detail: { config: merged } }));
        }
        return merged;
      }
    }
  } catch (e) {
    console.warn('Could not sync Active Directory config from PostgreSQL:', e);
  }
  return loadActiveDirectoryConfig();
}

// ----------------------------------------------------------------------------
// General Panel Configuration Storage
// ----------------------------------------------------------------------------
export const DEFAULT_PANEL_GENERAL_SETTINGS: PanelGeneralSettings = {
  panelPort: 3000,
  panelTitle: 'BasePanel',
  panelSubtitle: 'Enterprise Control & Management Panel',
  logoType: 'default',
  logoPreset: 'network',
  logoCustomUrl: '',
  faviconType: 'default',
  faviconCustomUrl: '',
  faviconPreset: 'network',
  defaultTheme: 'obsidian',
  defaultLanguage: 'fa',
  defaultPlateFormat: 'iran',
  telemetryRefreshIntervalSec: 0,
  sessionInactivityTimeoutMin: 60,
  sessionTimeoutMode: 'idle',
  allowUserSessionTimeoutOverride: true,
  maxUserSessionTimeoutMin: 10080,
  defaultDeviceProtocol: 'ssh',
  systemDebugLogging: false,
  twoFactorEnabled: false,
  twoFactorRememberDeviceEnabled: true,
  allowedAuthMethods: 'both',
  loginVisualMode: 'animation',
  loginAnimationType: 'globe',
  loginImageMode: 'selected',
  loginSelectedImageId: '',
  loginUploadedImages: [],
  serverTimezone: 'Asia/Tehran',
  serverNtpServer: 'ir.pool.ntp.org',
  serverNtpEnabled: true,
  timeFormat: '24h',
  updatedAt: '2026-10-06 00:00:00',
  updatedBy: 'admin',
};

let inMemoryGeneralSettings: PanelGeneralSettings | null = null;

// Synchronously cache high-priority login visual keys to avoid any flicker/flashing on refresh
function persistLoginVisualQuickCache(settings: Partial<PanelGeneralSettings>): void {
  if (typeof window === 'undefined') return;
  try {
    if (settings.loginVisualMode) {
      localStorage.setItem(STORAGE_KEYS.LOGIN_VISUAL_MODE, settings.loginVisualMode);
    }
    if (settings.loginAnimationType) {
      localStorage.setItem(STORAGE_KEYS.LOGIN_ANIMATION_TYPE, settings.loginAnimationType);
    }
    if (settings.loginImageMode) {
      localStorage.setItem(STORAGE_KEYS.LOGIN_IMAGE_MODE, settings.loginImageMode);
    }
    if (settings.loginSelectedImageId !== undefined) {
      localStorage.setItem(STORAGE_KEYS.LOGIN_SELECTED_IMAGE_ID, settings.loginSelectedImageId);
    }
    // Cache the active showcase image so it can be rendered instantly from cache on mount
    if (settings.loginVisualMode === 'image' && Array.isArray(settings.loginUploadedImages) && settings.loginUploadedImages.length > 0) {
      const validImages = settings.loginUploadedImages.filter((i) => i && i.dataUrl);
      if (validImages.length > 0) {
        let activeImg = validImages[0];
        if (settings.loginSelectedImageId) {
          const matched = validImages.find((i) => i.id === settings.loginSelectedImageId);
          if (matched) activeImg = matched;
        }
        // Save to dedicated key if within reasonable single-image quota limit
        if (activeImg && activeImg.dataUrl && activeImg.dataUrl.length < 2500000) {
          localStorage.setItem(STORAGE_KEYS.LOGIN_ACTIVE_IMAGE_CACHE, JSON.stringify(activeImg));
        }
      }
    }
  } catch (e) {
    // Ignore non-fatal storage errors
  }
}

// Save general settings to localStorage safely without failing if base64 images exceed browser storage quota
function saveGeneralSettingsToLocalStorageSafely(settings: PanelGeneralSettings): void {
  if (typeof window === 'undefined') return;
  persistLoginVisualQuickCache(settings);
  try {
    localStorage.setItem(STORAGE_KEYS.GENERAL_SETTINGS, JSON.stringify(settings));
  } catch (quotaErr) {
    // If browser localStorage quota (5MB) is exceeded by multiple uploaded images,
    // preserve all settings, themes, and image metadata with stripped dataUrl so settings are never lost
    try {
      const pruned: PanelGeneralSettings = {
        ...settings,
        loginUploadedImages: (settings.loginUploadedImages || []).map((img) => ({
          ...img,
          dataUrl: '', // strip bulky base64 dataUrl so general settings never exceed localStorage quota
        })),
      };
      localStorage.setItem(STORAGE_KEYS.GENERAL_SETTINGS, JSON.stringify(pruned));
    } catch (e) {
      console.warn('LocalStorage fallback save warning:', e);
    }
  }
}

export function loadGeneralSettings(): PanelGeneralSettings {
  let settings: PanelGeneralSettings = DEFAULT_PANEL_GENERAL_SETTINGS;
  if (inMemoryGeneralSettings) {
    settings = {
      ...DEFAULT_PANEL_GENERAL_SETTINGS,
      ...inMemoryGeneralSettings,
    };
  } else {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.GENERAL_SETTINGS);
      if (raw) {
        const parsed = JSON.parse(raw);
        settings = {
          ...DEFAULT_PANEL_GENERAL_SETTINGS,
          ...parsed,
        };
      }
    } catch (err) {
      console.error('Error loading general settings from localStorage', err);
    }
  }

  // Prevent legacy unconfigured defaults (5s, 10s) from automatically polling GET /api/devices in the background
  if (settings.telemetryRefreshIntervalSec === 10 || settings.telemetryRefreshIntervalSec === 5) {
    settings.telemetryRefreshIntervalSec = 0;
  }
  if (settings.sessionInactivityTimeoutMin === null || settings.sessionInactivityTimeoutMin === undefined || !Number.isFinite(Number(settings.sessionInactivityTimeoutMin))) {
    settings.sessionInactivityTimeoutMin = 60;
  }
  if (settings.maxUserSessionTimeoutMin === null || settings.maxUserSessionTimeoutMin === undefined || !Number.isFinite(Number(settings.maxUserSessionTimeoutMin))) {
    settings.maxUserSessionTimeoutMin = 10080;
  }
  if (settings.sessionTimeoutMode !== 'fixed' && settings.sessionTimeoutMode !== 'idle') {
    settings.sessionTimeoutMode = 'idle';
  }
  if (typeof settings.allowUserSessionTimeoutOverride !== 'boolean') {
    settings.allowUserSessionTimeoutOverride = true;
  }

  // Synchronously overlay persistent dedicated login visual keys so frame 0 has exact user choice
  if (typeof window !== 'undefined') {
    try {
      const quickVisualMode = localStorage.getItem(STORAGE_KEYS.LOGIN_VISUAL_MODE) as 'animation' | 'image' | null;
      const quickAnimType = localStorage.getItem(STORAGE_KEYS.LOGIN_ANIMATION_TYPE) as 'globe' | 'milky_way' | 'matrix' | null;
      const quickImgMode = localStorage.getItem(STORAGE_KEYS.LOGIN_IMAGE_MODE) as 'selected' | 'random' | null;
      const quickSelectedId = localStorage.getItem(STORAGE_KEYS.LOGIN_SELECTED_IMAGE_ID);

      if (quickVisualMode) {
        settings.loginVisualMode = quickVisualMode;
      }
      if (quickAnimType) {
        settings.loginAnimationType = quickAnimType;
      }
      if (quickImgMode) {
        settings.loginImageMode = quickImgMode;
      }
      if (quickSelectedId !== null && quickSelectedId !== undefined) {
        settings.loginSelectedImageId = quickSelectedId;
      }

      // If in image mode and images array is empty or lacks dataUrl, hydrate from cached active image
      if (settings.loginVisualMode === 'image') {
        const hasValidImg = Array.isArray(settings.loginUploadedImages) && settings.loginUploadedImages.some((i) => i && i.dataUrl);
        if (!hasValidImg) {
          const cachedActiveRaw = localStorage.getItem(STORAGE_KEYS.LOGIN_ACTIVE_IMAGE_CACHE);
          if (cachedActiveRaw) {
            try {
              const cachedActive = JSON.parse(cachedActiveRaw);
              if (cachedActive && cachedActive.dataUrl) {
                settings.loginUploadedImages = [cachedActive];
              }
            } catch (e) {}
          }
        }
      }
    } catch (e) {}
  }

  return settings;
}

export async function saveGeneralSettings(settings: Partial<PanelGeneralSettings>): Promise<PanelGeneralSettings> {
  const current = loadGeneralSettings();
  const merged: PanelGeneralSettings = {
    ...current,
    ...settings,
    updatedAt: new Date().toISOString(),
  };

  // Immediate synchronous optimistic update to eliminate any race condition on page refresh or navigation
  inMemoryGeneralSettings = merged;
  saveGeneralSettingsToLocalStorageSafely(merged);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('nettopology_general_settings_changed', { detail: { settings: merged } })
    );
  }

  let finalSettings = merged;

  try {
    const res = await fetch('/api/settings/general', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders(),
      },
      body: JSON.stringify({ settings: merged }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.settings) {
        finalSettings = data.settings;
        inMemoryGeneralSettings = finalSettings;
        saveGeneralSettingsToLocalStorageSafely(finalSettings);
      }
    }
  } catch (err) {
    console.warn('Network sync warning for general settings:', err);
  }

  return finalSettings;
}

export function areSettingsEqual(a: PanelGeneralSettings | null | undefined, b: PanelGeneralSettings | null | undefined): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return (
    a.defaultTheme === b.defaultTheme &&
    a.defaultLanguage === b.defaultLanguage &&
    (a.defaultPlateFormat || 'iran') === (b.defaultPlateFormat || 'iran') &&
    a.panelTitle === b.panelTitle &&
    a.panelSubtitle === b.panelSubtitle &&
    a.faviconType === b.faviconType &&
    a.faviconCustomUrl === b.faviconCustomUrl &&
    a.faviconPreset === b.faviconPreset &&
    a.loginVisualMode === b.loginVisualMode &&
    a.loginAnimationType === b.loginAnimationType &&
    a.loginImageMode === b.loginImageMode &&
    a.loginSelectedImageId === b.loginSelectedImageId &&
    a.allowedAuthMethods === b.allowedAuthMethods &&
    a.sessionInactivityTimeoutMin === b.sessionInactivityTimeoutMin &&
    a.sessionTimeoutMode === b.sessionTimeoutMode &&
    a.allowUserSessionTimeoutOverride === b.allowUserSessionTimeoutOverride &&
    a.maxUserSessionTimeoutMin === b.maxUserSessionTimeoutMin &&
    a.telemetryRefreshIntervalSec === b.telemetryRefreshIntervalSec
  );
}

let inFlightSyncPromise: Promise<PanelGeneralSettings> | null = null;
let lastSyncTimestamp = 0;

export async function syncGeneralSettingsFromDatabase(): Promise<PanelGeneralSettings> {
  const previousSettings = inMemoryGeneralSettings || loadGeneralSettings();

  // If a sync request is already in-flight, return the existing promise to eliminate parallel duplicate calls
  if (inFlightSyncPromise) {
    return inFlightSyncPromise;
  }

  // Throttle rapid calls within 10 seconds to prevent unnecessary network chatter
  const now = Date.now();
  if (now - lastSyncTimestamp < 10000 && inMemoryGeneralSettings) {
    return inMemoryGeneralSettings;
  }

  // If index.html already started fetching initial settings, reuse the promise to eliminate latency
  if (typeof window !== 'undefined' && (window as any).__INITIAL_SETTINGS_PROMISE__) {
    try {
      const earlySettings = await (window as any).__INITIAL_SETTINGS_PROMISE__;
      (window as any).__INITIAL_SETTINGS_PROMISE__ = null;
      if (earlySettings) {
        lastSyncTimestamp = Date.now();
        const isChanged = !areSettingsEqual(previousSettings, earlySettings);
        inMemoryGeneralSettings = earlySettings;
        saveGeneralSettingsToLocalStorageSafely(earlySettings);
        if (isChanged && typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('nettopology_general_settings_changed', { detail: { settings: earlySettings } })
          );
        }
        return earlySettings;
      }
    } catch {}
  }

  inFlightSyncPromise = (async () => {
    try {
      const headers = new Headers(getAuthHeaders());
      if (previousSettings?.updatedAt) {
        headers.set('If-None-Match', `"${previousSettings.updatedAt}"`);
      }

      const res = await fetch('/api/settings/general', { headers });

      lastSyncTimestamp = Date.now();

      // If server returned 304 Not Modified, cached settings are still 100% current
      if (res.status === 304) {
        return previousSettings;
      }

      if (res.ok) {
        const data = await res.json();
        if (data?.settings) {
          const isChanged = !areSettingsEqual(previousSettings, data.settings);
          inMemoryGeneralSettings = data.settings;
          saveGeneralSettingsToLocalStorageSafely(data.settings);
          if (isChanged && typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('nettopology_general_settings_changed', { detail: { settings: data.settings } })
            );
          }
          return data.settings;
        }
      }
    } catch (err) {
      console.warn('Failed to fetch general settings from database, using cached:', err);
    } finally {
      inFlightSyncPromise = null;
    }
    return inMemoryGeneralSettings || loadGeneralSettings();
  })();

  return inFlightSyncPromise;
}

let inMemoryPolicies: AccessPolicy[] = [];
let inMemoryPoliciesLoaded = false;

export function loadAccessPolicies(): AccessPolicy[] {
  if (inMemoryPoliciesLoaded || inMemoryPolicies.length > 0) return inMemoryPolicies;
  return DEFAULT_ACCESS_POLICIES;
}

export function saveAccessPolicies(policies: AccessPolicy[]): void {
  inMemoryPolicies = policies;
  inMemoryPoliciesLoaded = true;
  localStorage.removeItem(STORAGE_KEYS.ACCESS_POLICIES);
  fetch('/api/access-policies', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ policies }),
  }).catch(() => {});

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('nettopology_access_policies_changed', { detail: { policies } }));
  }
}

export async function saveAccessPoliciesToDatabase(
  policies: AccessPolicy[]
): Promise<{ success: boolean; error?: string; message?: string }> {
  try {
    const res = await fetch('/api/access-policies', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ policies }),
    });
    if (res.ok) {
      inMemoryPolicies = policies;
      inMemoryPoliciesLoaded = true;
      localStorage.removeItem(STORAGE_KEYS.ACCESS_POLICIES);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('nettopology_access_policies_changed', { detail: { policies } }));
      }
      return { success: true };
    }
    const data = await res.json().catch(() => ({}));
    return {
      success: false,
      error: data.error || 'Failed to save access policies in database',
      message: data.message || data.error || 'Failed to save access policies in database',
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Connection error to backend database',
      message: err?.message || 'Connection error to backend database',
    };
  }
}

export async function syncAccessPoliciesFromDatabase(): Promise<AccessPolicy[]> {
  try {
    const res = await fetch('/api/access-policies', {
      headers: getAuthHeaders(),
      cache: 'no-store',
    });
    if (res.ok) {
      const data = await res.json();
      const list = Array.isArray(data?.policies)
        ? data.policies
        : Array.isArray(data)
        ? data
        : [];
      inMemoryPolicies = list;
      inMemoryPoliciesLoaded = true;
      localStorage.removeItem(STORAGE_KEYS.ACCESS_POLICIES);
      return list;
    }
  } catch (e) {
    // Offline or fallback
  }
  return loadAccessPolicies();
}

export function getEffectiveUserPolicy(
  user: { id?: string; username?: string; role?: string; userType?: string; groupIds?: string[] } | null,
  policies: AccessPolicy[] = loadAccessPolicies(),
  localGroups: LocalGroup[] = loadLocalGroups(),
  simulatedRoleId?: string
): AccessPolicy {
  if (simulatedRoleId && simulatedRoleId !== 'none' && simulatedRoleId !== 'actual-user') {
    const simPolicy = policies.find((p) => p.id === simulatedRoleId);
    if (simPolicy) return simPolicy;
  }

  if (!user) {
    return {
      id: 'policy-guest',
      name: 'Guest / Unauthenticated',
      description: 'Default guest permissions',
      priority: 0,
      subjectType: 'local_user',
      subjectId: 'guest',
      subjectName: 'Guest',
      targetScope: 'all',
      targetGroupIds: [],
      targetDeviceIds: [],
      canViewLogs: false,
      canViewSettings: false,
      canCheckUpdate: false,
      canPerformUpdate: false,
      canExportBackup: false,
      canImportBackup: false,
      canSendCommunications: false,
      canSendAnnouncements: false,
      canApproveActions: false,
      approvalWorkflowStages: [],
    };
  }

  const cleanUsername = (user.username || '').trim().toLowerCase();
  const userId = (user.id || '').trim();
  const roleLower = (user.role || '').toLowerCase();
  const isSuperAdmin =
    cleanUsername === 'admin' ||
    roleLower.includes('super admin') ||
    roleLower.includes('administrator');

  const matchingPolicies: AccessPolicy[] = [];

  for (const p of policies) {
    const policySubjectIds = [p.subjectId, ...(Array.isArray(p.subjectIds) ? p.subjectIds : [])]
      .filter((s) => s && typeof s === 'string' && s.trim() !== '');

    if (p.subjectType === 'local_user' || p.subjectType === 'ad_user') {
      const isDirectMatch = policySubjectIds.some((sId) => {
        const sSub = sId.toLowerCase();
        return sId === userId || sSub === cleanUsername;
      });
      if (isDirectMatch) {
        matchingPolicies.push(p);
        continue;
      }
    }

    if (p.subjectType === 'local_group' || p.subjectType === 'ad_group') {
      const userGroupIds = new Set(user.groupIds || []);
      const hasGroup = policySubjectIds.some((sId) => userGroupIds.has(sId));
      if (hasGroup) {
        matchingPolicies.push(p);
        continue;
      }

      const matchingGroups = localGroups.filter((g) => policySubjectIds.includes(g.id));
      let isMember = false;
      for (const mg of matchingGroups) {
        const members = (mg.memberUserIds || []).map((m) => m.toLowerCase());
        if (members.includes(userId.toLowerCase()) || members.includes(cleanUsername)) {
          isMember = true;
          break;
        }
      }
      if (isMember) {
        matchingPolicies.push(p);
        continue;
      }
    }
  }

  if (matchingPolicies.length > 0) {
    matchingPolicies.sort((a, b) => (b.priority || 0) - (a.priority || 0));
    return matchingPolicies[0];
  }

  if (isSuperAdmin) {
    return (
      policies.find((p) => p.id === 'policy-super-admin') || {
        id: 'policy-super-admin',
        name: 'Super Administrator',
        description: 'Full unconstrained BasePanel access',
        priority: 100,
        subjectType: 'local_user',
        subjectId: 'admin',
        subjectName: 'Super Admin',
        targetScope: 'all',
        targetGroupIds: [],
        targetDeviceIds: [],
        canViewLogs: true,
        canViewSettings: true,
        canCheckUpdate: true,
        canPerformUpdate: true,
        canExportBackup: true,
        canImportBackup: true,
        canSendCommunications: true,
        canSendAnnouncements: true,
        canApproveActions: true,
        approvalWorkflowStages: [],
      }
    );
  }

  return {
    id: 'policy-default-restricted',
    name: 'Restricted User',
    description: 'Default safe BasePanel access',
    priority: 1,
    subjectType: 'local_user',
    subjectId: userId,
    subjectName: user.username || 'User',
    targetScope: 'all',
    targetGroupIds: [],
    targetDeviceIds: [],
    canViewLogs: false,
    canViewSettings: false,
    canCheckUpdate: false,
    canPerformUpdate: false,
    canExportBackup: false,
    canImportBackup: false,
    canSendCommunications: true,
    canSendAnnouncements: false,
    canApproveActions: false,
    approvalWorkflowStages: [],
  };
}

export function isTabAllowed(tabId: string, policy?: AccessPolicy | any | null, user?: any): boolean {
  if (!policy && !user) {
    if (tabId.startsWith('settings') || tabId === 'system' || tabId === 'general-settings') return false;
    return true;
  }

  const isSuperAdmin =
    policy?.id === 'policy-super-admin' ||
    (user && (
      (user.username || '').toLowerCase() === 'admin' ||
      (user.role || '').toLowerCase().includes('super admin') ||
      (user.role || '').toLowerCase().includes('administrator')
    ));

  if (isSuperAdmin) return true;

  switch (tabId) {
    case 'logs':
      return Boolean(policy?.canViewLogs);
    case 'communications':
      return policy?.canViewCommunications !== undefined ? Boolean(policy.canViewCommunications) : true;
    case 'profile-security':
      return true;
    case 'vam-dashboard':
      return hasAnyVamPermission(policy, user);
    case 'vam-visitors':
      return hasVamPermission('visitor.view', policy, user);
    case 'vam-requests':
      return hasVamPermission('visit_request.view', policy, user);
    case 'vam-today':
    case 'vam-calendar':
      return hasVamPermission('visit_request.view', policy, user) || hasVamPermission('visit_entry.register', policy, user);
    case 'vam-inside':
      return hasVamPermission('visit_presence.view', policy, user);
    case 'vam-history':
      return hasVamPermission('visit_history.view', policy, user);
    case 'vam-restrictions':
    case 'vam-restriction-history':
      return hasVamPermission('access_restriction.view', policy, user);
    case 'vam-vehicles':
      return hasVamPermission('visitor_vehicle.view', policy, user);
    case 'vam-vehicle-history':
      return hasVamPermission('visitor_vehicle.history.view', policy, user);
    case 'inc-dashboard':
      return hasAnyIncPermission(policy, user);
    case 'inc-all':
    case 'inc-mine':
    case 'inc-open':
    case 'inc-review':
    case 'inc-closed':
    case 'inc-detail':
    case 'inc-reports':
      return hasIncPermission('incident.view', policy, user);
    case 'inc-investigations':
      return hasIncPermission('incident.investigation.view', policy, user);
    case 'inc-actions':
      return hasIncPermission('incident.action.view', policy, user);
    case 'inc-logbook-daily':
    case 'inc-logbook-all':
      return hasIncPermission('logbook.view', policy, user) || hasIncPermission('shift_handover.view', policy, user);
    case 'prk-dashboard':
      return hasAnyPrkPermission(policy, user);
    case 'prk-areas':
      return hasPrkPermission('parking.area.view', policy, user) || hasPrkPermission('parking.space.view', policy, user);
    case 'prk-permissions':
      return hasPrkPermission('parking.permission.view', policy, user);
    case 'prk-assignments':
      return hasPrkPermission('parking.assignment.manage', policy, user) || hasPrkPermission('parking.space.view', policy, user);
    case 'prk-operations':
      return (
        hasPrkPermission('parking.reservation.view', policy, user) ||
        hasPrkPermission('parking.entry.register', policy, user) ||
        hasPrkPermission('parking.exit.register', policy, user) ||
        hasPrkPermission('parking.occupancy.manage', policy, user)
      );
    case 'prk-violations':
      return hasPrkPermission('parking.violation.view', policy, user);
    case 'prk-reports':
      return hasPrkPermission('parking.report.view', policy, user);
    case 'mov-dashboard':
      return hasAnyMovPermission(policy, user);
    case 'mov-requests':
    case 'mov-external':
    case 'mov-detail':
      return hasMovPermission('movement.request.view', policy, user);
    case 'mov-operations':
      return (
        hasMovPermission('movement.dispatch.authorize', policy, user) ||
        hasMovPermission('movement.dispatch.confirm', policy, user) ||
        hasMovPermission('movement.arrival.confirm', policy, user) ||
        hasMovPermission('movement.receipt.confirm', policy, user) ||
        hasMovPermission('movement.custody.transfer', policy, user)
      );
    case 'mov-returns':
      return hasMovPermission('movement.return.confirm', policy, user) || hasMovPermission('movement.request.view', policy, user);
    case 'mov-discrepancies':
      return hasMovPermission('movement.discrepancy.create', policy, user) || hasMovPermission('movement.discrepancy.manage', policy, user) || hasMovPermission('movement.request.view', policy, user);
    case 'mov-reports':
      return hasMovPermission('movement.report.view', policy, user);
    case 'pat-dashboard':
      return hasAnyPatPermission(policy, user);
    case 'pat-config':
      return (
        hasPatPermission('patrol.route.view', policy, user) ||
        hasPatPermission('patrol.checkpoint.view', policy, user) ||
        hasPatPermission('patrol.route.manage', policy, user)
      );
    case 'pat-planning':
      return hasPatPermission('patrol.schedule.view', policy, user) || hasPatPermission('patrol.schedule.create', policy, user);
    case 'pat-operations':
      return hasPatPermission('patrol.execute', policy, user) || hasPatPermission('patrol.history.view', policy, user);
    case 'pat-observations':
      return hasPatPermission('patrol.observation.create', policy, user) || hasPatPermission('patrol.history.view', policy, user);
    case 'pat-reports':
      return hasPatPermission('patrol.report.view', policy, user);
    case 'key-dashboard':
      return hasAnyKeyPermission(policy, user);
    case 'key-registry':
      return hasKeyPermission('key.view', policy, user);
    case 'key-operations':
      return (
        hasKeyPermission('key.checkout', policy, user) ||
        hasKeyPermission('key.return', policy, user) ||
        hasKeyPermission('key.request', policy, user) ||
        hasKeyPermission('key.overdue.view', policy, user) ||
        hasKeyPermission('key.view', policy, user)
      );
    case 'key-incidents':
      return hasKeyPermission('key.incident.create', policy, user) || hasKeyPermission('key.view', policy, user);
    case 'key-reports':
      return hasKeyPermission('key.report.view', policy, user);
    case 'emg-dashboard':
      return hasAnyEmgPermission(policy, user);
    case 'emg-plans':
      return (
        hasEmgPermission('emergency.view', policy, user) ||
        hasEmgPermission('emergency.manage_plans', policy, user) ||
        hasEmgPermission('emergency.manage_scenarios', policy, user) ||
        hasEmgPermission('emergency.manage_assembly_points', policy, user)
      );
    case 'emg-teams':
      return hasEmgPermission('emergency.view', policy, user) || hasEmgPermission('emergency.manage_response_teams', policy, user);
    case 'emg-live':
      return (
        hasEmgPermission('emergency.view', policy, user) ||
        hasEmgPermission('emergency.report', policy, user) ||
        hasEmgPermission('emergency.declare', policy, user) ||
        hasEmgPermission('emergency.manage_active_events', policy, user)
      );
    case 'emg-accountability':
      return (
        hasEmgPermission('emergency.view', policy, user) ||
        hasEmgPermission('emergency.manage_evacuation', policy, user) ||
        hasEmgPermission('emergency.manage_accountability', policy, user) ||
        hasEmgPermission('emergency.send_alerts', policy, user)
      );
    case 'emg-drills':
      return hasEmgPermission('emergency.view', policy, user) || hasEmgPermission('emergency.manage_drills', policy, user);
    case 'emg-reviews':
      return (
        hasEmgPermission('emergency.view', policy, user) ||
        hasEmgPermission('emergency.review_events', policy, user) ||
        hasEmgPermission('emergency.manage_corrective_actions', policy, user) ||
        hasEmgPermission('emergency.view_reports', policy, user)
      );
    case 'scc-dashboard':
    case 'scc-buildings':
    case 'scc-timeline':
    case 'scc-operations':
      return hasAnySccPermission(policy, user);
    case 'scc-alerts':
    case 'scc-alerts-critical':
    case 'scc-alerts-mine':
      return (
        hasSccPermission('command_center.view', policy, user) ||
        hasSccPermission('command_center.manage_alerts', policy, user) ||
        hasSccPermission('command_center.assign_alerts', policy, user) ||
        hasSccPermission('command_center.escalate_alerts', policy, user)
      );
    case 'scc-risk':
    case 'scc-patterns':
    case 'scc-risk-history':
      return hasSccPermission('command_center.view_risk_analysis', policy, user);
    case 'scc-ai-ask':
      return hasSccPermission('command_center.use_ai_assistant', policy, user);
    case 'scc-ai-reports':
    case 'scc-ai-recommendations':
      return (
        hasSccPermission('command_center.generate_ai_reports', policy, user) ||
        hasSccPermission('command_center.use_ai_assistant', policy, user)
      );
    case 'scc-analytics':
    case 'scc-performance':
    case 'scc-building-reports':
      return hasSccPermission('command_center.view_analytics', policy, user);
    // Phase 1 Foundational Extension: My Work & Workflow/Approval Governance
    case 'wf-inbox':
    case 'wf-pending':
    case 'wf-tasks':
    case 'wf-submitted':
    case 'wf-completed':
    case 'wf-watching':
      return hasWfPermission('wf.inbox.view', policy, user) || hasAnyWfPermission(policy, user);
    case 'wf-matrix':
      return (
        hasWfPermission('wf.matrix.view', policy, user) ||
        hasWfPermission('wf.matrix.manage', policy, user) ||
        hasWfPermission('wf.org.manage', policy, user) ||
        hasWfPermission('wf.ad_mapping.manage', policy, user)
      );
    case 'wf-templates':
      return (
        hasWfPermission('wf.template.view', policy, user) ||
        hasWfPermission('wf.template.manage', policy, user) ||
        hasWfPermission('wf.sla.manage', policy, user)
      );
    case 'wf-delegations':
      return (
        hasWfPermission('wf.delegation.manage_own', policy, user) ||
        hasWfPermission('wf.delegation.manage_all', policy, user) ||
        hasWfPermission('wf.request.approve', policy, user) ||
        Boolean(policy?.wfApprovalScope?.canApprove)
      );
    case 'settings':
    case 'general-settings':
    case 'settings-services':
    case 'settings-ldap':
    case 'settings-update':
    case 'settings-groups':
    case 'settings-users':
    case 'settings-ad':
    case 'settings-rbac':
    case 'settings-backup':
    case 'settings-log-retention':
    case 'settings-email':
    case 'settings-alerts':
    case 'settings-locations':
      return false;
    default:
      return false;
  }
}

let inMemorySimulatedRoleId: string = 'actual-user';

export function loadSimulatedRoleId(): string {
  return inMemorySimulatedRoleId;
}

export function saveSimulatedRoleId(policyId: string): void {
  inMemorySimulatedRoleId = policyId;
  localStorage.removeItem(STORAGE_KEYS.ACTIVE_SIMULATED_ROLE);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('nettopology_simulated_role_changed', { detail: { policyId } }));
  }
}

