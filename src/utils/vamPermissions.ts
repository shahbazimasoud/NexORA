import { VamPermissionKey } from '../types/visitor';
import { AccessPolicy } from '../types';

export interface VamPermissionDescriptor {
  key: VamPermissionKey;
  group: 'visitor' | 'visit_request' | 'entry_exit' | 'access_restriction' | 'visitor_vehicle';
  groupLabelEn: string;
  groupLabelFa: string;
  labelEn: string;
  labelFa: string;
  sensitive?: boolean;
}

export const VAM_PERMISSIONS_CATALOG: VamPermissionDescriptor[] = [
  // Visitor Management
  { key: 'visitor.view', group: 'visitor', groupLabelEn: 'Visitor Management', groupLabelFa: 'مدیریت مراجعان', labelEn: 'View Visitors', labelFa: 'مشاهده مراجعان' },
  { key: 'visitor.create', group: 'visitor', groupLabelEn: 'Visitor Management', groupLabelFa: 'مدیریت مراجعان', labelEn: 'Create Visitor', labelFa: 'ثبت مراجع جدید' },
  { key: 'visitor.edit', group: 'visitor', groupLabelEn: 'Visitor Management', groupLabelFa: 'مدیریت مراجعان', labelEn: 'Edit Visitor', labelFa: 'ویرایش مراجع' },
  { key: 'visitor.delete', group: 'visitor', groupLabelEn: 'Visitor Management', groupLabelFa: 'مدیریت مراجعان', labelEn: 'Archive/Delete Visitor', labelFa: 'بایگانی/حذف مراجع', sensitive: true },
  { key: 'visitor.view_sensitive_fields', group: 'visitor', groupLabelEn: 'Visitor Management', groupLabelFa: 'مدیریت مراجعان', labelEn: 'View Sensitive Personal Fields', labelFa: 'مشاهده اطلاعات حساس هویتی', sensitive: true },

  // Visit Requests
  { key: 'visit_request.view', group: 'visit_request', groupLabelEn: 'Visit Requests', groupLabelFa: 'درخواست‌های ملاقات', labelEn: 'View Visit Requests', labelFa: 'مشاهده درخواست‌ها' },
  { key: 'visit_request.create', group: 'visit_request', groupLabelEn: 'Visit Requests', groupLabelFa: 'درخواست‌های ملاقات', labelEn: 'Create Visit Request', labelFa: 'ثبت درخواست ملاقات' },
  { key: 'visit_request.approve', group: 'visit_request', groupLabelEn: 'Visit Requests', groupLabelFa: 'درخواست‌های ملاقات', labelEn: 'Approve Visit Request', labelFa: 'تایید درخواست ملاقات', sensitive: true },
  { key: 'visit_request.reject', group: 'visit_request', groupLabelEn: 'Visit Requests', groupLabelFa: 'درخواست‌های ملاقات', labelEn: 'Reject Visit Request', labelFa: 'رد درخواست ملاقات' },
  { key: 'visit_request.cancel', group: 'visit_request', groupLabelEn: 'Visit Requests', groupLabelFa: 'درخواست‌های ملاقات', labelEn: 'Cancel Visit Request', labelFa: 'لغو درخواست ملاقات' },

  // Entry & Exit
  { key: 'visit_entry.register', group: 'entry_exit', groupLabelEn: 'Entry & Exit', groupLabelFa: 'ورود و خروج', labelEn: 'Register Visitor Entry', labelFa: 'ثبت ورود مراجع' },
  { key: 'visit_exit.register', group: 'entry_exit', groupLabelEn: 'Entry & Exit', groupLabelFa: 'ورود و خروج', labelEn: 'Register Visitor Exit', labelFa: 'ثبت خروج مراجع' },
  { key: 'visit_presence.view', group: 'entry_exit', groupLabelEn: 'Entry & Exit', groupLabelFa: 'ورود و خروج', labelEn: 'View People Inside', labelFa: 'مشاهده افراد حاضر' },
  { key: 'visit_history.view', group: 'entry_exit', groupLabelEn: 'Entry & Exit', groupLabelFa: 'ورود و خروج', labelEn: 'View Entry/Exit History', labelFa: 'مشاهده تاریخچه ورود و خروج' },

  // Access Restrictions
  { key: 'access_restriction.view', group: 'access_restriction', groupLabelEn: 'Access Restrictions', groupLabelFa: 'محدودیت‌های دسترسی', labelEn: 'View Restrictions (Status)', labelFa: 'مشاهده وضعیت محدودیت‌ها' },
  { key: 'access_restriction.create', group: 'access_restriction', groupLabelEn: 'Access Restrictions', groupLabelFa: 'محدودیت‌های دسترسی', labelEn: 'Create Restriction', labelFa: 'ثبت محدودیت ورود', sensitive: true },
  { key: 'access_restriction.approve', group: 'access_restriction', groupLabelEn: 'Access Restrictions', groupLabelFa: 'محدودیت‌های دسترسی', labelEn: 'Approve Restriction', labelFa: 'تایید محدودیت ورود', sensitive: true },
  { key: 'access_restriction.edit', group: 'access_restriction', groupLabelEn: 'Access Restrictions', groupLabelFa: 'محدودیت‌های دسترسی', labelEn: 'Edit/Extend Restriction', labelFa: 'ویرایش/تمدید محدودیت', sensitive: true },
  { key: 'access_restriction.suspend', group: 'access_restriction', groupLabelEn: 'Access Restrictions', groupLabelFa: 'محدودیت‌های دسترسی', labelEn: 'Suspend/Resume Restriction', labelFa: 'تعلیق/فعال‌سازی محدودیت', sensitive: true },
  { key: 'access_restriction.cancel', group: 'access_restriction', groupLabelEn: 'Access Restrictions', groupLabelFa: 'محدودیت‌های دسترسی', labelEn: 'Cancel Restriction', labelFa: 'لغو محدودیت', sensitive: true },
  { key: 'access_restriction.view_reason', group: 'access_restriction', groupLabelEn: 'Access Restrictions', groupLabelFa: 'محدودیت‌های دسترسی', labelEn: 'View Confidential Reasons', labelFa: 'مشاهده علت محرمانه محدودیت', sensitive: true },
  { key: 'access_restriction.exception_authorize', group: 'access_restriction', groupLabelEn: 'Access Restrictions', groupLabelFa: 'محدودیت‌های دسترسی', labelEn: 'Authorize Exceptional Access', labelFa: 'صدور مجوز ورود استثنایی', sensitive: true },

  // Visitor Vehicles
  { key: 'visitor_vehicle.view', group: 'visitor_vehicle', groupLabelEn: 'Visitor Vehicles', groupLabelFa: 'خودروهای مراجعان', labelEn: 'View Vehicles', labelFa: 'مشاهده خودروها' },
  { key: 'visitor_vehicle.create', group: 'visitor_vehicle', groupLabelEn: 'Visitor Vehicles', groupLabelFa: 'خودروهای مراجعان', labelEn: 'Register Vehicle', labelFa: 'ثبت خودرو' },
  { key: 'visitor_vehicle.edit', group: 'visitor_vehicle', groupLabelEn: 'Visitor Vehicles', groupLabelFa: 'خودروهای مراجعان', labelEn: 'Edit Vehicle', labelFa: 'ویرایش خودرو' },
  { key: 'visitor_vehicle.history.view', group: 'visitor_vehicle', groupLabelEn: 'Visitor Vehicles', groupLabelFa: 'خودروهای مراجعان', labelEn: 'View Vehicle History', labelFa: 'مشاهده تاریخچه خودرو' },
];

