import { IncPermissionKey } from '../types/incident';
import { AccessPolicy } from '../types';
import { isSuperAdminUser } from './vamPermissions';

export interface IncPermissionDescriptor {
  key: IncPermissionKey;
  group: 'incident' | 'investigation' | 'action' | 'logbook' | 'handover';
  groupLabelEn: string;
  groupLabelFa: string;
  labelEn: string;
  labelFa: string;
  sensitive?: boolean;
}

export const INC_PERMISSIONS_CATALOG: IncPermissionDescriptor[] = [
  // Incident Management
  { key: 'incident.view', group: 'incident', groupLabelEn: 'Incident Management', groupLabelFa: 'مدیریت حوادث', labelEn: 'View Incidents', labelFa: 'مشاهده حوادث' },
  { key: 'incident.create', group: 'incident', groupLabelEn: 'Incident Management', groupLabelFa: 'مدیریت حوادث', labelEn: 'Register Incident', labelFa: 'ثبت حادثه' },
  { key: 'incident.edit', group: 'incident', groupLabelEn: 'Incident Management', groupLabelFa: 'مدیریت حوادث', labelEn: 'Edit Incident Details', labelFa: 'ویرایش اطلاعات حادثه' },
  { key: 'incident.assign', group: 'incident', groupLabelEn: 'Incident Management', groupLabelFa: 'مدیریت حوادث', labelEn: 'Assign Incident', labelFa: 'ارجاع حادثه', sensitive: true },
  { key: 'incident.reassign', group: 'incident', groupLabelEn: 'Incident Management', groupLabelFa: 'مدیریت حوادث', labelEn: 'Reassign Incident', labelFa: 'تغییر مسئول حادثه', sensitive: true },
  { key: 'incident.reject', group: 'incident', groupLabelEn: 'Incident Management', groupLabelFa: 'مدیریت حوادث', labelEn: 'Reject Incident', labelFa: 'رد حادثه', sensitive: true },
  { key: 'incident.resolve', group: 'incident', groupLabelEn: 'Incident Management', groupLabelFa: 'مدیریت حوادث', labelEn: 'Resolve Incident', labelFa: 'حل حادثه', sensitive: true },
  { key: 'incident.close', group: 'incident', groupLabelEn: 'Incident Management', groupLabelFa: 'مدیریت حوادث', labelEn: 'Close Incident', labelFa: 'بستن رسمی حادثه', sensitive: true },
  { key: 'incident.reopen', group: 'incident', groupLabelEn: 'Incident Management', groupLabelFa: 'مدیریت حوادث', labelEn: 'Reopen Incident', labelFa: 'بازگشایی حادثه', sensitive: true },
  { key: 'incident.view_confidential', group: 'incident', groupLabelEn: 'Incident Management', groupLabelFa: 'مدیریت حوادث', labelEn: 'View Confidential Incidents', labelFa: 'مشاهده حوادث محرمانه', sensitive: true },

  // Investigation & Evidence
  { key: 'incident.investigation.view', group: 'investigation', groupLabelEn: 'Investigation & Evidence', groupLabelFa: 'بررسی و شواهد', labelEn: 'View Investigations', labelFa: 'مشاهده پرونده بررسی' },
  { key: 'incident.investigation.manage', group: 'investigation', groupLabelEn: 'Investigation & Evidence', groupLabelFa: 'بررسی و شواهد', labelEn: 'Manage Findings & Statements', labelFa: 'ثبت یافته‌ها و اظهارات', sensitive: true },
  { key: 'incident.evidence.view', group: 'investigation', groupLabelEn: 'Investigation & Evidence', groupLabelFa: 'بررسی و شواهد', labelEn: 'View Evidence', labelFa: 'مشاهده شواهد و مستندات' },
  { key: 'incident.evidence.upload', group: 'investigation', groupLabelEn: 'Investigation & Evidence', groupLabelFa: 'بررسی و شواهد', labelEn: 'Upload Evidence', labelFa: 'ثبت / آپلود شواهد' },
  { key: 'incident.evidence.manage', group: 'investigation', groupLabelEn: 'Investigation & Evidence', groupLabelFa: 'بررسی و شواهد', labelEn: 'Manage / Archive Evidence', labelFa: 'مدیریت و بایگانی شواهد', sensitive: true },

  // Corrective & Preventive Actions
  { key: 'incident.action.view', group: 'action', groupLabelEn: 'Corrective Actions', groupLabelFa: 'اقدامات اصلاحی', labelEn: 'View Actions', labelFa: 'مشاهده اقدامات' },
  { key: 'incident.action.create', group: 'action', groupLabelEn: 'Corrective Actions', groupLabelFa: 'اقدامات اصلاحی', labelEn: 'Create Action', labelFa: 'تعریف اقدام جدید' },
  { key: 'incident.action.assign', group: 'action', groupLabelEn: 'Corrective Actions', groupLabelFa: 'اقدامات اصلاحی', labelEn: 'Assign Action', labelFa: 'ارجاع اقدام' },
  { key: 'incident.action.complete', group: 'action', groupLabelEn: 'Corrective Actions', groupLabelFa: 'اقدامات اصلاحی', labelEn: 'Complete Action', labelFa: 'تکمیل اقدام' },
  { key: 'incident.action.review', group: 'action', groupLabelEn: 'Corrective Actions', groupLabelFa: 'اقدامات اصلاحی', labelEn: 'Review & Verify Action', labelFa: 'بازبینی و تایید اقدام', sensitive: true },

  // Occurrence Logbook
  { key: 'logbook.view', group: 'logbook', groupLabelEn: 'Occurrence Logbook', groupLabelFa: 'دفتر وقایع روزانه', labelEn: 'View Logbook', labelFa: 'مشاهده دفتر وقایع' },
  { key: 'logbook.create', group: 'logbook', groupLabelEn: 'Occurrence Logbook', groupLabelFa: 'دفتر وقایع روزانه', labelEn: 'Create Logbook Entry', labelFa: 'ثبت واقعه جدید' },
  { key: 'logbook.edit', group: 'logbook', groupLabelEn: 'Occurrence Logbook', groupLabelFa: 'دفتر وقایع روزانه', labelEn: 'Edit Logbook Entry', labelFa: 'ویرایش واقعه (با حفظ تاریخچه)' },
  { key: 'logbook.followup', group: 'logbook', groupLabelEn: 'Occurrence Logbook', groupLabelFa: 'دفتر وقایع روزانه', labelEn: 'Add Follow-up Notes', labelFa: 'ثبت پیگیری واقعه' },
  { key: 'logbook.convert_to_incident', group: 'logbook', groupLabelEn: 'Occurrence Logbook', groupLabelFa: 'دفتر وقایع روزانه', labelEn: 'Convert Entry to Incident', labelFa: 'تبدیل واقعه به حادثه رسمی', sensitive: true },
  { key: 'logbook.delete', group: 'logbook', groupLabelEn: 'Occurrence Logbook', groupLabelFa: 'دفتر وقایع روزانه', labelEn: 'Archive Logbook Entry', labelFa: 'بایگانی واقعه', sensitive: true },

  // Shift Handover
  { key: 'shift_handover.view', group: 'handover', groupLabelEn: 'Shift Handover', groupLabelFa: 'تحویل شیفت', labelEn: 'View Shift Handovers', labelFa: 'مشاهده تحویل شیفت‌ها' },
  { key: 'shift_handover.create', group: 'handover', groupLabelEn: 'Shift Handover', groupLabelFa: 'تحویل شیفت', labelEn: 'Record Shift Handover', labelFa: 'ثبت تحویل شیفت' },
  { key: 'shift_handover.acknowledge', group: 'handover', groupLabelEn: 'Shift Handover', groupLabelFa: 'تحویل شیفت', labelEn: 'Acknowledge Shift Handover', labelFa: 'تایید دریافت تحویل شیفت' },
];

