import React, { useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  FileText,
  Lightbulb,
  Send,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { commandCenterApi } from '../../services/commandCenterApi';
import {
  SccAiInteractionLog,
  SccAiRecommendation,
  SccAiReportRecord,
  SccAiStatus,
} from '../../types/commandCenter';
import {
  formatSccTime,
  sccInputClass,
  SccModuleBadge,
  sccPanelClass,
  SccSeverityBadge,
  SccStatusBadge,
} from './SccShared';

interface Props {
  isEn: boolean;
  isLightMode: boolean;
  initialView?: 'ask' | 'reports' | 'recommendations';
  canGenerateReports?: boolean;
  canReviewRecs?: boolean;
}

export const SccAiPage: React.FC<Props> = ({
  isEn,
  isLightMode,
  initialView = 'ask',
  canGenerateReports = true,
  canReviewRecs = true,
}) => {
  const [view, setView] = useState<'ask' | 'reports' | 'recommendations'>(initialView);
  const [aiStatus, setAiStatus] = useState<SccAiStatus | null>(null);
  const [buildings, setBuildings] = useState<Array<{ id: string; name: string }>>([]);
  const [buildingId, setBuildingId] = useState('all');
  const [periodDays, setPeriodDays] = useState(14);
  const [error, setError] = useState('');

  // Q&A state
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [qaHistory, setQaHistory] = useState<Array<{ q: string; a: string; model: string; at: string }>>([]);
  const [logs, setLogs] = useState<SccAiInteractionLog[]>([]);

  // Reports state
  const [reports, setReports] = useState<SccAiReportRecord[]>([]);
  const [reportType, setReportType] = useState<SccAiReportRecord['reportType']>('daily_brief');
  const [customFocus, setCustomFocus] = useState('');
  const [generatingReport, setGeneratingReport] = useState(false);

  // Recommendations state
  const [recs, setRecs] = useState<SccAiRecommendation[]>([]);
  const [generatingRecs, setGeneratingRecs] = useState(false);

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  const loadInitial = async () => {
    try {
      const [metaRes, repRes, recRes] = await Promise.all([
        commandCenterApi.getMetadata(),
        commandCenterApi.getAiReports(),
        commandCenterApi.getAiRecommendations(),
      ]);
      setAiStatus(metaRes.aiStatus);
      setBuildings(metaRes.buildings);
      setReports(repRes.reports);
      setRecs(recRes.recommendations);
      commandCenterApi
        .getAiLogs()
        .then((l) => setLogs(l.logs))
        .catch(() => {});
    } catch (e: any) {
      setError(e?.message || 'Failed to load AI workspace');
    }
  };

  useEffect(() => {
    loadInitial();
  }, []);

  const handleAsk = async () => {
    if (!question.trim() || asking) return;
    setAsking(true);
    setError('');
    try {
      const res = await commandCenterApi.askAi({
        question: question.trim(),
        language: isEn ? 'en' : 'fa',
        buildingId: buildingId !== 'all' ? buildingId : undefined,
        periodDays,
      });
      setQaHistory((prev) => [{ q: question.trim(), a: res.answer, model: res.model, at: res.contextGeneratedAt }, ...prev]);
      setQuestion('');
    } catch (e: any) {
      setError(e?.message || 'AI request failed');
    } finally {
      setAsking(false);
    }
  };

  const handleGenerateReport = async () => {
    setGeneratingReport(true);
    setError('');
    try {
      const bName = buildings.find((b) => b.id === buildingId)?.name;
      const res = await commandCenterApi.generateAiReport({
        reportType,
        periodDays,
        buildingId: buildingId !== 'all' ? buildingId : undefined,
        buildingName: bName,
        customFocus,
        language: isEn ? 'en' : 'fa',
      });
      setReports((prev) => [res.report, ...prev]);
      setCustomFocus('');
    } catch (e: any) {
      setError(e?.message || 'Failed to generate AI report');
    } finally {
      setGeneratingReport(false);
    }
  };

  const handleGenerateRecs = async () => {
    setGeneratingRecs(true);
    setError('');
    try {
      const bName = buildings.find((b) => b.id === buildingId)?.name;
      const res = await commandCenterApi.generateAiRecommendations({
        periodDays,
        buildingId: buildingId !== 'all' ? buildingId : undefined,
        buildingName: bName,
        language: isEn ? 'en' : 'fa',
      });
      setRecs((prev) => [...res.recommendations, ...prev]);
    } catch (e: any) {
      setError(e?.message || 'Failed to generate recommendations');
    } finally {
      setGeneratingRecs(false);
    }
  };

  const handleReviewRec = async (id: string, status: 'approved_for_followup' | 'dismissed') => {
    try {
      const res = await commandCenterApi.reviewAiRecommendation(id, { reviewStatus: status });
      setRecs((prev) => prev.map((r) => (r.id === id ? res.recommendation : r)));
    } catch (e: any) {
      setError(e?.message || 'Failed to review recommendation');
    }
  };

  const panel = sccPanelClass(isLightMode);
  const inputCls = sccInputClass(isLightMode);

  const sampleQuestions = isEn
    ? [
        'Which building had the most denied access attempts or open incidents?',
        'Summarize overdue keys and missed patrols with exact reference codes.',
        'What data caveats or gaps should management know about?',
      ]
    : [
        'کدام ساختمان بیشترین حوادث باز یا تردد غیرمجاز را داشته است؟',
        'کلیدهای معوق و گشت‌های انجام‌نشده را با کد ارجاع خلاصه کن.',
        'چه کمبودهایی در داده‌های فعلی وجود دارد که مدیریت باید بداند؟',
      ];

  return (
    <div className="space-y-4">
      <div className={`${panel} p-4 flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-2 flex-wrap">
          {[
            { id: 'ask', icon: Bot, fa: 'پرسش از دستیار هوشمند', en: 'Ask Security AI' },
            { id: 'reports', icon: FileText, fa: 'گزارش‌های تحلیلی AI', en: 'Generated Reports' },
            { id: 'recommendations', icon: Lightbulb, fa: 'توصیه‌های مشورتی AI', en: 'AI Recommendations' },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setView(t.id as any)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  view === t.id
                    ? 'bg-cyan-600 text-white border-cyan-500'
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
          <select value={buildingId} onChange={(e) => setBuildingId(e.target.value)} className={inputCls}>
            <option value="all">{isEn ? 'All Permitted Buildings' : 'همه ساختمان‌های مجاز'}</option>
            {buildings.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
          <select value={periodDays} onChange={(e) => setPeriodDays(Number(e.target.value))} className={inputCls}>
            <option value={1}>{isEn ? '24h' : '۱ روز'}</option>
            <option value={7}>{isEn ? '7 days' : '۷ روز'}</option>
            <option value={14}>{isEn ? '14 days' : '۱۴ روز'}</option>
            <option value={30}>{isEn ? '30 days' : '۳۰ روز'}</option>
          </select>
        </div>
      </div>

      {/* Advisory Safety Banner */}
      <div
        className={`flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl border text-[11px] ${
          isLightMode ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-amber-500/10 border-amber-500/25 text-amber-200'
        }`}
      >
        <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0 text-amber-400" />
        <span>
          {isEn
            ? 'Read-Only & Advisory Only: AI queries run strictly over RBAC-scoped summary data without PII. AI cannot close incidents, approve access, unlock doors, escalate alerts, or declare emergencies.'
            : 'فقط‌خواندنی و مشورتی: هوش مصنوعی صرفاً بر اساس خلاصه داده‌های مجاز (بدون اطلاعات هویتی حساس) پاسخ می‌دهد و هیچ‌گاه اجازه اجرای خودکار عملیات را ندارد.'}
        </span>
      </div>

      {aiStatus && !aiStatus.configured && (
        <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs">
          {isEn
            ? 'AI model key (GEMINI_API_KEY) is not configured on the server. Add it under Settings > Secrets to enable AI Q&A, Reports, and Recommendations.'
            : 'کلید API هوش مصنوعی (GEMINI_API_KEY) در سرور تنظیم نشده است. برای فعال‌سازی دستیار هوشمند، آن را در بخش Settings > Secrets اضافه کنید.'}
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs">{error}</div>
      )}

      {/* Ask AI Tab */}
      {view === 'ask' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className={`${panel} lg:col-span-2 p-4 space-y-3`}>
            <div className="flex flex-wrap gap-1.5">
              {sampleQuestions.map((sq, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setQuestion(sq)}
                  className="px-2.5 py-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-300 text-[11px] cursor-pointer hover:bg-cyan-500/20"
                >
                  {sq}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <textarea
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                rows={3}
                placeholder={isEn ? 'Ask about incidents, patrols, overdue keys, or building risks...' : 'سوال خود را درباره حوادث، گشت‌ها، کلیدهای معوق یا ریسک ساختمان‌ها بپرسید...'}
                className={`${inputCls} flex-1`}
              />
              <button
                type="button"
                disabled={asking || !question.trim()}
                onClick={handleAsk}
                className="px-4 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex flex-col items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                {asking ? '...' : isEn ? 'Ask' : 'ارسال'}
              </button>
            </div>

            <div className="space-y-3 max-h-[520px] overflow-y-auto pt-2">
              {qaHistory.map((item, idx) => (
                <div key={idx} className="space-y-2 p-3 rounded-xl border border-white/10 bg-white/5">
                  <div className="text-xs font-semibold text-cyan-300">{item.q}</div>
                  <div className={`text-xs whitespace-pre-wrap leading-relaxed ${isLightMode ? 'text-slate-800' : 'text-slate-100'}`}>
                    {item.a}
                  </div>
                  <div className="text-[10px] text-slate-500 flex items-center gap-2">
                    <Sparkles className="w-3 h-3 text-cyan-400" />
                    <span>{item.model}</span>
                    <span>· {formatSccTime(item.at, isEn)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className={`${panel} p-4 space-y-2 h-fit`}>
            <h3 className={`text-xs font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
              {isEn ? 'Recent AI Audit Trail' : 'تاریخچه درخواست‌های AI'}
            </h3>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {logs.length === 0 ? (
                <p className="text-[11px] text-slate-400 py-4">{isEn ? 'No AI queries logged yet.' : 'درخواستی ثبت نشده است.'}</p>
              ) : (
                logs.slice(0, 15).map((l) => (
                  <div key={l.id} className="p-2 rounded-lg bg-white/5 border border-white/10 text-[10px] space-y-0.5">
                    <div className="flex justify-between">
                      <span className="font-semibold text-slate-300">{l.kind}</span>
                      <span className={l.status === 'success' ? 'text-emerald-400' : 'text-rose-400'}>{l.status}</span>
                    </div>
                    <div className="text-slate-400 truncate">{l.prompt}</div>
                    <div className="text-slate-500">{l.username} · {formatSccTime(l.createdAt, isEn)}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* AI Reports Tab */}
      {view === 'reports' && (
        <div className="space-y-4">
          {canGenerateReports && (
            <div className={`${panel} p-4 flex flex-wrap items-end gap-3`}>
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 block">{isEn ? 'Report Type' : 'نوع گزارش'}</label>
                <select value={reportType} onChange={(e) => setReportType(e.target.value as any)} className={inputCls}>
                  <option value="daily_brief">{isEn ? 'Daily Security Brief' : 'خلاصه روزانه امنیت'}</option>
                  <option value="weekly_security">{isEn ? 'Weekly Management Report' : 'گزارش هفتگی مدیریت'}</option>
                  <option value="building_risk">{isEn ? 'Building Risk Summary' : 'تحلیل ریسک ساختمان'}</option>
                  <option value="incident_summary">{isEn ? 'Incident & Pattern Summary' : 'خلاصه حوادث و الگوها'}</option>
                  <option value="custom">{isEn ? 'Custom Focus' : 'سفارشی'}</option>
                </select>
              </div>
              <div className="space-y-1 flex-1 min-w-[200px]">
                <label className="text-[10px] text-slate-400 block">{isEn ? 'Optional Focus' : 'تمرکز اختیاری'}</label>
                <input
                  value={customFocus}
                  onChange={(e) => setCustomFocus(e.target.value)}
                  placeholder={isEn ? 'e.g. overdue keys and night shift patrols...' : 'مثلاً تمرکز بر کلیدهای معوق و گشت‌های شب...'}
                  className={`${inputCls} w-full`}
                />
              </div>
              <button
                type="button"
                disabled={generatingReport}
                onClick={handleGenerateReport}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {generatingReport ? '...' : isEn ? 'Generate Report' : 'تولید گزارش هوشمند'}
              </button>
            </div>
          )}

          <div className="space-y-3">
            {reports.length === 0 ? (
              <div className={`${panel} p-10 text-center text-xs text-slate-400`}>
                {isEn ? 'No AI reports generated yet.' : 'هنوز گزارش هوشمندی تولید نشده است.'}
              </div>
            ) : (
              reports.map((rep) => (
                <div key={rep.id} className={`${panel} p-4 space-y-3`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className={`text-sm font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>{rep.title}</h3>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {rep.reportType} · {rep.periodDays}d · {rep.generatedBy} · {formatSccTime(rep.generatedAt, isEn)} · {rep.model}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[10px] font-semibold">
                      {isEn ? 'Advisory Only' : 'فقط مشورتی'}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-300">{rep.executiveSummary}</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                      <div className="font-bold text-emerald-400 mb-1">{isEn ? 'Recorded Facts' : 'واقعیت‌های ثبت‌شده'}</div>
                      <ul className="list-disc list-inside space-y-1 text-slate-300">
                        {rep.facts.map((f, i) => <li key={i}>{f}</li>)}
                      </ul>
                    </div>
                    <div className="p-3 rounded-lg bg-violet-500/10 border border-violet-500/20">
                      <div className="font-bold text-violet-400 mb-1">{isEn ? 'Interpretations' : 'تحلیل‌ها و تفسیرها'}</div>
                      <ul className="list-disc list-inside space-y-1 text-slate-300">
                        {rep.interpretations.map((f, i) => <li key={i}>{f}</li>)}
                      </ul>
                    </div>
                    <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
                      <div className="font-bold text-amber-400 mb-1">{isEn ? 'Missing / Incomplete Data' : 'داده‌های ناقص یا ناموجود'}</div>
                      <ul className="list-disc list-inside space-y-1 text-slate-300">
                        {rep.missingData.map((f, i) => <li key={i}>{f}</li>)}
                      </ul>
                    </div>
                    <div className="p-3 rounded-lg bg-cyan-500/10 border border-cyan-500/20">
                      <div className="font-bold text-cyan-400 mb-1">{isEn ? 'Advisory Recommendations' : 'توصیه‌های مشورتی'}</div>
                      <ul className="list-disc list-inside space-y-1 text-slate-300">
                        {rep.recommendations.map((f, i) => <li key={i}>{f}</li>)}
                      </ul>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* AI Recommendations Tab */}
      {view === 'recommendations' && (
        <div className="space-y-4">
          {canGenerateReports && (
            <div className={`${panel} p-4 flex flex-wrap items-center justify-between gap-2`}>
              <div className="text-xs text-slate-400">
                {isEn
                  ? 'Generate advisory follow-up items for human review. No action is ever executed automatically.'
                  : 'تولید پیشنهادهای مشورتی برای بررسی و تصمیم‌گیری انسانی. هیچ اقدامی به‌صورت خودکار اجرا نمی‌شود.'}
              </div>
              <button
                type="button"
                disabled={generatingRecs}
                onClick={handleGenerateRecs}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                {generatingRecs ? '...' : isEn ? 'Generate Recommendations' : 'تولید توصیه‌های جدید'}
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {recs.length === 0 ? (
              <div className={`${panel} p-10 text-center text-xs text-slate-400 md:col-span-2`}>
                {isEn ? 'No advisory recommendations generated yet.' : 'هنوز توصیه‌ای تولید نشده است.'}
              </div>
            ) : (
              recs.map((rec) => (
                <div key={rec.id} className={`${panel} p-4 space-y-2.5 flex flex-col justify-between`}>
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <SccModuleBadge module={rec.sourceModule} isEn={isEn} />
                        <SccSeverityBadge value={rec.priority} isEn={isEn} />
                      </div>
                      <SccStatusBadge value={rec.reviewStatus} isEn={isEn} />
                    </div>
                    <h4 className={`text-sm font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>{rec.title}</h4>
                    <p className="text-xs text-slate-400">{rec.rationale}</p>
                    <div className="p-2.5 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-xs text-cyan-200">
                      <strong className="block text-[10px] text-cyan-400 mb-0.5">
                        {isEn ? 'Suggested Human Follow-Up' : 'پیشنهاد اقدام برای بررسی انسانی'}
                      </strong>
                      {rec.suggestedAction}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                    <span className="text-[10px] text-slate-500">
                      {rec.relatedRef || rec.model} · {formatSccTime(rec.generatedAt, isEn)}
                    </span>
                    {canReviewRecs && rec.reviewStatus === 'pending_review' && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleReviewRec(rec.id, 'approved_for_followup')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[10px] font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          {isEn ? 'Approve Follow-up' : 'تایید پیگیری'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewRec(rec.id, 'dismissed')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/10 text-slate-300 text-[10px] font-semibold cursor-pointer"
                        >
                          <XCircle className="w-3 h-3" />
                          {isEn ? 'Dismiss' : 'رد'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
