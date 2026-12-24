import { EmgPermissionKey } from '../types/emergency';
import { AccessPolicy } from '../types';
import { isSuperAdminUser } from './vamPermissions';

export interface EmgPermissionDescriptor {
  key: EmgPermissionKey;
  group: 'view' | 'preparedness' | 'operations' | 'drills_review' | 'reports';
  labelEn: string;
  labelFa: string;
  sensitive?: boolean;
}

export const EMG_PERMISSIONS_CATALOG: EmgPermissionDescriptor[] = [
  { key: 'emergency.view', group: 'view', labelEn: 'View Emergency Module', labelFa: 'مشاهده ماژول مدیریت بحران' },
  { key: 'emergency.view_all_buildings', group: 'view', labelEn: 'View All Buildings', labelFa: 'مشاهده همه ساختمان‌ها', sensitive: true },
  { key: 'emergency.manage_plans', group: 'preparedness', labelEn: 'Manage Emergency Plans & Versions', labelFa: 'مدیریت برنامه‌های آمادگی و نسخه‌ها', sensitive: true },
  { key: 'emergency.manage_scenarios', group: 'preparedness', labelEn: 'Manage Scenarios & Procedures', labelFa: 'مدیریت سناریوها و دستورالعمل‌ها', sensitive: true },
  { key: 'emergency.manage_assembly_points', group: 'preparedness', labelEn: 'Manage Assembly Points & Routes', labelFa: 'مدیریت نقاط تجمع و مسیرهای تخلیه', sensitive: true },
  { key: 'emergency.manage_response_teams', group: 'preparedness', labelEn: 'Manage Response Teams', labelFa: 'مدیریت تیم‌های واکنش اضطراری', sensitive: true },
  { key: 'emergency.report', group: 'operations', labelEn: 'Report Emergency Event', labelFa: 'ثبت گزارش وضعیت اضطراری' },
  { key: 'emergency.declare', group: 'operations', labelEn: 'Declare Emergency (incl. Override)', labelFa: 'اعلام رسمی وضعیت اضطراری', sensitive: true },
  { key: 'emergency.manage_active_events', group: 'operations', labelEn: 'Command Active Emergencies', labelFa: 'فرماندهی و مدیریت بحران‌های فعال', sensitive: true },
  { key: 'emergency.send_alerts', group: 'operations', labelEn: 'Send Emergency Alerts', labelFa: 'ارسال هشدارهای اضطراری', sensitive: true },
  { key: 'emergency.manage_evacuation', group: 'operations', labelEn: 'Manage Evacuation & Route Status', labelFa: 'مدیریت تخلیه و وضعیت مسیرها', sensitive: true },
  { key: 'emergency.manage_accountability', group: 'operations', labelEn: 'Confirm People Accountability', labelFa: 'ثبت و تایید آمار حضور و سلامت افراد' },
  { key: 'emergency.declare_all_clear', group: 'operations', labelEn: 'Declare All-Clear & Close', labelFa: 'اعلام وضعیت عادی (All Clear) و بستن', sensitive: true },
  { key: 'emergency.manage_drills', group: 'drills_review', labelEn: 'Schedule & Evaluate Drills', labelFa: 'برنامه‌ریزی و ارزیابی مانورها' },
  { key: 'emergency.review_events', group: 'drills_review', labelEn: 'Post-Emergency Reviews', labelFa: 'مرور پس از بحران و ثبت درس‌آموخته' },
  { key: 'emergency.manage_corrective_actions', group: 'drills_review', labelEn: 'Manage Corrective Actions', labelFa: 'مدیریت اقدامات اصلاحی' },
  { key: 'emergency.view_reports', group: 'reports', labelEn: 'View Emergency Reports', labelFa: 'مشاهده گزارش‌های مدیریت بحران' },
  { key: 'emergency.export_reports', group: 'reports', labelEn: 'Export Emergency Reports', labelFa: 'خروجی گرفتن از گزارش‌های بحران', sensitive: true },
];

export const ALL_EMG_PERMISSION_KEYS: EmgPermissionKey[] = EMG_PERMISSIONS_CATALOG.map((p) => p.key);

export function hasEmgPermission(
  permission: EmgPermissionKey,
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): boolean {
  if (isSuperAdminUser(user, policy)) return true;
  if (!policy) return false;
  const map = policy.emgPermissions || {};
  if (typeof map[permission] === 'boolean') return map[permission];
  if (permission === 'emergency.view') {
    return Object.values(map).some(Boolean);
  }
  return false;
}

export function getResolvedEmgPermissions(
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): Record<EmgPermissionKey, boolean> {
  const result = {} as Record<EmgPermissionKey, boolean>;
  for (const key of ALL_EMG_PERMISSION_KEYS) {
    result[key] = hasEmgPermission(key, policy, user);
  }
  return result;
}

export function hasAnyEmgPermission(
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): boolean {
  if (isSuperAdminUser(user, policy)) return true;
  return ALL_EMG_PERMISSION_KEYS.some((key) => hasEmgPermission(key, policy, user));
}
