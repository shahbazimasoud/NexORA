import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Minus,
  Maximize2,
  Minimize2,
  ShieldCheck,
  Compass,
  Layers,
  Save,
  Users,
  UserCheck,
  Settings,
  ScrollText,
  Download,
  Upload,
  Bell,
  Megaphone,
  CheckCircle2,
  ArrowUpCircle,
  Search,
  RefreshCw,
} from 'lucide-react';
import {
  AccessPolicy,
  LocalUser,
  LocalGroup,
  ActiveDirectoryConfig,
} from '../../types';
import { useLanguage } from '../../i18n';
import { useModalDock } from '../../context/ModalDockContext';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';
import { ApprovalChainBuilder } from './ApprovalChainBuilder';
import { fetchActiveDirectoryConfig } from '../../services/api';
import { VAM_PERMISSIONS_CATALOG } from '../../utils/vamPermissions';
import { INC_PERMISSIONS_CATALOG } from '../../utils/incPermissions';
import { PRK_PERMISSIONS_CATALOG } from '../../utils/prkPermissions';
import { MOV_PERMISSIONS_CATALOG } from '../../utils/movPermissions';
import { PAT_PERMISSIONS_CATALOG } from '../../utils/patPermissions';
import { KEY_PERMISSIONS_CATALOG } from '../../utils/keyPermissions';
import { EMG_PERMISSIONS_CATALOG } from '../../utils/emgPermissions';
import { SCC_PERMISSIONS_CATALOG } from '../../utils/sccPermissions';
import { WF_PERMISSIONS_CATALOG } from '../../utils/wfPermissions';

export type PolicyModalTab = 'identity' | 'navigation' | 'approvals';

export interface AccessPolicyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onMinimize?: () => void;
  isCreating: boolean;
  editingPolicy: AccessPolicy | null;
  onSavePolicy: (policy: AccessPolicy) => Promise<void> | void;
  isLightMode?: boolean;
  liveLocalUsers?: LocalUser[];
  liveLocalGroups?: LocalGroup[];
  liveAdConfig?: ActiveDirectoryConfig;
  initialTab?: PolicyModalTab;
}

interface PermissionItem {
  key:
    | 'canViewLogs'
    | 'canViewSettings'
    | 'canCheckUpdate'
    | 'canPerformUpdate'
    | 'canExportBackup'
    | 'canImportBackup'
    | 'canSendCommunications'
    | 'canSendAnnouncements'
    | 'canApproveActions';
  labelEn: string;
  labelFa: string;
  descEn: string;
  descFa: string;
  whatEn: string;
  whatFa: string;
  whyEn: string;
  whyFa: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'pages' | 'comms' | 'system';
}

const BASE_PANEL_PERMISSIONS: PermissionItem[] = [
  {
    key: 'canViewLogs',
    labelEn: 'Audit & Logs Center',
    labelFa: 'مرکز ممیزی، لاگ‌ها',
    descEn: 'View login reports, audit events, blocked users/IPs, and email report logs',
    descFa: 'مشاهده گزارش ورود کاربران، کاربران و آی‌پی‌های مسدود شده و گزارش‌های ایمیل',
    whatEn: 'Grants access to the Audit & Logs Center page.',
    whatFa: 'مجوز مشاهده صفحه مرکز ممیزی و لاگ‌ها.',
    whyEn: 'Allows security officers and admins to inspect login history and blocks.',
    whyFa: 'امکان بررسی سوابق ورود کاربران و مسدودسازی‌ها را فراهم می‌کند.',
    icon: ScrollText,
    group: 'pages',
  },
  {
    key: 'canViewSettings',
    labelEn: 'Settings & Administration',
    labelFa: 'تنظیمات و مدیریت سامانه',
    descEn: 'Access system configuration, users, groups, AD/LDAP, RBAC, and portal settings',
    descFa: 'دسترسی به تنظیمات سیستم، کاربران، گروه‌ها، اکتیو دایرکتوری، RBAC و تنظیمات پنل',
    whatEn: 'Controls access to the administration and settings workspace.',
    whatFa: 'کنترل دسترسی به بخش تنظیمات و مدیریت سامانه.',
    whyEn: 'Prevents standard users from changing global security and portal parameters.',
    whyFa: 'از تغییر تنظیمات امنیتی و سراسری توسط کاربران عادی جلوگیری می‌کند.',
    icon: Settings,
    group: 'pages',
  },
  {
    key: 'canSendCommunications',
    labelEn: 'Send Direct / Team Messages',
    labelFa: 'ارسال پیام در مرکز پیام و چت تیمی',
    descEn: 'Allow sending direct messages and participating in team chat channels',
    descFa: 'مجوز ارسال پیام مستقیم و مشارکت در کانال‌های چت تیمی در فوتر و اینباکس',
    whatEn: 'Enables messaging in the Inbox & Notifications Center and Footer Team Chat.',
    whatFa: 'امکان ارسال پیام در مرکز پیام و چت تیمی فوتر را فعال می‌کند.',
    whyEn: 'Supports restricting broadcast-only or read-only auditor accounts.',
    whyFa: 'برای محدود کردن حساب‌های فقط-خواندنی یا ممیزان کاربرد دارد.',
    icon: Bell,
    group: 'comms',
  },
  {
    key: 'canSendAnnouncements',
    labelEn: 'Broadcast Official Announcements',
    labelFa: 'ارسال اطلاعیه‌های عمومی مدیریت',
    descEn: 'Create and broadcast organization-wide official announcements',
    descFa: 'امکان ثبت و ارسال اطلاعیه رسمی برای همه کاربران پنل',
    whatEn: 'Grants permission to send official announcements with delivery tracking.',
    whatFa: 'مجوز ارسال اطلاعیه‌های رسمی همراه با پیگیری خوانده‌شدن.',
    whyEn: 'Prevents unauthorized users from sending system-wide alerts.',
    whyFa: 'از ارسال هشدار و اطلاعیه سراسری توسط افراد غیرمجاز جلوگیری می‌کند.',
    icon: Megaphone,
    group: 'comms',
  },
  {
    key: 'canApproveActions',
    labelEn: 'Two-Step Action Approvals',
    labelFa: 'تأییدیه دو مرحله‌ای عملیات حساس',
    descEn: 'Review, approve, or reject pending approval requests in the queue',
    descFa: 'بررسی، تأیید یا رد درخواست‌های در انتظار در صف تأییدیه‌ها',
    whatEn: 'Authorizes approving or rejecting sensitive workflow requests.',
    whatFa: 'اختیار تأیید یا رد درخواست‌های حساس در صف تأییدیه‌های مرکز پیام.',
    whyEn: 'Enforces segregation of duties between requesters and approvers.',
    whyFa: 'جداسازی وظایف بین درخواست‌کننده و تأییدکننده را تضمین می‌کند.',
    icon: CheckCircle2,
    group: 'comms',
  },
  {
    key: 'canExportBackup',
    labelEn: 'Export System Backup',
    labelFa: 'خروجی و دریافت بکاپ سیستم',
    descEn: 'Generate downloadable or scheduled Disaster Recovery backup packages',
    descFa: 'تولید فایل بکاپ و پکیج بازیابی فاجعه (DR) از اطلاعات پنل',
    whatEn: 'Permits exporting encrypted or plain BasePanel backups.',
    whatFa: 'مجوز استخراج و دانلود فایل پشتیبان BasePanel.',
    whyEn: 'Protects sensitive configuration, users, and policy archives.',
    whyFa: 'از خروجی غیرمجاز اطلاعات کاربران و تنظیمات امنیتی جلوگیری می‌کند.',
    icon: Download,
    group: 'system',
  },
  {
    key: 'canImportBackup',
    labelEn: 'Restore & Import Backup',
    labelFa: 'بازیابی و ریستور نسخه پشتیبان',
    descEn: 'Restore database state from backup archives or safety snapshots',
    descFa: 'بازگردانی دیتابیس از روی فایل بکاپ یا اسنپ‌شات امنیتی',
    whatEn: 'Permits overwriting or merging BasePanel data from a backup file.',
    whatFa: 'مجوز بازگردانی اطلاعات BasePanel از روی فایل پشتیبان.',
    whyEn: 'Critical administrative operation affecting the entire portal state.',
    whyFa: 'عملیات حساس مدیریتی که بر کل وضعیت سامانه اثر می‌گذارد.',
    icon: Upload,
    group: 'system',
  },
  {
    key: 'canCheckUpdate',
    labelEn: 'Check for Panel Updates',
    labelFa: 'بررسی به‌روزرسانی پنل',
    descEn: 'Query the configured release channel for new BasePanel versions',
    descFa: 'بررسی وجود نسخه جدید BasePanel از کانال به‌روزرسانی',
    whatEn: 'Allows checking available BasePanel releases.',
    whatFa: 'امکان بررسی نسخه‌های جدید پنل را می‌دهد.',
    whyEn: 'Separates version visibility from actual update deployment.',
    whyFa: 'مشاهده نسخه جدید را از اجرای واقعی آپدیت تفکیک می‌کند.',
    icon: ArrowUpCircle,
    group: 'system',
  },
  {
    key: 'canPerformUpdate',
    labelEn: 'Install Panel Updates',
    labelFa: 'اجرای به‌روزرسانی پنل',
    descEn: 'Pull updates, install dependencies, rebuild, and configure the update channel',
    descFa: 'دانلود نسخه جدید، نصب وابستگی‌ها، بیلد مجدد و تنظیم کانال به‌روزرسانی',
    whatEn: 'Grants authority to execute BasePanel software updates.',
    whatFa: 'اختیار اجرای به‌روزرسانی نرم‌افزار BasePanel.',
    whyEn: 'Should be restricted strictly to senior administrators.',
    whyFa: 'باید فقط در اختیار مدیران ارشد سیستم باشد.',
    icon: RefreshCw,
    group: 'system',
  },
];

