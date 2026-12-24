import React, { useEffect, useState } from 'react';
import { Siren, Users, ShieldAlert, Bell, CalendarDays, ClipboardCheck, FileWarning, RefreshCw } from 'lucide-react';
import { emergencyApi } from '../../services/emergencyApi';
import { EmgDashboardSummary } from '../../types/emergency';
import { emgPanelClass, EmgSafetyNotice, EmgBadge } from './EmgShared';

interface Props {
  isEn: boolean;
  isLightMode: boolean;
  onNavigate?: (tab: string) => void;
}

export const EmgDashboardPage: React.FC<Props> = ({ isEn, isLightMode, onNavigate }) => {
  const [summary, setSummary] = useState<EmgDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await emergencyApi.getDashboard();
      setSummary(res.summary);
    } catch (e: any) {
      setError(e?.message || 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const kpis = summary
    ? [
        {
          label: isEn ? 'Active Emergencies' : 'بحران‌های فعال',
          value: summary.activeEmergencies,
          icon: Siren,
          cls: summary.activeEmergencies > 0 ? 'text-rose-400' : 'text-emerald-400',
          tab: 'emg-live',
        },
        {
          label: isEn ? 'Alerts Awaiting Ack' : 'هشدارهای بدون تایید',
          value: summary.alertsAwaitingAck,
          icon: Bell,
          cls: summary.alertsAwaitingAck > 0 ? 'text-amber-400' : 'text-sky-400',
          tab: 'emg-accountability',
        },
        {
          label: isEn ? 'Available Team Members' : 'اعضای آماده تیم‌ها',
          value: `${summary.availableMembers} / ${summary.activeTeams} ${isEn ? 'teams' : 'تیم'}`,
          icon: Users,
          cls: 'text-sky-400',
          tab: 'emg-teams',
        },
        {
          label: isEn ? 'Accountability Confirmed' : 'تایید فیزیکی افراد',
          value:
            summary.accountability.progressPercent !== null
              ? `${summary.accountability.progressPercent}%`
              : isEn
                ? 'N/A'
                : 'نامشخص',
          icon: ShieldAlert,
          cls: 'text-cyan-400',
          tab: 'emg-accountability',
        },
        {
          label: isEn ? 'Upcoming Drills' : 'مانورهای پیش‌رو',
          value: summary.upcomingDrills,
          icon: CalendarDays,
          cls: 'text-indigo-400',
          tab: 'emg-drills',
        },
        {
          label: isEn ? 'Open Corrective Actions' : 'اقدامات اصلاحی باز',
          value: `${summary.outstandingCorrectiveActions}${summary.overdueCorrectiveActions > 0 ? ` (${summary.overdueCorrectiveActions}!)` : ''}`,
          icon: ClipboardCheck,
          cls: summary.overdueCorrectiveActions > 0 ? 'text-orange-400' : 'text-emerald-400',
          tab: 'emg-reviews',
        },
        {
          label: isEn ? 'Plans Pending / Due Review' : 'برنامه‌های نیازمند بازنگری',
          value: `${summary.plansPendingReview} / ${summary.plansDueForReview}`,
          icon: FileWarning,
          cls: 'text-amber-400',
          tab: 'emg-plans',
        },
        {
          label: isEn ? 'Avg Response Time (min)' : 'میانگین زمان واکنش (دقیقه)',
          value:
            summary.averageResponseTimeMinutes !== null
              ? `${summary.averageResponseTimeMinutes} (n=${summary.responseTimeSamplesCount})`
              : isEn
                ? 'No samples'
                : 'داده کافی نیست',
          icon: Siren,
          cls: 'text-slate-300',
          tab: 'emg-reviews',
        },
      ]
    : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <Siren className="w-5 h-5 text-rose-400" />
            {isEn ? 'Emergency Management Dashboard' : 'داشبورد مدیریت بحران و آمادگی اضطراری'}
          </h2>
          <p className="text-xs opacity-70 mt-0.5">
            {isEn
              ? 'Live preparedness, active events, accountability, drills, and corrective actions.'
              : 'نمای یکپارچه آمادگی، رویدادهای فعال، آمار افراد، مانورها و اقدامات اصلاحی.'}
          </p>
        </div>
        <button
          onClick={load}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/30 text-rose-300"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {isEn ? 'Refresh' : 'بروزرسانی'}
        </button>
      </div>

      <EmgSafetyNotice isEn={isEn} isLightMode={isLightMode} />

      {error && (
        <div className="rounded-xl p-3 text-xs bg-rose-500/15 border border-rose-500/40 text-rose-300">
          {error}
        </div>
      )}

      {summary && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {kpis.map((k, idx) => {
              const Icon = k.icon;
              return (
                <button
                  key={idx}
                  onClick={() => onNavigate?.(k.tab)}
                  className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 text-start transition hover:border-rose-500/40`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs opacity-75 font-semibold">{k.label}</span>
                    <Icon className={`w-4 h-4 ${k.cls}`} />
                  </div>
                  <div className={`text-xl font-extrabold mt-2 ${k.cls}`}>{k.value}</div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-3`}>
              <h3 className="text-sm font-bold">
                {isEn ? 'Active Accountability Snapshot' : 'وضعیت حضور و تایید سلامت در بحران‌های فعال'}
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-500/10">
                  <div className="opacity-70">{isEn ? 'Expected' : 'مورد انتظار'}</div>
                  <div className="font-bold text-base">{summary.accountability.expected}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-300">
                  <div>{isEn ? 'Confirmed Safe' : 'تایید سلامت'}</div>
                  <div className="font-bold text-base">{summary.accountability.confirmedSafe}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-cyan-500/10 text-cyan-300">
                  <div>{isEn ? 'At Assembly Pt' : 'در نقطه تجمع'}</div>
                  <div className="font-bold text-base">{summary.accountability.atAssemblyPoint}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-orange-500/10 text-orange-300">
                  <div>{isEn ? 'Not Accounted' : 'ثبت‌نشده'}</div>
                  <div className="font-bold text-base">{summary.accountability.notYetAccountedFor}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-300">
                  <div>{isEn ? 'Location Unknown' : 'موقعیت نامشخص'}</div>
                  <div className="font-bold text-base">{summary.accountability.locationUnknown}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-300">
                  <div>{isEn ? 'Estimate Only' : 'صرفاً تخمین سیستم'}</div>
                  <div className="font-bold text-base">{summary.accountability.systemEstimateOnly}</div>
                </div>
              </div>
              <p className="text-[11px] opacity-65">
                {isEn
                  ? 'System-derived access estimates are never counted as confirmed safe until physically verified.'
                  : 'تخمین‌های برگرفته از تردد سیستم تا پیش از تایید فیزیکی به‌عنوان «ایمن» محاسبه نمی‌شوند.'}
              </p>
            </div>

            <div className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-3`}>
              <h3 className="text-sm font-bold">
                {isEn ? 'Severity Distribution & Channels' : 'توزیع شدت و وضعیت کانال‌های هشدار'}
              </h3>
              <div className="flex flex-wrap gap-2">
                {(['critical', 'high', 'medium', 'low'] as const).map((sev) => (
                  <div key={sev} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-500/10 text-xs">
                    <EmgBadge value={sev} isEn={isEn} />
                    <span className="font-bold">{summary.bySeverity[sev] || 0}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-1.5 pt-1">
                {summary.supportedChannels.map((c) => (
                  <div key={c.channel} className="flex items-center justify-between text-xs p-2 rounded-xl bg-slate-500/5 border border-white/5">
                    <span className="font-semibold uppercase">{c.channel}</span>
                    <span className={c.enabled ? 'text-emerald-400' : 'text-amber-400'}>
                      {isEn ? c.reasonEn : c.reasonFa}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {summary.byBuilding.length > 0 && (
            <div className={`${emgPanelClass(isLightMode)} rounded-2xl p-4`}>
              <h3 className="text-sm font-bold mb-2">
                {isEn ? 'Events by Building' : 'توزیع رویدادها بر اساس ساختمان'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {summary.byBuilding.map((b) => (
                  <div key={b.buildingId} className="p-2.5 rounded-xl border border-white/10 flex items-center justify-between text-xs">
                    <span className="font-semibold">{b.buildingName}</span>
                    <span>
                      {b.activeCount > 0 && (
                        <span className="text-rose-400 font-bold me-2">
                          {b.activeCount} {isEn ? 'active' : 'فعال'}
                        </span>
                      )}
                      <span className="opacity-70">{b.count} {isEn ? 'total' : 'کل'}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
