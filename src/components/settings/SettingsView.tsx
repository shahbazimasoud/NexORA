import React, { useState, useEffect } from 'react';
import {
  Settings,
  ShieldCheck,
  Users,
  ChevronRight,
  Archive,
  BellRing,
} from 'lucide-react';
import {
  ActiveDirectoryConfig,
  AccessPolicy,
  LocalUser,
  LocalGroup,
} from '../../types';
import {
  loadActiveDirectoryConfig,
  saveActiveDirectoryConfig,
  loadAccessPolicies,
  saveAccessPoliciesToDatabase,
  loadSimulatedRoleId,
  saveSimulatedRoleId,
  loadLocalUsers,
  saveLocalUsers,
  updateInMemoryLocalUsers,
  loadLocalGroups,
  saveLocalGroups,
  syncLocalGroupsFromDatabase,
  syncLocalUsersFromDatabase,
  syncActiveDirectoryConfigFromDatabase,
  syncAccessPoliciesFromDatabase,
} from '../../services/settingsStorage';
import { AccessControlTab } from './AccessControlTab';
import { LocalUsersTab } from './LocalUsersTab';
import { BackupPortalTab } from './BackupPortalTab';
import { TelegramAlertsSettingsView } from './TelegramAlertsSettingsView';
import { useLanguage } from '../../i18n';
import { useAuth } from '../../context/AuthContext';
import { isUserSuperAdmin } from '../../utils/rbac';

export type SettingsSubTab = 'users' | 'rbac' | 'backup' | 'alerts';

