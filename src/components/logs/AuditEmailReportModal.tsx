import React, { useEffect, useState } from 'react';
import {
  Mail,
  X,
  Save,
  Eye,
  Plus,
  Trash2,
  Clock,
  ShieldCheck,
  FileSpreadsheet,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { AuditLogCategory, AuditReportScheduleConfig } from '../../types';
import {
  saveAuditEmailReportApi,
  previewAuditReportApi,
} from '../../services/api';
import { useLanguage } from '../../i18n/LanguageContext';

export interface AuditEmailReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  reportToEdit?: AuditReportScheduleConfig | null;
  initialMode?: 'config' | 'preview';
  onSaved?: () => void;
  isLightMode?: boolean;
}

const AUDIT_CATEGORIES: Array<{ id: AuditLogCategory; labelEn: string; labelFa: string }> = [
  { id: 'system_auth', labelEn: 'Authentication & Logins', labelFa: 'احراز هویت و ورود کاربران' },
  { id: 'visitor_access', labelEn: 'Visitor & Access Management', labelFa: 'مدیریت مراجعان و تردد' },
  { id: 'incident_management', labelEn: 'Incident Management & Logbook', labelFa: 'مدیریت حوادث و دفتر وقایع' },
  { id: 'rbac_policy', labelEn: 'RBAC & Access Policies', labelFa: 'قوانین و سطوح دسترسی (RBAC)' },
  { id: 'user_management', labelEn: 'Users & Groups', labelFa: 'مدیریت کاربران و گروه‌ها' },
  { id: 'system', labelEn: 'System & Settings', labelFa: 'تنظیمات و سیستم' },
  { id: 'backup_recovery', labelEn: 'Backup & Restore', labelFa: 'بکاپ و بازیابی' },
];

const REPORT_TYPES: Array<{ id: string; labelEn: string; labelFa: string }> = [
  { id: 'audit_fleet', labelEn: 'Security & Audit Events (All)', labelFa: 'گزارش جامع امنیتی و ممیزی' },
  { id: 'vam_daily_visitors', labelEn: 'Daily Visitor Report', labelFa: 'گزارش روزانه مراجعان' },
  { id: 'vam_people_inside', labelEn: 'Current People Inside', labelFa: 'گزارش افراد حاضر در سازمان' },
  { id: 'vam_entry_exit', labelEn: 'Visitor Entry & Exit History', labelFa: 'تاریخچه ورود و خروج مراجعان' },
  { id: 'vam_unscheduled', labelEn: 'Unscheduled Visits', labelFa: 'ملاقات‌های بدون هماهنگی قبلی' },
  { id: 'vam_restrictions', labelEn: 'Access Restriction Activity', labelFa: 'فعالیت محدودیت‌های دسترسی' },
  { id: 'vam_failed_access', labelEn: 'Failed Access Attempts', labelFa: 'تلاش‌های ناموفق ورود' },
  { id: 'vam_exceptions', labelEn: 'Exceptional Access Authorizations', labelFa: 'مجوزهای ورود استثنایی' },
  { id: 'inc_daily_summary', labelEn: 'Daily Incident Summary', labelFa: 'خلاصه روزانه حوادث' },
  { id: 'inc_critical_high', labelEn: 'Critical & High-Severity Incidents', labelFa: 'حوادث بحرانی و مهم' },
  { id: 'inc_open_overdue', labelEn: 'Open & Overdue Incidents', labelFa: 'حوادث باز و سررسیدگذشته' },
  { id: 'inc_by_building', labelEn: 'Incidents by Building', labelFa: 'حوادث به تفکیک ساختمان' },
  { id: 'inc_by_category', labelEn: 'Incidents by Category', labelFa: 'حوادث به تفکیک دسته‌بندی' },
  { id: 'inc_resolution_perf', labelEn: 'Incident Resolution Performance', labelFa: 'عملکرد حل حوادث' },
  { id: 'inc_actions_status', labelEn: 'Corrective Action Status', labelFa: 'وضعیت اقدامات اصلاحی' },
  { id: 'inc_daily_logbook', labelEn: 'Daily Occurrence Logbook', labelFa: 'دفتر وقایع روزانه' },
  { id: 'inc_shift_handover', labelEn: 'Shift Handover Report', labelFa: 'گزارش تحویل شیفت' },
];

