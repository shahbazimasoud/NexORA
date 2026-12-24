import { KeyPermissionKey } from '../types/keys';
import { AccessPolicy } from '../types';
import { isSuperAdminUser } from './vamPermissions';

export interface KeyPermissionDescriptor {
  key: KeyPermissionKey;
  group: 'dashboard' | 'registry' | 'policy' | 'operations' | 'incident' | 'report';
  labelEn: string;
  labelFa: string;
  sensitive?: boolean;
}

export const KEY_PERMISSIONS_CATALOG: KeyPermissionDescriptor[] = [
  { key: 'key.dashboard.view', group: 'dashboard', labelEn: 'View Key Dashboard', labelFa: 'مشاهده داشبورد کلیدها' },
  { key: 'key.view', group: 'registry', labelEn: 'View Standard Keys', labelFa: 'مشاهده کلیدهای عادی' },
  { key: 'key.create', group: 'registry', labelEn: 'Register New Keys', labelFa: 'ثبت کلید جدید', sensitive: true },
  { key: 'key.edit', group: 'registry', labelEn: 'Edit Key Records & Status', labelFa: 'ویرایش کلید و تغییر وضعیت', sensitive: true },
  { key: 'key.category.manage', group: 'registry', labelEn: 'Manage Key Categories', labelFa: 'مدیریت دسته‌بندی کلیدها', sensitive: true },
  { key: 'key.storage.manage', group: 'registry', labelEn: 'Manage Storage Locations & Cabinets', labelFa: 'مدیریت محل‌های نگهداری کلید', sensitive: true },
  { key: 'key.policy.manage', group: 'policy', labelEn: 'Manage Key Access Policies', labelFa: 'مدیریت سیاست‌های دسترسی کلید', sensitive: true },
  { key: 'key.request', group: 'operations', labelEn: 'Request Key Checkout', labelFa: 'ثبت درخواست تحویل کلید' },
  { key: 'key.approve', group: 'operations', labelEn: 'Approve/Reject Key Requests', labelFa: 'تایید یا رد درخواست کلید', sensitive: true },
  { key: 'key.checkout', group: 'operations', labelEn: 'Issue / Checkout Keys', labelFa: 'تحویل فیزیکی کلید', sensitive: true },
  { key: 'key.return', group: 'operations', labelEn: 'Receive & Confirm Key Return', labelFa: 'تحویل گرفتن و ثبت برگشت کلید', sensitive: true },
  { key: 'key.overdue.view', group: 'operations', labelEn: 'View Overdue Keys & Escalate', labelFa: 'مشاهده کلیدهای معوق و پیگیری' },
  { key: 'key.incident.create', group: 'incident', labelEn: 'Report Lost/Damaged/Unauthorized Key', labelFa: 'ثبت مفقودی، آسیب یا سوءاستفاده' },
  { key: 'key.restricted.view', group: 'registry', labelEn: 'View Master & Restricted Keys', labelFa: 'مشاهده کلیدهای مادر و حساس', sensitive: true },
  { key: 'key.report.view', group: 'report', labelEn: 'View Key Reports', labelFa: 'مشاهده گزارش‌های کلیدها' },
];

export const ALL_KEY_PERMISSION_KEYS: KeyPermissionKey[] = KEY_PERMISSIONS_CATALOG.map((p) => p.key);

export function hasKeyPermission(
  permission: KeyPermissionKey,
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): boolean {
  if (isSuperAdminUser(user, policy)) return true;
  if (!policy) return false;
  const map = policy.keyPermissions || {};
  if (typeof map[permission] === 'boolean') return map[permission];
  if (permission === 'key.dashboard.view') {
    return Object.values(map).some(Boolean);
  }
  return false;
}

export function getResolvedKeyPermissions(
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): Record<KeyPermissionKey, boolean> {
  const result = {} as Record<KeyPermissionKey, boolean>;
  for (const key of ALL_KEY_PERMISSION_KEYS) {
    result[key] = hasKeyPermission(key, policy, user);
  }
  return result;
}

export function hasAnyKeyPermission(
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): boolean {
  if (isSuperAdminUser(user, policy)) return true;
  return ALL_KEY_PERMISSION_KEYS.some((key) => hasKeyPermission(key, policy, user));
}