export const ALL_VAM_PERMISSION_KEYS: VamPermissionKey[] = VAM_PERMISSIONS_CATALOG.map((p) => p.key);

export function isSuperAdminUser(user?: any | null, policy?: Partial<AccessPolicy> | any | null): boolean {
  if (!user && !policy) return false;
  const uname = String(user?.username || '').trim().toLowerCase();
  const role = String(user?.role || '').trim().toLowerCase();
  return (
    uname === 'admin' ||
    role.includes('super admin') ||
    role.includes('super_admin') ||
    role.includes('administrator') ||
    user?.isSuperAdmin === true ||
    policy?.id === 'policy-super-admin' ||
    ((policy?.priority || 0) >= 100 && policy?.targetScope === 'all')
  );
}

/**
 * Resolve a single VAM permission from the existing RBAC AccessPolicy.
 * Default-deny for sensitive permissions; super admin always granted.
 */
export function hasVamPermission(
  permission: VamPermissionKey,
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): boolean {
  if (isSuperAdminUser(user, policy)) return true;
  if (!policy) return false;

  const map = policy.vamPermissions || {};
  if (typeof map[permission] === 'boolean') {
    return map[permission];
  }

  // Safe fallbacks aligned with existing policy roles (never auto-grants confidential reasons!)
  if (permission === 'visitor.view' || permission === 'visit_request.view' || permission === 'visit_presence.view') {
    return Boolean(policy.canViewHomeDashboard || policy.canViewDashboard);
  }
  if (permission === 'visit_request.create') {
    return Boolean(policy.canViewHomeDashboard || policy.canViewDashboard);
  }
  if (permission === 'visit_request.approve' || permission === 'visit_request.reject') {
    return Boolean(policy.canApproveActions);
  }
  if (permission === 'visit_history.view') {
    return Boolean(policy.canViewLogs);
  }
  return false;
}

export function getResolvedVamPermissions(
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): Record<VamPermissionKey, boolean> {
  const result = {} as Record<VamPermissionKey, boolean>;
  for (const key of ALL_VAM_PERMISSION_KEYS) {
    result[key] = hasVamPermission(key, policy, user);
  }
  return result;
}

export function hasAnyVamPermission(
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): boolean {
  if (isSuperAdminUser(user, policy)) return true;
  return ALL_VAM_PERMISSION_KEYS.some((k) => hasVamPermission(k, policy, user));
}