function sanitizeDraft(policy: AccessPolicy): AccessPolicy {
  return {
    ...policy,
    targetScope: 'all',
    targetGroupIds: [],
    targetDeviceIds: [],
    canViewLogs: policy.canViewLogs ?? false,
    canViewSettings: policy.canViewSettings ?? false,
    canCheckUpdate: policy.canCheckUpdate ?? false,
    canPerformUpdate: policy.canPerformUpdate ?? false,
    canExportBackup: policy.canExportBackup ?? false,
    canImportBackup: policy.canImportBackup ?? false,
    canSendCommunications: policy.canSendCommunications ?? true,
    canSendAnnouncements: policy.canSendAnnouncements ?? false,
    canApproveActions: policy.canApproveActions ?? false,
    vamPermissions: policy.vamPermissions ? { ...policy.vamPermissions } : {},
    vamOrganizationIds: Array.isArray(policy.vamOrganizationIds) ? [...policy.vamOrganizationIds] : [],
    vamBuildingIds: Array.isArray(policy.vamBuildingIds) ? [...policy.vamBuildingIds] : [],
    vamDepartmentIds: Array.isArray(policy.vamDepartmentIds) ? [...policy.vamDepartmentIds] : [],
    incPermissions: policy.incPermissions ? { ...policy.incPermissions } : {},
    prkPermissions: policy.prkPermissions ? { ...policy.prkPermissions } : {},
    movPermissions: policy.movPermissions ? { ...policy.movPermissions } : {},
    patPermissions: policy.patPermissions ? { ...policy.patPermissions } : {},
    keyPermissions: policy.keyPermissions ? { ...policy.keyPermissions } : {},
    emgPermissions: policy.emgPermissions ? { ...policy.emgPermissions } : {},
    sccPermissions: policy.sccPermissions ? { ...policy.sccPermissions } : {},
    wfPermissions: policy.wfPermissions ? { ...policy.wfPermissions } : {},
    wfViewScope: policy.wfViewScope ? { ...policy.wfViewScope } : { mode: 'own' },
    wfApprovalScope: policy.wfApprovalScope ? { ...policy.wfApprovalScope } : { canApprove: false, policyAssignedOnly: true },
    wfManagementScope: policy.wfManagementScope ? { ...policy.wfManagementScope } : {},
  };
}

