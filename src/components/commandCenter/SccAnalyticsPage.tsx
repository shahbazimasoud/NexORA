import React, { useEffect, useState } from 'react';
import { BarChart3, Building2, Download, RefreshCw, TrendingUp } from 'lucide-react';
import { commandCenterApi } from '../../services/commandCenterApi';
import { SccAnalyticsBundle } from '../../types/commandCenter';
import { SccAdvisoryNotice, sccInputClass, sccPanelClass } from './SccShared';

interface Props {
  isEn: boolean;
  isLightMode: boolean;
  initialView?: 'security' | 'performance' | 'buildings';
  canExport?: boolean;
}

const BarRow: React.FC<{ label: string; value: number; max: number; color: string }> = ({
  label,
  value,
  max,
  color,
}) => (
  <div className="space-y-1">
    <div className="flex justify-between text-[11px]">
      <span className="truncate text-slate-300">{label}</span>
      <span className="font-bold tabular-nums text-slate-200">{value}</span>
    </div>
    <div className="h-2 rounded-full bg-white/10 overflow-hidden">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${max > 0 ? Math.max(4, (value / max) * 100) : 0}%` }} />
    </div>
  </div>
);

export const SccAnalyticsPage: React.FC<Props> = ({
  isEn,
  isLightMode,
  initialView = 'security',
  canExport = true,
}) => {
  const [view, setView] = useState<'security' | 'performance' | 'buildings'>(initialView);
  const [days, setDays] = useState(30);
  const [buildingId, setBuildingId] = useState('all');
  const [buildings, setBuildings] = useState<Array<{ id: string; name: string }>>([]);
  const [bundle, setBundle] = useState<SccAnalyticsBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [mRes, aRes] = await Promise.all([
        commandCenterApi.getMetadata(),
        commandCenterApi.getAnalytics(days, buildingId),
      ]);
      setBuildings(mRes.buildings);
      setBundle(aRes.analytics);
    } catch (e: any) {
      setError(e?.message || 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [days, buildingId]);

  const handleExport = async (fmt: 'csv' | 'json') => {
    try {
      await commandCenterApi.downloadAnalyticsExport(fmt, days, buildingId);
    } catch (e: any) {
      setError(e?.message || 'Export failed');
    }
  };

  const panel = sccPanelClass(isLightMode);
  const inputCls = sccInputClass(isLightMode);

  return (
    <div className="space-y-4">
      <div className={`${panel} p-4 flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-2 flex-wrap">
          {[
            { id: 'security', icon: BarChart3, fa: 'تحلیل‌های امنیتی', en: 'Security Analytics' },
            { id: 'performance', icon: TrendingUp, fa: 'عملکرد عملیاتی', en: 'Operational Performance' },
            { id: 'buildings', icon: Building2, fa: 'گزارش مقایسه‌ای ساختمان‌ها', en: 'Building Reports' },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setView(t.id as any)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  view === t.id
                    ? 'bg-indigo-600 text-white border-indigo-500'
                    : isLightMode
                    ? 'bg-slate-50 text-slate-700 border-slate-200'
                    : 'bg-white/5 text-slate-300 border-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {isEn ? t.en : t.fa}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <select value={buildingId} onChange={(e) => setBuildingId(e.target.value)} className={inputCls}>
            <option value="all">{isEn ? 'All Buildings' : 'همه ساختمان‌ها'}</option>
            {buildings.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} className={inputCls}>
            <option value={7}>{isEn ? '7 days' : '۷ روز'}</option>
            <option value={30}>{isEn ? '30 days' : '۳۰ روز'}</option>
            <option value={90}>{isEn ? '90 days' : '۹۰ روز'}</option>
            <option value={365}>{isEn ? '1 year' : '۱ سال'}</option>
          </select>
          {canExport && (
            <>
              <button
                type="button"
                onClick={() => handleExport('csv')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/5 text-xs text-slate-200 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
              <button
                type="button"
                onClick={() => handleExport('json')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/5 text-xs text-slate-200 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> JSON
              </button>
            </>
          )}
          <button type="button" onClick={load} className="p-2 rounded-lg bg-cyan-600 text-white cursor-pointer">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <SccAdvisoryNotice
        isEn={isEn}
        isLightMode={isLightMode}
        textFa={bundle?.access.presenceCaveatFa}
        textEn={bundle?.access.presenceCaveatEn}
      />

      {error && (
        <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs">{error}</div>
      )}

      {bundle && view === 'security' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className={`${panel} p-4 space-y-3`}>
            <h3 className={`text-xs font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
              {isEn ? 'Incident Analytics' : 'تحلیل حوادث امنیتی'}
            </h3>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2 rounded-lg bg-white/5"><div className="text-xl font-bold text-orange-400">{bundle.incidents.total}</div><div className="text-[10px] text-slate-400">{isEn ? 'Total' : 'کل'}</div></div>
              <div className="p-2 rounded-lg bg-white/5"><div className="text-xl font-bold text-rose-400">{bundle.incidents.open}</div><div className="text-[10px] text-slate-400">{isEn ? 'Open' : 'باز'}</div></div>
              <div className="p-2 rounded-lg bg-white/5"><div className="text-xl font-bold text-cyan-400">{bundle.incidents.avgResolutionHours !== null ? `${bundle.incidents.avgResolutionHours}h` : 'N/A'}</div><div className="text-[10px] text-slate-400">{isEn ? 'Avg Resolve' : 'میانگین رفع'}</div></div>
            </div>
            <div className="text-[10px] text-slate-400">{isEn ? bundle.incidents.dataNoticeEn : bundle.incidents.dataNoticeFa}</div>
            <div className="space-y-2">
              {bundle.incidents.bySeverity.map((s) => (
                <BarRow key={s.key} label={s.key} value={s.count} max={Math.max(...bundle.incidents.bySeverity.map((x) => x.count), 1)} color="bg-orange-500" />
              ))}
            </div>
          </div>

          <div className={`${panel} p-4 space-y-3`}>
            <h3 className={`text-xs font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
              {isEn ? 'Access & Visitor Analytics' : 'تحلیل تردد و مراجعان'}
            </h3>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2 rounded-lg bg-white/5"><div className="text-xl font-bold text-sky-400">{bundle.access.totalVisitRequests}</div><div className="text-[10px] text-slate-400">{isEn ? 'Requests' : 'درخواست‌ها'}</div></div>
              <div className="p-2 rounded-lg bg-white/5"><div className="text-xl font-bold text-rose-400">{bundle.access.deniedEvents}</div><div className="text-[10px] text-slate-400">{isEn ? 'Denied' : 'ردشده'}</div></div>
              <div className="p-2 rounded-lg bg-white/5"><div className="text-xl font-bold text-amber-400">{bundle.access.missingExitRecords}</div><div className="text-[10px] text-slate-400">{isEn ? 'Missing Exit' : 'بدون خروج'}</div></div>
            </div>
            <div className="space-y-2 text-[11px]">
              <div className="flex justify-between"><span>{isEn ? 'Entry events' : 'ثبت ورود'}</span><span className="font-bold">{bundle.access.entryEvents}</span></div>
              <div className="flex justify-between"><span>{isEn ? 'Exit events' : 'ثبت خروج'}</span><span className="font-bold">{bundle.access.exitEvents}</span></div>
              <div className="flex justify-between"><span>{isEn ? 'Pending approvals' : 'در انتظار تایید'}</span><span className="font-bold">{bundle.access.pending}</span></div>
              <div className="flex justify-between"><span>{isEn ? 'Restriction violations' : 'نقض محدودیت تردد'}</span><span className="font-bold text-rose-400">{bundle.access.restrictionViolations}</span></div>
            </div>
          </div>
        </div>
      )}

      {bundle && view === 'performance' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className={`${panel} p-4 space-y-2 text-xs`}>
            <h3 className={`font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>{isEn ? 'Patrol Execution' : 'عملکرد گشت‌ها'}</h3>
            <div className="flex justify-between"><span>{isEn ? 'Total' : 'کل اجرا'}</span><strong>{bundle.patrols.totalExecutions}</strong></div>
            <div className="flex justify-between"><span>{isEn ? 'Completed' : 'تکمیل‌شده'}</span><strong className="text-emerald-400">{bundle.patrols.completed}</strong></div>
            <div className="flex justify-between"><span>{isEn ? 'Missed' : 'انجام‌نشده'}</span><strong className="text-rose-400">{bundle.patrols.missed}</strong></div>
            <div className="flex justify-between"><span>{isEn ? 'Delayed' : 'دارای تاخیر'}</span><strong className="text-amber-400">{bundle.patrols.delayed}</strong></div>
            <div className="flex justify-between"><span>{isEn ? 'Checkpoint Compliance' : 'انطباق چک‌پوینت'}</span><strong className="text-cyan-400">{bundle.patrols.checkpointComplianceRate !== null ? `${bundle.patrols.checkpointComplianceRate}%` : 'N/A'}</strong></div>
          </div>
          <div className={`${panel} p-4 space-y-2 text-xs`}>
            <h3 className={`font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>{isEn ? 'Emergency Readiness' : 'آمادگی بحران'}</h3>
            <div className="flex justify-between"><span>{isEn ? 'Emergency Events' : 'رویدادهای بحران'}</span><strong>{bundle.emergency.totalEvents}</strong></div>
            <div className="flex justify-between"><span>{isEn ? 'Active' : 'فعال'}</span><strong className="text-rose-400">{bundle.emergency.activeEvents}</strong></div>
            <div className="flex justify-between"><span>{isEn ? 'Drills' : 'مانورها'}</span><strong className="text-indigo-400">{bundle.emergency.drillsCount}</strong></div>
            <div className="flex justify-between"><span>{isEn ? 'Open Actions' : 'اقدامات اصلاحی باز'}</span><strong className="text-amber-400">{bundle.emergency.openCorrectiveActions}</strong></div>
            <div className="flex justify-between"><span>{isEn ? 'Unack Alerts' : 'هشدارهای بدون تایید'}</span><strong>{bundle.emergency.alertsAwaitingAck}</strong></div>
          </div>
          <div className={`${panel} p-4 space-y-2 text-xs`}>
            <h3 className={`font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>{isEn ? 'Keys, Movement & Parking' : 'کلید، جابجایی و پارکینگ'}</h3>
            <div className="flex justify-between"><span>{isEn ? 'Overdue Keys' : 'کلیدهای معوق'}</span><strong className="text-amber-400">{bundle.keysAndMovement.overdueKeys}</strong></div>
            <div className="flex justify-between"><span>{isEn ? 'Lost/Damaged Keys' : 'کلید مفقودی/آسیب‌دیده'}</span><strong className="text-rose-400">{bundle.keysAndMovement.lostOrDamagedKeys}</strong></div>
            <div className="flex justify-between"><span>{isEn ? 'Active Movements' : 'جابجایی فعال'}</span><strong>{bundle.keysAndMovement.activeMovements}</strong></div>
            <div className="flex justify-between"><span>{isEn ? 'Movement Discrepancies' : 'مغایرت جابجایی'}</span><strong className="text-orange-400">{bundle.keysAndMovement.openDiscrepancies}</strong></div>
            <div className="flex justify-between"><span>{isEn ? 'Parking Violations' : 'تخلفات پارکینگ'}</span><strong className="text-indigo-400">{bundle.keysAndMovement.parkingViolationsOpen}</strong></div>
          </div>
        </div>
      )}

      {bundle && view === 'buildings' && (
        <div className={`${panel} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className={isLightMode ? 'bg-slate-50 text-slate-600' : 'bg-slate-950/60 text-slate-400'}>
                <tr>
                  <th className="p-3 text-start">{isEn ? 'Building' : 'ساختمان'}</th>
                  <th className="p-3 text-start">{isEn ? 'Incidents' : 'حوادث'}</th>
                  <th className="p-3 text-start">{isEn ? 'Missed Patrols' : 'گشت ناقص'}</th>
                  <th className="p-3 text-start">{isEn ? 'Denied Access' : 'تردد ردشده'}</th>
                  <th className="p-3 text-start">{isEn ? 'Overdue Keys' : 'کلید معوق'}</th>
                  <th className="p-3 text-start">{isEn ? 'Movement Disc.' : 'مغایرت اقلام'}</th>
                  <th className="p-3 text-start">{isEn ? 'Parking Viol.' : 'تخلف پارکینگ'}</th>
                  <th className="p-3 text-start">{isEn ? 'Open Alerts' : 'هشدار باز'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {bundle.buildingComparison.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-400">
                      {isEn ? 'No buildings in scope.' : 'ساختمانی در محدوده دسترسی یافت نشد.'}
                    </td>
                  </tr>
                ) : (
                  bundle.buildingComparison.map((r) => (
                    <tr key={r.buildingId} className="hover:bg-white/5">
                      <td className={`p-3 font-semibold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>{r.buildingName}</td>
                      <td className="p-3">{r.incidents}</td>
                      <td className="p-3">{r.missedPatrols}</td>
                      <td className="p-3">{r.deniedAccess}</td>
                      <td className="p-3">{r.overdueKeys}</td>
                      <td className="p-3">{r.movementDiscrepancies}</td>
                      <td className="p-3">{r.parkingViolations}</td>
                      <td className="p-3 font-bold text-rose-400">{r.openAlerts}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