export const AuditEmailReportModal: React.FC<AuditEmailReportModalProps> = ({
  isOpen,
  onClose,
  reportToEdit = null,
  initialMode = 'config',
  onSaved,
  isLightMode = false,
}) => {
  const { isEn } = useLanguage();
  const [mode, setMode] = useState<'config' | 'preview'>(initialMode);
  const [saving, setSaving] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewHtml, setPreviewHtml] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [recipientInput, setRecipientInput] = useState('');

  const [config, setConfig] = useState<AuditReportScheduleConfig>({
    reportType: 'audit_fleet',
    reportTitle: '',
    enabled: true,
    frequency: 'daily',
    timeOfDay: '08:00',
    dayOfWeek: 1,
    dayOfMonth: 1,
    recipients: [],
    timeframeHours: 24,
    selectedCategories: AUDIT_CATEGORIES.map((c) => c.id),
    minSeverity: 'all',
    statusFilter: 'all',
    includeCommands: false,
    includeServerCommands: false,
    attachCsv: true,
    reportLanguage: isEn ? 'en' : 'fa',
  });

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setFeedback(null);
    if (reportToEdit) {
      setConfig({
        ...reportToEdit,
        reportType: (reportToEdit.reportType || 'audit_fleet') as any,
        includeCommands: false,
        includeServerCommands: false,
        selectedCategories:
          Array.isArray(reportToEdit.selectedCategories) && reportToEdit.selectedCategories.length > 0
            ? reportToEdit.selectedCategories.filter((c) => AUDIT_CATEGORIES.some((a) => a.id === c))
            : AUDIT_CATEGORIES.map((c) => c.id),
        recipients: Array.isArray(reportToEdit.recipients) ? reportToEdit.recipients : [],
      });
    } else {
      setConfig({
        reportType: 'audit_fleet',
        reportTitle: isEn ? 'Daily Security & Login Audit Report' : 'گزارش روزانه امنیتی و ورود کاربران',
        enabled: true,
        frequency: 'daily',
        timeOfDay: '08:00',
        dayOfWeek: 1,
        dayOfMonth: 1,
        recipients: [],
        timeframeHours: 24,
        selectedCategories: AUDIT_CATEGORIES.map((c) => c.id),
        minSeverity: 'all',
        statusFilter: 'all',
        includeCommands: false,
        includeServerCommands: false,
        attachCsv: true,
        reportLanguage: isEn ? 'en' : 'fa',
      });
    }
  }, [isOpen, reportToEdit, initialMode, isEn]);

  const loadPreview = async () => {
    setPreviewLoading(true);
    setFeedback(null);
    try {
      const res = await previewAuditReportApi({
        config,
        portalLogs: [],
        commandLogs: [],
        isEn: config.reportLanguage === 'en',
      });
      setPreviewHtml(res.html || '');
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || (isEn ? 'Failed to generate preview.' : 'خطا در تولید پیش‌نمایش گزارش.'),
      });
    } finally {
      setPreviewLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && mode === 'preview') {
      loadPreview();
    }
  }, [isOpen, mode]);

  if (!isOpen) return null;

  const handleAddRecipient = () => {
    const email = recipientInput.trim().toLowerCase();
    if (!email || !email.includes('@')) return;
    if (!config.recipients.includes(email)) {
      setConfig((prev) => ({ ...prev, recipients: [...prev.recipients, email] }));
    }
    setRecipientInput('');
  };

  const handleSave = async () => {
    if (!config.reportTitle?.trim()) {
      setFeedback({
        type: 'error',
        text: isEn ? 'Please enter a report title.' : 'لطفاً عنوان گزارش را وارد کنید.',
      });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const payload: AuditReportScheduleConfig = {
        ...config,
        reportType: (config.reportType || 'audit_fleet') as any,
        includeCommands: false,
        includeServerCommands: false,
      };
      await saveAuditEmailReportApi(payload);
      setFeedback({
        type: 'success',
        text: isEn ? 'Email report saved successfully.' : 'گزارش ایمیل با موفقیت ذخیره شد.',
      });
      onSaved?.();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || (isEn ? 'Failed to save report.' : 'خطا در ذخیره گزارش.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const toggleCategory = (catId: AuditLogCategory) => {
    setConfig((prev) => {
      const current: AuditLogCategory[] = prev.selectedCategories || [];
      const exists = current.includes(catId);
      return {
        ...prev,
        selectedCategories: exists ? current.filter((c) => c !== catId) : [...current, catId],
      };
    });
  };

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-4">
      <div
        className={`w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${
          isLightMode
            ? 'bg-white border-slate-200 text-slate-900'
            : 'bg-slate-900 border-white/15 text-slate-100'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold">
                {reportToEdit
                  ? isEn
                    ? 'Edit Audit Email Report'
                    : 'ویرایش گزارش ایمیل ممیزی'
                  : isEn
                  ? 'New Audit Email Report'
                  : 'ایجاد گزارش ایمیل ممیزی جدید'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {isEn
                  ? 'Automated security, user login, RBAC, and portal audit email schedule'
                  : 'زمان‌بندی ارسال گزارش‌های امنیتی، ورود کاربران، قوانین RBAC و رویدادهای پنل'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switch */}
        <div className="px-5 py-2.5 border-b border-white/10 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode('config')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              mode === 'config'
                ? 'bg-indigo-600 text-white'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{isEn ? 'Configuration' : 'تنظیمات گزارش'}</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('preview')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              mode === 'preview'
                ? 'bg-cyan-600 text-white'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{isEn ? 'Email Preview' : 'پیش‌نمایش ایمیل'}</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {feedback && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                feedback.type === 'success'
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {mode === 'config' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-semibold">
                    {isEn ? 'Report Title' : 'عنوان گزارش'}
                  </label>
                  <input
                    type="text"
                    value={config.reportTitle || ''}
                    onChange={(e) => setConfig({ ...config, reportTitle: e.target.value })}
                    className={`w-full px-3 py-2 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/50 ${
                      isLightMode
                        ? 'bg-slate-50 border-slate-300 text-slate-900'
                        : 'bg-slate-950/70 border-white/10 text-white'
                    }`}
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-semibold">
                    {isEn ? 'Report Type' : 'نوع گزارش'}
                  </label>
                  <select
                    value={config.reportType || 'audit_fleet'}
                    onChange={(e) => setConfig({ ...config, reportType: e.target.value as any })}
                    className={`w-full px-3 py-2 rounded-xl border text-xs ${
                      isLightMode
                        ? 'bg-slate-50 border-slate-300 text-slate-900'
                        : 'bg-slate-950/70 border-white/10 text-white'
                    }`}
                  >
                    {REPORT_TYPES.map((rt) => (
                      <option key={rt.id} value={rt.id}>
                        {isEn ? rt.labelEn : rt.labelFa}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-indigo-400" />
                    <span>{isEn ? 'Schedule Frequency' : 'دوره ارسال'}</span>
                  </label>
                  <select
                    value={config.frequency}
                    onChange={(e) =>
                      setConfig({ ...config, frequency: e.target.value as any })
                    }
                    className={`w-full px-3 py-2 rounded-xl border text-xs ${
                      isLightMode
                        ? 'bg-slate-50 border-slate-300 text-slate-900'
                        : 'bg-slate-950/70 border-white/10 text-white'
                    }`}
                  >
                    <option value="hourly">{isEn ? 'Hourly' : 'ساعتی'}</option>
                    <option value="daily">{isEn ? 'Daily' : 'روزانه'}</option>
                    <option value="weekly">{isEn ? 'Weekly' : 'هفتگی'}</option>
                    <option value="monthly">{isEn ? 'Monthly' : 'ماهانه'}</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">
                    {isEn ? 'Time of Day (HH:MM)' : 'ساعت ارسال'}
                  </label>
                  <input
                    type="time"
                    value={config.timeOfDay || '08:00'}
                    onChange={(e) => setConfig({ ...config, timeOfDay: e.target.value })}
                    className={`w-full px-3 py-2 rounded-xl border text-xs font-mono ${
                      isLightMode
                        ? 'bg-slate-50 border-slate-300 text-slate-900'
                        : 'bg-slate-950/70 border-white/10 text-white'
                    }`}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">
                    {isEn ? 'Lookback Window (Hours)' : 'بازه زمانی لاگ‌ها (ساعت)'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    value={config.timeframeHours || 24}
                    onChange={(e) =>
                      setConfig({ ...config, timeframeHours: Math.max(1, Number(e.target.value) || 24) })
                    }
                    className={`w-full px-3 py-2 rounded-xl border text-xs font-mono ${
                      isLightMode
                        ? 'bg-slate-50 border-slate-300 text-slate-900'
                        : 'bg-slate-950/70 border-white/10 text-white'
                    }`}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">
                    {isEn ? 'Report Language' : 'زبان ایمیل گزارش'}
                  </label>
                  <select
                    value={config.reportLanguage || 'fa'}
                    onChange={(e) =>
                      setConfig({ ...config, reportLanguage: e.target.value as 'fa' | 'en' })
                    }
                    className={`w-full px-3 py-2 rounded-xl border text-xs ${
                      isLightMode
                        ? 'bg-slate-50 border-slate-300 text-slate-900'
                        : 'bg-slate-950/70 border-white/10 text-white'
                    }`}
                  >
                    <option value="fa">فارسی (RTL)</option>
                    <option value="en">English (LTR)</option>
                  </select>
                </div>
              </div>

              {/* Categories */}
              <div className="space-y-2">
                <label className="text-xs font-semibold block">
                  {isEn ? 'Included Audit Categories' : 'دسته‌بندی‌های لاگ در گزارش'}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {AUDIT_CATEGORIES.map((cat) => {
                    const checked = (config.selectedCategories || []).includes(cat.id);
                    return (
                      <label
                        key={cat.id}
                        className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                          checked
                            ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-200'
                            : 'bg-white/[0.02] border-white/10 text-slate-400'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCategory(cat.id)}
                          className="accent-indigo-500"
                        />
                        <span>{isEn ? cat.labelEn : cat.labelFa}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Recipients */}
              <div className="space-y-2">
                <label className="text-xs font-semibold block">
                  {isEn ? 'Recipient Email Addresses' : 'گیرندگان ایمیل'}
                </label>
                <div className="flex gap-2">
                  <input
                    type="email"
                    value={recipientInput}
                    onChange={(e) => setRecipientInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddRecipient();
                      }
                    }}
                    placeholder="security@example.com"
                    className={`flex-1 px-3 py-2 rounded-xl border text-xs font-mono ${
                      isLightMode
                        ? 'bg-slate-50 border-slate-300 text-slate-900'
                        : 'bg-slate-950/70 border-white/10 text-white'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={handleAddRecipient}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Add' : 'افزودن'}</span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {config.recipients.map((email) => (
                    <span
                      key={email}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-xs font-mono"
                    >
                      <span>{email}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setConfig((prev) => ({
                            ...prev,
                            recipients: prev.recipients.filter((r) => r !== email),
                          }))
                        }
                        className="text-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Options */}
              <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-white/10">
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(config.attachCsv)}
                    onChange={(e) => setConfig({ ...config, attachCsv: e.target.checked })}
                    className="accent-indigo-500"
                  />
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{isEn ? 'Attach CSV file' : 'پیوست فایل CSV'}</span>
                </label>

                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(config.enabled)}
                    onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
                    className="accent-emerald-500"
                  />
                  <span>{isEn ? 'Enable automated schedule' : 'فعال‌سازی ارسال زمان‌بندی‌شده'}</span>
                </label>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              {previewLoading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
                  <RefreshCw className="w-6 h-6 animate-spin text-cyan-400" />
                  <span>{isEn ? 'Generating preview...' : 'در حال ساخت پیش‌نمایش...'}</span>
                </div>
              ) : previewHtml ? (
                <iframe
                  title="Audit Email Preview"
                  srcDoc={previewHtml}
                  sandbox=""
                  className="w-full h-[460px] rounded-xl border border-white/10 bg-white"
                />
              ) : (
                <div className="py-12 text-center text-xs text-slate-400">
                  {isEn ? 'No preview content available.' : 'پیش‌نمایشی برای نمایش وجود ندارد.'}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-white/10 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-semibold cursor-pointer"
          >
            {isEn ? 'Cancel' : 'بستن'}
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{isEn ? 'Save Report' : 'ذخیره گزارش'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
