import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRightLeft,
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardList,
  Clock,
  FolderOpen,
  Layers,
  RefreshCw,
  Search,
  ShieldAlert,
  TrendingUp,
  UserX,
} from 'lucide-react';
import { IncDashboardSummary, IncMetadata } from '../../types/incident';
import { fetchIncDashboard, fetchIncMetadata } from '../../services/incidentApi';
import { incInputClass, incPanelClass, INC_SEVERITY_META, INC_STATUS_META } from './IncShared';
import { LocalizedDateInput } from '../common/LocalizedDateInput';
import { formatPanelDate } from '../../utils/dateLocale';

export const IncDashboardPage: React.FC<{
  isEn: boolean;
  isLightMode: boolean;
  onNavigate?: (tab: string) => void;
}> = ({ isEn, isLightMode, onNavigate }) => {
  const [summary, setSummary] = useState<IncDashboardSummary | null>(null);
  const [metadata, setMetadata] = useState<IncMetadata | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState({
    dateFrom: '',
    dateTo: '',
    buildingId: 'all',
    departmentId: 'all',
    categoryId: 'all',
    severity: 'all',
    status: 'all',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [metaRes, dashRes] = await Promise.all([
        fetchIncMetadata(),
        fetchIncDashboard(filters),
      ]);
      setMetadata(metaRes);
      setSummary(dashRes.summary);
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Failed loading dashboard.' : 'خطا در دریافت اطلاعات داشبورد.'));
    } finally {
      setLoading(false);
    }
  }, [filters, isEn]);

  useEffect(() => {
    void load();
  }, [load]);

  const panelCls = incPanelClass(isLightMode);
  const inputCls = incInputClass(isLightMode);

  const kpis = [
    { labelEn: 'Total Incidents', labelFa: 'کل حوادث', value: summary?.totalIncidents ?? 0, icon: Layers, color: 'text-cyan-400', bg: 'bg-cyan-500/15 border-cyan-500/30', tab: 'inc-all' },
    { labelEn: 'New Incidents', labelFa: 'حوادث جدید', value: summary?.newIncidents ?? 0, icon: AlertOctagon, color: 'text-sky-400', bg: 'bg-sky-500/15 border-sky-500/30', tab: 'inc-open' },
    { labelEn: 'Open Incidents', labelFa: 'حوادث باز', value: summary?.openIncidents ?? 0, icon: FolderOpen, color: 'text-amber-400', bg: 'bg-amber-500/15 border-amber-500/30', tab: 'inc-open' },
    { labelEn: 'Under Investigation', labelFa: 'در حال بررسی', value: summary?.underInvestigation ?? 0, icon: Search, color: 'text-purple-400', bg: 'bg-purple-500/15 border-purple-500/30', tab: 'inc-investigations' },
    { labelEn: 'High & Critical', labelFa: 'شدت بالا و بحرانی', value: summary?.highAndCritical ?? 0, icon: ShieldAlert, color: 'text-rose-400', bg: 'bg-rose-500/15 border-rose-500/30', tab: 'inc-open' },
    { labelEn: 'Awaiting Assignment', labelFa: 'در انتظار ارجاع', value: summary?.awaitingAssignment ?? 0, icon: UserX, color: 'text-indigo-400', bg: 'bg-indigo-500/15 border-indigo-500/30', tab: 'inc-open' },
    { labelEn: 'Awaiting Review', labelFa: 'در انتظار بازبینی', value: summary?.awaitingReview ?? 0, icon: Clock, color: 'text-yellow-400', bg: 'bg-yellow-500/15 border-yellow-500/30', tab: 'inc-review' },
    { labelEn: 'Overdue Incidents', labelFa: 'حوادث سررسیدگذشته', value: summary?.overdueIncidents ?? 0, icon: AlertTriangle, color: 'text-orange-400', bg: 'bg-orange-500/15 border-orange-500/30', tab: 'inc-open' },
    { labelEn: 'Resolved', labelFa: 'حل‌شده', value: summary?.resolvedIncidents ?? 0, icon: CheckCircle2, color: 'text-emerald-400', bg: 'bg-emerald-500/15 border-emerald-500/30', tab: 'inc-closed' },
    { labelEn: 'Closed', labelFa: 'بسته‌شده', value: summary?.closedIncidents ?? 0, icon: CheckCircle2, color: 'text-slate-400', bg: 'bg-slate-500/15 border-slate-500/30', tab: 'inc-closed' },
    { labelEn: 'Open / Overdue Actions', labelFa: 'اقدامات باز / سررسیدگذشته', value: `${summary?.openActionsCount ?? 0} / ${summary?.overdueActionsCount ?? 0}`, icon: ClipboardList, color: 'text-cyan-400', bg: 'bg-cyan-500/15 border-cyan-500/30', tab: 'inc-actions' },
    { labelEn: "Today's Logbook", labelFa: 'وقایع امروز دفتر', value: summary?.todayLogbookEntries ?? 0, icon: BookOpen, color: 'text-amber-400', bg: 'bg-amber-500/15 border-amber-500/30', tab: 'inc-logbook-daily' },
    { labelEn: 'Pending Handovers', labelFa: 'تحویل شیفت منتظر تایید', value: summary?.pendingHandovers ?? 0, icon: ArrowRightLeft, color: 'text-indigo-400', bg: 'bg-indigo-500/15 border-indigo-500/30', tab: 'inc-logbook-daily' },
  ];

  const maxBuilding = Math.max(1, ...(summary?.byBuilding || []).map((b) => b.count));
  const maxCategory = Math.max(1, ...(summary?.byCategory || []).map((c) => c.count));
  const maxSeverity = Math.max(1, ...(summary?.bySeverity || []).map((s) => s.count));
  const maxTrend = Math.max(1, ...(summary?.byTrend || []).map((t) => t.count));

  return (
    <div className="p-3 sm:p-5 md:p-6 space-y-5 max-w-[1600px] mx-auto animate-fadeIn">
      <div className={`p-5 rounded-2xl ${panelCls} flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
        <div>
          <h1 className="text-lg md:text-xl font-bold flex items-center gap-2">
            <AlertOctagon className="w-5 h-5 text-rose-400" />
            <span>{isEn ? 'Incident Management & Logbook Dashboard' : 'داشبورد مدیریت حوادث و دفتر وقایع'}</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {isEn
              ? 'Operational overview of security incidents, investigations, corrective actions, daily logbook, and shift handovers.'
              : 'نمای عملیاتی حوادث امنیتی، پرونده‌های بررسی، اقدامات اصلاحی، دفتر وقایع روزانه و تحویل شیفت.'}
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-amber-400' : ''}`} />
          <span>{isEn ? 'Refresh' : 'بروزرسانی'}</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">
          {error}
        </div>
      )}

      {/* Filters */}
      <div className={`p-4 rounded-2xl ${panelCls} grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3`}>
        <LocalizedDateInput isEn={isEn} value={filters.dateFrom} onChange={(v) => setFilters({ ...filters, dateFrom: v })} className={inputCls} placeholder={isEn ? 'From date' : 'از تاریخ'} aria-label={isEn ? 'From date' : 'از تاریخ'} />
        <LocalizedDateInput isEn={isEn} value={filters.dateTo} onChange={(v) => setFilters({ ...filters, dateTo: v })} className={inputCls} placeholder={isEn ? 'To date' : 'تا تاریخ'} aria-label={isEn ? 'To date' : 'تا تاریخ'} />
        <select value={filters.buildingId} onChange={(e) => setFilters({ ...filters, buildingId: e.target.value })} className={inputCls}>
          <option value="all">{isEn ? 'All Buildings' : 'همه ساختمان‌ها'}</option>
          {(metadata?.buildings || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <select value={filters.departmentId} onChange={(e) => setFilters({ ...filters, departmentId: e.target.value })} className={inputCls}>
          <option value="all">{isEn ? 'All Departments' : 'همه واحدها'}</option>
          {(metadata?.departments || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <select value={filters.categoryId} onChange={(e) => setFilters({ ...filters, categoryId: e.target.value })} className={inputCls}>
          <option value="all">{isEn ? 'All Categories' : 'همه دسته‌بندی‌ها'}</option>
          {(metadata?.categories || []).map((c) => <option key={c.id} value={c.id}>{isEn ? c.name : c.nameFa}</option>)}
        </select>
        <select value={filters.severity} onChange={(e) => setFilters({ ...filters, severity: e.target.value })} className={inputCls}>
          <option value="all">{isEn ? 'All Severities' : 'همه شدت‌ها'}</option>
          {Object.entries(INC_SEVERITY_META).map(([k, v]) => <option key={k} value={k}>{isEn ? v.en : v.fa}</option>)}
        </select>
        <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })} className={inputCls}>
          <option value="all">{isEn ? 'All Statuses' : 'همه وضعیت‌ها'}</option>
          {Object.entries(INC_STATUS_META).map(([k, v]) => <option key={k} value={k}>{isEn ? v.en : v.fa}</option>)}
        </select>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <button
              key={k.labelEn}
              type="button"
              onClick={() => onNavigate?.(k.tab)}
              className={`p-4 rounded-2xl ${panelCls} text-start flex items-center justify-between gap-3 hover:border-amber-500/40 transition cursor-pointer`}
            >
              <div className="min-w-0">
                <div className="text-[11px] text-slate-400 truncate">{isEn ? k.labelEn : k.labelFa}</div>
                <div className="text-xl font-bold font-mono tabular-nums mt-1">{k.value}</div>
              </div>
              <div className={`p-2.5 rounded-xl border shrink-0 ${k.bg}`}>
                <Icon className={`w-4 h-4 ${k.color}`} />
              </div>
            </button>
          );
        })}
      </div>

      {/* Breakdown Bars */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className={`p-4 rounded-2xl ${panelCls} space-y-3`}>
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Building2 className="w-4 h-4 text-indigo-400" />
            <span>{isEn ? 'Incidents by Building' : 'تفکیک بر اساس ساختمان'}</span>
          </h2>
          <div className="space-y-2.5">
            {(summary?.byBuilding || []).length === 0 ? (
              <div className="text-xs text-slate-400 py-4 text-center">{isEn ? 'No data' : 'داده‌ای ثبت نشده'}</div>
            ) : (summary?.byBuilding || []).map((b) => (
              <div key={b.buildingId} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="truncate">{b.buildingName}</span>
                  <span className="font-mono text-slate-400">{b.count}</span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400" style={{ width: `${Math.round((b.count / maxBuilding) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className={`p-4 rounded-2xl ${panelCls} space-y-3`}>
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Layers className="w-4 h-4 text-amber-400" />
            <span>{isEn ? 'Incidents by Category' : 'تفکیک بر اساس دسته‌بندی'}</span>
          </h2>
          <div className="space-y-2.5">
            {(summary?.byCategory || []).length === 0 ? (
              <div className="text-xs text-slate-400 py-4 text-center">{isEn ? 'No data' : 'داده‌ای ثبت نشده'}</div>
            ) : (summary?.byCategory || []).map((c) => (
              <div key={c.categoryId} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="truncate">{c.categoryName}</span>
                  <span className="font-mono text-slate-400">{c.count}</span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-amber-500 to-orange-400" style={{ width: `${Math.round((c.count / maxCategory) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className={`p-4 rounded-2xl ${panelCls} space-y-3`}>
          <h2 className="text-sm font-bold flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-400" />
            <span>{isEn ? 'Incidents by Severity' : 'تفکیک بر اساس شدت'}</span>
          </h2>
          <div className="space-y-2.5">
            {(summary?.bySeverity || []).length === 0 ? (
              <div className="text-xs text-slate-400 py-4 text-center">{isEn ? 'No data' : 'داده‌ای ثبت نشده'}</div>
            ) : (summary?.bySeverity || []).map((s) => {
              const label = INC_SEVERITY_META[s.severity];
              return (
                <div key={s.severity} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span>{label ? (isEn ? label.en : label.fa) : s.severity}</span>
                    <span className="font-mono text-slate-400">{s.count}</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-rose-500 to-amber-400" style={{ width: `${Math.round((s.count / maxSeverity) * 100)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Trend */}
      <div className={`p-4 rounded-2xl ${panelCls} space-y-3`}>
        <h2 className="text-sm font-bold flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-cyan-400" />
          <span>{isEn ? 'Recent Incident Trend' : 'روند زمانی حوادث'}</span>
        </h2>
        {(summary?.byTrend || []).length === 0 ? (
          <div className="text-xs text-slate-400 py-6 text-center">{isEn ? 'No trend points yet.' : 'داده‌ای برای نمایش روند وجود ندارد.'}</div>
        ) : (
          <div className="flex items-end gap-2 h-36 overflow-x-auto pb-2 pt-2">
            {(summary?.byTrend || []).map((t) => {
              const pct = Math.max(8, Math.round((t.count / maxTrend) * 100));
              return (
                <div key={t.date} className="flex flex-col items-center justify-end gap-1 min-w-[44px] h-full">
                  <span className="text-[10px] font-mono text-slate-300">{t.count}</span>
                  <div className="w-7 rounded-t-lg bg-gradient-to-t from-rose-600/80 to-amber-400/90" style={{ height: `${pct}%` }} />
                  <span className="text-[9px] font-mono text-slate-400 whitespace-nowrap">{formatPanelDate(t.date, isEn)}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
