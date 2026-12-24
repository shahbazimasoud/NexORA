import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, RefreshCw, Info } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { fetchMovReports } from '../../services/movementApi';
import { MovDashboardSummary } from '../../types/movement';
import { MovBadge, movInputClass, movPanelClass } from './MovShared';
import { formatPanelDateTime } from '../../utils/dateLocale';

interface Props {
  isLightMode: boolean;
}

export const MovReportsPage: React.FC<Props> = ({ isLightMode }) => {
  const { isEn } = useLanguage();
  const [reportType, setReportType] = useState('mov_summary');
  const [rows, setRows] = useState<any[]>([]);
  const [summary, setSummary] = useState<MovDashboardSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchMovReports(reportType);
      setRows(res.rows || []);
      setSummary(res.summary || null);
    } catch (e: any) {
      setError(e?.message || (isEn ? 'Failed to load report' : 'خطا در بارگذاری گزارش'));
    } finally {
      setLoading(false);
    }
  }, [reportType, isEn]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-4 animate-fadeIn">
      <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-violet-400" />
            {isEn ? 'Material Movement Reports' : 'گزارش‌های ورود، خروج و جابجایی کالا'}
          </h2>
          <p className="text-xs opacity-70 flex items-center gap-1.5 mt-0.5">
            <Info className="w-3.5 h-3.5 text-violet-400" />
            {isEn
              ? 'Email-scheduled movement reports are managed inside Audit & Log Center → Email Reports.'
              : 'گزارش‌های ایمیلی زمان‌بندی‌شده در مرکز لاگ و ممیزی ← گزارش‌های ایمیلی قابل تنظیم هستند.'}
          </p>
        </div>
        <div className="flex gap-2">
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            className={`${movInputClass(isLightMode)} !w-auto`}
          >
            <option value="mov_summary">{isEn ? 'Movements Summary' : 'خلاصه جابجایی‌ها'}</option>
            <option value="mov_overdue_returns">{isEn ? 'Overdue Returns' : 'برگشت‌های معوق'}</option>
            <option value="mov_discrepancies">{isEn ? 'Discrepancies Report' : 'گزارش مغایرت‌ها'}</option>
            <option value="mov_custody">{isEn ? 'Chain of Custody Log' : 'زنجیره تحویل و مسئولیت'}</option>
          </select>
          <button
            type="button"
            onClick={load}
            className="p-2 rounded-xl bg-white/5 border border-white/10 cursor-pointer hover:bg-white/10"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className={`p-3 rounded-2xl ${movPanelClass(isLightMode)}`}>
            <div className="text-[10px] opacity-65">{isEn ? 'Total' : 'کل'}</div>
            <div className="text-xl font-black mt-0.5">{summary.totalRequests}</div>
          </div>
          <div className={`p-3 rounded-2xl ${movPanelClass(isLightMode)}`}>
            <div className="text-[10px] opacity-65">{isEn ? 'Pending Approval' : 'در انتظار تایید'}</div>
            <div className="text-xl font-black mt-0.5 text-amber-400">{summary.pendingApprovals}</div>
          </div>
          <div className={`p-3 rounded-2xl ${movPanelClass(isLightMode)}`}>
            <div className="text-[10px] opacity-65">{isEn ? 'In Transit' : 'در مسیر'}</div>
            <div className="text-xl font-black mt-0.5 text-sky-400">{summary.inTransit}</div>
          </div>
          <div className={`p-3 rounded-2xl ${movPanelClass(isLightMode)}`}>
            <div className="text-[10px] opacity-65">{isEn ? 'Overdue Returns' : 'برگشت معوق'}</div>
            <div className="text-xl font-black mt-0.5 text-rose-400">{summary.overdueReturns}</div>
          </div>
          <div className={`p-3 rounded-2xl ${movPanelClass(isLightMode)}`}>
            <div className="text-[10px] opacity-65">{isEn ? 'Open Discrepancies' : 'مغایرت باز'}</div>
            <div className="text-xl font-black mt-0.5 text-orange-400">{summary.openDiscrepancies}</div>
          </div>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{error}</div>
      )}

      <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)} overflow-x-auto`}>
        <table className="w-full text-xs">
          <thead>
            <tr className="opacity-65 border-b border-white/10">
              <th className="p-2 text-start">{isEn ? 'Reference' : 'مرجع'}</th>
              <th className="p-2 text-start">{isEn ? 'Person / Handover' : 'شخص / تحویل'}</th>
              <th className="p-2 text-start">{isEn ? 'Scope / Item / Stage' : 'شرح / کالا / مرحله'}</th>
              <th className="p-2 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
              <th className="p-2 text-start">{isEn ? 'Date / Time' : 'زمان'}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="p-6 text-center opacity-60">
                  {isEn ? 'No data available.' : 'داده‌ای یافت نشد.'}
                </td>
              </tr>
            )}
            {rows.map((r, i) => (
              <tr key={i} className="border-b border-white/5">
                <td className="p-2 font-mono font-bold">{r.ref}</td>
                <td className="p-2">{r.person}</td>
                <td className="p-2">{r.scope}</td>
                <td className="p-2">
                  <MovBadge value={r.status} isEn={isEn} />
                </td>
                <td className="p-2 font-mono text-[10px]">{formatPanelDateTime(r.timestamp, isEn)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
