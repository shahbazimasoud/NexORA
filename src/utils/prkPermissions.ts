import { PrkPermissionKey } from '../types/parking';
import { AccessPolicy } from '../types';
import { isSuperAdminUser } from './vamPermissions';

export interface PrkPermissionDescriptor {
  key: PrkPermissionKey;
  group: 'dashboard' | 'structure' | 'permission' | 'operation' | 'violation' | 'report';
  groupLabelEn: string;
  groupLabelFa: string;
  labelEn: string;
  labelFa: string;
  sensitive?: boolean;
}

export const PRK_PERMISSIONS_CATALOG: PrkPermissionDescriptor[] = [
  { key: 'parking.dashboard.view', group: 'dashboard', groupLabelEn: 'Dashboard', groupLabelFa: 'داشبورد', labelEn: 'View Parking Dashboard', labelFa: 'مشاهده داشبورد پارکینگ' },
  { key: 'parking.area.view', group: 'structure', groupLabelEn: 'Areas & Spaces', groupLabelFa: 'محدوده‌ها و فضاها', labelEn: 'View Parking Areas', labelFa: 'مشاهده محدوده‌های پارکینگ' },
  { key: 'parking.area.manage', group: 'structure', groupLabelEn: 'Areas & Spaces', groupLabelFa: 'محدوده‌ها و فضاها', labelEn: 'Manage Parking Areas', labelFa: 'مدیریت محدوده‌ها و زون‌ها', sensitive: true },
  { key: 'parking.space.view', group: 'structure', groupLabelEn: 'Areas & Spaces', groupLabelFa: 'محدوده‌ها و فضاها', labelEn: 'View Parking Spaces', labelFa: 'مشاهده فضاهای پارک' },
  { key: 'parking.space.manage', group: 'structure', groupLabelEn: 'Areas & Spaces', groupLabelFa: 'محدوده‌ها و فضاها', labelEn: 'Manage Parking Spaces', labelFa: 'مدیریت فضاهای پارک', sensitive: true },
  { key: 'parking.permission.view', group: 'permission', groupLabelEn: 'Permissions & Assignments', groupLabelFa: 'مجوزها و تخصیص', labelEn: 'View Parking Permissions', labelFa: 'مشاهده مجوزهای پارکینگ' },
  { key: 'parking.permission.create', group: 'permission', groupLabelEn: 'Permissions & Assignments', groupLabelFa: 'مجوزها و تخصیص', labelEn: 'Request/Create Permission', labelFa: 'ثبت درخواست مجوز پارکینگ' },
  { key: 'parking.permission.approve', group: 'permission', groupLabelEn: 'Permissions & Assignments', groupLabelFa: 'مجوزها و تخصیص', labelEn: 'Approve/Reject Permission', labelFa: 'تایید/رد مجوز پارکینگ', sensitive: true },
  { key: 'parking.permission.revoke', group: 'permission', groupLabelEn: 'Permissions & Assignments', groupLabelFa: 'مجوزها و تخصیص', labelEn: 'Suspend/Revoke Permission', labelFa: 'تعلیق/لغو مجوز پارکینگ', sensitive: true },
  { key: 'parking.assignment.manage', group: 'permission', groupLabelEn: 'Permissions & Assignments', groupLabelFa: 'مجوزها و تخصیص', labelEn: 'Manage Space Assignments', labelFa: 'تخصیص و آزادسازی فضا', sensitive: true },
  { key: 'parking.reservation.view', group: 'operation', groupLabelEn: 'Operations', groupLabelFa: 'عملیات و رزرو', labelEn: 'View Reservations', labelFa: 'مشاهده رزروها' },
  { key: 'parking.reservation.create', group: 'operation', groupLabelEn: 'Operations', groupLabelFa: 'عملیات و رزرو', labelEn: 'Create Reservation', labelFa: 'ثبت رزرو پارکینگ' },
  { key: 'parking.reservation.approve', group: 'operation', groupLabelEn: 'Operations', groupLabelFa: 'عملیات و رزرو', labelEn: 'Approve/Cancel Reservation', labelFa: 'تایید/لغو رزرو', sensitive: true },
  { key: 'parking.occupancy.manage', group: 'operation', groupLabelEn: 'Operations', groupLabelFa: 'عملیات و رزرو', labelEn: 'Manual Occupancy Update', labelFa: 'به‌روزرسانی دستی اشغال', sensitive: true },
  { key: 'parking.entry.register', group: 'operation', groupLabelEn: 'Operations', groupLabelFa: 'عملیات و رزرو', labelEn: 'Register Vehicle Entry', labelFa: 'ثبت ورود خودرو' },
  { key: 'parking.exit.register', group: 'operation', groupLabelEn: 'Operations', groupLabelFa: 'عملیات و رزرو', labelEn: 'Register Vehicle Exit', labelFa: 'ثبت خروج خودرو' },
  { key: 'parking.violation.view', group: 'violation', groupLabelEn: 'Violations', groupLabelFa: 'تخلفات پارکینگ', labelEn: 'View Violations', labelFa: 'مشاهده تخلفات پارکینگ' },
  { key: 'parking.violation.create', group: 'violation', groupLabelEn: 'Violations', groupLabelFa: 'تخلفات پارکینگ', labelEn: 'Register Violation', labelFa: 'ثبت تخلف پارکینگ' },
  { key: 'parking.violation.resolve', group: 'violation', groupLabelEn: 'Violations', groupLabelFa: 'تخلفات پارکینگ', labelEn: 'Resolve/Dismiss Violation', labelFa: 'بستن/حل تخلف پارکینگ', sensitive: true },
  { key: 'parking.report.view', group: 'report', groupLabelEn: 'Reports', groupLabelFa: 'گزارش‌ها', labelEn: 'View Parking Reports', labelFa: 'مشاهده گزارش‌های پارکینگ' },
];

export const ALL_PRK_PERMISSION_KEYS: PrkPermissionKey[] = PRK_PERMISSIONS_CATALOG.map((p) => p.key);

export function hasPrkPermission(
  permission: PrkPermissionKey,
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): boolean {
  if (isSuperAdminUser(user, policy)) return true;
  if (!policy) return false;

  const map = policy.prkPermissions || {};
  if (typeof map[permission] === 'boolean') {
    return map[permission];
  }

  // Safe non-sensitive defaults aligned with existing AccessPolicy
  if (
    permission === 'parking.dashboard.view' ||
    permission === 'parking.area.view' ||
    permission === 'parking.space.view' ||
    permission === 'parking.permission.view' ||
    permission === 'parking.permission.create' ||
    permission === 'parking.reservation.view' ||
    permission === 'parking.reservation.create'
  ) {
    return Boolean(policy.canViewHomeDashboard || policy.canViewDashboard);
  }
  if (permission === 'parking.permission.approve' || permission === 'parking.reservation.approve') {
    return Boolean(policy.canApproveActions);
  }
  if (permission === 'parking.report.view') {
    return Boolean(policy.canViewLogs || policy.canViewHomeDashboard || policy.canViewDashboard);
  }
  return false;
}

export function getResolvedPrkPermissions(
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): Record<PrkPermissionKey, boolean> {
  const result = {} as Record<PrkPermissionKey, boolean>;
  for (const key of ALL_PRK_PERMISSION_KEYS) {
    result[key] = hasPrkPermission(key, policy, user);
  }
  return result;
}

export function hasAnyPrkPermission(
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): boolean {
  if (isSuperAdminUser(user, policy)) return true;
  return ALL_PRK_PERMISSION_KEYS.some((k) => hasPrkPermission(k, policy, user));
}
