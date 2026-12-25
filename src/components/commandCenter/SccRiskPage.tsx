import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  History,
  Play,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { commandCenterApi } from '../../services/commandCenterApi';
import { SccRiskAssessment, SccRiskIndicator } from '../../types/commandCenter';
import {
  formatSccTime,
  SccDataKindBadge,
  sccInputClass,
  SccModuleBadge,
  sccPanelClass,
  SccSeverityBadge,
} from './SccShared';

interface Props {
  isEn: boolean;
  isLightMode: boolean;
  initialView?: 'overview' | 'patterns' | 'history';
  onNavigate?: (tab: string) => void;
}

export const SccRiskPage: React.FC<Props> = ({
  isEn,
  isLightMode,
  initialView = 'overview',
  onNavigate,
}) => {
  const [view, setView] = useState<'overview' | 'patterns' | 'history'>(initialView);
  const [days, setDays] = useState(30);
  const [overallScore, setOverallScore] = useState(0);
  const [indicators, setIndicators] = useState<SccRiskIndicator[]>([]);
  const [history, setHistory] = useState<SccRiskAssessment[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await commandCenterApi.getRisks(days);
      setOverallScore(res.overallScore);
      setIndicators(res.indicators);
      setHistory(res.history);
    } catch (e: any) {
      setError(e?.message || 'Failed to load risk analysis');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [days]);

  const handleRunAssessment = async () => {
    setRunning(true);
    setError('');
    try {
      const res = await commandCenterApi.runRiskAssessment(days);
      setHistory((prev) => [res.assessment, ...prev]);
      setOverallScore(res.assessment.overallScore);
      setIndicators(res.assessment.indicators);
    } catch (e: any) {
      setError(e?.message || 'Assessment failed');
    } finally {
      setRunning(false);
    }
  };

  const panel = sccPanelClass(isLightMode);
  const inputCls = sccInputClass(isLightMode);

  return (
    <div className="space-y-4">
      <div className={`${panel} p-4 flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-2 flex-wrap">
          {[
            { id: 'overview', icon: ShieldAlert, fa: 'نمای کلی ریسک', en: 'Risk Overview' },
            { id: 'patterns', icon: TrendingUp, fa: 'الگوهای شناسایی‌شده', en: 'Detected Patterns' },
            { id: 'history', icon: History, fa: 'تاریخچه ارزیابی‌ها', en: 'Risk History' },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setView(t.id as any)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  view === t.id
                    ? 'bg-amber-600 text-white border-amber-500'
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
        <div className="flex items-center gap-2">
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} className={inputCls}>
            <option value={7}>{isEn ? '7 days' : '۷ روز'}</option>
            <option value={30}>{isEn ? '30 days' : '۳۰ روز'}</option>
            <option value={90}>{isEn ? '90 days' : '۹۰ روز'}</option>
          </select>
          <button
            type="button"
            disabled={running}
            onClick={handleRunAssessment}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white cursor-pointer disabled:opacity-60"
          >
            <Play className="w-3.5 h-3.5" />
            {running ? '...' : isEn ? 'Save Snapshot' : 'ثبت ارزیابی ریسک'}
          </button>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="p-2 rounded-lg border border-white/10 bg-white/5 text-slate-300 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs">{error}</div>
      )}

      {(view === 'overview' || view === 'patterns') && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className={`${panel} p-4`}>
              <div className="text-[11px] text-slate-400">{isEn ? 'Overall Risk Index' : 'شاخص کلی ریسک'}</div>
              <div className="text-3xl font-bold tabular-nums text-amber-400 mt-1">{overallScore}/100</div>
              <div className="text-[10px] text-slate-500 mt-1">
                {isEn ? 'Explainable rule-based score' : 'امتیاز شفاف قاعده‌محور'}
              </div>
            </div>
            <div className={`${panel} p-4`}>
              <div className="text-[11px] text-slate-400">{isEn ? 'Active Indicators' : 'شاخص‌های فعال'}</div>
              <div className={`text-3xl font-bold tabular-nums mt-1 ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                {indicators.length}
              </div>
            </div>
            <div className={`${panel} p-4`}>
              <div className="text-[11px] text-slate-400">{isEn ? 'High / Critical' : 'ریسک بالا / بحرانی'}</div>
              <div className="text-3xl font-bold tabular-nums text-rose-400 mt-1">
                {indicators.filter((i) => i.level === 'high' || i.level === 'critical').length}
              </div>
            </div>
            <div className={`${panel} p-4`}>
              <div className="text-[11px] text-slate-400">{isEn ? 'Statistical Trends' : 'ناهنجاری‌های آماری'}</div>
              <div className="text-3xl font-bold tabular-nums text-violet-400 mt-1">
                {indicators.filter((i) => i.dataKind === 'statistical_anomaly').length}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {indicators.length === 0 ? (
              <div className={`${panel} p-10 text-center text-xs text-slate-400`}>
                {isEn
                  ? 'No risk rules triggered for the selected period and building scope.'
                  : 'هیچ الگوی ریسکی در بازه و محدوده انتخابی شناسایی نشد.'}
              </div>
            ) : (
              indicators.map((ind) => (
                <div key={ind.id} className={`${panel} p-4 space-y-3`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <SccDataKindBadge kind={ind.dataKind} isEn={isEn} />
                        <SccSeverityBadge value={ind.level} isEn={isEn} />
                        <span className="font-mono text-[10px] text-slate-400">{ind.ruleCode}</span>
                        {ind.buildingName && <span className="text-[11px] text-slate-300">· {ind.buildingName}</span>}
                      </div>
                      <h3 className={`text-sm font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                        {isEn ? ind.titleEn : ind.titleFa}
                      </h3>
                      <p className="text-xs text-slate-400">{isEn ? ind.descriptionEn : ind.descriptionFa}</p>
                    </div>
                    <div className="text-end shrink-0">
                      <div className="text-2xl font-bold tabular-nums text-amber-400">{ind.score}</div>
                      <div className="text-[10px] text-slate-400">
                        {isEn ? `Confidence: ${ind.confidence}` : `اطمینان: ${ind.confidence}`} · {ind.observationPeriodLabel}
                      </div>
                    </div>
                  </div>

                  {/* Score Factors Explanation */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {ind.factors.map((f, idx) => (
                      <div key={idx} className="p-2 rounded-lg bg-white/5 border border-white/10 text-[11px]">
                        <div className="flex justify-between font-semibold text-slate-200">
                          <span>{isEn ? f.labelEn : f.labelFa}</span>
                          <span className="text-amber-400">+{f.points}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {isEn ? f.explanationEn : f.explanationFa}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="text-[10px] text-slate-500">
                    {isEn ? `Method: ${ind.detectionMethodEn}` : `روش تشخیص: ${ind.detectionMethodFa}`}
                  </div>

                  {/* Evidence links */}
                  {ind.evidenceRefs.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/10">
                      {ind.evidenceRefs.map((ev, idx) => (
                        <button
                          key={`${ev.recordId}-${idx}`}
                          type="button"
                          onClick={() => onNavigate?.(ev.targetTab)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-white/10 bg-white/5 hover:border-cyan-500/40 text-[10px] text-slate-300 cursor-pointer"
                        >
                          <SccModuleBadge module={ev.sourceModule} isEn={isEn} />
                          <span>{ev.refCode || ev.label}</span>
                          <ArrowUpRight className="w-3 h-3 text-cyan-400" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </>
      )}

      {view === 'history' && (
        <div className={`${panel} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className={isLightMode ? 'bg-slate-50 text-slate-600' : 'bg-slate-950/60 text-slate-400'}>
                <tr>
                  <th className="p-3 text-start">{isEn ? 'Assessed At' : 'زمان ارزیابی'}</th>
                  <th className="p-3 text-start">{isEn ? 'By' : 'توسط'}</th>
                  <th className="p-3 text-start">{isEn ? 'Period' : 'بازه'}</th>
                  <th className="p-3 text-start">{isEn ? 'Score' : 'امتیاز'}</th>
                  <th className="p-3 text-start">{isEn ? 'Level' : 'سطح'}</th>
                  <th className="p-3 text-start">{isEn ? 'Indicators' : 'تعداد شاخص'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {history.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">
                      {isEn ? 'No risk snapshots saved yet. Click "Save Snapshot" above.' : 'هنوز ارزیابی ذخیره نشده است. روی دکمه «ثبت ارزیابی ریسک» کلیک کنید.'}
                    </td>
                  </tr>
                ) : (
                  history.map((h) => (
                    <tr key={h.id} className="hover:bg-white/5">
                      <td className="p-3">{formatSccTime(h.assessedAt, isEn)}</td>
                      <td className="p-3 text-slate-400">{h.assessedBy}</td>
                      <td className="p-3">{h.periodDays}d</td>
                      <td className="p-3 font-bold text-amber-400 tabular-nums">{h.overallScore}</td>
                      <td className="p-3"><SccSeverityBadge value={h.overallLevel} isEn={isEn} /></td>
                      <td className="p-3">{h.indicatorCount} ({h.highOrCriticalCount} {isEn ? 'high+' : 'مهم+'})</td>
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
