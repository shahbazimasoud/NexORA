import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  Building2,
  Car,
  ClipboardCheck,
  Clock,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  Siren,
  SlidersHorizontal,
  Truck,
  UserCheck,
  Users,
  X,
  Route,
  Check,
} from 'lucide-react';
import { commandCenterApi } from '../../services/commandCenterApi';
import { SccDashboardPayload, SccWidgetConfig } from '../../types/commandCenter';
import {
  formatSccTime,
  SccAdvisoryNotice,
  SccDataKindBadge,
  SccFreshnessBadge,
  SccModuleBadge,
  sccPanelClass,
  SccSeverityBadge,
  SccStatusBadge,
} from './SccShared';

interface Props {
  isEn: boolean;
  isLightMode: boolean;
  canConfigure?: boolean;
  onNavigate?: (tab: string) => void;
}

const KPI_ICON_MAP: Record<string, any> = {
  kpi_active_emergencies: Siren,
  kpi_open_incidents: AlertOctagon,
  kpi_visitors_present: Users,
  kpi_pending_visitors: UserCheck,
  kpi_active_patrols: Route,
  kpi_missed_patrols: Clock,
  kpi_overdue_keys: KeyRound,
  kpi_active_movements: Truck,
  kpi_movement_discrepancies: AlertTriangle,
  kpi_parking_violations: Car,
  kpi_corrective_actions: ClipboardCheck,
  kpi_critical_alerts: ShieldAlert,
};

const PANEL_LABELS: Record<string, { fa: string; en: string }> = {
  panel_source_freshness: { fa: 'وضعیت و تازگی منابع داده', en: 'Data Source Freshness' },
  panel_priority_alerts: { fa: 'هشدارهای اولویت‌دار', en: 'Priority Alerts' },
  panel_top_risks: { fa: 'شاخص‌های برتر ریسک', en: 'Top Risk Indicators' },
  panel_recent_timeline: { fa: 'خط زمانی رویدادهای اخیر', en: 'Recent Operational Timeline' },
};

