import React, { useState, useEffect, useRef } from 'react';
import {
  ScrollText,
  ShieldCheck,
  RefreshCw,
  Database,
  X,
  Mail,
  LogIn,
  Ban,
  Sliders,
  AlertTriangle,
} from 'lucide-react';
import { AuditEmailReportModal } from './AuditEmailReportModal';
import { AuditEmailReportsListPanel } from './AuditEmailReportsListPanel';
import { UserLoginReportsSection } from './UserLoginReportsSection';
import { BlockedAccessManagementSection } from './BlockedAccessManagementSection';
import { BlockAuthTargetModal } from './BlockAuthTargetModal';
import {
  UserLoginReportsResponse,
  AuthBlockTargetType,
  AuthBlocklistEntry,
  AuthBlocklistSummary,
  AuditReportScheduleConfig,
  AuditStorageStats,
  AccessPolicy,
} from '../../types';
import { isUserSuperAdmin } from '../../utils/rbac';
import {
  fetchUserLoginReports,
  exportLoginReportsAsCsv,
  exportAuthBlocklistAsCsv,
  AUDIT_LOG_UPDATED_EVENT,
} from '../../services/auditLogger';
import {
  getAuditEmailReportsListApi,
  deleteAuditEmailReportApi,
  toggleAuditEmailReportApi,
  sendAuditEmailReportByIdNowApi,
  fetchAuditStorageStatsApi,
  fetchAuthBlocklistApi,
} from '../../services/api';
import { useLanguage } from '../../i18n/LanguageContext';
import { fetchVamEvents } from '../../services/visitorApi';
import { VamVisitEvent } from '../../types/visitor';

export type ActiveLogSection = 'logins' | 'blocked' | 'reports';

export interface AuditLogsViewProps {
  isLightMode?: boolean;
  onNavigateToRetentionSettings?: () => void;
  initialSection?: ActiveLogSection | null;
  onConsumeInitialFilter?: () => void;
  effectivePolicy?: AccessPolicy | any | null;
  currentUser?: any | null;
}