interface SettingsViewProps {
  activeSubTab?: SettingsSubTab;
  onSelectSubTab?: (subTab: SettingsSubTab) => void;
  onRefreshAllData?: () => void;
  isLightMode?: boolean;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  activeSubTab: externalSubTab,
  onSelectSubTab,
  onRefreshAllData,
  isLightMode,
}) => {
  const { isEn } = useLanguage();
  const { user, effectivePolicy } = useAuth();
  const isSuperAdmin = isUserSuperAdmin(user, effectivePolicy);
  const [internalTab, setInternalTab] = useState<SettingsSubTab>(externalSubTab || 'users');

  useEffect(() => {
    if (externalSubTab && externalSubTab !== internalTab) {
      setInternalTab(externalSubTab);
    }
  }, [externalSubTab]);

  const activeTab = externalSubTab || internalTab;

  const handleSwitchTab = (tab: SettingsSubTab) => {
    setInternalTab(tab);
    onSelectSubTab?.(tab);
  };

  const [adConfig, setAdConfig] = useState<ActiveDirectoryConfig>(() => loadActiveDirectoryConfig());
  const [policies, setPolicies] = useState<AccessPolicy[]>(() => loadAccessPolicies());
  const [simulatedRoleId, setSimulatedRoleId] = useState<string>(() => loadSimulatedRoleId());
  const [localUsers, setLocalUsers] = useState<LocalUser[]>(() => loadLocalUsers());
  const [localGroups, setLocalGroups] = useState<LocalGroup[]>(() => loadLocalGroups());

  useEffect(() => {
    syncLocalGroupsFromDatabase().then((dbGroups) => {
      if (Array.isArray(dbGroups) && dbGroups.length > 0) setLocalGroups(dbGroups);
    }).catch(() => {});

    syncLocalUsersFromDatabase().then((dbUsers) => {
      if (Array.isArray(dbUsers) && dbUsers.length > 0) setLocalUsers(dbUsers);
    }).catch(() => {});

    syncActiveDirectoryConfigFromDatabase().then((dbAd) => {
      if (dbAd && typeof dbAd === 'object') setAdConfig(dbAd);
    }).catch(() => {});

    syncAccessPoliciesFromDatabase().then((dbPolicies) => {
      if (Array.isArray(dbPolicies) && dbPolicies.length > 0) setPolicies(dbPolicies);
    }).catch(() => {});

    const handleAdConfigChanged = (e: any) => {
      if (e.detail?.config) {
        setAdConfig(e.detail.config);
      } else {
        syncActiveDirectoryConfigFromDatabase().then((cfg) => {
          if (cfg) setAdConfig(cfg);
        }).catch(() => {});
      }
    };
    window.addEventListener('nettopology_ad_config_changed', handleAdConfigChanged);
    return () => {
      window.removeEventListener('nettopology_ad_config_changed', handleAdConfigChanged);
    };
  }, []);

  const handleSavePolicies = async (newPolicies: AccessPolicy[]) => {
    const result = await saveAccessPoliciesToDatabase(newPolicies);
    if (!result.success) {
      throw new Error(
        result.message ||
          result.error ||
          (isEn ? 'Failed to save access policies.' : 'خطا در ذخیره‌سازی پالیسی‌های دسترسی در سرور.')
      );
    }
    setPolicies(newPolicies);
  };

  const handleSelectSimulatedPolicy = (id: string) => {
    setSimulatedRoleId(id);
    saveSimulatedRoleId(id);
  };

  const handleSaveLocalUsers = (newUsers: LocalUser[], skipBackendSync = false) => {
    setLocalUsers(newUsers);
    if (!skipBackendSync) {
      saveLocalUsers(newUsers);
    } else {
      updateInMemoryLocalUsers(newUsers);
    }
  };

  const handleSaveLocalGroups = (newGroups: LocalGroup[]) => {
    setLocalGroups(newGroups);
    saveLocalGroups(newGroups);
  };

  const activePolicy = policies.find((p) => p.id === simulatedRoleId) || policies[0];

  const subMenuMeta = {
    users: {
      title: isEn ? 'Local Identity: Users & Groups' : 'کاربران و گروه‌های محلی سامانه (Local Users & Groups)',
      desc: isEn
        ? 'Create and manage local accounts, password credentials, and security groups without Active Directory.'
        : 'ساخت و مدیریت کاربران محلی، اعتبارنامه‌های عبور و گروه‌های امنیتی داخلی سیستم به صورت مستقل از اکتیو دایرکتوری.',
      icon: Users,
      badge: `${localUsers.length} ${isEn ? 'Users' : 'کاربر'} • ${localGroups.length} ${isEn ? 'Groups' : 'گروه'}`,
      badgeColor: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
    },
    rbac: {
      title: isEn ? 'Access Control & Policies (RBAC)' : 'کنترل دسترسی و قوانین پنل (RBAC)',
      desc: isEn
        ? 'Configure role-based access rules for Message Center, Audit & Logs, Profile Security, and Administration.'
        : 'مدیریت قوانین و سطوح دسترسی برای مرکز پیام، مرکز ممیزی و لاگ‌ها، امنیت حساب و بخش‌های تنظیمی پنل.',
      icon: ShieldCheck,
      badge: `${policies.length} ${isEn ? 'Policies' : 'پالیسی'}`,
      badgeColor: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30',
    },
    backup: {
      title: isEn ? 'Backup & Disaster Recovery Portal' : 'پورتال پشتیبان‌گیری و بازیابی (Disaster Recovery)',
      desc: isEn
        ? 'Export signed & encrypted state packages and execute pre-flight validated restores with rollback protection.'
        : 'استخراج پکیج‌های رمزنگاری‌شده از اطلاعات پنل، ممیزی امنیتی SHA-256 و بازیابی مطمئن با نقطه بازگشت خودکار.',
      icon: Archive,
      badge: isEn ? 'DR Portal' : 'پورتال DR',
      badgeColor: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
    },
    alerts: {
      title: isEn ? 'Alerting & Telegram Notifications' : 'اعلان‌ها و هشدارهای تلگرام',
      desc: isEn
        ? 'Automated dispatch of system security events, login alerts, and backup results to Telegram.'
        : 'ارسال خودکار هشدارهای امنیتی، رخدادهای ورود، مسدودسازی و نتایج بکاپ به تلگرام.',
      icon: BellRing,
      badge: isEn ? 'Telegram' : 'تلگرام',
      badgeColor: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
    },
  };

  if (!isSuperAdmin) {
    return (
      <div className="p-8 text-center text-slate-400">
        <p className="text-rose-400 font-bold mb-3">
          {isEn
            ? 'Access Denied: Only Super Administrator can access System Settings.'
            : 'عدم دسترسی: منوی تنظیمات سیستم منحصراً برای مدیر ارشد (Super Admin) قابل دسترسی است.'}
        </p>
      </div>
    );
  }

  const currentMeta = subMenuMeta[activeTab] || subMenuMeta.users;
  const CurrentIcon = currentMeta.icon;

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-2 sm:px-4 py-3 animate-fadeIn">
      <div
        className={`flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-2xl border shadow-xl backdrop-blur-xl ${
          isLightMode
            ? 'bg-gradient-to-r from-white via-indigo-50/70 to-slate-50 border-slate-200'
            : 'bg-gradient-to-r from-slate-900/90 via-indigo-950/40 to-slate-900/90 border-white/10'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="p-3 rounded-2xl bg-gradient-to-tr from-indigo-600 to-cyan-500 text-white shadow-[0_0_20px_rgba(99,102,241,0.5)] border border-white/20">
            <CurrentIcon className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`text-[11px] font-mono flex items-center gap-1 ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                <Settings className="w-3 h-3" />
                <span>{isEn ? 'Settings' : 'تنظیمات'}</span>
                <ChevronRight className="w-3 h-3 rtl:rotate-180 text-slate-500" />
              </span>
              <h1 className={`text-base sm:text-lg font-bold tracking-tight font-mono ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                {currentMeta.title}
              </h1>
              <span className={`text-[10px] font-sans font-semibold px-2 py-0.5 rounded-full border ${currentMeta.badgeColor}`}>
                {currentMeta.badge}
              </span>
            </div>
            <p className={`text-xs mt-1 max-w-3xl ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
              {currentMeta.desc}
            </p>
          </div>
        </div>

        <div
          className={`backup-role-card flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs shrink-0 self-start sm:self-auto shadow-sm ${
            isLightMode
              ? 'bg-slate-200 border border-slate-300 text-slate-800'
              : 'bg-white/5 border border-white/10 text-white'
          }`}
        >
          <ShieldCheck className={`w-4 h-4 shrink-0 stroke-[2.5] ${isLightMode ? 'text-emerald-700' : 'text-emerald-400'}`} />
          <div className="text-left rtl:text-right">
            <span className={`text-[10px] font-black block leading-none mb-0.5 ${isLightMode ? 'text-black' : 'text-slate-400'}`}>
              {isEn ? 'Active Simulated Role:' : 'نقش شبیه‌سازی‌شده فعال:'}
            </span>
            <span className={`font-black text-xs block ${isLightMode ? 'text-black' : 'text-white'}`}>{activePolicy?.name}</span>
          </div>
        </div>
      </div>

      <div
        className={`settings-subtab-bar flex flex-wrap items-center gap-2 p-1.5 rounded-2xl border backdrop-blur-md max-w-full ${
          isLightMode
            ? 'bg-slate-100/90 border-slate-200 shadow-xs'
            : 'bg-white/[0.03] border-white/10'
        }`}
      >
        <button
          type="button"
          onClick={() => handleSwitchTab('users')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl font-bold text-xs transition-all duration-200 shrink-0 cursor-pointer ${
            activeTab === 'users'
              ? isLightMode
                ? 'bg-purple-100 text-purple-900 border border-purple-300 shadow-xs'
                : 'bg-purple-500/20 text-purple-300 border border-purple-500/40 shadow-lg ring-1 ring-purple-400/30'
              : isLightMode
              ? 'text-slate-600 hover:text-slate-900 hover:bg-white border border-transparent'
              : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
          }`}
        >
          <Users className={`w-3.5 h-3.5 ${isLightMode ? 'text-purple-600' : 'text-purple-400'}`} />
          <span>{isEn ? 'Local Users & Groups' : 'کاربران و گروه‌های محلی'}</span>
          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30">
            {localUsers.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleSwitchTab('rbac')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl font-bold text-xs transition-all duration-200 shrink-0 cursor-pointer ${
            activeTab === 'rbac'
              ? isLightMode
                ? 'bg-indigo-100 text-indigo-900 border border-indigo-300 shadow-xs'
                : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 shadow-lg ring-1 ring-indigo-400/30'
              : isLightMode
              ? 'text-slate-600 hover:text-slate-900 hover:bg-white border border-transparent'
              : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
          }`}
        >
          <ShieldCheck className={`w-3.5 h-3.5 ${isLightMode ? 'text-indigo-600' : 'text-indigo-400'}`} />
          <span>{isEn ? 'Access Control (RBAC)' : 'سطوح دسترسی (RBAC)'}</span>
          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
            {policies.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleSwitchTab('backup')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl font-bold text-xs transition-all duration-200 shrink-0 cursor-pointer ${
            activeTab === 'backup'
              ? isLightMode
                ? 'bg-cyan-100 text-cyan-900 border border-cyan-300 shadow-xs'
                : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-lg ring-1 ring-cyan-400/30'
              : isLightMode
              ? 'text-slate-600 hover:text-slate-900 hover:bg-white border border-transparent'
              : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
          }`}
        >
          <Archive className={`w-3.5 h-3.5 ${isLightMode ? 'text-cyan-600' : 'text-cyan-400'}`} />
          <span>{isEn ? 'Backup Portal' : 'پورتال بکاپ و بازیابی'}</span>
          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
            DR
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleSwitchTab('alerts')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl font-bold text-xs transition-all duration-200 shrink-0 cursor-pointer ${
            activeTab === 'alerts'
              ? isLightMode
                ? 'bg-sky-100 text-sky-900 border border-sky-300 shadow-xs'
                : 'bg-sky-500/20 text-sky-300 border border-sky-500/40 shadow-lg ring-1 ring-sky-400/30'
              : isLightMode
              ? 'text-slate-600 hover:text-slate-900 hover:bg-white border border-transparent'
              : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
          }`}
        >
          <BellRing className={`w-3.5 h-3.5 ${isLightMode ? 'text-sky-600' : 'text-sky-400'}`} />
          <span>{isEn ? 'Alerting & Telegram' : 'اعلان‌ها و هشدارها'}</span>
          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-sky-500/20 text-sky-300 border border-sky-500/30">
            Alert
          </span>
        </button>
      </div>

      <div className="transition-all duration-300">
        {activeTab === 'users' && (
          <LocalUsersTab
            users={localUsers}
            onSaveUsers={handleSaveLocalUsers}
            groups={localGroups}
            onSaveGroups={handleSaveLocalGroups}
            isEn={isEn}
            isLightMode={isLightMode}
          />
        )}

        {activeTab === 'rbac' && (
          <AccessControlTab
            policies={policies}
            groups={[]}
            devices={[]}
            adConfig={adConfig}
            onSavePolicies={handleSavePolicies}
            activeSimulatedPolicyId={simulatedRoleId}
            onSelectSimulatedPolicy={handleSelectSimulatedPolicy}
            localUsers={localUsers}
            localGroups={localGroups}
            isLightMode={isLightMode}
          />
        )}

        {activeTab === 'backup' && (
          <BackupPortalTab
            isEn={isEn}
            activePolicy={activePolicy}
            allPolicies={policies}
            onSelectSimulatedPolicy={handleSelectSimulatedPolicy}
            devices={[]}
            onRefreshData={onRefreshAllData}
            isLightMode={isLightMode}
          />
        )}

        {activeTab === 'alerts' && (
          <TelegramAlertsSettingsView isLightMode={isLightMode} />
        )}
      </div>
    </div>
  );
};
