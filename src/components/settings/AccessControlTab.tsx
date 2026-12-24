import React, { useState, useMemo, useEffect } from 'react';
import {
  ShieldCheck,
  Plus,
  Search,
  Edit,
  Trash2,
  Copy,
  Users,
  UserCheck,
  CheckCircle2,
  XCircle,
  Layers,
  LayoutGrid,
  List,
  Table2,
  ScrollText,
  Settings,
  Download,
  Upload,
  Bell,
  Megaphone,
  ArrowUpCircle,
  RefreshCw,
} from 'lucide-react';
import {
  AccessPolicy,
  ActiveDirectoryConfig,
  LocalUser,
  LocalGroup,
} from '../../types';
import { AccessPolicyModal, PolicyModalTab } from './AccessPolicyModal';
import {
  loadLocalUsers,
  loadLocalGroups,
  syncLocalUsersFromDatabase,
  syncLocalGroupsFromDatabase,
  syncActiveDirectoryConfigFromDatabase,
} from '../../services/settingsStorage';
import { logPortalEvent } from '../../services/auditLogger';
import { useLanguage } from '../../i18n';

export type PolicyViewMode = 'list' | 'table' | 'grid';

export interface PolicyVisibleColumns {
  policy: boolean;
  subject: boolean;
  priority: boolean;
  views: boolean;
  comms: boolean;
  system: boolean;
  approvals: boolean;
  actions: boolean;
}

export const DEFAULT_POLICY_COLUMNS: PolicyVisibleColumns = {
  policy: true,
  subject: true,
  priority: true,
  views: true,
  comms: true,
  system: true,
  approvals: true,
  actions: true,
};

export const POLICY_COLUMN_ITEMS: {
  key: keyof PolicyVisibleColumns;
  labelEn: string;
  labelFa: string;
}[] = [
  { key: 'policy', labelEn: 'Policy & Role', labelFa: 'نام و توضیحات پالیسی' },
  { key: 'subject', labelEn: 'Identity & Members', labelFa: 'هویت و اعضا' },
  { key: 'priority', labelEn: 'Priority', labelFa: 'اولویت' },
  { key: 'views', labelEn: 'Portal Pages', labelFa: 'صفحات پنل' },
  { key: 'comms', labelEn: 'Inbox & Approvals', labelFa: 'مرکز پیام و تأییدیه‌ها' },
  { key: 'system', labelEn: 'Backup & Updates', labelFa: 'بکاپ و به‌روزرسانی' },
  { key: 'approvals', labelEn: 'Approval Chain', labelFa: 'زنجیره تأیید' },
  { key: 'actions', labelEn: 'Actions', labelFa: 'عملیات' },
];

interface AccessControlTabProps {
  policies: AccessPolicy[];
  adConfig: ActiveDirectoryConfig;
  onSavePolicies: (policies: AccessPolicy[]) => Promise<void> | void;
  activeSimulatedPolicyId: string;
  onSelectSimulatedPolicy: (id: string) => void;
  localUsers?: LocalUser[];
  localGroups?: LocalGroup[];
  isLightMode?: boolean;
}

const BASE_PERM_KEYS = [
  'canViewLogs',
  'canViewSettings',
  'canSendCommunications',
  'canSendAnnouncements',
  'canApproveActions',
  'canExportBackup',
  'canImportBackup',
  'canCheckUpdate',
  'canPerformUpdate',
] as const;