export const ALL_INC_PERMISSION_KEYS: IncPermissionKey[] = INC_PERMISSIONS_CATALOG.map((p) => p.key);

export function hasIncPermission(
  permission: IncPermissionKey,
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): boolean {
  if (isSuperAdminUser(user, policy)) return true;
  if (!policy) return false;

  const map = policy.incPermissions || {};
  if (typeof map[permission] === 'boolean') {
    return map[permission];
  }

  // Safe non-sensitive defaults aligned with existing dashboard/log roles (never auto-grants confidential/close/delete!)
  if (permission === 'incident.view' || permission === 'incident.create' || permission === 'logbook.view' || permission === 'logbook.create' || permission === 'shift_handover.view') {
    return Boolean(policy.canViewHomeDashboard || policy.canViewDashboard);
  }
  if (permission === 'incident.action.view') {
    return Boolean(policy.canViewHomeDashboard || policy.canViewDashboard);
  }
  if (permission === 'incident.assign' || permission === 'incident.resolve' || permission === 'incident.reject') {
    return Boolean(policy.canApproveActions);
  }
  return false;
}

export function getResolvedIncPermissions(
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): Record<IncPermissionKey, boolean> {
  const result = {} as Record<IncPermissionKey, boolean>;
  for (const key of ALL_INC_PERMISSION_KEYS) {
    result[key] = hasIncPermission(key, policy, user);
  }
  return result;
}

export function hasAnyIncPermission(
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): boolean {
  if (isSuperAdminUser(user, policy)) return true;
  return ALL_INC_PERMISSION_KEYS.some((k) => hasIncPermission(k, policy, user));
}
