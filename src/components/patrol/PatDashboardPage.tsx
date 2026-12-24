import React, { useCallback, useEffect, useState } from 'react';
import { Shield, RefreshCw, Play, CheckCircle2, AlertTriangle, Clock, MapPin, Eye, BarChart3 } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { fetchPatDashboard } from '../../services/patrolApi';
import { PatDashboardSummary } from '../../types/patrol';
import { patPanelClass } from './PatShared';

interface Props {
  isLightMode: boolean;
  onNavigate?: (tab: string) => void;
}

export const PatDashboardPage: React.FC<Props> = ({ isLightMode, onNavigate }) => {
  const { isEn } = useLanguage();
  const [summary, setSummary] = useState<PatDashboardSummary | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchPatDashboard();
      setSummary(res.summary);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const cards = summary ? [
    { label: isEn ? 'Scheduled Today' : 'برنامه‌ریزی امروز', value: summary.scheduledToday, cls: 'text-sky-400', icon: Clock },
    { label: isEn ? 'Active Patrols' : 'گشت‌های فعال', value: summary.activePatrols, cls: 'text-indigo-400', icon: Play },
    { label: isEn ? 'Completed Patrols' : 'تکمیل شده', value: summary.completedPatrols, cls: 'text-emerald-400', icon: CheckCircle2 },
    { label: isEn ? 'Missed / Incomplete' : 'از دست رفته / ناقص', value: `${summary.missedPatrols} / ${summary.incompletePatrols}`, cls: 'text-rose-400', icon: AlertTriangle },
    { label: isEn ? 'Patrol Completion Rate' : 'نرخ تکمیل گشت', value: `${summary.patrolCompletionRate}%`, cls: 'text-teal-400', icon: BarChart3 },
    { label: isEn ? 'Checkpoint Compliance' : 'انطباق نقاط کنترل', value: `${summary.checkpointComplianceRate}%`, cls: 'text-cyan-400', icon: MapPin },
    { label: isEn ? 'Observations' : 'مشاهدات ثبت شده', value: summary.observationsCount, cls: 'text-amber-400', icon: Eye },
    { label: isEn ? 'Linked Incidents' : 'حوادث مرتبط', value: summary.linkedIncidentsCount, cls: 'text-orange-400', icon: AlertTriangle },
  ] : [];

  return (
    <div className="space-y-4 animate-fadeIn">
      <div className={`p-4 rounded-2xl ${patPanelClass(isLightMode)} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <Shield className="w-5 h-5 text-sky-400" />
            {isEn ? 'Patrol Management Dashboard' : 'داشبورد مدیریت گشت و نگهبانی'}
          </h2>
          <p className="text-xs opacity-70 mt-0.5">
            {isEn
              ? 'Cancelled patrols are excluded from missed counts. Completion rate and checkpoint compliance are tracked separately.'
              : 'گشت‌های لغو شده در محاسبه ازدست‌رفته منظور نمی‌شوند. نرخ تکمیل گشت و انطباق نقاط کنترل جداگانه محاسبه می‌شوند.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {onNavigate && (
            <>
              <button type="button" onClick={() => onNavigate('pat-operations')} className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer">
                {isEn ? 'Execute Patrol' : 'اجرای گشت'}
              </button>
              <button type="button" onClick={() => onNavigate('pat-planning')} className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs font-bold cursor-pointer">
                {isEn ? 'Schedules' : 'زمان‌بندی'}
              </button>
            </>
          )}
          <button type="button" onClick={load} className="p-2 rounded-xl bg-white/5 border border-white/10 cursor-pointer">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((c, idx) => {
          const Icon = c.icon;
          return (
            <div key={idx} className={`p-4 rounded-2xl ${patPanelClass(isLightMode)} flex items-center justify-between`}>
              <div>
                <div className="text-[11px] opacity-65">{c.label}</div>
                <div className={`text-2xl font-black mt-1 ${c.cls}`}>{c.value}</div>
              </div>
              <Icon className={`w-6 h-6 opacity-70 ${c.cls}`} />
            </div>
          );
        })}
      </div>

      {summary && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className={`p-4 rounded-2xl ${patPanelClass(isLightMode)}`}>
            <h3 className="text-sm font-bold mb-2">{isEn ? 'By Building' : 'عملکرد بر اساس ساختمان'}</h3>
            {summary.byBuilding.length === 0 ? (
              <p className="text-xs opacity-60">{isEn ? 'No data yet.' : 'داده‌ای ثبت نشده.'}</p>
            ) : (
              <div className="space-y-2 text-xs">
                {summary.byBuilding.map((b) => (
                  <div key={b.buildingId} className="flex justify-between border-b border-white/5 pb-1.5">
                    <span>{b.buildingName}</span>
                    <span className="font-mono font-bold text-emerald-400">{b.completed}/{b.count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className={`p-4 rounded-2xl ${patPanelClass(isLightMode)}`}>
            <h3 className="text-sm font-bold mb-2">{isEn ? 'By Guard' : 'عملکرد بر اساس نگهبان'}</h3>
            {summary.byGuard.length === 0 ? (
              <p className="text-xs opacity-60">{isEn ? 'No data yet.' : 'داده‌ای ثبت نشده.'}</p>
            ) : (
              <div className="space-y-2 text-xs">
                {summary.byGuard.map((g, i) => (
                  <div key={i} className="flex justify-between border-b border-white/5 pb-1.5">
                    <span>{g.guardName}</span>
                    <span className="font-mono font-bold text-sky-400">{g.completed}/{g.count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className={`p-4 rounded-2xl ${patPanelClass(isLightMode)}`}>
            <h3 className="text-sm font-bold mb-2">{isEn ? 'By Route' : 'عملکرد بر اساس مسیر'}</h3>
            {summary.byRoute.length === 0 ? (
              <p className="text-xs opacity-60">{isEn ? 'No data yet.' : 'داده‌ای ثبت نشده.'}</p>
            ) : (
              <div className="space-y-2 text-xs">
                {summary.byRoute.map((r) => (
                  <div key={r.routeId} className="flex justify-between border-b border-white/5 pb-1.5">
                    <span>{r.routeName}</span>
                    <span className="font-mono font-bold text-teal-400">{r.completed}/{r.count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