export const AccessControlTab: React.FC<AccessControlTabProps> = ({
  policies,
  adConfig,
  onSavePolicies,
  activeSimulatedPolicyId,
  onSelectSimulatedPolicy,
  localUsers: localUsersProp,
  localGroups: localGroupsProp,
  isLightMode: propIsLightMode,
}) => {
  const { isRtl, isEn } = useLanguage();
  const isLight = Boolean(
    propIsLightMode ||
      (typeof document !== 'undefined' &&
        (document.body.classList.contains('theme-light') ||
          document.documentElement.classList.contains('light')))
  );

  const [editingPolicy, setEditingPolicy] = useState<AccessPolicy | null>(null);
  const [editingInitialTab, setEditingInitialTab] = useState<PolicyModalTab>('identity');
  const [isCreating, setIsCreating] = useState(false);
  const [isPolicyModalOpen, setIsPolicyModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<'all' | 'local_user' | 'local_group' | 'ad_user' | 'ad_group'>('all');
  const [viewMode, setViewMode] = useState<PolicyViewMode>(() => {
    try {
      const saved = localStorage.getItem('basepanel_rbac_view_mode');
      if (saved === 'list' || saved === 'table' || saved === 'grid') return saved;
    } catch {}
    return 'list';
  });

  const [liveLocalUsers, setLiveLocalUsers] = useState<LocalUser[]>(() => localUsersProp || loadLocalUsers());
  const [liveLocalGroups, setLiveLocalGroups] = useState<LocalGroup[]>(() => localGroupsProp || loadLocalGroups());
  const [liveAdConfig, setLiveAdConfig] = useState<ActiveDirectoryConfig>(adConfig);

  useEffect(() => {
    if (localUsersProp?.length) setLiveLocalUsers(localUsersProp);
  }, [localUsersProp]);

  useEffect(() => {
    if (localGroupsProp?.length) setLiveLocalGroups(localGroupsProp);
  }, [localGroupsProp]);

  useEffect(() => {
    if (adConfig) setLiveAdConfig(adConfig);
  }, [adConfig]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [u, g, ad] = await Promise.all([
        syncLocalUsersFromDatabase().catch(() => null),
        syncLocalGroupsFromDatabase().catch(() => null),
        syncActiveDirectoryConfigFromDatabase().catch(() => null),
      ]);
      if (!mounted) return;
      if (Array.isArray(u)) setLiveLocalUsers(u);
      if (Array.isArray(g)) setLiveLocalGroups(g);
      if (ad) setLiveAdConfig(ad);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const handleSetViewMode = (mode: PolicyViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem('basepanel_rbac_view_mode', mode);
    } catch {}
  };

  const filteredPolicies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...policies]
      .sort((a, b) => (b.priority || 0) - (a.priority || 0))
      .filter((p) => {
        if (subjectFilter !== 'all' && p.subjectType !== subjectFilter) return false;
        if (!q) return true;
        return (
          String(p.name || '').toLowerCase().includes(q) ||
          String(p.description || '').toLowerCase().includes(q) ||
          String(p.subjectName || '').toLowerCase().includes(q) ||
          String(p.subjectId || '').toLowerCase().includes(q)
        );
      });
  }, [policies, searchQuery, subjectFilter]);

  const handleStartCreate = () => {
    const firstGroup = liveLocalGroups[0];
    const newPolicy: AccessPolicy = {
      id: `policy-${Date.now()}`,
      name: '',
      description: '',
      isBuiltin: false,
      priority: 20,
      subjectType: 'local_group',
      subjectId: firstGroup?.id || '',
      subjectName: firstGroup?.name || '',
      targetScope: 'all',
      targetGroupIds: [],
      targetDeviceIds: [],
      canViewLogs: true,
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
    setEditingPolicy(newPolicy);
    setEditingInitialTab('identity');
    setIsCreating(true);
    setIsPolicyModalOpen(true);
  };

  const handleStartEdit = (policy: AccessPolicy, initialTab: PolicyModalTab = 'identity') => {
    setEditingPolicy({ ...policy });
    setEditingInitialTab(initialTab);
    setIsCreating(false);
    setIsPolicyModalOpen(true);
  };

  const handleDuplicate = async (policy: AccessPolicy) => {
    const cloned: AccessPolicy = {
      ...policy,
      id: `policy-${Date.now()}`,
      name: `${policy.name} (${isEn ? 'Copy' : 'کپی'})`,
      isBuiltin: false,
    };
    const next = [...policies, cloned];
    await onSavePolicies(next);
    logPortalEvent({
      category: 'rbac_policy',
      action: 'DUPLICATE_POLICY',
      severity: 'info',
      title: `کپی پالیسی دسترسی: ${policy.name}`,
      title_en: `Duplicated RBAC policy: ${policy.name}`,
      details: `پالیسی جدید با شناسه ${cloned.id} از روی «${policy.name}» ایجاد شد.`,
      details_en: `Created policy ${cloned.id} duplicated from "${policy.name}".`,
      target: { type: 'policy', id: cloned.id, name: cloned.name },
      status: 'success',
    });
  };

  const handleDelete = async (policy: AccessPolicy) => {
    if (policy.isBuiltin || policy.id === 'policy-super-admin') return;
    const next = policies.filter((p) => p.id !== policy.id);
    await onSavePolicies(next);
    if (activeSimulatedPolicyId === policy.id) {
      onSelectSimulatedPolicy(next[0]?.id || 'actual-user');
    }
    logPortalEvent({
      category: 'rbac_policy',
      action: 'DELETE_POLICY',
      severity: 'warning',
      title: `حذف پالیسی دسترسی: ${policy.name}`,
      title_en: `Deleted RBAC policy: ${policy.name}`,
      details: `پالیسی «${policy.name}» با شناسه ${policy.id} حذف شد.`,
      details_en: `Deleted RBAC policy "${policy.name}" (${policy.id}).`,
      target: { type: 'policy', id: policy.id, name: policy.name },
      status: 'success',
    });
  };

  const handleSaveFromModal = async (savedPolicy: AccessPolicy) => {
    const exists = policies.some((p) => p.id === savedPolicy.id);
    const next = exists
      ? policies.map((p) => (p.id === savedPolicy.id ? savedPolicy : p))
      : [...policies, savedPolicy];
    await onSavePolicies(next);
    logPortalEvent({
      category: 'rbac_policy',
      action: exists ? 'UPDATE_POLICY' : 'CREATE_POLICY',
      severity: 'info',
      title: `${exists ? 'ویرایش' : 'ایجاد'} پالیسی دسترسی: ${savedPolicy.name}`,
      title_en: `${exists ? 'Updated' : 'Created'} RBAC policy: ${savedPolicy.name}`,
      details: `پالیسی «${savedPolicy.name}» با شناسه ${savedPolicy.id} ذخیره شد.`,
      details_en: `${exists ? 'Updated' : 'Created'} RBAC policy "${savedPolicy.name}" (${savedPolicy.id}).`,
      target: { type: 'policy', id: savedPolicy.id, name: savedPolicy.name },
      status: 'success',
    });
    setIsPolicyModalOpen(false);
    setEditingPolicy(null);
  };

  const countActivePerms = (p: AccessPolicy) =>
    BASE_PERM_KEYS.filter((k) => Boolean((p as any)[k])).length;

  const renderBadge = (enabled: boolean, label: string, Icon: React.ComponentType<{ className?: string }>, color: string) => (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold border ${
        enabled
          ? `${color}`
          : isLight
          ? 'bg-slate-100 text-slate-400 border-slate-200 line-through'
          : 'bg-white/[0.03] text-slate-500 border-white/10 line-through'
      }`}
    >
      <Icon className="w-3 h-3 shrink-0" />
      <span>{label}</span>
    </span>
  );

  const subjectLabel = (type?: string) => {
    switch (type) {
      case 'local_user':
        return isEn ? 'Local User' : 'کاربر محلی';
      case 'local_group':
        return isEn ? 'Local Group' : 'گروه محلی';
      case 'ad_user':
        return isEn ? 'AD User' : 'کاربر AD';
      case 'ad_group':
        return isEn ? 'AD Group' : 'گروه AD';
      default:
        return type || '-';
    }
  };

  const cardClass = isLight
    ? 'bg-white border-slate-200 text-slate-900 shadow-xs'
    : 'bg-slate-900/60 border-white/10 text-white';

  return (
    <div className="space-y-4" dir={isRtl ? 'rtl' : 'ltr'}>
      {/* Header & Summary */}
      <div className={`p-4 rounded-2xl border flex flex-col md:flex-row md:items-center justify-between gap-4 ${cardClass}`}>
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold">
              {isEn ? 'Role-Based Access Control (RBAC)' : 'کنترل دسترسی مبتنی بر نقش (RBAC)'}
            </h2>
            <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              {isEn
                ? 'Manage access policies exclusively for active BasePanel modules (Logs, Settings, Inbox/Chat, Backup & Updates).'
                : 'مدیریت پالیسی‌های دسترسی صرفاً برای ماژول‌های فعال BasePanel (مرکز ممیزی، تنظیمات، مرکز پیام، بکاپ و به‌روزرسانی).'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleStartCreate}
          className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white flex items-center justify-center gap-2 transition shadow-lg shadow-indigo-600/20 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{isEn ? 'New Access Policy' : 'ایجاد پالیسی جدید'}</span>
        </button>
      </div>

      {/* Filters & View Switch */}
      <div className={`p-3 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${cardClass}`}>
        <div className="flex flex-1 flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 left-3 rtl:left-auto rtl:right-3 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isEn ? 'Search policies or subjects...' : 'جستجوی پالیسی، کاربر یا گروه...'}
              className={`w-full pl-9 pr-3 rtl:pl-3 rtl:pr-9 py-2 rounded-xl text-xs border focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-900'
                  : 'bg-slate-950/60 border-white/10 text-white'
              }`}
            />
          </div>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value as any)}
            className={`px-3 py-2 rounded-xl text-xs border focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
              isLight
                ? 'bg-slate-50 border-slate-200 text-slate-900'
                : 'bg-slate-950/60 border-white/10 text-white'
            }`}
          >
            <option value="all">{isEn ? 'All Subject Types' : 'همه مخاطبان'}</option>
            <option value="local_user">{isEn ? 'Local User' : 'کاربر محلی'}</option>
            <option value="local_group">{isEn ? 'Local Group' : 'گروه محلی'}</option>
            <option value="ad_user">{isEn ? 'AD User' : 'کاربر AD'}</option>
            <option value="ad_group">{isEn ? 'AD Group' : 'گروه AD'}</option>
          </select>
        </div>

        <div className="flex items-center gap-1 self-end sm:self-auto">
          {[
            { mode: 'list' as PolicyViewMode, icon: List, title: isEn ? 'List' : 'لیست' },
            { mode: 'table' as PolicyViewMode, icon: Table2, title: isEn ? 'Table' : 'جدول' },
            { mode: 'grid' as PolicyViewMode, icon: LayoutGrid, title: isEn ? 'Grid' : 'کارت' },
          ].map(({ mode, icon: Icon, title }) => (
            <button
              key={mode}
              type="button"
              onClick={() => handleSetViewMode(mode)}
              title={title}
              className={`p-2 rounded-lg border transition cursor-pointer ${
                viewMode === mode
                  ? 'bg-indigo-600/20 border-indigo-500/50 text-indigo-400'
                  : isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-500 hover:text-slate-900'
                  : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
            </button>
          ))}
        </div>
      </div>

      {/* Empty State */}
      {filteredPolicies.length === 0 ? (
        <div className={`p-10 rounded-2xl border text-center text-xs ${cardClass}`}>
          <ShieldCheck className="w-8 h-8 mx-auto mb-2 text-slate-500" />
          <p className="text-slate-400">
            {policies.length === 0
              ? isEn
                ? 'No access policies defined yet. Click "New Access Policy" to create one.'
                : 'هیچ پالیسی دسترسی تعریف نشده است. برای ساخت پالیسی جدید روی «ایجاد پالیسی جدید» کلیک کنید.'
              : isEn
              ? 'No access policies match your filter.'
              : 'هیچ پالیسی دسترسی مطابق فیلتر یافت نشد.'}
          </p>
        </div>
      ) : viewMode === 'table' ? (
        <div className={`rounded-2xl border overflow-x-auto ${cardClass}`}>
          <table className="w-full text-xs">
            <thead>
              <tr className={`border-b text-[11px] text-slate-400 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/50 border-white/10'}`}>
                <th className={`p-3 ${isRtl ? 'text-right' : 'text-left'}`}>{isEn ? 'Policy' : 'پالیسی'}</th>
                <th className={`p-3 ${isRtl ? 'text-right' : 'text-left'}`}>{isEn ? 'Subject' : 'مخاطب'}</th>
                <th className="p-3 text-center">{isEn ? 'Priority' : 'اولویت'}</th>
                <th className="p-3 text-center">{isEn ? 'Permissions' : 'مجوزها'}</th>
                <th className="p-3 text-center">{isEn ? 'Approvals' : 'زنجیره تأیید'}</th>
                <th className="p-3 text-center">{isEn ? 'Actions' : 'عملیات'}</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-white/5'}`}>
              {filteredPolicies.map((policy) => {
                const isProtected = Boolean(policy.isBuiltin || policy.id === 'policy-super-admin');
                const stages = (policy.approvalWorkflowStages || []).length;
                return (
                  <tr key={policy.id} className={isLight ? 'hover:bg-slate-50' : 'hover:bg-white/[0.03]'}>
                    <td className="p-3">
                      <div className="font-bold flex items-center gap-1.5">
                        <span>{policy.name}</span>
                        {isProtected && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">
                            {isEn ? 'Built-in' : 'سیستمی'}
                          </span>
                        )}
                      </div>
                      {policy.description && (
                        <div className="text-[11px] text-slate-400 truncate max-w-xs">{policy.description}</div>
                      )}
                    </td>
                    <td className="p-3">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-indigo-500/15 text-indigo-400 border border-indigo-500/25">
                        {policy.subjectType?.includes('group') ? <Users className="w-3 h-3" /> : <UserCheck className="w-3 h-3" />}
                        <span>{subjectLabel(policy.subjectType)}</span>
                      </span>
                      <div className="text-[11px] text-slate-400 mt-1 truncate max-w-[180px]">
                        {policy.subjectName || policy.subjectId}
                      </div>
                    </td>
                    <td className="p-3 text-center font-mono font-bold text-cyan-400">{policy.priority ?? 10}</td>
                    <td className="p-3 text-center font-mono">
                      {countActivePerms(policy)}/{BASE_PERM_KEYS.length}
                    </td>
                    <td className="p-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(policy, 'approvals')}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/25 cursor-pointer"
                      >
                        <Layers className="w-3 h-3" />
                        <span>{stages}</span>
                      </button>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(policy, 'identity')}
                          className="p-1.5 rounded-lg text-indigo-400 hover:bg-indigo-500/15 cursor-pointer"
                          title={isEn ? 'Edit' : 'ویرایش'}
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(policy)}
                          className="p-1.5 rounded-lg text-cyan-400 hover:bg-cyan-500/15 cursor-pointer"
                          title={isEn ? 'Duplicate' : 'کپی'}
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {!isProtected && (
                          <button
                            type="button"
                            onClick={() => handleDelete(policy)}
                            className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                            title={isEn ? 'Delete' : 'حذف'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={viewMode === 'grid' ? 'grid grid-cols-1 md:grid-cols-2 gap-4' : 'space-y-3'}>
          {filteredPolicies.map((policy) => {
            const isProtected = Boolean(policy.isBuiltin || policy.id === 'policy-super-admin');
            const isSuperPolicy = policy.id === 'policy-super-admin';
            const stages = (policy.approvalWorkflowStages || []).length;
            return (
              <div key={policy.id} className={`p-4 rounded-2xl border space-y-3 ${cardClass}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center flex-wrap gap-2">
                      <h3 className="text-sm font-bold truncate">{policy.name}</h3>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400 border border-cyan-500/25">
                        P{policy.priority ?? 10}
                      </span>
                      {isProtected && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/25">
                          {isEn ? 'Built-in' : 'سیستمی'}
                        </span>
                      )}
                    </div>
                    {policy.description && (
                      <p className={`text-[11px] mt-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        {policy.description}
                      </p>
                    )}
                    <div className="flex items-center gap-2 mt-2 text-[11px] text-slate-400">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-500/15 text-indigo-400 border border-indigo-500/25 font-semibold text-[10px]">
                        {policy.subjectType?.includes('group') ? <Users className="w-3 h-3" /> : <UserCheck className="w-3 h-3" />}
                        {subjectLabel(policy.subjectType)}
                      </span>
                      <span className="truncate font-mono">{policy.subjectName || policy.subjectId}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleStartEdit(policy, 'navigation')}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 hover:bg-indigo-600/30 flex items-center gap-1 cursor-pointer"
                    >
                      <Edit className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Edit' : 'ویرایش'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(policy)}
                      className="p-1.5 rounded-lg text-cyan-400 hover:bg-cyan-500/15 cursor-pointer"
                      title={isEn ? 'Duplicate' : 'کپی'}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    {!isProtected && (
                      <button
                        type="button"
                        onClick={() => handleDelete(policy)}
                        className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                        title={isEn ? 'Delete' : 'حذف'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Permission Badges */}
                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/10">
                  {renderBadge(isSuperPolicy || Boolean(policy.canViewLogs), isEn ? 'Logs' : 'ممیزی و لاگ', ScrollText, 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30')}
                  {renderBadge(isSuperPolicy || Boolean(policy.canViewSettings), isEn ? 'Settings' : 'تنظیمات', Settings, 'bg-sky-500/15 text-sky-400 border-sky-500/30')}
                  {renderBadge(isSuperPolicy || Boolean(policy.canSendCommunications), isEn ? 'Inbox/Chat' : 'پیام و چت', Bell, 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30')}
                  {renderBadge(isSuperPolicy || Boolean(policy.canSendAnnouncements), isEn ? 'Announcements' : 'اطلاعیه عمومی', Megaphone, 'bg-purple-500/15 text-purple-400 border-purple-500/30')}
                  {renderBadge(isSuperPolicy || Boolean(policy.canApproveActions), isEn ? 'Approvals' : 'تأییدیه', CheckCircle2, 'bg-amber-500/15 text-amber-400 border-amber-500/30')}
                  {renderBadge(isSuperPolicy || Boolean(policy.canExportBackup), isEn ? 'Export DR' : 'خروجی بکاپ', Download, 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30')}
                  {renderBadge(isSuperPolicy || Boolean(policy.canImportBackup), isEn ? 'Restore DR' : 'بازیابی بکاپ', Upload, 'bg-teal-500/15 text-teal-400 border-teal-500/30')}
                  {renderBadge(isSuperPolicy || Boolean(policy.canCheckUpdate), isEn ? 'Check Update' : 'بررسی آپدیت', ArrowUpCircle, 'bg-blue-500/15 text-blue-400 border-blue-500/30')}
                  {renderBadge(isSuperPolicy || Boolean(policy.canPerformUpdate), isEn ? 'Install Update' : 'اجرای آپدیت', RefreshCw, 'bg-rose-500/15 text-rose-400 border-rose-500/30')}
                  {stages > 0 && (
                    <button
                      type="button"
                      onClick={() => handleStartEdit(policy, 'approvals')}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-amber-500/20 text-amber-400 border border-amber-500/30 cursor-pointer"
                    >
                      <Layers className="w-3 h-3" />
                      <span>{isEn ? `${stages} Approval Stages` : `${stages} مرحله تأیید`}</span>
                    </button>
                  )}
                  {!isSuperPolicy && countActivePerms(policy) === 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                      <XCircle className="w-3 h-3" />
                      <span>{isEn ? 'No Permissions' : 'بدون مجوز'}</span>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {isPolicyModalOpen && editingPolicy && (
        <AccessPolicyModal
          isOpen={isPolicyModalOpen}
          onClose={() => {
            setIsPolicyModalOpen(false);
            setEditingPolicy(null);
          }}
          isCreating={isCreating}
          editingPolicy={editingPolicy}
          onSavePolicy={handleSaveFromModal}
          isLightMode={isLight}
          liveLocalUsers={liveLocalUsers}
          liveLocalGroups={liveLocalGroups}
          liveAdConfig={liveAdConfig}
          initialTab={editingInitialTab}
        />
      )}
    </div>
  );
};
