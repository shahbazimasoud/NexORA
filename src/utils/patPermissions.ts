import { PatPermissionKey } from '../types/patrol';
import { AccessPolicy } from '../types';
import { isSuperAdminUser } from './vamPermissions';

export interface PatPermissionDescriptor {
  key: PatPermissionKey;
  group: 'dashboard' | 'config' | 'planning' | 'operations' | 'report';
  labelEn: string;
  labelFa: string;
  sensitive?: boolean;
}

export const PAT_PERMISSIONS_CATALOG: PatPermissionDescriptor[] = [
  { key: 'patrol.dashboard.view', group: 'dashboard', labelEn: 'View Patrol Dashboard', labelFa: 'مشاهده داشبورد گشت' },
  { key: 'patrol.route.view', group: 'config', labelEn: 'View Patrol Routes', labelFa: 'مشاهده مسیرهای گشت' },
  { key: 'patrol.route.manage', group: 'config', labelEn: 'Manage Patrol Routes & Templates', labelFa: 'مدیریت مسیرها و الگوها', sensitive: true },
  { key: 'patrol.checkpoint.view', group: 'config', labelEn: 'View Checkpoints', labelFa: 'مشاهده نقاط کنترل' },
  { key: 'patrol.checkpoint.manage', group: 'config', labelEn: 'Manage Checkpoints & QR Tokens', labelFa: 'مدیریت نقاط کنترل و QR', sensitive: true },
  { key: 'patrol.schedule.view', group: 'planning', labelEn: 'View Patrol Schedules', labelFa: 'مشاهده زمان‌بندی گشت‌ها' },
  { key: 'patrol.schedule.create', group: 'planning', labelEn: 'Create Patrol Schedule', labelFa: 'ایجاد زمان‌بندی گشت' },
  { key: 'patrol.schedule.manage', group: 'planning', labelEn: 'Manage Schedules & Tolerance Rules', labelFa: 'مدیریت زمان‌بندی و آستانه‌ها', sensitive: true },
  { key: 'patrol.assignment.create', group: 'planning', labelEn: 'Assign Patrols', labelFa: 'تخصیص گشت به نگهبان' },
  { key: 'patrol.assignment.manage', group: 'planning', labelEn: 'Reassign/Cancel Assignments', labelFa: 'تغییر یا لغو تخصیص گشت', sensitive: true },
  { key: 'patrol.execute', group: 'operations', labelEn: 'Start & Execute Assigned Patrols', labelFa: 'شروع و اجرای گشت' },
  { key: 'patrol.checkpoint.verify', group: 'operations', labelEn: 'Verify Checkpoints (QR/GPS/Manual)', labelFa: 'ثبت و تایید نقطه کنترل' },
  { key: 'patrol.observation.create', group: 'operations', labelEn: 'Record Patrol Observations / Convert Incident', labelFa: 'ثبت مشاهدات و تبدیل به حادثه' },
  { key: 'patrol.history.view', group: 'operations', labelEn: 'View Patrol History & Missed Patrols', labelFa: 'مشاهده سوابق و گشت‌های ازدست‌رفته' },
  { key: 'patrol.report.view', group: 'report', labelEn: 'View Patrol Reports', labelFa: 'مشاهده گزارش‌های گشت' },
];

export const ALL_PAT_PERMISSION_KEYS: PatPermissionKey[] = PAT_PERMISSIONS_CATALOG.map((p) => p.key);

export function hasPatPermission(
  permission: PatPermissionKey,
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): boolean {
  if (isSuperAdminUser(user, policy)) return true;
  if (!policy) return false;
  const map = policy.patPermissions || {};
  if (typeof map[permission] === 'boolean') return map[permission];
  if (permission === 'patrol.dashboard.view') {
    return Object.values(map).some(Boolean);
  }
  return false;
}

export function getResolvedPatPermissions(
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): Record<PatPermissionKey, boolean> {
  const result = {} as Record<PatPermissionKey, boolean>;
  for (const key of ALL_PAT_PERMISSION_KEYS) {
    result[key] = hasPatPermission(key, policy, user);
  }
  return result;
}

export function hasAnyPatPermission(
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): boolean {
  if (isSuperAdminUser(user, policy)) return true;
  return ALL_PAT_PERMISSION_KEYS.some((key) => hasPatPermission(key, policy, user));
}
