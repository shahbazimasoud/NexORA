import { MovPermissionKey } from '../types/movement';
import { AccessPolicy } from '../types';
import { isSuperAdminUser } from './vamPermissions';

export interface MovPermissionDescriptor {
  key: MovPermissionKey;
  group: 'dashboard' | 'request' | 'dispatch' | 'receipt' | 'discrepancy' | 'report';
  groupLabelEn: string;
  groupLabelFa: string;
  labelEn: string;
  labelFa: string;
  sensitive?: boolean;
}

export const MOV_PERMISSIONS_CATALOG: MovPermissionDescriptor[] = [
  { key: 'movement.dashboard.view', group: 'dashboard', groupLabelEn: 'Dashboard', groupLabelFa: 'داشبورد', labelEn: 'View Movement Dashboard', labelFa: 'مشاهده داشبورد جابجایی' },
  { key: 'movement.request.view', group: 'request', groupLabelEn: 'Requests', groupLabelFa: 'درخواست‌ها', labelEn: 'View Movement Requests', labelFa: 'مشاهده درخواست‌های جابجایی' },
  { key: 'movement.request.create', group: 'request', groupLabelEn: 'Requests', groupLabelFa: 'درخواست‌ها', labelEn: 'Create Movement Request', labelFa: 'ثبت درخواست جابجایی' },
  { key: 'movement.request.edit', group: 'request', groupLabelEn: 'Requests', groupLabelFa: 'درخواست‌ها', labelEn: 'Edit Draft Request', labelFa: 'ویرایش درخواست پیش‌نویس' },
  { key: 'movement.request.cancel', group: 'request', groupLabelEn: 'Requests', groupLabelFa: 'درخواست‌ها', labelEn: 'Cancel Movement Request', labelFa: 'لغو درخواست جابجایی', sensitive: true },
  { key: 'movement.request.approve', group: 'request', groupLabelEn: 'Requests', groupLabelFa: 'درخواست‌ها', labelEn: 'Approve/Reject Request', labelFa: 'تایید/رد درخواست جابجایی', sensitive: true },
  { key: 'movement.dispatch.authorize', group: 'dispatch', groupLabelEn: 'Dispatch & Custody', groupLabelFa: 'خروج و زنجیره تحویل', labelEn: 'Authorize Dispatch', labelFa: 'صدور مجوز خروج از مبدا', sensitive: true },
  { key: 'movement.dispatch.confirm', group: 'dispatch', groupLabelEn: 'Dispatch & Custody', groupLabelFa: 'خروج و زنجیره تحویل', labelEn: 'Security Release / Dispatch Confirm', labelFa: 'تایید خروج در گیت حراست', sensitive: true },
  { key: 'movement.custody.transfer', group: 'dispatch', groupLabelEn: 'Dispatch & Custody', groupLabelFa: 'خروج و زنجیره تحویل', labelEn: 'Record/Ack Custody Transfer', labelFa: 'ثبت/تایید انتقال مسئولیت', sensitive: true },
  { key: 'movement.arrival.confirm', group: 'receipt', groupLabelEn: 'Arrival, Receipt & Returns', groupLabelFa: 'ورود، تحویل و برگشت', labelEn: 'Confirm Arrival at Destination', labelFa: 'تایید ورود به مقصد' },
  { key: 'movement.receipt.confirm', group: 'receipt', groupLabelEn: 'Arrival, Receipt & Returns', groupLabelFa: 'ورود، تحویل و برگشت', labelEn: 'Confirm Full/Partial Receipt', labelFa: 'تایید تحویل کامل/جزئی', sensitive: true },
  { key: 'movement.return.confirm', group: 'receipt', groupLabelEn: 'Arrival, Receipt & Returns', groupLabelFa: 'ورود، تحویل و برگشت', labelEn: 'Verify & Confirm Return', labelFa: 'بررسی و تایید برگشت کالا', sensitive: true },
  { key: 'movement.discrepancy.create', group: 'discrepancy', groupLabelEn: 'Discrepancies', groupLabelFa: 'مغایرت و اختلافات', labelEn: 'Report Discrepancy', labelFa: 'ثبت مغایرت یا اختلاف' },
  { key: 'movement.discrepancy.manage', group: 'discrepancy', groupLabelEn: 'Discrepancies', groupLabelFa: 'مغایرت و اختلافات', labelEn: 'Investigate/Resolve Discrepancy', labelFa: 'بررسی و حل مغایرت', sensitive: true },
  { key: 'movement.close', group: 'discrepancy', groupLabelEn: 'Discrepancies', groupLabelFa: 'مغایرت و اختلافات', labelEn: 'Close Movement / Override Stage', labelFa: 'بستن نهایی پرونده / override', sensitive: true },
  { key: 'movement.report.view', group: 'report', groupLabelEn: 'Reports', groupLabelFa: 'گزارش‌ها', labelEn: 'View Movement Reports', labelFa: 'مشاهده گزارش‌های جابجایی' },
];

export const ALL_MOV_PERMISSION_KEYS: MovPermissionKey[] = MOV_PERMISSIONS_CATALOG.map((p) => p.key);

export function hasMovPermission(
  permission: MovPermissionKey,
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): boolean {
  if (isSuperAdminUser(user, policy)) return true;
  if (!policy) return false;

  const map = policy.movPermissions || {};
  if (typeof map[permission] === 'boolean') {
    return map[permission];
  }

  // Safe non-sensitive defaults aligned with existing AccessPolicy
  if (
    permission === 'movement.dashboard.view' ||
    permission === 'movement.request.view' ||
    permission === 'movement.request.create'
  ) {
    return Boolean(policy.canViewHomeDashboard || policy.canViewDashboard);
  }
  if (permission === 'movement.request.approve') {
    return Boolean(policy.canApproveActions);
  }
  if (permission === 'movement.report.view') {
    return Boolean(policy.canViewLogs || policy.canViewHomeDashboard || policy.canViewDashboard);
  }
  return false;
}

export function getResolvedMovPermissions(
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): Record<MovPermissionKey, boolean> {
  const result = {} as Record<MovPermissionKey, boolean>;
  for (const key of ALL_MOV_PERMISSION_KEYS) {
    result[key] = hasMovPermission(key, policy, user);
  }
  return result;
}

export function hasAnyMovPermission(
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): boolean {
  if (isSuperAdminUser(user, policy)) return true;
  return ALL_MOV_PERMISSION_KEYS.some((k) => hasMovPermission(k, policy, user));
}
