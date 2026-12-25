import React, { useEffect, useState, useCallback } from 'react';
import {
  Activity,
  Users,
  Clock,
  CheckCircle2,
  XCircle,
  ShieldAlert,
  AlertTriangle,
  RefreshCw,
  CalendarDays,
  Building2,
  UserCheck,
  Car,
} from 'lucide-react';
import { VamDashboardSummary, VamMetadata } from '../../types/visitor';
import { fetchVamDashboard, fetchVamMetadata } from '../../services/visitorApi';
import { StatusBadge, vamInputClass, vamPanelClass } from './VamShared';
import { VamCalendarSection } from './VamCalendarSection';
import { LocalizedDateInput } from '../common/LocalizedDateInput';
import { formatPanelDateTime, getLocalIsoDate, toPersianDigits } from '../../utils/dateLocale';
import { useTabRefresh } from '../../hooks/useTabRefresh';

export const VamDashboardPage: React.FC<{
  isEn: boolean;
  isLightMode: boolean;
  onNavigate?: (tab: string) => void;
}> = ({ isEn, isLightMode, onNavigate }) => {
  const [summary, setSummary] = useState<VamDashboardSummary | null>(null);
  const [metadata, setMetadata] = useState<VamMetadata | null>(null);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    dateFrom: '',
    dateTo: '',
    buildingId: 'all',
    departmentId: 'all',
    host: '',
    status: 'all',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [metaRes, dashRes] = await Promise.all([
        fetchVamMetadata(),
        fetchVamDashboard({ ...filters, localToday: getLocalIsoDate() }),
      ]);
      setMetadata(metaRes);
      setSummary(dashRes.summary);
    } catch {
      // leave previous
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    void load();
  }, [load]);

  useTabRefresh('vam-dashboard', load);

  const panelCls = vamPanelClass(isLightMode);
  const inputCls = vamInputClass(isLightMode);

  const todayVehicles = summary?.todayVehiclesCount ?? 0;
  const todayVehiclesWithPlate = summary?.todayVehiclesWithPlateCount ?? 0;
  const todayVehiclesWithoutPlate = summary?.todayVehiclesWithoutPlateCount ?? 0;
  const formatNum = (n: number) => (isEn ? String(n) : toPersianDigits(n));

  const kpis: Array<{
    labelEn: string;
    labelFa: string;
    value: number;
    subtitle?: string;
    icon: React.ComponentType<{ className?: string }>;
    color: string;
    bg: string;
    highlight?: boolean;
    tab?: string;
    scrollToId?: string;
  }> = [
    { labelEn: "Today's Total Visits", labelFa: 'کل ملاقات‌های امروز', value: summary?.todayTotalVisits ?? 0, icon: CalendarDays, color: 'text-cyan-400', bg: 'bg-cyan-500/15 border-cyan-500/30', tab: 'vam-today' },
    {
      labelEn: "Today's Visit Vehicles (Parking)",
      labelFa: 'خودروهای ملاقات‌های امروز (پارکینگ موردنیاز)',
      value: todayVehicles,
      subtitle: isEn
        ? `${todayVehiclesWithPlate} with plate · ${todayVehiclesWithoutPlate} no plate`
        : `${toPersianDigits(todayVehiclesWithPlate)} با پلاک · ${toPersianDigits(todayVehiclesWithoutPlate)} بدون پلاک`,
      icon: Car,
      color: 'text-amber-400',
      bg: 'bg-amber-500/20 border-amber-500/40',
      highlight: true,
      scrollToId: 'vam-dashboard-calendar',
    },
    { labelEn: 'Currently Inside', labelFa: 'افراد حاضر در سازمان', value: summary?.currentlyInside ?? 0, icon: UserCheck, color: 'text-emerald-400', bg: 'bg-emerald-500/15 border-emerald-500/30', tab: 'vam-inside' },
    { labelEn: 'Pending Approvals', labelFa: 'در انتظار تایید', value: summary?.pendingApprovals ?? 0, icon: Clock, color: 'text-amber-400', bg: 'bg-amber-500/15 border-amber-500/30', tab: 'vam-requests' },
    { labelEn: 'Approved Visits', labelFa: 'ملاقات‌های تایید شده', value: summary?.approvedVisits ?? 0, icon: CheckCircle2, color: 'text-sky-400', bg: 'bg-sky-500/15 border-sky-500/30', tab: 'vam-requests' },
    { labelEn: 'Rejected Visits', labelFa: 'درخواست‌های رد شده', value: summary?.rejectedVisits ?? 0, icon: XCircle, color: 'text-rose-400', bg: 'bg-rose-500/15 border-rose-500/30', tab: 'vam-requests' },
    { labelEn: 'Expired Passes', labelFa: 'کارت‌های منقضی', value: summary?.expiredPasses ?? 0, icon: AlertTriangle, color: 'text-orange-400', bg: 'bg-orange-500/15 border-orange-500/30', tab: 'vam-history' },
    { labelEn: 'Active Restrictions', labelFa: 'محدودیت‌های فعال', value: summary?.activeRestrictions ?? 0, icon: ShieldAlert, color: 'text-rose-400', bg: 'bg-rose-500/15 border-rose-500/30', tab: 'vam-restrictions' },
    { labelEn: 'Unscheduled Visits', labelFa: 'مراجعات بدون هماهنگی', value: summary?.unscheduledVisits ?? 0, icon: Users, color: 'text-indigo-400', bg: 'bg-indigo-500/15 border-indigo-500/30', tab: 'vam-today' },
    { labelEn: 'Missing Exit Records', labelFa: 'بدون ثبت خروج', value: summary?.missingExitRecords ?? 0, icon: Activity, color: 'text-amber-400', bg: 'bg-amber-500/15 border-amber-500/30', tab: 'vam-inside' },
  ];

  return (
    <div className="p-3 sm:p-5 md:p-6 space-y-5 max-w-[1600px] mx-auto animate-fadeIn">
      <div className={`p-5 rounded-2xl ${panelCls} flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
        <div>
          <h1 className="text-lg md:text-xl font-bold flex items-center gap-2">
            <Activity className="w-5 h-5 text-cyan-400" />
            <span>{isEn ? 'Visitor & Access Management Dashboard' : 'داشبورد مدیریت مراجعان و تردد'}</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {isEn
              ? 'Real-time operational overview across buildings, requests, guard activity, and access restrictions.'
              : 'نمای عملیاتی لحظه‌ای از مراجعان حاضر، درخواست‌ها، تردد ساختمان‌ها و محدودیت‌های دسترسی.'}
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-cyan-400' : ''}`} />
          <span>{isEn ? 'Refresh' : 'بروزرسانی'}</span>
        </button>
      </div>

      {/* Filters */}
      <div className={`p-4 rounded-2xl ${panelCls} grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3`}>
        <LocalizedDateInput isEn={isEn} value={filters.dateFrom} onChange={(v) => setFilters({ ...filters, dateFrom: v })} className={inputCls} placeholder={isEn ? 'From date' : 'از تاریخ'} />
        <LocalizedDateInput isEn={isEn} value={filters.dateTo} onChange={(v) => setFilters({ ...filters, dateTo: v })} className={inputCls} placeholder={isEn ? 'To date' : 'تا تاریخ'} />
        <select value={filters.buildingId} onChange={(e) => setFilters({ ...filters, buildingId: e.target.value })} className={inputCls}>
          <option value="all">{isEn ? 'All Buildings' : 'همه ساختمان‌ها'}</option>
          {(metadata?.buildings || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <select value={filters.departmentId} onChange={(e) => setFilters({ ...filters, departmentId: e.target.value })} className={inputCls}>
          <option value="all">{isEn ? 'All Departments' : 'همه واحدها'}</option>
          {(metadata?.departments || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <input value={filters.host} onChange={(e) => setFilters({ ...filters, host: e.target.value })} placeholder={isEn ? 'Filter host...' : 'نام میزبان...'} className={inputCls} />
        <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })} className={inputCls}>
          <option value="all">{isEn ? 'All Statuses' : 'همه وضعیت‌ها'}</option>
          <option value="pending_approval">{isEn ? 'Pending' : 'در انتظار تایید'}</option>
          <option value="approved">{isEn ? 'Approved' : 'تایید شده'}</option>
          <option value="checked_in">{isEn ? 'Checked In' : 'حاضر'}</option>
          <option value="checked_out">{isEn ? 'Checked Out' : 'خارج شده'}</option>
          <option value="rejected">{isEn ? 'Rejected' : 'رد شده'}</option>
        </select>
      </div>

      {/* Operational KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <button
              key={k.labelEn}
              type="button"
              onClick={() => {
                if (k.scrollToId) {
                  document.getElementById(k.scrollToId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                } else if (k.tab) {
                  onNavigate?.(k.tab);
                }
              }}
              className={`p-4 rounded-2xl ${panelCls} text-start flex items-center justify-between gap-3 transition cursor-pointer ${
                k.highlight ? 'border-amber-500/40 hover:border-amber-400' : 'hover:border-cyan-500/40'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs text-slate-400 truncate">{isEn ? k.labelEn : k.labelFa}</div>
                <div className={`text-2xl font-bold font-mono tabular-nums mt-1 ${k.highlight ? 'text-amber-400' : ''}`}>
                  {formatNum(k.value)}
                </div>
                {k.subtitle && (
                  <div className="text-[10px] text-amber-300/90 mt-1 font-medium">{k.subtitle}</div>
                )}
              </div>
              <div className={`p-3 rounded-xl border shrink-0 ${k.bg}`}>
                <Icon className={`w-5 h-5 ${k.color}`} />
              </div>
            </button>
          );
        })}
      </div>

      {/* Visits & Parking Calendar */}
      <VamCalendarSection
        sectionId="vam-dashboard-calendar"
        isEn={isEn}
        isLightMode={isLightMode}
        metadata={metadata}
        onNavigate={onNavigate}
        defaultBuildingId={filters.buildingId}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Building Breakdown */}
        <div className={`p-4 rounded-2xl ${panelCls} space-y-3`}>
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Building2 className="w-4 h-4 text-indigo-400" />
            <span>{isEn ? 'Occupancy by Building' : 'وضعیت حضور بر اساس ساختمان'}</span>
          </h2>
          <div className="space-y-2.5">
            {(summary?.byBuilding || []).map((b) => {
              const pct = b.total > 0 ? Math.min(100, Math.round((b.inside / b.total) * 100)) : 0;
              return (
                <div key={b.buildingId} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium">{b.buildingName}</span>
                    <span className="font-mono text-slate-400">{b.inside} {isEn ? 'inside' : 'حاضر'} / {b.total}</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* People Inside Snapshot */}
        <div className={`p-4 rounded-2xl ${panelCls} space-y-3`}>
          <h2 className="text-sm font-bold flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-400" />
            <span>{isEn ? 'People Currently Inside' : 'افراد حاضر در سازمان'}</span>
          </h2>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {(summary?.peopleInsideList || []).length === 0 ? (
              <div className="text-xs text-slate-400 py-6 text-center">{isEn ? 'No visitors currently inside.' : 'در حال حاضر هیچ مراجعی داخل سازمان نیست.'}</div>
            ) : (summary?.peopleInsideList || []).map((v) => (
              <div key={v.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/[0.03] border border-white/10 text-xs">
                <div className="min-w-0">
                  <div className="font-bold truncate">{v.personName}</div>
                  <div className="text-[11px] text-slate-400 truncate">{v.buildingName} · {isEn ? 'Host' : 'میزبان'}: {v.hostName}</div>
                </div>
                <StatusBadge status={v.status} isEn={isEn} />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Operational Events */}
      <div className={`p-4 rounded-2xl ${panelCls} space-y-3`}>
        <h2 className="text-sm font-bold">{isEn ? 'Recent Access Events' : 'آخرین رویدادهای تردد'}</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-white/5 text-slate-400">
              <tr>
                <th className="px-3 py-2 text-start">{isEn ? 'Time' : 'زمان'}</th>
                <th className="px-3 py-2 text-start">{isEn ? 'Event' : 'رویداد'}</th>
                <th className="px-3 py-2 text-start">{isEn ? 'Visitor' : 'مراجع'}</th>
                <th className="px-3 py-2 text-start">{isEn ? 'Building' : 'ساختمان'}</th>
                <th className="px-3 py-2 text-start">{isEn ? 'Result' : 'نتیجه'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {(summary?.recentEvents || []).length === 0 ? (
                <tr><td colSpan={5} className="p-6 text-center text-slate-400">{isEn ? 'No events yet.' : 'رویدادی ثبت نشده است.'}</td></tr>
              ) : (summary?.recentEvents || []).map((ev) => (
                <tr key={ev.id}>
                  <td className="px-3 py-2 font-mono text-[11px]">{formatPanelDateTime(ev.createdAt, isEn)}</td>
                  <td className="px-3 py-2 font-mono text-[11px]">{ev.eventType}</td>
                  <td className="px-3 py-2">{ev.personName || '-'}</td>
                  <td className="px-3 py-2">{ev.buildingName || '-'}</td>
                  <td className="px-3 py-2">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${ev.result === 'denied' ? 'bg-rose-500/20 text-rose-300' : ev.result === 'warning' ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'}`}>
                      {ev.result}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
