import {
  WfApprovalScope,
  WfManagementScope,
  WfPermissionKey,
  WfViewScope,
} from '../types/workflow';
import { AccessPolicy } from '../types';
import { isSuperAdminUser } from './vamPermissions';

export interface WfPermissionDescriptor {
  key: WfPermissionKey;
  group: 'view' | 'actions' | 'admin';
  labelEn: string;
  labelFa: string;
  sensitive?: boolean;
}

export const WF_PERMISSIONS_CATALOG: WfPermissionDescriptor[] = [
  { key: 'wf.inbox.view', group: 'view', labelEn: 'Access My Work Inbox', labelFa: 'دسترسی به صندوق کارهای من' },
  { key: 'wf.request.submit', group: 'view', labelEn: 'Submit Workflow Requests', labelFa: 'ثبت درخواست در گردش کار' },
  { key: 'wf.request.view_own', group: 'view', labelEn: 'View Own Requests', labelFa: 'مشاهده درخواست‌های خود' },
  { key: 'wf.request.view_department', group: 'view', labelEn: 'View Department Requests', labelFa: 'مشاهده درخواست‌های واحد سازمانی' },
  { key: 'wf.request.view_all', group: 'view', labelEn: 'View All Requests (Read-Only)', labelFa: 'مشاهده همه درخواست‌ها (فقط خواندنی)', sensitive: true },
  { key: 'wf.request.approve', group: 'actions', labelEn: 'Approve Requests', labelFa: 'تایید درخواست‌ها', sensitive: true },
  { key: 'wf.request.reject', group: 'actions', labelEn: 'Reject Requests', labelFa: 'رد درخواست‌ها', sensitive: true },
  { key: 'wf.request.return', group: 'actions', labelEn: 'Return Requests for Revision', labelFa: 'برگشت درخواست برای اصلاح' },
  { key: 'wf.request.delegate', group: 'actions', labelEn: 'Delegate Assigned Approvals', labelFa: 'تفویض تاییدهای ارجاع‌شده' },
  { key: 'wf.request.reassign', group: 'actions', labelEn: 'Reassign Pending Approvals', labelFa: 'تغییر تاییدکننده درخواست‌های باز', sensitive: true },
  { key: 'wf.request.cancel', group: 'actions', labelEn: 'Cancel Requests', labelFa: 'لغو درخواست‌ها', sensitive: true },
  { key: 'wf.request.escalate', group: 'actions', labelEn: 'Escalate Overdue Stages', labelFa: 'ارجاع به سطح بالاتر (Escalation)' },
  { key: 'wf.request.reopen', group: 'actions', labelEn: 'Reopen Completed Requests', labelFa: 'بازگشایی درخواست‌های پایان‌یافته', sensitive: true },
  { key: 'wf.request.migrate', group: 'actions', labelEn: 'Migrate Pending Instances to New Policy', labelFa: 'انتقال درخواست‌های باز به سیاست جدید', sensitive: true },
  { key: 'wf.template.view', group: 'admin', labelEn: 'View Workflow Templates', labelFa: 'مشاهده قالب‌های گردش کار' },
  { key: 'wf.template.manage', group: 'admin', labelEn: 'Manage Workflow Templates & Versions', labelFa: 'مدیریت قالب‌ها و نسخه‌های گردش کار', sensitive: true },
  { key: 'wf.matrix.view', group: 'admin', labelEn: 'View Approval Matrix & Org Structure', labelFa: 'مشاهده ماتریس تایید و ساختار سازمانی' },
  { key: 'wf.matrix.manage', group: 'admin', labelEn: 'Manage Approval Policies', labelFa: 'مدیریت سیاست‌های ماتریس تایید', sensitive: true },
  { key: 'wf.delegation.manage_own', group: 'admin', labelEn: 'Manage Own Delegations', labelFa: 'مدیریت تفویض اختیارهای خود' },
  { key: 'wf.delegation.manage_all', group: 'admin', labelEn: 'Manage All Delegations', labelFa: 'مدیریت تمام تفویض اختیارها', sensitive: true },
  { key: 'wf.org.manage', group: 'admin', labelEn: 'Manage Organization & User Assignments', labelFa: 'مدیریت ساختار سازمانی و انتساب کاربران', sensitive: true },
  { key: 'wf.ad_mapping.manage', group: 'admin', labelEn: 'Configure AD Attribute Mapping', labelFa: 'تنظیم نگاشت ویژگی‌های اکتیو دایرکتوری', sensitive: true },
  { key: 'wf.sla.manage', group: 'admin', labelEn: 'Configure SLA Business Hours & Holidays', labelFa: 'تنظیم ساعات کاری و تعطیلات SLA', sensitive: true },
];

export const ALL_WF_PERMISSION_KEYS: WfPermissionKey[] = WF_PERMISSIONS_CATALOG.map((p) => p.key);

export function hasWfPermission(
  permission: WfPermissionKey,
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): boolean {
  if (isSuperAdminUser(user, policy)) return true;
  if (!policy) return false;
  const map = policy.wfPermissions || {};
  if (typeof map[permission] === 'boolean') return map[permission];
  if (permission === 'wf.inbox.view' || permission === 'wf.request.submit' || permission === 'wf.request.view_own') {
    return true;
  }
  return false;
}

export function hasAnyWfPermission(
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): boolean {
  if (isSuperAdminUser(user, policy)) return true;
  return ALL_WF_PERMISSION_KEYS.some((key) => hasWfPermission(key, policy, user));
}

export function getResolvedWfScopes(
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): {
  viewScope: WfViewScope;
  approvalScope: WfApprovalScope;
  managementScope: WfManagementScope;
} {
  if (isSuperAdminUser(user, policy)) {
    return {
      viewScope: { mode: 'all' },
      approvalScope: { canApprove: true, policyAssignedOnly: false },
      managementScope: {
        canReassign: true,
        canEscalate: true,
        canCancel: true,
        canResolveExceptions: true,
        canReopen: true,
        canMigratePolicy: true,
        canManageAllDelegations: true,
      },
    };
  }
  const map = policy?.wfPermissions || {};
  return {
    viewScope: policy?.wfViewScope || {
      mode: map['wf.request.view_all']
        ? 'all'
        : map['wf.request.view_department']
        ? 'department'
        : 'own',
    },
    approvalScope: policy?.wfApprovalScope || {
      canApprove: Boolean(map['wf.request.approve']),
      policyAssignedOnly: true,
    },
    managementScope: policy?.wfManagementScope || {
      canReassign: Boolean(map['wf.request.reassign']),
      canEscalate: Boolean(map['wf.request.escalate']),
      canCancel: Boolean(map['wf.request.cancel']),
      canReopen: Boolean(map['wf.request.reopen']),
      canMigratePolicy: Boolean(map['wf.request.migrate']),
      canManageAllDelegations: Boolean(map['wf.delegation.manage_all']),
    },
  };
}
