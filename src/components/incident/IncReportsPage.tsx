import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Clock,
  Download,
  RefreshCw,
} from 'lucide-react';
import { IncAnalyticsReport } from '../../types/incident';
import { fetchIncAnalytics } from '../../services/incidentApi';
import { incPanelClass, INC_SEVERITY_META, SHIFT_LABELS } from './IncShared';

export const IncReportsPage: React.FC<{
  isEn: boolean;
  isLightMode: boolean;
}> = ({ isEn, isLightMode }) => {
  const [report, setReport] = useState<IncAnalyticsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchIncAnalytics();
      setReport(res.report);
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Failed loading analytics report.' : 'خطا در دریافت گزارش تحلیلی.'));
    } finally {
      setLoading(false);
    }
  }, [isEn]);

  useEffect(() => {
    void load();
  }, [load]);

  const exportCsv = () => {
    if (!report) return;
    const escapeCell = (v: unknown) => {
      const s = String(v ?? '');
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows: string[][] = [
      ['Metric', 'Value'],
      ['Total Incidents', String(report.totalIncidents)],
      ['Incidents From Logbook', String(report.incidentsFromLogbook)],
      ['Avg Acknowledge (min)', report.avgAckMinutes == null ? '-' : String(report.avgAckMinutes)],
      ['Avg Assign (min)', report.avgAssignMinutes == null ? '-' : String(report.avgAssignMinutes)],
      ['Avg Resolve (hrs)', report.avgResolveHours == null ? '-' : String(report.avgResolveHours)],
      ['Avg Close (hrs)', report.avgCloseHours == null ? '-' : String(report.avgCloseHours)],
      ['Overdue %', `${report.overduePercentage}%`],
      ['Reopened %', `${report.reopenedPercentage}%`],
      ['Action Completion Rate %', `${report.actionCompletionRate}%`],
      [],
      ['Category', 'Count'],
      ...(report.byCategory || []).map((c) => [c.name, String(c.count)]),
      [],
      ['Building', 'Count'],
      ...(report.byBuilding || []).map((b) => [b.name, String(b.count)]),
    ];
    const csv = rows.map((r) => r.map(escapeCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexora-incident-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const panelCls = incPanelClass(isLightMode);
  const maxCat = Math.max(1, ...(report?.byCategory || []).map((x) => x.count));
  const maxBld = Math.max(1, ...(report?.byBuilding || []).map((x) => x.count));
  const maxSev = Math.max(1, ...(report?.bySeverity || []).map((x) => x.count));

  const perfCards = [
    { en: 'Avg Acknowledge Time', fa: 'میانگین زمان تایید اولیه', v: report?.avgAckMinutes == null ? '-' : `${report.avgAckMinutes} min` },
    { en: 'Avg Assignment Time', fa: 'میانگین زمان ارجاع', v: report?.avgAssignMinutes == null ? '-' : `${report.avgAssignMinutes} min` },
    { en: 'Avg Resolution Time', fa: 'میانگین زمان حل حادثه', v: report?.avgResolveHours == null ? '-' : `${report.avgResolveHours} h` },
    { en: 'Avg Closure Time', fa: 'میانگین زمان بستن حادثه', v: report?.avgCloseHours == null ? '-' : `${report.avgCloseHours} h` },
    { en: 'Overdue Incidents %', fa: 'درصد سررسیدگذشته', v: `${report?.overduePercentage ?? 0}%` },
    { en: 'Reopened Incidents %', fa: 'درصد بازگشایی مجدد', v: `${report?.reopenedPercentage ?? 0}%` },
    { en: 'Action Completion Rate', fa: 'نرخ تکمیل اقدامات', v: `${report?.actionCompletionRate ?? 0}%` },
    { en: 'From Occurrence Logbook', fa: 'تبدیل‌شده از دفتر وقایع', v: String(report?.incidentsFromLogbook ?? 0) },
  ];

  return (
    <div className="p-3 sm:p-5 md:p-6 space-y-5 max-w-[1600px] mx-auto animate-fadeIn">
      <div className={`p-5 rounded-2xl ${panelCls} flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
        <div>
          <h1 className="text-lg md:text-xl font-bold flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-cyan-400" />
            <span>{isEn ? 'Incident & Logbook Analytics Reports' : 'گزارش‌های تحلیلی حوادث و دفتر وقایع'}</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {isEn
              ? 'Performance metrics exclude confidential details from scheduled exports. Metric definitions are documented below.'
              : 'شاخص‌های عملکردی با حذف جزئیات محرمانه در خروجی‌های زمان‌بندی‌شده ارائه می‌شوند. تعریف دقیق هر شاخص در پایین صفحه درج شده است.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={exportCsv}
            disabled={!report}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isEn ? 'Export CSV' : 'خروجی CSV'}</span>
          </button>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-amber-400' : ''}`} />
            <span>{isEn ? 'Refresh' : 'بروزرسانی'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{error}</div>
      )}

      {/* Performance KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {perfCards.map((c) => (
          <div key={c.en} className={`p-4 rounded-2xl ${panelCls}`}>
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-cyan-400" />
              <span>{isEn ? c.en : c.fa}</span>
            </div>
            <div className="text-2xl font-bold font-mono mt-1">{c.v}</div>
          </div>
        ))}
      </div>

      {/* Distributions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className={`p-4 rounded-2xl ${panelCls} space-y-2.5`}>
          <h2 className="text-sm font-bold">{isEn ? 'By Category' : 'بر اساس دسته‌بندی'}</h2>
          {(report?.byCategory || []).map((c) => (
            <div key={c.name} className="space-y-1 text-xs">
              <div className="flex justify-between"><span>{c.name}</span><span className="font-mono text-slate-400">{c.count}</span></div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full bg-amber-400" style={{ width: `${Math.round((c.count / maxCat) * 100)}%` }} />
              </div>
            </div>
          ))}
        </div>
        <div className={`p-4 rounded-2xl ${panelCls} space-y-2.5`}>
          <h2 className="text-sm font-bold">{isEn ? 'By Building' : 'بر اساس ساختمان'}</h2>
          {(report?.byBuilding || []).map((b) => (
            <div key={b.name} className="space-y-1 text-xs">
              <div className="flex justify-between"><span>{b.name}</span><span className="font-mono text-slate-400">{b.count}</span></div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full bg-indigo-400" style={{ width: `${Math.round((b.count / maxBld) * 100)}%` }} />
              </div>
            </div>
          ))}
        </div>
        <div className={`p-4 rounded-2xl ${panelCls} space-y-2.5`}>
          <h2 className="text-sm font-bold">{isEn ? 'By Severity' : 'بر اساس شدت'}</h2>
          {(report?.bySeverity || []).map((s) => (
            <div key={s.severity} className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span>{INC_SEVERITY_META[s.severity]?.[isEn ? 'en' : 'fa'] || s.severity}</span>
                <span className="font-mono text-slate-400">{s.count}</span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full bg-rose-400" style={{ width: `${Math.round((s.count / maxSev) * 100)}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Logbook by shift & Recurring */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className={`p-4 rounded-2xl ${panelCls} space-y-2.5`}>
          <h2 className="text-sm font-bold">{isEn ? 'Logbook Activity by Shift' : 'فعالیت دفتر وقایع به تفکیک شیفت'}</h2>
          {(report?.logbookByShift || []).length === 0 ? (
            <div className="text-xs text-slate-400 py-4">{isEn ? 'No data.' : 'داده‌ای ثبت نشده.'}</div>
          ) : (report?.logbookByShift || []).map((s) => (
            <div key={s.shift} className="flex justify-between p-2.5 rounded-xl bg-white/[0.03] border border-white/10 text-xs">
              <span>{SHIFT_LABELS[s.shift]?.[isEn ? 'en' : 'fa'] || s.shift}</span>
              <span className="font-mono font-bold">{s.count}</span>
            </div>
          ))}
        </div>

        <div className={`p-4 rounded-2xl ${panelCls} space-y-2.5`}>
          <h2 className="text-sm font-bold">{isEn ? 'Recurring Categories' : 'دسته‌بندی‌های پرتکرار'}</h2>
          {(report?.recurringCategories || []).length === 0 ? (
            <div className="text-xs text-slate-400 py-4">{isEn ? 'No recurring patterns yet.' : 'الگوی تکراری ثبت نشده.'}</div>
          ) : (report?.recurringCategories || []).map((r) => (
            <div key={r.name} className="flex justify-between p-2.5 rounded-xl bg-white/[0.03] border border-white/10 text-xs">
              <span>{r.name}</span>
              <span className="font-mono font-bold text-amber-300">{r.count}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Metric Definitions */}
      {(report?.metricDefinitions || []).length > 0 && (
        <div className={`p-4 rounded-2xl ${panelCls} space-y-2`}>
          <h2 className="text-sm font-bold">{isEn ? 'Metric Definitions' : 'تعریف شاخص‌های محاسباتی'}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
            {report!.metricDefinitions.map((m) => (
              <div key={m.key} className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                <div className="font-mono text-[10px] text-cyan-400 font-bold">{m.key}</div>
                <div className="text-slate-300 mt-0.5">{isEn ? m.en : m.fa}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
