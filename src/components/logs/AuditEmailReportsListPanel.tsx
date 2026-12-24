import React, { useEffect, useMemo, useState } from 'react';
import {
  Mail,
  Plus,
  RefreshCw,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  X,
  FileText,
  Clock,
  FileSpreadsheet,
  Send,
  Eye,
  Sliders,
  Trash2,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { AuditReportScheduleConfig } from '../../types';
import { formatPanelDateTime } from '../../utils/dateLocale';

export interface AuditEmailReportsListPanelProps {
  reportsList: AuditReportScheduleConfig[];
  isReportsLoading: boolean;
  sendingReportId: string | null;
  smtpStatus: {
    configured: boolean;
    from: string;
    host: string;
    port: number;
    secure?: string;
  };
  reportsFeedback: { type: 'success' | 'error' | 'info'; message: string } | null;
  onDismissFeedback: () => void;
  onRefresh: () => void;
  onCreateNew: () => void;
  onToggleReport: (report: AuditReportScheduleConfig) => void;
  onSendNow: (report: AuditReportScheduleConfig) => void;
  onPreviewReport: (report: AuditReportScheduleConfig) => void;
  onEditReport: (report: AuditReportScheduleConfig) => void;
  onDeleteReport: (report: AuditReportScheduleConfig) => void;
  isEn: boolean;
  isLightMode?: boolean;
}

export const AuditEmailReportsListPanel: React.FC<AuditEmailReportsListPanelProps> = ({
  reportsList,
  isReportsLoading,
  sendingReportId,
  smtpStatus,
  reportsFeedback,
  onDismissFeedback,
  onRefresh,
  onCreateNew,
  onToggleReport,
  onSendNow,
  onPreviewReport,
  onEditReport,
  onDeleteReport,
  isEn,
  isLightMode = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'enabled' | 'paused'>('all');

  const formatFrequency = (report: AuditReportScheduleConfig): string => {
    if (report.frequency === 'hourly') return isEn ? 'Every Hour' : 'هر یک ساعت';
    if (report.frequency === 'daily') {
      return isEn
        ? `Daily at ${report.timeOfDay || '08:00'}`
        : `روزانه ساعت ${report.timeOfDay || '08:00'}`;
    }
    if (report.frequency === 'weekly') {
      const daysEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const daysFa = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه', 'شنبه'];
      const idx = report.dayOfWeek !== undefined ? Number(report.dayOfWeek) : 1;
      return isEn
        ? `Weekly (${daysEn[idx]}) at ${report.timeOfDay || '08:00'}`
        : `هفتگی (${daysFa[idx]}) ساعت ${report.timeOfDay || '08:00'}`;
    }
    if (report.frequency === 'monthly') {
      return isEn
        ? `Monthly (Day ${report.dayOfMonth || 1}) at ${report.timeOfDay || '08:00'}`
        : `ماهانه (روز ${report.dayOfMonth || 1}) ساعت ${report.timeOfDay || '08:00'}`;
    }
    return report.frequency || 'daily';
  };

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reportsList.filter((r) => {
      if (statusFilter === 'enabled' && !r.enabled) return false;
      if (statusFilter === 'paused' && r.enabled) return false;
      if (!q) return true;
      return (
        String(r.reportTitle || '').toLowerCase().includes(q) ||
        String(r.id || '').toLowerCase().includes(q) ||
        (Array.isArray(r.recipients) ? r.recipients.join(' ').toLowerCase() : '').includes(q)
      );
    });
  }, [reportsList, searchQuery, statusFilter]);

  useEffect(() => {
    // Keep view reactive
  }, [filteredReports.length]);

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Header Banner */}
      <div className="p-5 rounded-2xl audit-glass-panel border border-white/10 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-cyan-400 flex items-center justify-center text-white shadow-lg shadow-indigo-500/25 shrink-0">
            <Mail className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
                {isEn ? 'Scheduled Email Reports' : 'گزارش‌های زمان‌بندی‌شده ایمیل'}
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                {reportsList.length}
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
              {isEn
                ? 'Schedule automated email reports for portal audit, user logins, RBAC policy changes, and security events.'
                : 'ایجاد و زمان‌بندی گزارش‌های ایمیل برای ممیزی پنل، گزارش ورود کاربران، تغییرات دسترسی (RBAC) و رویدادهای امنیتی.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          {smtpStatus.configured ? (
            <div className="px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-mono flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>{isEn ? 'SMTP Online' : 'درگاه SMTP: فعال'}</span>
            </div>
          ) : (
            <div className="px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-mono flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>{isEn ? 'SMTP Not Configured' : 'درگاه SMTP تنظیم نشده'}</span>
            </div>
          )}

          <button
            type="button"
            onClick={onRefresh}
            disabled={isReportsLoading}
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white border border-white/10 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isReportsLoading ? 'animate-spin text-cyan-400' : ''}`} />
            <span>{isEn ? 'Refresh' : 'بروزرسانی'}</span>
          </button>

          <button
            type="button"
            onClick={onCreateNew}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 hover:from-indigo-500 hover:to-cyan-400 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-indigo-600/30 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? 'New Report' : 'ایجاد گزارش جدید'}</span>
          </button>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-2xl audit-glass-panel border border-white/10 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-400">{isEn ? 'Total Reports' : 'کل گزارش‌ها'}</div>
            <div className="text-2xl font-black text-white font-mono mt-1">{reportsList.length}</div>
          </div>
          <FileText className="w-6 h-6 text-indigo-400 opacity-80" />
        </div>
        <div className="p-4 rounded-2xl audit-glass-panel border border-white/10 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-400">{isEn ? 'Active Schedules' : 'گزارش‌های فعال'}</div>
            <div className="text-2xl font-black text-emerald-400 font-mono mt-1">
              {reportsList.filter((r) => r.enabled).length}
            </div>
          </div>
          <CheckCircle2 className="w-6 h-6 text-emerald-400 opacity-80" />
        </div>
        <div className="p-4 rounded-2xl audit-glass-panel border border-white/10 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-400">{isEn ? 'Unique Recipients' : 'گیرندگان یکتا'}</div>
            <div className="text-2xl font-black text-purple-400 font-mono mt-1">
              {Array.from(new Set(reportsList.flatMap((r) => r.recipients || []))).length}
            </div>
          </div>
          <Mail className="w-6 h-6 text-purple-400 opacity-80" />
        </div>
      </div>

      {/* Feedback */}
      {reportsFeedback && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs ${
            reportsFeedback.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
              : reportsFeedback.type === 'error'
              ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
              : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {reportsFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : reportsFeedback.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{reportsFeedback.message}</span>
          </div>
          <button type="button" onClick={onDismissFeedback} className="p-1 rounded hover:bg-white/10 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between p-3.5 rounded-2xl audit-glass-panel border border-white/10">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isEn ? 'Search reports or recipients...' : 'جستجو در عنوان گزارش یا ایمیل گیرنده...'}
            className={`w-full ps-9 pe-3 py-2 rounded-xl border text-xs ${
              isLightMode
                ? 'bg-white border-slate-300 text-slate-900'
                : 'bg-slate-950/70 border-white/10 text-white'
            }`}
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as any)}
          className={`px-3 py-2 rounded-xl border text-xs cursor-pointer ${
            isLightMode
              ? 'bg-white border-slate-300 text-slate-800'
              : 'bg-slate-950/70 border-white/10 text-slate-200'
          }`}
        >
          <option value="all">{isEn ? 'All Statuses' : 'همه وضعیت‌ها'}</option>
          <option value="enabled">{isEn ? 'Active Only' : 'فقط فعال'}</option>
          <option value="paused">{isEn ? 'Paused Only' : 'فقط متوقف'}</option>
        </select>
      </div>

      {/* Reports Table */}
      <div className="rounded-2xl audit-glass-panel border border-white/10 overflow-x-auto">
        {filteredReports.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400 space-y-2">
            <Mail className="w-8 h-8 mx-auto opacity-40" />
            <p>
              {isEn
                ? 'No audit email reports configured yet.'
                : 'هنوز هیچ گزارش ایمیلی ثبت نشده است.'}
            </p>
          </div>
        ) : (
          <table className="w-full text-xs">
            <thead className="border-b border-white/10 bg-white/[0.02] text-slate-400">
              <tr>
                <th className="px-4 py-3 text-start font-semibold">{isEn ? 'Report' : 'عنوان گزارش'}</th>
                <th className="px-3 py-3 text-start font-semibold">{isEn ? 'Schedule' : 'زمان‌بندی'}</th>
                <th className="px-3 py-3 text-start font-semibold">{isEn ? 'Recipients' : 'گیرندگان'}</th>
                <th className="px-3 py-3 text-start font-semibold">{isEn ? 'Status' : 'وضعیت'}</th>
                <th className="px-3 py-3 text-start font-semibold">{isEn ? 'Last Sent' : 'آخرین ارسال'}</th>
                <th className="px-4 py-3 text-end font-semibold">{isEn ? 'Actions' : 'عملیات'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredReports.map((report) => {
                const isSendingThis = sendingReportId === report.id;
                const recipients = Array.isArray(report.recipients) ? report.recipients : [];
                return (
                  <tr key={report.id} className="hover:bg-white/[0.02] transition">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-xl bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
                          <ShieldCheck className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="font-bold text-white">
                            {report.reportTitle || (isEn ? 'Audit Report' : 'گزارش ممیزی')}
                          </div>
                          <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                            <span>
                              {isEn
                                ? `Window: ${report.timeframeHours || 24}h`
                                : `بازه: ${report.timeframeHours || 24} ساعت`}
                            </span>
                            {report.attachCsv && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 text-[10px]">
                                <FileSpreadsheet className="w-2.5 h-2.5" />
                                CSV
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/10 text-indigo-300 border border-indigo-500/25">
                        <Clock className="w-3 h-3" />
                        <span>{formatFrequency(report)}</span>
                      </span>
                    </td>
                    <td className="px-3 py-3.5">
                      {recipients.length === 0 ? (
                        <span className="text-amber-400 italic">{isEn ? 'None' : 'بدون گیرنده'}</span>
                      ) : (
                        <div className="flex items-center gap-1 flex-wrap">
                          <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 font-mono text-[11px]">
                            {recipients[0]}
                          </span>
                          {recipients.length > 1 && (
                            <span className="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300 text-[10px] font-bold">
                              +{recipients.length - 1}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onToggleReport(report)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${
                          report.enabled
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                            : 'bg-slate-500/15 text-slate-400 border-slate-500/30'
                        }`}
                      >
                        {report.enabled ? (isEn ? 'Active' : 'فعال') : isEn ? 'Paused' : 'متوقف'}
                      </button>
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap text-slate-400 font-mono text-[11px]">
                      {report.lastSentAt
                        ? formatPanelDateTime(report.lastSentAt, isEn)
                        : isEn
                        ? 'Never'
                        : 'ارسال نشده'}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSendNow(report)}
                          disabled={isSendingThis || !smtpStatus.configured}
                          className="p-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/35 disabled:opacity-40 text-indigo-300 border border-indigo-500/30 cursor-pointer"
                          title={isEn ? 'Send Now' : 'ارسال فوری'}
                        >
                          {isSendingThis ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Send className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onPreviewReport(report)}
                          className="p-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/30 cursor-pointer"
                          title={isEn ? 'Preview' : 'پیش‌نمایش'}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditReport(report)}
                          className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-200 border border-white/10 cursor-pointer"
                          title={isEn ? 'Edit' : 'ویرایش'}
                        >
                          <Sliders className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteReport(report)}
                          className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 text-rose-400 border border-rose-500/20 cursor-pointer"
                          title={isEn ? 'Delete' : 'حذف'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