export const SccDashboardPage: React.FC<Props> = ({ isEn, isLightMode, canConfigure = true, onNavigate }) => {
  const [data, setData] = useState<SccDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showConfig, setShowConfig] = useState(false);
  const [draftWidgets, setDraftWidgets] = useState<SccWidgetConfig[]>([]);
  const [savingCfg, setSavingCfg] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await commandCenterApi.getDashboard();
      setData(res.dashboard);
      setDraftWidgets(res.dashboard.widgetConfig.widgets);
    } catch (e: any) {
      setError(e?.message || 'Failed to load Security Command Center dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const isWidgetEnabled = (id: string) => {
    const found = data?.widgetConfig.widgets.find((w) => w.id === id);
    return found ? found.enabled : true;
  };

  const handleSaveConfig = async () => {
    setSavingCfg(true);
    try {
      const res = await commandCenterApi.saveDashboardConfig(draftWidgets, 'user');
      setData((prev) => (prev ? { ...prev, widgetConfig: res.config } : prev));
      setShowConfig(false);
    } catch (e: any) {
      setError(e?.message || 'Failed to save dashboard layout');
    } finally {
      setSavingCfg(false);
    }
  };

  const toggleDraftWidget = (id: string) => {
    setDraftWidgets((prev) =>
      prev.map((w) => (w.id === id ? { ...w, enabled: !w.enabled } : w))
    );
  };

  const panel = sccPanelClass(isLightMode);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className={`${panel} p-4 flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className={`text-base font-bold truncate ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
              {isEn ? 'Security Command Center — Executive Overview' : 'مرکز فرماندهی امنیت — نمای کلی مدیریتی'}
            </h2>
            <p className="text-[11px] text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
              <span className="inline-flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5" />
                {data
                  ? isEn
                    ? `Scope: ${data.allowedBuildingCount}/${data.totalBuildingCount} buildings`
                    : `محدوده دسترسی: ${data.allowedBuildingCount} از ${data.totalBuildingCount} ساختمان`
                  : '...'}
              </span>
              {data && (
                <span>
                  · {isEn ? 'Updated' : 'به‌روزرسانی'}: {formatSccTime(data.generatedAt, isEn)}
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {canConfigure && (
            <button
              type="button"
              onClick={() => {
                if (data) setDraftWidgets(data.widgetConfig.widgets);
                setShowConfig(true);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                isLightMode
                  ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {isEn ? 'Customize Widgets' : 'چیدمان ویجت‌ها'}
            </button>
          )}
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {isEn ? 'Refresh' : 'به‌روزرسانی'}
          </button>
        </div>
      </div>

      <SccAdvisoryNotice
        isEn={isEn}
        isLightMode={isLightMode}
        textFa={data?.dataCompletenessNoticeFa}
        textEn={data?.dataCompletenessNoticeEn}
      />

      {error && (
        <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs">
          {error}
        </div>
      )}

      {/* 12 Executive KPIs */}
      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {data.kpis
            .filter((k) => isWidgetEnabled(k.id))
            .map((kpi) => {
              const Icon = KPI_ICON_MAP[kpi.id] || Activity;
              const accent =
                kpi.severity === 'critical'
                  ? 'border-rose-500/40 bg-rose-500/5 text-rose-400'
                  : kpi.severity === 'warning'
                  ? 'border-amber-500/40 bg-amber-500/5 text-amber-400'
                  : isLightMode
                  ? 'border-slate-200 bg-white text-cyan-600'
                  : 'border-white/10 bg-slate-900/70 text-cyan-400';
              return (
                <button
                  key={kpi.id}
                  type="button"
                  onClick={() => onNavigate?.(kpi.targetTab)}
                  className={`text-start rounded-xl border p-3.5 transition-all hover:scale-[1.01] hover:border-cyan-500/50 cursor-pointer flex flex-col justify-between gap-2 ${accent}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className={`text-xs font-medium leading-snug ${isLightMode ? 'text-slate-600' : 'text-slate-300'}`}>
                      {isEn ? kpi.labelEn : kpi.labelFa}
                    </span>
                    <Icon className="w-4 h-4 shrink-0" />
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className={`text-2xl font-bold tabular-nums ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                      {kpi.value}
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-[10px] text-cyan-400">
                      {isEn ? kpi.sourceLabelEn : kpi.sourceLabelFa}
                      <ArrowUpRight className="w-3 h-3" />
                    </span>
                  </div>
                  {(kpi.subLabelEn || kpi.dataCaveatEn) && (
                    <div className="text-[10px] text-slate-400 truncate">
                      {isEn ? kpi.subLabelEn || kpi.dataCaveatEn : kpi.subLabelFa || kpi.dataCaveatFa}
                    </div>
                  )}
                  <SccFreshnessBadge freshness={kpi.freshness} lastUpdatedAt={kpi.lastUpdatedAt} isEn={isEn} />
                </button>
              );
            })}
        </div>
      )}

      {/* Source Freshness Bar */}
      {data && isWidgetEnabled('panel_source_freshness') && (
        <div className={`${panel} p-4`}>
          <h3 className={`text-xs font-bold mb-3 ${isLightMode ? 'text-slate-800' : 'text-slate-200'}`}>
            {isEn ? 'Connected Module Data Sources & Freshness' : 'وضعیت منابع داده و ماژول‌های متصل'}
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2">
            {data.sourceStatuses.map((src) => (
              <div
                key={src.module}
                className={`p-2.5 rounded-lg border text-[11px] ${
                  isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/50 border-white/10'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className={`font-semibold truncate ${isLightMode ? 'text-slate-800' : 'text-slate-200'}`}>
                    {isEn ? src.labelEn : src.labelFa}
                  </span>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      src.operational ? 'bg-emerald-400' : 'bg-rose-400'
                    }`}
                  />
                </div>
                <div className="text-[10px] text-slate-400 mb-1">
                  {src.recordCount} {isEn ? 'records' : 'رکورد'}
                </div>
                <SccFreshnessBadge freshness={src.freshness} isEn={isEn} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Priority Alerts & Top Risks */}
      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {isWidgetEnabled('panel_priority_alerts') && (
            <div className={`${panel} p-4`}>
              <div className="flex items-center justify-between mb-3">
                <h3 className={`text-xs font-bold ${isLightMode ? 'text-slate-800' : 'text-slate-200'}`}>
                  {isEn ? 'Priority Security Alerts' : 'هشدارهای امنیتی اولویت‌دار'}
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate?.('scc-alerts')}
                  className="text-[11px] text-cyan-400 hover:underline cursor-pointer"
                >
                  {isEn ? 'View All' : 'مشاهده همه'} ({data.alertBreakdown.totalOpen})
                </button>
              </div>
              <div className="grid grid-cols-4 gap-2 mb-3 text-center">
                {[
                  { label: isEn ? 'Critical' : 'بحرانی', v: data.alertBreakdown.critical, cls: 'text-rose-400' },
                  { label: isEn ? 'Unack' : 'تاییدنشده', v: data.alertBreakdown.unacknowledged, cls: 'text-amber-400' },
                  { label: isEn ? 'Escalated' : 'ارتقاءیافته', v: data.alertBreakdown.escalated, cls: 'text-orange-400' },
                  { label: isEn ? 'Assigned' : 'ارجاع به من', v: data.alertBreakdown.assignedToMe, cls: 'text-cyan-400' },
                ].map((s) => (
                  <div
                    key={s.label}
                    className={`p-2 rounded-lg border ${
                      isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/50 border-white/10'
                    }`}
                  >
                    <div className={`text-lg font-bold tabular-nums ${s.cls}`}>{s.v}</div>
                    <div className="text-[10px] text-slate-400">{s.label}</div>
                  </div>
                ))}
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {data.recentAlerts.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center">
                    {isEn ? 'No open alerts in your building scope.' : 'هیچ هشدار بازی در محدوده دسترسی شما ثبت نشده است.'}
                  </p>
                ) : (
                  data.recentAlerts.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => onNavigate?.(a.severity === 'critical' ? 'scc-alerts-critical' : 'scc-alerts')}
                      className={`w-full text-start p-2.5 rounded-lg border transition-colors cursor-pointer ${
                        isLightMode
                          ? 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                          : 'bg-slate-950/40 border-white/10 hover:bg-white/5'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                        <span className="font-mono text-[10px] text-slate-400">{a.referenceCode}</span>
                        <div className="flex items-center gap-1">
                          <SccSeverityBadge value={a.severity} isEn={isEn} />
                          <SccStatusBadge value={a.status} isEn={isEn} />
                        </div>
                      </div>
                      <div className={`text-xs font-medium truncate ${isLightMode ? 'text-slate-800' : 'text-slate-100'}`}>
                        {isEn ? a.titleEn : a.title}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {isWidgetEnabled('panel_top_risks') && (
            <div className={`${panel} p-4`}>
              <div className="flex items-center justify-between mb-3">
                <h3 className={`text-xs font-bold ${isLightMode ? 'text-slate-800' : 'text-slate-200'}`}>
                  {isEn ? 'Explainable Risk Indicators (30d)' : 'شاخص‌های قابل‌توضیح ریسک (۳۰ روز اخیر)'}
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate?.('scc-risk')}
                  className="text-[11px] text-cyan-400 hover:underline cursor-pointer"
                >
                  {isEn ? 'Risk Console' : 'تحلیل ریسک'}
                </button>
              </div>
              <div className="space-y-2 max-h-88 overflow-y-auto">
                {data.topRisks.length === 0 ? (
                  <p className="text-xs text-slate-400 py-8 text-center">
                    {isEn ? 'No rule-based risk patterns triggered.' : 'الگوی ریسک قاعده‌محوری در بازه اخیر شناسایی نشده است.'}
                  </p>
                ) : (
                  data.topRisks.map((r) => (
                    <div
                      key={r.id}
                      className={`p-2.5 rounded-lg border ${
                        isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className={`text-xs font-semibold ${isLightMode ? 'text-slate-800' : 'text-slate-100'}`}>
                          {isEn ? r.titleEn : r.titleFa}
                        </span>
                        <span className="text-xs font-bold tabular-nums text-amber-400">{r.score}/100</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                        <SccDataKindBadge kind={r.dataKind} isEn={isEn} />
                        {r.buildingName && (
                          <span className="text-[10px] text-slate-400">· {r.buildingName}</span>
                        )}
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-700/40 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            r.score >= 80
                              ? 'bg-rose-500'
                              : r.score >= 60
                              ? 'bg-orange-500'
                              : r.score >= 40
                              ? 'bg-amber-500'
                              : 'bg-sky-500'
                          }`}
                          style={{ width: `${Math.min(100, Math.max(4, r.score))}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Recent Timeline */}
      {data && isWidgetEnabled('panel_recent_timeline') && (
        <div className={`${panel} p-4`}>
          <div className="flex items-center justify-between mb-3">
            <h3 className={`text-xs font-bold ${isLightMode ? 'text-slate-800' : 'text-slate-200'}`}>
              {isEn ? 'Recent Cross-Module Activity' : 'رویدادهای اخیر میان ماژول‌ها'}
            </h3>
            <button
              type="button"
              onClick={() => onNavigate?.('scc-timeline')}
              className="text-[11px] text-cyan-400 hover:underline cursor-pointer"
            >
              {isEn ? 'Full Timeline' : 'خط زمانی کامل'}
            </button>
          </div>
          {data.recentTimeline.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              {isEn ? 'No operational events recorded yet.' : 'هنوز رویداد عملیاتی ثبت نشده است.'}
            </p>
          ) : (
            <div className="divide-y divide-white/5">
              {data.recentTimeline.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onNavigate?.(ev.targetTab)}
                  className="w-full py-2.5 flex flex-wrap items-center justify-between gap-2 text-start hover:bg-white/5 rounded-lg px-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <SccModuleBadge module={ev.sourceModule} isEn={isEn} />
                    <span className={`text-xs truncate ${isLightMode ? 'text-slate-800' : 'text-slate-100'}`}>
                      {isEn ? ev.titleEn : ev.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-400 shrink-0">
                    {ev.buildingName && <span>{ev.buildingName}</span>}
                    <SccSeverityBadge value={ev.severity} isEn={isEn} />
                    <span>{formatSccTime(ev.timestamp, isEn)}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Widget Configuration Modal */}
      {showConfig && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className={`${panel} w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden`}>
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <h3 className={`text-sm font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                {isEn ? 'Customize Dashboard Widgets' : 'پیکربندی ویجت‌های داشبورد'}
              </h3>
              <button type="button" onClick={() => setShowConfig(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-2">
              {draftWidgets.map((w) => {
                const kpiMatch = data?.kpis.find((k) => k.id === w.id);
                const label = kpiMatch
                  ? isEn
                    ? kpiMatch.labelEn
                    : kpiMatch.labelFa
                  : PANEL_LABELS[w.id]
                  ? isEn
                    ? PANEL_LABELS[w.id].en
                    : PANEL_LABELS[w.id].fa
                  : w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => toggleDraftWidget(w.id)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border text-xs cursor-pointer ${
                      w.enabled
                        ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300'
                        : 'border-white/10 bg-white/5 text-slate-400'
                    }`}
                  >
                    <span>{label}</span>
                    {w.enabled && <Check className="w-4 h-4" />}
                  </button>
                );
              })}
            </div>
            <div className="p-4 border-t border-white/10 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowConfig(false)}
                className="px-3 py-1.5 rounded-lg text-xs border border-white/10 text-slate-300 cursor-pointer"
              >
                {isEn ? 'Cancel' : 'انصراف'}
              </button>
              <button
                type="button"
                disabled={savingCfg}
                onClick={handleSaveConfig}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white cursor-pointer disabled:opacity-50"
              >
                {savingCfg ? '...' : isEn ? 'Save Layout' : 'ذخیره چیدمان'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