export const AuditLogsView: React.FC<AuditLogsViewProps> = ({
  isLightMode = false,
  onNavigateToRetentionSettings,
  initialSection = null,
  onConsumeInitialFilter,
  effectivePolicy = null,
  currentUser = null,
}) => {
  const { isEn, isRtl } = useLanguage();
  const isSuper = isUserSuperAdmin(currentUser, effectivePolicy);
  const canViewGeneralAuditLogs = !effectivePolicy || isSuper || Boolean(effectivePolicy.canViewLogs);
  const formatDateTime = (iso: string) => {
    if (!iso) return '-';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(isEn ? 'en-US' : 'fa-IR');
  };
  const formatDateOnly = (iso: string) => {
    if (!iso) return '-';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(isEn ? 'en-US' : 'fa-IR');
  };

  const [activeSection, setActiveSection] = useState<ActiveLogSection>(
    initialSection && ['logins', 'blocked', 'reports'].includes(initialSection)
      ? initialSection
      : 'logins'
  );

  useEffect(() => {
    if (initialSection && ['logins', 'blocked', 'reports'].includes(initialSection)) {
      setActiveSection(initialSection);
      onConsumeInitialFilter?.();
    }
  }, [initialSection, onConsumeInitialFilter]);

  // Login Reports & Unified Entry/Exit Mode state (reuses existing tab — no duplicate tab added)
  const [loginReports, setLoginReports] = useState<UserLoginReportsResponse | null>(null);
  const [isLoginReportsLoading, setIsLoginReportsLoading] = useState(false);
  const [loginReportsError, setLoginReportsError] = useState<string | null>(null);
  const [entryLogSource, setEntryLogSource] = useState<'all' | 'system' | 'visitor'>('system');
  const [visitorEvents, setVisitorEvents] = useState<VamVisitEvent[]>([]);
  const [visitorEventsLoading, setVisitorEventsLoading] = useState(false);

  // Blocklist state
  const [blocklistEntries, setBlocklistEntries] = useState<AuthBlocklistEntry[]>([]);
  const [blocklistSummary, setBlocklistSummary] = useState<AuthBlocklistSummary | null>(null);
  const [isBlocklistLoading, setIsBlocklistLoading] = useState(false);
  const [blocklistError, setBlocklistError] = useState<string | null>(null);
  const [blockModalState, setBlockModalState] = useState<{
    isOpen: boolean;
    targetType: AuthBlockTargetType;
    targetValue: string;
    lockTarget: boolean;
  }>({
    isOpen: false,
    targetType: 'ip',
    targetValue: '',
    lockTarget: false,
  });
  const [lastBlockBanner, setLastBlockBanner] = useState<{
    targetType: AuthBlockTargetType;
    displayValue: string;
  } | null>(null);

  // Email Reports state
  const [isEmailReportModalOpen, setIsEmailReportModalOpen] = useState(false);
  const [reportsList, setReportsList] = useState<AuditReportScheduleConfig[]>([]);
  const [isReportsLoading, setIsReportsLoading] = useState(false);
  const [selectedReportForEdit, setSelectedReportForEdit] = useState<AuditReportScheduleConfig | null>(null);
  const [modalInitialMode, setModalInitialMode] = useState<'config' | 'preview'>('config');
  const [reportToDelete, setReportToDelete] = useState<AuditReportScheduleConfig | null>(null);
  const [isDeletingReport, setIsDeletingReport] = useState(false);
  const [sendingReportId, setSendingReportId] = useState<string | null>(null);
  const [reportsFeedback, setReportsFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [smtpStatus, setSmtpStatus] = useState<{
    configured: boolean;
    from: string;
    host: string;
    port: number;
    secure: string;
  }>({
    configured: false,
    from: '',
    host: '',
    port: 587,
    secure: 'tls',
  });

  const [storageStats, setStorageStats] = useState<AuditStorageStats | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const isRefreshingRef = useRef(false);
  const debounceTimerRef = useRef<any>(null);

  const loadReportsList = async () => {
    setIsReportsLoading(true);
    try {
      const res = await getAuditEmailReportsListApi();
      if (Array.isArray(res.reports)) {
        // Keep audit + Visitor & Access Management reports in the unified Email Reports tab
        setReportsList(
          res.reports.filter(
            (r) =>
              !r.reportType ||
              r.reportType === 'audit_fleet' ||
              r.reportType.startsWith('vam_') ||
              r.reportType.startsWith('inc_') ||
              r.reportType.startsWith('prk_') ||
              r.reportType.startsWith('mov_') ||
              r.reportType.startsWith('pat_') ||
              r.reportType.startsWith('key_') ||
              r.reportType.startsWith('emg_')
          )
        );
      }
      setSmtpStatus({
        configured: Boolean(res.smtpConfigured),
        from: res.smtpFrom || '',
        host: res.smtpHost || '',
        port: res.smtpPort || 587,
        secure: res.smtpSecure || 'tls',
      });
    } catch (err) {
      console.warn('Failed to load email reports list:', err);
    } finally {
      setIsReportsLoading(false);
    }
  };

  const loadLoginReports = async () => {
    setIsLoginReportsLoading(true);
    setLoginReportsError(null);
    try {
      const data = await fetchUserLoginReports({ limit: 5000 });
      if (data?.success) {
        setLoginReports(data);
      } else {
        setLoginReportsError(
          data?.error || (isEn ? 'Failed to fetch login audit reports.' : 'خطا در دریافت گزارش‌های ورود کاربران.')
        );
      }
    } catch (err: any) {
      setLoginReportsError(
        err?.message || (isEn ? 'Failed to fetch login audit reports.' : 'خطا در دریافت گزارش‌های ورود کاربران.')
      );
    } finally {
      setIsLoginReportsLoading(false);
    }
  };

  const loadVisitorEvents = async () => {
    setVisitorEventsLoading(true);
    try {
      const res = await fetchVamEvents({ limit: 200 });
      setVisitorEvents(Array.isArray(res.events) ? res.events : []);
    } catch {
      setVisitorEvents([]);
    } finally {
      setVisitorEventsLoading(false);
    }
  };

  const loadBlocklist = async () => {
    setIsBlocklistLoading(true);
    setBlocklistError(null);
    try {
      const data = await fetchAuthBlocklistApi({ status: 'all' });
      if (data?.success) {
        setBlocklistEntries(Array.isArray(data.entries) ? data.entries : []);
        setBlocklistSummary(data.summary || null);
      } else {
        setBlocklistError(
          data?.error || (isEn ? 'Failed to fetch security blocklist.' : 'خطا در دریافت لیست مسدودی‌ها.')
        );
      }
    } catch (err: any) {
      setBlocklistError(
        err?.message || (isEn ? 'Failed to fetch security blocklist.' : 'خطا در دریافت لیست مسدودی‌ها.')
      );
    } finally {
      setIsBlocklistLoading(false);
    }
  };

  const refreshData = async () => {
    if (isRefreshingRef.current) return;
    isRefreshingRef.current = true;
    setIsRefreshing(true);
    try {
      const [statsData, lReports, bList] = await Promise.all([
        fetchAuditStorageStatsApi().catch(() => null),
        fetchUserLoginReports({ limit: 5000 }).catch((err: any) => {
          setLoginReportsError(
            err?.message || (isEn ? 'Failed to fetch login audit reports.' : 'خطا در دریافت گزارش‌های ورود کاربران.')
          );
          return null;
        }),
        fetchAuthBlocklistApi({ status: 'all' }).catch((err: any) => {
          setBlocklistError(
            err?.message || (isEn ? 'Failed to fetch security blocklist.' : 'خطا در دریافت لیست مسدودی‌ها.')
          );
          return null;
        }),
      ]);
      if (statsData?.stats) setStorageStats(statsData.stats);
      if (lReports?.success) {
        setLoginReports(lReports);
        setLoginReportsError(null);
      }
      if (bList?.success) {
        setBlocklistEntries(Array.isArray(bList.entries) ? bList.entries : []);
        setBlocklistSummary(bList.summary || null);
        setBlocklistError(null);
      }
    } catch (err) {
      console.warn('[AuditLogsView] Failed to refresh audit data:', err);
    } finally {
      isRefreshingRef.current = false;
      setTimeout(() => setIsRefreshing(false), 300);
    }
  };

  useEffect(() => {
    refreshData();
    loadReportsList();

    const handleUpdate = () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = setTimeout(() => {
        refreshData();
      }, 500);
    };

    window.addEventListener(AUDIT_LOG_UPDATED_EVENT, handleUpdate);
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      window.removeEventListener(AUDIT_LOG_UPDATED_EVENT, handleUpdate);
    };
  }, []);

  const handleDeleteReport = async () => {
    if (!reportToDelete?.id) return;
    setIsDeletingReport(true);
    try {
      const res = await deleteAuditEmailReportApi(reportToDelete.id);
      setReportsFeedback({
        type: 'success',
        message: isEn
          ? res.message || 'Email report deleted successfully.'
          : res.message_fa || 'گزارش ایمیل با موفقیت حذف شد.',
      });
      setReportToDelete(null);
      await loadReportsList();
    } catch (err: any) {
      setReportsFeedback({
        type: 'error',
        message: err.message || (isEn ? 'Failed to delete report.' : 'خطا در حذف گزارش ایمیل.'),
      });
    } finally {
      setIsDeletingReport(false);
    }
  };

  const handleToggleReport = async (report: AuditReportScheduleConfig) => {
    if (!report.id) return;
    try {
      const nextState = !report.enabled;
      await toggleAuditEmailReportApi(report.id, nextState);
      setReportsList((prev) =>
        prev.map((r) => (r.id === report.id ? { ...r, enabled: nextState } : r))
      );
      setReportsFeedback({
        type: 'info',
        message: isEn
          ? `Report '${report.reportTitle || report.id}' ${nextState ? 'enabled' : 'disabled'}.`
          : `گزارش '${report.reportTitle || report.id}' ${nextState ? 'فعال شد' : 'غیرفعال شد'}.`,
      });
    } catch (err: any) {
      setReportsFeedback({
        type: 'error',
        message: err.message || (isEn ? 'Failed to update report status.' : 'خطا در تغییر وضعیت گزارش.'),
      });
    }
  };

  const handleSendReportNow = async (report: AuditReportScheduleConfig) => {
    if (!report.id) return;
    setSendingReportId(report.id);
    setReportsFeedback(null);
    try {
      const res = await sendAuditEmailReportByIdNowApi(report.id, {
        portalLogs: [],
        commandLogs: [],
        isEn,
      });
      if (res.success) {
        setReportsFeedback({
          type: 'success',
          message: isEn
            ? `Report dispatched successfully! (Recipients: ${res.recipients?.length || 0})`
            : `گزارش با موفقیت به ${res.recipients?.length || 0} گیرنده ارسال شد!`,
        });
        await loadReportsList();
      } else {
        setReportsFeedback({
          type: 'error',
          message: isEn
            ? `Dispatch failed: ${res.error || 'SMTP delivery issue'}`
            : `خطا در ارسال ایمیل: ${res.error || 'خطای درگاه SMTP'}`,
        });
      }
    } catch (err: any) {
      setReportsFeedback({
        type: 'error',
        message: err.message || (isEn ? 'Failed to send report.' : 'خطا در ارسال گزارش.'),
      });
    } finally {
      setSendingReportId(null);
    }
  };

  if (!canViewGeneralAuditLogs) {
    return (
      <div className="p-8 text-center text-slate-400">
        <p className="text-rose-400 font-bold">
          {isEn
            ? 'Access Denied: You do not have permission to view Audit & Logs.'
            : 'عدم دسترسی: شما مجوز مشاهده مرکز ممیزی، لاگ‌ها را ندارید.'}
        </p>
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-5 md:p-6 space-y-6 max-w-[1600px] mx-auto font-sans animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col gap-4 p-5 rounded-2xl audit-glass-panel shadow-xl backdrop-blur-xl">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="p-3 rounded-2xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-cyan-400 text-white shadow-lg shadow-indigo-500/30 border border-white/20 shrink-0">
            <ScrollText className="w-6 h-6" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg md:text-xl font-bold text-white tracking-tight flex items-center gap-2">
                <span>{isEn ? 'Audit & Logs Center' : 'مرکز ممیزی، لاگ‌ها'}</span>
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>{isEn ? 'Security Active' : 'پایش فعال'}</span>
              </span>
              {storageStats?.totalSizeFormatted && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5 text-indigo-400" />
                  <span>{storageStats.totalSizeFormatted}</span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-300 mt-1 max-w-4xl leading-relaxed">
              {isEn
                ? 'Centralized monitoring of user login reports, blocked users & IP addresses, and scheduled audit email reports.'
                : 'مدیریت یکپارچه گزارش ورود کاربران، کاربران و آی‌پی‌های مسدود شده، و گزارش‌های زمان‌بندی‌شده ایمیل.'}
            </p>
          </div>
        </div>

        {/* Global Toolbar Buttons */}
        <div className="pt-3 border-t border-white/10 flex items-center justify-start sm:justify-end gap-2 flex-wrap">
          {onNavigateToRetentionSettings && isSuper && (
            <button
              type="button"
              onClick={onNavigateToRetentionSettings}
              className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5 text-cyan-400" />
              <span>{isEn ? 'Retention Settings' : 'تنظیمات نگهداری لاگ‌ها'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              refreshData();
              loadReportsList();
            }}
            disabled={isRefreshing}
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white border border-white/10 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-cyan-400' : 'text-slate-300'}`} />
            <span>{isEn ? 'Refresh' : 'بروزرسانی'}</span>
          </button>
        </div>
      </div>

      {/* Block Success Banner */}
      {lastBlockBanner && (
        <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-rose-400 shrink-0" />
            <span>
              {isEn
                ? `Successfully blocked ${lastBlockBanner.targetType.toUpperCase()}: ${lastBlockBanner.displayValue}`
                : `${lastBlockBanner.targetType === 'ip' ? 'آی‌پی' : 'کاربر'} ${lastBlockBanner.displayValue} با موفقیت مسدود شد.`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setLastBlockBanner(null)}
            className="p-1 rounded hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Navigation Tabs (ONLY: User Login Reports, Blocked Users & IPs, Email Reports) */}
      <div
        className={`flex flex-wrap items-center gap-2 p-1.5 rounded-2xl border backdrop-blur-md ${
          isLightMode
            ? 'bg-slate-100/90 border-slate-200'
            : 'bg-white/[0.03] border-white/10'
        }`}
      >
        <button
          type="button"
          onClick={() => setActiveSection('logins')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs transition cursor-pointer ${
            activeSection === 'logins'
              ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30'
              : isLightMode
              ? 'text-slate-600 hover:bg-white hover:text-slate-900'
              : 'text-slate-300 hover:bg-white/5 hover:text-white'
          }`}
        >
          <LogIn className="w-4 h-4" />
          <span>{isEn ? 'User Login Reports' : 'گزارش ورود کاربران'}</span>
          {loginReports?.summary?.totalEvents !== undefined && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-white/15">
              {loginReports.summary.totalEvents}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('blocked')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs transition cursor-pointer ${
            activeSection === 'blocked'
              ? 'bg-rose-600 text-white shadow-lg shadow-rose-600/30'
              : isLightMode
              ? 'text-slate-600 hover:bg-white hover:text-slate-900'
              : 'text-slate-300 hover:bg-white/5 hover:text-white'
          }`}
        >
          <Ban className="w-4 h-4" />
          <span>{isEn ? 'Blocked Users & IPs' : 'کاربران و آی‌پی‌های مسدود شده'}</span>
          {blocklistSummary?.activeTotal !== undefined && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-white/15">
              {blocklistSummary.activeTotal}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveSection('reports');
            loadReportsList();
          }}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs transition cursor-pointer ${
            activeSection === 'reports'
              ? 'bg-cyan-600 text-white shadow-lg shadow-cyan-600/30'
              : isLightMode
              ? 'text-slate-600 hover:bg-white hover:text-slate-900'
              : 'text-slate-300 hover:bg-white/5 hover:text-white'
          }`}
        >
          <Mail className="w-4 h-4" />
          <span>{isEn ? 'Email Reports' : 'گزارش‌های ایمیل'}</span>
          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-white/15">
            {reportsList.length}
          </span>
        </button>
      </div>

      {/* Section Content */}
      {activeSection === 'logins' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {([
              { id: 'system', fa: 'ورود و خروج کاربران سیستم', en: 'System Login Logs' },
              { id: 'visitor', fa: 'رویدادهای ورود و خروج مراجعان (NEXORA)', en: 'Visitor Entry & Exit Events' },
              { id: 'all', fa: 'نمایش ترکیبی', en: 'Combined View' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setEntryLogSource(opt.id);
                  if (opt.id !== 'system') void loadVisitorEvents();
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  entryLogSource === opt.id
                    ? 'bg-cyan-600 text-white border-cyan-500/40'
                    : isLightMode
                    ? 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                }`}
              >
                {isEn ? opt.en : opt.fa}
              </button>
            ))}
          </div>

          {(entryLogSource === 'visitor' || entryLogSource === 'all') && (
            <div className={`rounded-2xl border overflow-hidden ${isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900/60 border-white/10'}`}>
              <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
                <h3 className={`text-xs font-bold ${isLightMode ? 'text-slate-800' : 'text-white'}`}>
                  {isEn ? 'Visitor & Access Operational Events' : 'رویدادهای عملیاتی ورود، خروج و اعتبارسنجی مراجعان'}
                </h3>
                <button
                  type="button"
                  onClick={loadVisitorEvents}
                  className="text-[11px] text-cyan-400 hover:text-cyan-300 cursor-pointer"
                >
                  {isEn ? 'Refresh' : 'بروزرسانی'}
                </button>
              </div>
              <div className="overflow-x-auto max-h-96 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className={isLightMode ? 'bg-slate-50 text-slate-600' : 'bg-white/5 text-slate-300'}>
                    <tr>
                      <th className="px-3 py-2 text-start">{isEn ? 'Time' : 'زمان'}</th>
                      <th className="px-3 py-2 text-start">{isEn ? 'Event' : 'نوع رویداد'}</th>
                      <th className="px-3 py-2 text-start">{isEn ? 'Visitor / Ref' : 'مراجع / کد'}</th>
                      <th className="px-3 py-2 text-start">{isEn ? 'Building' : 'ساختمان'}</th>
                      <th className="px-3 py-2 text-start">{isEn ? 'Result' : 'نتیجه'}</th>
                      <th className="px-3 py-2 text-start">{isEn ? 'Operator' : 'ثبت‌کننده'}</th>
                      <th className="px-3 py-2 text-start">{isEn ? 'Details' : 'جزئیات'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {visitorEventsLoading ? (
                      <tr><td colSpan={7} className="p-6 text-center text-slate-400">{isEn ? 'Loading...' : 'در حال بارگذاری...'}</td></tr>
                    ) : visitorEvents.length === 0 ? (
                      <tr><td colSpan={7} className="p-6 text-center text-slate-400">{isEn ? 'No visitor access events recorded yet.' : 'هنوز رویداد تردد مراجعان ثبت نشده است.'}</td></tr>
                    ) : visitorEvents.map((ev) => (
                      <tr key={ev.id} className={isLightMode ? 'hover:bg-slate-50' : 'hover:bg-white/[0.03]'}>
                        <td className="px-3 py-2 font-mono text-[11px] whitespace-nowrap">{formatDateTime(ev.createdAt)}</td>
                        <td className="px-3 py-2 font-mono text-[11px]">{ev.eventType}</td>
                        <td className="px-3 py-2">{ev.personName || '-'} {ev.referenceCode ? <span className="font-mono text-[10px] text-cyan-400">({ev.referenceCode})</span> : null}</td>
                        <td className="px-3 py-2">{ev.buildingName || '-'}</td>
                        <td className="px-3 py-2">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${ev.result === 'denied' ? 'bg-rose-500/20 text-rose-300' : ev.result === 'warning' ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'}`}>
                            {ev.result}
                          </span>
                        </td>
                        <td className="px-3 py-2">{ev.actorName || '-'}</td>
                        <td className="px-3 py-2 max-w-xs truncate">{ev.details || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {(entryLogSource === 'system' || entryLogSource === 'all') && (
            <UserLoginReportsSection
              loginReports={loginReports}
              isLoading={isLoginReportsLoading}
              loadError={loginReportsError}
              selectedTimeframe="all"
              isWithinTimeframe={() => true}
              formatDateTime={formatDateTime}
              formatDateOnly={formatDateOnly}
              onRefresh={loadLoginReports}
              onExportCsv={(events) => exportLoginReportsAsCsv(events)}
              activeBlocklist={blocklistEntries}
              onOpenBlockModal={(targetType, targetValue) => {
                setBlockModalState({
                  isOpen: true,
                  targetType,
                  targetValue,
                  lockTarget: true,
                });
              }}
              onNavigateToBlockedPage={() => setActiveSection('blocked')}
              lastBlockBanner={lastBlockBanner}
              onDismissBlockBanner={() => setLastBlockBanner(null)}
              isEn={isEn}
              isRtl={isRtl}
              isLightMode={isLightMode}
            />
          )}
        </div>
      )}

      {activeSection === 'blocked' && (
        <BlockedAccessManagementSection
          entries={blocklistEntries}
          summary={blocklistSummary}
          isLoading={isBlocklistLoading}
          loadError={blocklistError}
          formatDateTime={formatDateTime}
          onRefresh={loadBlocklist}
          onOpenAddBlockModal={(targetType = 'ip', targetValue = '') => {
            setBlockModalState({
              isOpen: true,
              targetType,
              targetValue,
              lockTarget: false,
            });
          }}
          onUnblocked={() => {
            loadBlocklist();
            loadLoginReports();
          }}
          onExportCsv={(rows) => exportAuthBlocklistAsCsv(rows)}
          onNavigateBackToLogins={() => setActiveSection('logins')}
          isEn={isEn}
          isRtl={isRtl}
          isLightMode={isLightMode}
        />
      )}

      {activeSection === 'reports' && (
        <AuditEmailReportsListPanel
          reportsList={reportsList}
          isReportsLoading={isReportsLoading}
          sendingReportId={sendingReportId}
          smtpStatus={smtpStatus}
          reportsFeedback={reportsFeedback}
          onDismissFeedback={() => setReportsFeedback(null)}
          onRefresh={loadReportsList}
          onCreateNew={() => {
            setSelectedReportForEdit(null);
            setModalInitialMode('config');
            setIsEmailReportModalOpen(true);
          }}
          onToggleReport={handleToggleReport}
          onSendNow={handleSendReportNow}
          onPreviewReport={(report) => {
            setSelectedReportForEdit(report);
            setModalInitialMode('preview');
            setIsEmailReportModalOpen(true);
          }}
          onEditReport={(report) => {
            setSelectedReportForEdit(report);
            setModalInitialMode('config');
            setIsEmailReportModalOpen(true);
          }}
          onDeleteReport={(report) => setReportToDelete(report)}
          isEn={isEn}
          isLightMode={isLightMode}
        />
      )}

      {/* Email Report Modal */}
      {isEmailReportModalOpen && (
        <AuditEmailReportModal
          isOpen={isEmailReportModalOpen}
          onClose={() => {
            setIsEmailReportModalOpen(false);
            setSelectedReportForEdit(null);
          }}
          reportToEdit={selectedReportForEdit}
          initialMode={modalInitialMode}
          onSaved={() => {
            setIsEmailReportModalOpen(false);
            setSelectedReportForEdit(null);
            loadReportsList();
          }}
          isLightMode={isLightMode}
        />
      )}

      {/* Block User/IP Modal */}
      {blockModalState.isOpen && (
        <BlockAuthTargetModal
          isOpen={blockModalState.isOpen}
          onClose={() => setBlockModalState((prev) => ({ ...prev, isOpen: false }))}
          initialTargetType={blockModalState.targetType}
          initialTargetValue={blockModalState.targetValue}
          lockTarget={blockModalState.lockTarget}
          onBlocked={(entry) => {
            setLastBlockBanner({
              targetType: entry.targetType,
              displayValue: entry.targetValue,
            });
            loadBlocklist();
            loadLoginReports();
          }}
          isEn={isEn}
          isRtl={isRtl}
          isLightMode={isLightMode}
        />
      )}

      {/* Confirm Delete Report Modal */}
      {reportToDelete && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-slate-900 p-5 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="font-bold text-sm text-white">
                {isEn ? 'Delete Email Report?' : 'حذف گزارش ایمیل؟'}
              </h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {isEn
                ? `Are you sure you want to permanently delete "${reportToDelete.reportTitle || reportToDelete.id}"?`
                : `آیا از حذف دائمی گزارش «${reportToDelete.reportTitle || reportToDelete.id}» اطمینان دارید؟`}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportToDelete(null)}
                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                {isEn ? 'Cancel' : 'انصراف'}
              </button>
              <button
                type="button"
                onClick={handleDeleteReport}
                disabled={isDeletingReport}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {isDeletingReport ? (isEn ? 'Deleting...' : 'در حال حذف...') : (isEn ? 'Delete' : 'حذف')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