export const AccessPolicyModal: React.FC<AccessPolicyModalProps> = ({
  isOpen,
  onClose,
  onMinimize,
  isCreating,
  editingPolicy: initialPolicy,
  onSavePolicy,
  isLightMode: propIsLightMode,
  liveLocalUsers = [],
  liveLocalGroups = [],
  liveAdConfig,
  initialTab = 'identity',
}) => {
  const { isRtl, isEn } = useLanguage();
  const { dockModal, undockModal } = useModalDock();

  const isLightMode =
    propIsLightMode ??
    (typeof document !== 'undefined' &&
      (document.querySelector('.theme-light') !== null ||
        document.documentElement.classList.contains('light')));

  const [activeTab, setActiveTab] = useState<PolicyModalTab>(initialTab || 'identity');
  const [isMaximized, setIsMaximized] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [subjectSearch, setSubjectSearch] = useState('');
  const [adConfigState, setAdConfigState] = useState<ActiveDirectoryConfig | undefined>(liveAdConfig);
  const [isLoadingAd, setIsLoadingAd] = useState(false);

  const [draftPolicy, setDraftPolicy] = useState<AccessPolicy | null>(() =>
    initialPolicy ? sanitizeDraft(initialPolicy) : null
  );

  useEffect(() => {
    if (isOpen && initialPolicy) {
      setDraftPolicy(sanitizeDraft(initialPolicy));
      setActiveTab(
        initialTab === 'navigation' || initialTab === 'approvals' ? initialTab : 'identity'
      );
      setIsMinimized(false);
      setFormError('');
      setSubjectSearch('');
    }
  }, [isOpen, initialPolicy, initialTab]);

  useEffect(() => {
    if (liveAdConfig) {
      setAdConfigState(liveAdConfig);
    }
  }, [liveAdConfig]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const loadAd = async () => {
      if (adConfigState?.syncedUsers?.length || adConfigState?.syncedGroups?.length) return;
      setIsLoadingAd(true);
      try {
        const res = await fetchActiveDirectoryConfig();
        if (active && res?.config) setAdConfigState(res.config);
      } catch {
        // Optional AD directory lookup
      } finally {
        if (active) setIsLoadingAd(false);
      }
    };
    loadAd();
    return () => {
      active = false;
    };
  }, [isOpen, adConfigState?.syncedUsers?.length, adConfigState?.syncedGroups?.length]);

  useEffect(() => {
    if (!isOpen && draftPolicy) {
      undockModal(`access-policy-${draftPolicy.id || 'new'}`);
    }
  }, [isOpen, draftPolicy, undockModal]);

  const subjectOptions = useMemo(() => {
    if (!draftPolicy) return [];
    const q = subjectSearch.trim().toLowerCase();
    if (draftPolicy.subjectType === 'local_user') {
      return liveLocalUsers
        .map((u) => ({
          id: u.username || u.id,
          name: `${u.fullName || u.username} (${u.username})`,
          sub: u.email || u.role || '',
        }))
        .filter((o) => !q || o.name.toLowerCase().includes(q) || o.id.toLowerCase().includes(q));
    }
    if (draftPolicy.subjectType === 'local_group') {
      return liveLocalGroups
        .map((g) => ({
          id: g.id,
          name: g.name,
          sub: g.description || '',
        }))
        .filter((o) => !q || o.name.toLowerCase().includes(q) || o.id.toLowerCase().includes(q));
    }
    if (draftPolicy.subjectType === 'ad_user') {
      return (adConfigState?.syncedUsers || [])
        .map((u: any) => ({
          id: u.samAccountName || u.dn || u.id || u.username,
          name: u.displayName || u.name || u.samAccountName || u.username,
          sub: u.email || u.dn || '',
        }))
        .filter((o: any) => !q || String(o.name).toLowerCase().includes(q) || String(o.id).toLowerCase().includes(q));
    }
    return (adConfigState?.syncedGroups || [])
      .map((g: any) => ({
        id: g.dn || g.name || g.id,
        name: g.name || g.cn || g.dn,
        sub: g.description || g.dn || '',
      }))
      .filter((o: any) => !q || String(o.name).toLowerCase().includes(q) || String(o.id).toLowerCase().includes(q));
  }, [draftPolicy, subjectSearch, liveLocalUsers, liveLocalGroups, adConfigState]);

  const handleMinimize = () => {
    if (!draftPolicy) return;
    if (onMinimize) {
      onMinimize();
      return;
    }
    const dockId = `access-policy-${draftPolicy.id || 'new'}`;
    setIsMinimized(true);
    dockModal({
      id: dockId,
      labelEn: isCreating ? 'New Access Policy' : `Policy: ${draftPolicy.name || 'Edit'}`,
      labelFa: isCreating ? 'تعریف پالیسی دسترسی' : `پالیسی: ${draftPolicy.name || 'ویرایش'}`,
      badge: 'RBAC',
      category: 'config',
      onRestore: () => setIsMinimized(false),
      onClose: () => {
        setIsMinimized(false);
        onClose();
      },
    });
  };

  const setAllPermissions = (enabled: boolean) => {
    setDraftPolicy((prev) => {
      if (!prev) return prev;
      const next: any = { ...prev };
      for (const perm of BASE_PANEL_PERMISSIONS) {
        next[perm.key] = enabled;
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftPolicy) return;
    if (!draftPolicy.name.trim()) {
      setActiveTab('identity');
      setFormError(isEn ? 'Policy name is required.' : 'نام پالیسی دسترسی الزامی است.');
      return;
    }
    if (!draftPolicy.subjectId.trim()) {
      setActiveTab('identity');
      setFormError(
        isEn ? 'Please select or enter a target subject.' : 'لطفاً کاربر یا گروه هدف را انتخاب کنید.'
      );
      return;
    }

    setFormError('');
    setIsSaving(true);
    try {
      await onSavePolicy(sanitizeDraft(draftPolicy));
    } catch (err: any) {
      setFormError(err?.message || (isEn ? 'Failed to save policy.' : 'خطا در ذخیره پالیسی.'));
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen || !draftPolicy || isMinimized || typeof document === 'undefined') return null;

  const tabsConfig: Array<{
    id: PolicyModalTab;
    labelEn: string;
    labelFa: string;
    icon: React.ComponentType<{ className?: string }>;
    color: string;
  }> = [
    {
      id: 'identity',
      labelEn: 'Identity & Subject',
      labelFa: 'هویت و مخاطب پالیسی',
      icon: ShieldCheck,
      color: 'text-indigo-400',
    },
    {
      id: 'navigation',
      labelEn: 'Pages & Permissions',
      labelFa: 'صفحات و مجوزها',
      icon: Compass,
      color: 'text-cyan-400',
    },
    {
      id: 'approvals',
      labelEn: 'Approval Chain',
      labelFa: 'زنجیره تأیید مراحل',
      icon: Layers,
      color: 'text-amber-400',
    },
  ];

  const groupedPermissions: Array<{
    id: 'pages' | 'comms' | 'system';
    titleEn: string;
    titleFa: string;
  }> = [
    { id: 'pages', titleEn: 'Portal Pages', titleFa: 'صفحات اصلی پنل' },
    { id: 'comms', titleEn: 'Inbox, Chat & Approvals', titleFa: 'مرکز پیام، چت تیمی و تأییدیه‌ها' },
    { id: 'system', titleEn: 'Backup & Panel Updates', titleFa: 'پشتیبان‌گیری و به‌روزرسانی پنل' },
  ];

  const stageCount = (draftPolicy.approvalWorkflowStages || []).length;
  const activePermCount = BASE_PANEL_PERMISSIONS.filter((p) => Boolean((draftPolicy as any)[p.key])).length;

  return createPortal(
    <div
      className="fixed inset-0 z-[99990] flex items-center justify-center p-2 sm:p-4 bg-black/70 backdrop-blur-sm animate-fadeIn"
      dir={isRtl ? 'rtl' : 'ltr'}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose();
      }}
    >
      <div
        className={`flex flex-col border shadow-2xl overflow-hidden transition-all duration-200 ${
          isMaximized
            ? 'w-full h-full max-w-none max-h-none rounded-none'
            : 'w-full max-w-4xl max-h-[90vh] rounded-2xl'
        } ${
          isLightMode
            ? 'bg-slate-50 border-slate-300 text-slate-900'
            : 'bg-slate-900 border-white/15 text-white'
        }`}
      >
        {/* Header */}
        <div
          className={`px-4 py-3 border-b flex items-center justify-between gap-3 shrink-0 ${
            isLightMode ? 'bg-white border-slate-200' : 'bg-slate-950/80 border-white/10'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold truncate">
                {isCreating
                  ? isEn
                    ? 'Create BasePanel Access Policy'
                    : 'تعریف پالیسی دسترسی جدید (RBAC)'
                  : isEn
                  ? `Edit Policy: ${draftPolicy.name}`
                  : `ویرایش پالیسی: ${draftPolicy.name}`}
              </h3>
              <p className={`text-[11px] truncate ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                {isEn
                  ? `${activePermCount}/${BASE_PANEL_PERMISSIONS.length} permissions enabled`
                  : `${activePermCount} از ${BASE_PANEL_PERMISSIONS.length} مجوز فعال`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleMinimize}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
              title={isEn ? 'Minimize' : 'کوچک کردن'}
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setIsMaximized((prev) => !prev)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
              title={isMaximized ? (isEn ? 'Restore' : 'اندازه عادی') : isEn ? 'Maximize' : 'تمام‌صفحه'}
            >
              {isMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
              title={isEn ? 'Close' : 'بستن'}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div
          className={`px-4 pt-2 border-b flex items-center gap-1.5 overflow-x-auto shrink-0 ${
            isLightMode ? 'bg-white border-slate-200' : 'bg-slate-950/50 border-white/10'
          }`}
        >
          {tabsConfig.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${
                  isActive
                    ? isLightMode
                      ? 'border-indigo-600 text-indigo-700 bg-indigo-50/70'
                      : 'border-cyan-400 text-white bg-white/5'
                    : isLightMode
                    ? 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50'
                    : 'border-transparent text-slate-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? tab.color : ''}`} />
                <span>{isEn ? tab.labelEn : tab.labelFa}</span>
                {tab.id === 'approvals' && stageCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-amber-500/20 text-amber-400">
                    {stageCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar">
            {formError && (
              <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-400 text-xs font-medium">
                {formError}
              </div>
            )}

            {activeTab === 'identity' && (
              <div className="space-y-4 animate-fadeIn">
                <div
                  className={`p-4 rounded-xl border space-y-4 ${
                    isLightMode ? 'bg-white border-slate-200' : 'bg-slate-950/60 border-white/10'
                  }`}
                >
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold mb-1.5">
                        {isEn ? 'Policy Name' : 'نام پالیسی دسترسی'} *
                      </label>
                      <input
                        type="text"
                        value={draftPolicy.name}
                        onChange={(e) => setDraftPolicy({ ...draftPolicy, name: e.target.value })}
                        placeholder={isEn ? 'e.g., Security Auditors' : 'مثال: ناظران امنیت و ممیزی'}
                        className={`w-full px-3 py-2 rounded-xl text-xs border focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                          isLightMode
                            ? 'bg-slate-50 border-slate-300 text-slate-900'
                            : 'bg-slate-900 border-white/15 text-white'
                        }`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1.5">
                        {isEn ? 'Priority' : 'اولویت اعمال'}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={1000}
                        value={draftPolicy.priority ?? 10}
                        onChange={(e) =>
                          setDraftPolicy({
                            ...draftPolicy,
                            priority: Math.max(1, parseInt(e.target.value, 10) || 1),
                          })
                        }
                        className={`w-full px-3 py-2 rounded-xl text-xs font-mono border focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                          isLightMode
                            ? 'bg-slate-50 border-slate-300 text-slate-900'
                            : 'bg-slate-900 border-white/15 text-white'
                        }`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1.5">
                      {isEn ? 'Description' : 'توضیحات'}
                    </label>
                    <textarea
                      rows={2}
                      value={draftPolicy.description || ''}
                      onChange={(e) =>
                        setDraftPolicy({ ...draftPolicy, description: e.target.value })
                      }
                      placeholder={
                        isEn
                          ? 'Describe who receives this policy and why...'
                          : 'شرح مختصر هدف و مخاطبان این پالیسی...'
                      }
                      className={`w-full px-3 py-2 rounded-xl text-xs border focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                        isLightMode
                          ? 'bg-slate-50 border-slate-300 text-slate-900'
                          : 'bg-slate-900 border-white/15 text-white'
                      }`}
                    />
                  </div>
                </div>

                {/* Subject Selector */}
                <div
                  className={`p-4 rounded-xl border space-y-3 ${
                    isLightMode ? 'bg-white border-slate-200' : 'bg-slate-950/60 border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold flex items-center gap-2">
                      <Users className="w-4 h-4 text-indigo-400" />
                      <span>{isEn ? 'Assigned User / Group' : 'تخصیص به کاربر یا گروه'}</span>
                    </h4>
                    {isLoadingAd && (
                      <span className="text-[11px] text-slate-400">
                        {isEn ? 'Loading AD...' : 'در حال دریافت AD...'}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { type: 'local_user', labelEn: 'Local User', labelFa: 'کاربر محلی', icon: UserCheck },
                      { type: 'local_group', labelEn: 'Local Group', labelFa: 'گروه محلی', icon: Users },
                      { type: 'ad_user', labelEn: 'AD User', labelFa: 'کاربر AD', icon: UserCheck },
                      { type: 'ad_group', labelEn: 'AD Group', labelFa: 'گروه AD', icon: Users },
                    ].map((item) => {
                      const ItemIcon = item.icon;
                      const selected = draftPolicy.subjectType === item.type;
                      return (
                        <button
                          key={item.type}
                          type="button"
                          onClick={() =>
                            setDraftPolicy({
                              ...draftPolicy,
                              subjectType: item.type as AccessPolicy['subjectType'],
                              subjectId: '',
                              subjectName: '',
                            })
                          }
                          className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                            selected
                              ? 'bg-indigo-600/20 border-indigo-500/60 text-indigo-300'
                              : isLightMode
                              ? 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                              : 'bg-slate-900 border-white/10 text-slate-400 hover:text-white'
                          }`}
                        >
                          <ItemIcon className="w-3.5 h-3.5" />
                          <span>{isEn ? item.labelEn : item.labelFa}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 left-3 rtl:left-auto rtl:right-3 text-slate-400" />
                    <input
                      type="text"
                      value={subjectSearch}
                      onChange={(e) => setSubjectSearch(e.target.value)}
                      placeholder={
                        isEn ? 'Search users or groups...' : 'جستجو در کاربران یا گروه‌ها...'
                      }
                      className={`w-full pl-9 pr-3 rtl:pl-3 rtl:pr-9 py-2 rounded-xl text-xs border focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                        isLightMode
                          ? 'bg-slate-50 border-slate-300 text-slate-900'
                          : 'bg-slate-900 border-white/15 text-white'
                      }`}
                    />
                  </div>

                  <div className="max-h-44 overflow-y-auto space-y-1.5 custom-scrollbar">
                    {subjectOptions.map((opt) => {
                      const active = draftPolicy.subjectId === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setDraftPolicy({
                              ...draftPolicy,
                              subjectId: opt.id,
                              subjectName: opt.name,
                            })
                          }
                          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs border transition cursor-pointer ${
                            isRtl ? 'text-right' : 'text-left'
                          } ${
                            active
                              ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300 font-semibold'
                              : isLightMode
                              ? 'bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-800'
                              : 'bg-slate-900/70 border-white/10 hover:bg-white/5 text-slate-300'
                          }`}
                        >
                          <span className="truncate">{opt.name}</span>
                          <span className="text-[10px] font-mono text-slate-400 shrink-0 truncate max-w-[40%]">
                            {opt.sub || opt.id}
                          </span>
                        </button>
                      );
                    })}
                    {subjectOptions.length === 0 && (
                      <div className="p-3 text-center text-[11px] text-slate-400">
                        {isEn
                          ? 'No matching directory entries found. You can enter a Subject ID manually below.'
                          : 'موردی یافت نشد. می‌توانید شناسه مخاطب را به صورت دستی در کادر زیر وارد کنید.'}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-[11px] font-semibold mb-1 text-slate-400">
                        {isEn ? 'Subject ID' : 'شناسه مخاطب (Subject ID)'}
                      </label>
                      <input
                        type="text"
                        value={draftPolicy.subjectId}
                        onChange={(e) =>
                          setDraftPolicy({ ...draftPolicy, subjectId: e.target.value })
                        }
                        className={`w-full px-3 py-1.5 rounded-lg text-xs font-mono border ${
                          isLightMode
                            ? 'bg-slate-50 border-slate-300 text-slate-900'
                            : 'bg-slate-900 border-white/15 text-white'
                        }`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold mb-1 text-slate-400">
                        {isEn ? 'Display Name' : 'نام نمایشی'}
                      </label>
                      <input
                        type="text"
                        value={draftPolicy.subjectName || ''}
                        onChange={(e) =>
                          setDraftPolicy({ ...draftPolicy, subjectName: e.target.value })
                        }
                        className={`w-full px-3 py-1.5 rounded-lg text-xs border ${
                          isLightMode
                            ? 'bg-slate-50 border-slate-300 text-slate-900'
                            : 'bg-slate-900 border-white/15 text-white'
                        }`}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'navigation' && (
              <div className="space-y-4 animate-fadeIn">
                <div className="flex items-center justify-between gap-2">
                  <p className={`text-xs ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                    {isEn
                      ? 'Configure access exclusively for active BasePanel pages and capabilities.'
                      : 'دسترسی‌ها را صرفاً برای صفحات و امکانات فعال در BasePanel تنظیم کنید.'}
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setAllPermissions(true)}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 transition cursor-pointer"
                    >
                      {isEn ? 'Allow All' : 'فعال کردن همه'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAllPermissions(false)}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-white/5 text-slate-400 border border-white/10 hover:text-white transition cursor-pointer"
                    >
                      {isEn ? 'Clear All' : 'غیرفعال کردن همه'}
                    </button>
                  </div>
                </div>

                {groupedPermissions.map((grp) => {
                  const items = BASE_PANEL_PERMISSIONS.filter((p) => p.group === grp.id);
                  return (
                    <div
                      key={grp.id}
                      className={`p-4 rounded-xl border space-y-3 ${
                        isLightMode ? 'bg-white border-slate-200' : 'bg-slate-950/60 border-white/10'
                      }`}
                    >
                      <h4 className="text-xs font-bold text-cyan-400">
                        {isEn ? grp.titleEn : grp.titleFa}
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {items.map((item) => {
                          const Icon = item.icon;
                          const checked = Boolean((draftPolicy as any)[item.key]);
                          return (
                            <label
                              key={item.key}
                              className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition select-none ${
                                checked
                                  ? isLightMode
                                    ? 'bg-indigo-50 border-indigo-300 text-indigo-900'
                                    : 'bg-indigo-500/15 border-indigo-500/40 text-indigo-100'
                                  : isLightMode
                                  ? 'bg-slate-50 border-slate-200 text-slate-500'
                                  : 'bg-slate-900/60 border-white/10 text-slate-400'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setDraftPolicy({
                                    ...draftPolicy,
                                    [item.key]: e.target.checked,
                                  })
                                }
                                className="w-4 h-4 mt-0.5 accent-indigo-500 rounded shrink-0"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="flex items-center gap-1.5 text-xs font-bold truncate">
                                    <Icon className="w-3.5 h-3.5 shrink-0" />
                                    <span className="truncate">
                                      {isEn ? item.labelEn : item.labelFa}
                                    </span>
                                  </span>
                                  <FieldInfoTooltip
                                    title={isEn ? item.labelEn : item.labelFa}
                                    whatIsIt={isEn ? item.whatEn : item.whatFa}
                                    whyNeeded={isEn ? item.whyEn : item.whyFa}
                                    practicalExample={
                                      isEn
                                        ? 'Enabled for administrators and trusted operators.'
                                        : 'مناسب برای مدیران و کاربران مورد اعتماد.'
                                    }
                                    isEn={isEn}
                                    isLightMode={isLightMode}
                                  />
                                </div>
                                <div
                                  className={`text-[10px] mt-1 ${
                                    isLightMode ? 'text-slate-600' : 'text-slate-400'
                                  }`}
                                >
                                  {isEn ? item.descEn : item.descFa}
                                </div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {/* Phase 2: Visitor & Access Management RBAC Matrix */}
                <div
                  className={`p-4 rounded-xl border space-y-3 ${
                    isLightMode ? 'bg-white border-slate-200' : 'bg-slate-950/60 border-white/10'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-emerald-400">
                      {isEn
                        ? 'Phase 2: Visitor & Access Management Permissions'
                        : 'فاز ۲: دسترسی‌های مدیریت مراجعان و تردد'}
                    </h4>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const all: Record<string, boolean> = {};
                          VAM_PERMISSIONS_CATALOG.forEach((p) => { all[p.key] = true; });
                          setDraftPolicy({ ...draftPolicy, vamPermissions: all as any });
                        }}
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 cursor-pointer"
                      >
                        {isEn ? 'Allow All' : 'همه'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraftPolicy({ ...draftPolicy, vamPermissions: {} })}
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white/5 text-slate-400 border border-white/10 cursor-pointer"
                      >
                        {isEn ? 'Clear' : 'پاک‌سازی'}
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                    {VAM_PERMISSIONS_CATALOG.map((perm) => {
                      const checked = Boolean(draftPolicy.vamPermissions?.[perm.key]);
                      return (
                        <label
                          key={perm.key}
                          className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer text-[11px] ${
                            checked
                              ? isLightMode
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                                : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-100'
                              : isLightMode
                              ? 'bg-slate-50 border-slate-200 text-slate-600'
                              : 'bg-slate-900/60 border-white/10 text-slate-400'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setDraftPolicy({
                                ...draftPolicy,
                                vamPermissions: {
                                  ...(draftPolicy.vamPermissions || {}),
                                  [perm.key]: e.target.checked,
                                },
                              })
                            }
                            className="w-3.5 h-3.5 mt-0.5 accent-emerald-500 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{isEn ? perm.labelEn : perm.labelFa}</div>
                            <div className="font-mono text-[9px] text-slate-500 truncate">{perm.key}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Phase 3: Incident Management & Occurrence Logbook RBAC Matrix */}
                <div
                  className={`p-4 rounded-xl border space-y-3 ${
                    isLightMode ? 'bg-white border-slate-200' : 'bg-slate-950/60 border-white/10'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-rose-400">
                      {isEn
                        ? 'Phase 3: Incident Management & Occurrence Logbook Permissions'
                        : 'فاز ۳: دسترسی‌های مدیریت حوادث و دفتر وقایع'}
                    </h4>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const all: Record<string, boolean> = {};
                          INC_PERMISSIONS_CATALOG.forEach((p) => { all[p.key] = true; });
                          setDraftPolicy({ ...draftPolicy, incPermissions: all as any });
                        }}
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30 cursor-pointer"
                      >
                        {isEn ? 'Allow All' : 'همه'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraftPolicy({ ...draftPolicy, incPermissions: {} })}
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white/5 text-slate-400 border border-white/10 cursor-pointer"
                      >
                        {isEn ? 'Clear' : 'پاک‌سازی'}
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                    {INC_PERMISSIONS_CATALOG.map((perm) => {
                      const checked = Boolean(draftPolicy.incPermissions?.[perm.key]);
                      return (
                        <label
                          key={perm.key}
                          className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer text-[11px] ${
                            checked
                              ? isLightMode
                                ? 'bg-rose-50 border-rose-300 text-rose-900'
                                : 'bg-rose-500/15 border-rose-500/40 text-rose-100'
                              : isLightMode
                              ? 'bg-slate-50 border-slate-200 text-slate-600'
                              : 'bg-slate-900/60 border-white/10 text-slate-400'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setDraftPolicy({
                                ...draftPolicy,
                                incPermissions: {
                                  ...(draftPolicy.incPermissions || {}),
                                  [perm.key]: e.target.checked,
                                },
                              })
                            }
                            className="w-3.5 h-3.5 mt-0.5 accent-rose-500 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{isEn ? perm.labelEn : perm.labelFa}</div>
                            <div className="font-mono text-[9px] text-slate-500 truncate">{perm.key}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Phase 4: Parking Management Permissions */}
                <div
                  className={`p-4 rounded-xl border space-y-3 ${
                    isLightMode ? 'bg-white border-slate-200' : 'bg-slate-950/60 border-white/10'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-teal-400">
                      {isEn
                        ? 'Phase 4: Parking Management Permissions'
                        : 'فاز ۴: دسترسی‌های مدیریت پارکینگ'}
                    </h4>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const all: Record<string, boolean> = {};
                          PRK_PERMISSIONS_CATALOG.forEach((p) => { all[p.key] = true; });
                          setDraftPolicy({ ...draftPolicy, prkPermissions: all as any });
                        }}
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-teal-500/15 text-teal-400 border border-teal-500/30 cursor-pointer"
                      >
                        {isEn ? 'Allow All' : 'همه'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraftPolicy({ ...draftPolicy, prkPermissions: {} })}
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white/5 text-slate-400 border border-white/10 cursor-pointer"
                      >
                        {isEn ? 'Clear' : 'پاک‌سازی'}
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                    {PRK_PERMISSIONS_CATALOG.map((perm) => {
                      const checked = Boolean(draftPolicy.prkPermissions?.[perm.key]);
                      return (
                        <label
                          key={perm.key}
                          className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer text-[11px] ${
                            checked
                              ? isLightMode
                                ? 'bg-teal-50 border-teal-300 text-teal-900'
                                : 'bg-teal-500/15 border-teal-500/40 text-teal-100'
                              : isLightMode
                              ? 'bg-slate-50 border-slate-200 text-slate-600'
                              : 'bg-slate-900/60 border-white/10 text-slate-400'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setDraftPolicy({
                                ...draftPolicy,
                                prkPermissions: {
                                  ...(draftPolicy.prkPermissions || {}),
                                  [perm.key]: e.target.checked,
                                },
                              })
                            }
                            className="w-3.5 h-3.5 mt-0.5 accent-teal-500 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{isEn ? perm.labelEn : perm.labelFa}</div>
                            <div className="font-mono text-[9px] text-slate-500 truncate">{perm.key}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Phase 4: Material Movement Permissions */}
                <div
                  className={`p-4 rounded-xl border space-y-3 ${
                    isLightMode ? 'bg-white border-slate-200' : 'bg-slate-950/60 border-white/10'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-violet-400">
                      {isEn
                        ? 'Phase 4: Material Movement & Chain of Custody Permissions'
                        : 'فاز ۴: دسترسی‌های ورود، خروج و جابجایی کالا'}
                    </h4>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const all: Record<string, boolean> = {};
                          MOV_PERMISSIONS_CATALOG.forEach((p) => { all[p.key] = true; });
                          setDraftPolicy({ ...draftPolicy, movPermissions: all as any });
                        }}
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-violet-500/15 text-violet-400 border border-violet-500/30 cursor-pointer"
                      >
                        {isEn ? 'Allow All' : 'همه'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraftPolicy({ ...draftPolicy, movPermissions: {} })}
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white/5 text-slate-400 border border-white/10 cursor-pointer"
                      >
                        {isEn ? 'Clear' : 'پاک‌سازی'}
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                    {MOV_PERMISSIONS_CATALOG.map((perm) => {
                      const checked = Boolean(draftPolicy.movPermissions?.[perm.key]);
                      return (
                        <label
                          key={perm.key}
                          className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer text-[11px] ${
                            checked
                              ? isLightMode
                                ? 'bg-violet-50 border-violet-300 text-violet-900'
                                : 'bg-violet-500/15 border-violet-500/40 text-violet-100'
                              : isLightMode
                              ? 'bg-slate-50 border-slate-200 text-slate-600'
                              : 'bg-slate-900/60 border-white/10 text-slate-400'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setDraftPolicy({
                                ...draftPolicy,
                                movPermissions: {
                                  ...(draftPolicy.movPermissions || {}),
                                  [perm.key]: e.target.checked,
                                },
                              })
                            }
                            className="w-3.5 h-3.5 mt-0.5 accent-violet-500 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{isEn ? perm.labelEn : perm.labelFa}</div>
                            <div className="font-mono text-[9px] text-slate-500 truncate">{perm.key}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Phase 5: Patrol Management Permissions */}
                <div
                  className={`p-4 rounded-xl border space-y-3 ${
                    isLightMode ? 'bg-white border-slate-200' : 'bg-slate-950/60 border-white/10'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-sky-400">
                      {isEn
                        ? 'Phase 5: Patrol Management Permissions'
                        : 'فاز ۵: دسترسی‌های مدیریت گشت و نگهبانی'}
                    </h4>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const all: Record<string, boolean> = {};
                          PAT_PERMISSIONS_CATALOG.forEach((p) => { all[p.key] = true; });
                          setDraftPolicy({ ...draftPolicy, patPermissions: all as any });
                        }}
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-500/15 text-sky-400 border border-sky-500/30 cursor-pointer"
                      >
                        {isEn ? 'Allow All' : 'همه'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraftPolicy({ ...draftPolicy, patPermissions: {} })}
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white/5 text-slate-400 border border-white/10 cursor-pointer"
                      >
                        {isEn ? 'Clear' : 'پاک‌سازی'}
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                    {PAT_PERMISSIONS_CATALOG.map((perm) => {
                      const checked = Boolean(draftPolicy.patPermissions?.[perm.key]);
                      return (
                        <label
                          key={perm.key}
                          className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer text-[11px] ${
                            checked
                              ? isLightMode
                                ? 'bg-sky-50 border-sky-300 text-sky-900'
                                : 'bg-sky-500/15 border-sky-500/40 text-sky-100'
                              : isLightMode
                              ? 'bg-slate-50 border-slate-200 text-slate-600'
                              : 'bg-slate-900/60 border-white/10 text-slate-400'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setDraftPolicy({
                                ...draftPolicy,
                                patPermissions: {
                                  ...(draftPolicy.patPermissions || {}),
                                  [perm.key]: e.target.checked,
                                },
                              })
                            }
                            className="w-3.5 h-3.5 mt-0.5 accent-sky-500 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{isEn ? perm.labelEn : perm.labelFa}</div>
                            <div className="font-mono text-[9px] text-slate-500 truncate">{perm.key}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Phase 5: Key Management Permissions */}
                <div
                  className={`p-4 rounded-xl border space-y-3 ${
                    isLightMode ? 'bg-white border-slate-200' : 'bg-slate-950/60 border-white/10'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-amber-400">
                      {isEn
                        ? 'Phase 5: Key Management Permissions'
                        : 'فاز ۵: دسترسی‌های مدیریت کلیدها'}
                    </h4>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const all: Record<string, boolean> = {};
                          KEY_PERMISSIONS_CATALOG.forEach((p) => { all[p.key] = true; });
                          setDraftPolicy({ ...draftPolicy, keyPermissions: all as any });
                        }}
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30 cursor-pointer"
                      >
                        {isEn ? 'Allow All' : 'همه'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraftPolicy({ ...draftPolicy, keyPermissions: {} })}
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white/5 text-slate-400 border border-white/10 cursor-pointer"
                      >
                        {isEn ? 'Clear' : 'پاک‌سازی'}
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                    {KEY_PERMISSIONS_CATALOG.map((perm) => {
                      const checked = Boolean(draftPolicy.keyPermissions?.[perm.key]);
                      return (
                        <label
                          key={perm.key}
                          className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer text-[11px] ${
                            checked
                              ? isLightMode
                                ? 'bg-amber-50 border-amber-300 text-amber-900'
                                : 'bg-amber-500/15 border-amber-500/40 text-amber-100'
                              : isLightMode
                              ? 'bg-slate-50 border-slate-200 text-slate-600'
                              : 'bg-slate-900/60 border-white/10 text-slate-400'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setDraftPolicy({
                                ...draftPolicy,
                                keyPermissions: {
                                  ...(draftPolicy.keyPermissions || {}),
                                  [perm.key]: e.target.checked,
                                },
                              })
                            }
                            className="w-3.5 h-3.5 mt-0.5 accent-amber-500 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{isEn ? perm.labelEn : perm.labelFa}</div>
                            <div className="font-mono text-[9px] text-slate-500 truncate">{perm.key}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Phase 6: Emergency Management Permissions */}
                <div className="space-y-2.5 pt-4 border-t border-white/10">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-rose-400">
                      {isEn
                        ? 'Phase 6: Emergency Management Permissions'
                        : 'فاز ۶: دسترسی‌های مدیریت بحران و آمادگی اضطراری'}
                    </h4>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const all: Record<string, boolean> = {};
                          EMG_PERMISSIONS_CATALOG.forEach((p) => { all[p.key] = true; });
                          setDraftPolicy({ ...draftPolicy, emgPermissions: all as any });
                        }}
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30 cursor-pointer"
                      >
                        {isEn ? 'Allow All' : 'همه'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraftPolicy({ ...draftPolicy, emgPermissions: {} })}
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white/5 text-slate-400 border border-white/10 cursor-pointer"
                      >
                        {isEn ? 'Clear' : 'پاک‌سازی'}
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                    {EMG_PERMISSIONS_CATALOG.map((perm) => {
                      const checked = Boolean(draftPolicy.emgPermissions?.[perm.key]);
                      return (
                        <label
                          key={perm.key}
                          className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer text-[11px] ${
                            checked
                              ? isLightMode
                                ? 'bg-rose-50 border-rose-300 text-rose-900'
                                : 'bg-rose-500/15 border-rose-500/40 text-rose-100'
                              : isLightMode
                              ? 'bg-slate-50 border-slate-200 text-slate-600'
                              : 'bg-slate-900/60 border-white/10 text-slate-400'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setDraftPolicy({
                                ...draftPolicy,
                                emgPermissions: {
                                  ...(draftPolicy.emgPermissions || {}),
                                  [perm.key]: e.target.checked,
                                },
                              })
                            }
                            className="w-3.5 h-3.5 mt-0.5 accent-rose-500 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{isEn ? perm.labelEn : perm.labelFa}</div>
                            <div className="font-mono text-[9px] text-slate-500 truncate">{perm.key}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Phase 7: Security Command Center & AI Permissions */}
                <div className="space-y-2.5 pt-4 border-t border-white/10">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-cyan-400">
                      {isEn
                        ? 'Phase 7: Security Command Center & AI Permissions'
                        : 'فاز ۷: دسترسی‌های مرکز فرماندهی امنیت و هوش مصنوعی'}
                    </h4>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const all: Record<string, boolean> = {};
                          SCC_PERMISSIONS_CATALOG.forEach((p) => { all[p.key] = true; });
                          setDraftPolicy({ ...draftPolicy, sccPermissions: all as any });
                        }}
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 cursor-pointer"
                      >
                        {isEn ? 'Allow All' : 'همه'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraftPolicy({ ...draftPolicy, sccPermissions: {} })}
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white/5 text-slate-400 border border-white/10 cursor-pointer"
                      >
                        {isEn ? 'Clear' : 'پاک‌سازی'}
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                    {SCC_PERMISSIONS_CATALOG.map((perm) => {
                      const checked = Boolean(draftPolicy.sccPermissions?.[perm.key]);
                      return (
                        <label
                          key={perm.key}
                          className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer text-[11px] ${
                            checked
                              ? isLightMode
                                ? 'bg-cyan-50 border-cyan-300 text-cyan-900'
                                : 'bg-cyan-500/15 border-cyan-500/40 text-cyan-100'
                              : isLightMode
                              ? 'bg-slate-50 border-slate-200 text-slate-600'
                              : 'bg-slate-900/60 border-white/10 text-slate-400'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setDraftPolicy({
                                ...draftPolicy,
                                sccPermissions: {
                                  ...(draftPolicy.sccPermissions || {}),
                                  [perm.key]: e.target.checked,
                                },
                              })
                            }
                            className="w-3.5 h-3.5 mt-0.5 accent-cyan-500 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{isEn ? perm.labelEn : perm.labelFa}</div>
                            <div className="font-mono text-[9px] text-slate-500 truncate">{perm.key}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Phase 1 Foundational Extension: Workflow Engine, Approval & Independent Scopes */}
                <div className="pt-4 border-t border-white/10 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-indigo-400">
                      {isEn
                        ? 'Unified Workflow Engine, Approval & Independent Scopes'
                        : 'موتور گردش کار یکپارچه، تاییدها و محدوده‌های مستقل'}
                    </h4>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const all: Record<string, boolean> = {};
                          WF_PERMISSIONS_CATALOG.forEach((p) => { all[p.key] = true; });
                          setDraftPolicy({
                            ...draftPolicy,
                            wfPermissions: all as any,
                            wfViewScope: { mode: 'all' },
                            wfApprovalScope: { canApprove: true, policyAssignedOnly: false },
                          });
                        }}
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-500/15 text-indigo-400 border border-indigo-500/30 cursor-pointer"
                      >
                        {isEn ? 'Allow All' : 'همه'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftPolicy({
                            ...draftPolicy,
                            wfPermissions: {},
                            wfViewScope: { mode: 'own' },
                            wfApprovalScope: { canApprove: false, policyAssignedOnly: true },
                          })
                        }
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white/5 text-slate-400 border border-white/10 cursor-pointer"
                      >
                        {isEn ? 'Clear' : 'پاک‌سازی'}
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 rounded-lg border border-indigo-500/20 bg-indigo-500/5">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-300 mb-1">
                        {isEn ? 'View Scope (does NOT grant approval)' : 'محدوده مشاهده (مجوز تایید ایجاد نمی‌کند)'}
                      </label>
                      <select
                        value={draftPolicy.wfViewScope?.mode || 'own'}
                        onChange={(e) =>
                          setDraftPolicy({
                            ...draftPolicy,
                            wfViewScope: { ...(draftPolicy.wfViewScope || { mode: 'own' }), mode: e.target.value as any },
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-white text-[11px]"
                      >
                        <option value="own">{isEn ? 'Own requests only' : 'فقط درخواست‌های خود'}</option>
                        <option value="department">{isEn ? 'Own department' : 'دپارتمان خود'}</option>
                        <option value="building">{isEn ? 'Assigned buildings' : 'ساختمان‌های مجاز'}</option>
                        <option value="all">{isEn ? 'All requests (read-only)' : 'همه درخواست‌ها (فقط خواندنی)'}</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-300 mb-1">
                        {isEn ? 'Approval Scope (independent from View)' : 'محدوده تایید (مستقل از مشاهده)'}
                      </label>
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <label className="flex items-center gap-1.5 text-[11px] text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(draftPolicy.wfApprovalScope?.canApprove)}
                            onChange={(e) =>
                              setDraftPolicy({
                                ...draftPolicy,
                                wfApprovalScope: {
                                  ...(draftPolicy.wfApprovalScope || { policyAssignedOnly: true }),
                                  canApprove: e.target.checked,
                                },
                              })
                            }
                            className="w-3.5 h-3.5 accent-indigo-500"
                          />
                          <span>{isEn ? 'Can Approve' : 'مجاز به تایید'}</span>
                        </label>
                        <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={!draftPolicy.wfApprovalScope?.canApprove}
                            checked={draftPolicy.wfApprovalScope?.policyAssignedOnly !== false}
                            onChange={(e) =>
                              setDraftPolicy({
                                ...draftPolicy,
                                wfApprovalScope: {
                                  ...(draftPolicy.wfApprovalScope || { canApprove: true }),
                                  policyAssignedOnly: e.target.checked,
                                },
                              })
                            }
                            className="w-3.5 h-3.5 accent-indigo-500"
                          />
                          <span>{isEn ? 'Policy-assigned stages only' : 'فقط مراحل منتسب‌شده توسط سیاست'}</span>
                        </label>
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                    {WF_PERMISSIONS_CATALOG.map((perm) => {
                      const checked = Boolean(draftPolicy.wfPermissions?.[perm.key]);
                      return (
                        <label
                          key={perm.key}
                          className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer text-[11px] ${
                            checked
                              ? isLightMode
                                ? 'bg-indigo-50 border-indigo-300 text-indigo-900'
                                : 'bg-indigo-500/15 border-indigo-500/40 text-indigo-100'
                              : isLightMode
                              ? 'bg-slate-50 border-slate-200 text-slate-600'
                              : 'bg-slate-900/60 border-white/10 text-slate-400'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setDraftPolicy({
                                ...draftPolicy,
                                wfPermissions: {
                                  ...(draftPolicy.wfPermissions || {}),
                                  [perm.key]: e.target.checked,
                                },
                              })
                            }
                            className="w-3.5 h-3.5 mt-0.5 accent-indigo-500 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{isEn ? perm.labelEn : perm.labelFa}</div>
                            <div className="font-mono text-[9px] text-slate-500 truncate">{perm.key}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'approvals' && (
              <div className="space-y-4 animate-fadeIn">
                <ApprovalChainBuilder
                  stages={draftPolicy.approvalWorkflowStages || []}
                  onChange={(stages) =>
                    setDraftPolicy((prev) =>
                      prev ? { ...prev, approvalWorkflowStages: stages } : prev
                    )
                  }
                  requireApprovalCount={draftPolicy.canApproveActions ? 1 : 0}
                  isEn={isEn}
                  isLightMode={Boolean(isLightMode)}
                  liveLocalUsers={liveLocalUsers}
                  liveLocalGroups={liveLocalGroups}
                  liveAdConfig={adConfigState}
                  currentPolicy={draftPolicy}
                />
              </div>
            )}
          </div>

          {/* Footer */}
          <div
            className={`px-4 py-3 border-t flex items-center justify-between gap-3 shrink-0 ${
              isLightMode ? 'bg-white border-slate-200' : 'bg-slate-950/90 border-white/10'
            }`}
          >
            <span className="text-[11px] text-slate-400">
              {isEn
                ? `Active Tab: ${tabsConfig.find((t) => t.id === activeTab)?.labelEn}`
                : `بخش فعال: ${tabsConfig.find((t) => t.id === activeTab)?.labelFa}`}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  isLightMode
                    ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {isEn ? 'Cancel' : 'انصراف'}
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-2 transition shadow-lg shadow-indigo-600/30 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>
                  {isSaving
                    ? isEn
                      ? 'Saving...'
                      : 'در حال ذخیره‌سازی...'
                    : isEn
                    ? 'Save Policy'
                    : 'ثبت و ذخیره پالیسی'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
