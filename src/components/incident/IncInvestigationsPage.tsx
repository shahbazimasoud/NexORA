import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Eye,
  FileSearch,
  RefreshCw,
} from 'lucide-react';
import { IncCorrectiveAction, IncIncident, IncMetadata } from '../../types/incident';
import {
  fetchIncActions,
  fetchIncidents,
  fetchIncMetadata,
  updateIncActionApi,
} from '../../services/incidentApi';
import {
  IncBadge,
  incInputClass,
  incPanelClass,
  INC_ACTION_STATUS_META,
  INC_PRIORITY_META,
  INC_SEVERITY_META,
  INC_STATUS_META,
} from './IncShared';
import { formatPanelDate } from '../../utils/dateLocale';
import { useTabRefresh } from '../../hooks/useTabRefresh';

export const IncInvestigationsPage: React.FC<{
  mode: 'cases' | 'actions';
  isEn: boolean;
  isLightMode: boolean;
  onSelectIncident: (incidentId: string) => void;
}> = ({ mode, isEn, isLightMode, onSelectIncident }) => {
  const [metadata, setMetadata] = useState<IncMetadata | null>(null);
  const [cases, setCases] = useState<IncIncident[]>([]);
  const [actions, setActions] = useState<IncCorrectiveAction[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [mineOnly, setMineOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [evidenceText, setEvidenceText] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const metaRes = await fetchIncMetadata();
      setMetadata(metaRes);
      if (mode === 'cases') {
        const res = await fetchIncidents({ scope: 'open' });
        const filtered = (res.incidents || []).filter((i) =>
          ['assigned', 'under_investigation', 'action_required', 'pending_review', 'reopened'].includes(i.status)
        );
        setCases(filtered);
      } else {
        const res = await fetchIncActions({ status: statusFilter, mine: mineOnly });
        setActions(res.actions || []);
      }
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Failed loading data.' : 'خطا در دریافت اطلاعات.'));
    } finally {
      setLoading(false);
    }
  }, [mode, statusFilter, mineOnly, isEn]);

  useEffect(() => {
    void load();
  }, [load]);

  useTabRefresh(mode === 'cases' ? 'inc-investigations' : 'inc-actions', load);

  const panelCls = incPanelClass(isLightMode);
  const inputCls = incInputClass(isLightMode);
  const perms = metadata?.permissions || ({} as Record<string, boolean>);

  const completeAction = async (id: string) => {
    try {
      await updateIncActionApi(id, { status: 'completed', completionEvidence: evidenceText.trim() || undefined });
      setCompletingId(null);
      setEvidenceText('');
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed completing action');
    }
  };

  const reviewAction = async (id: string) => {
    try {
      await updateIncActionApi(id, { reviewResult: isEn ? 'Verified' : 'تاییدشده' });
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed verifying action');
    }
  };

  return (
    <div className="p-3 sm:p-5 md:p-6 space-y-5 max-w-[1600px] mx-auto animate-fadeIn">
      <div className={`p-5 rounded-2xl ${panelCls} flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
        <div>
          <h1 className="text-lg md:text-xl font-bold flex items-center gap-2">
            {mode === 'cases' ? <FileSearch className="w-5 h-5 text-purple-400" /> : <ClipboardList className="w-5 h-5 text-cyan-400" />}
            <span>
              {mode === 'cases'
                ? (isEn ? 'Investigation Cases' : 'پرونده‌های در حال بررسی')
                : (isEn ? 'Corrective & Preventive Actions' : 'اقدامات اصلاحی و پیشگیرانه')}
            </span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {mode === 'cases'
              ? (isEn ? 'Active incidents undergoing root-cause investigation, witness review, or supervisor verification.' : 'حوادث فعالی که در مرحله بررسی ریشه‌ای، اظهارات شهود یا بازبینی ناظر هستند.')
              : (isEn ? 'Track mandatory immediate, corrective, and preventive actions across incidents.' : 'پیگیری اقدامات فوری، اصلاحی و پیشگیرانه در تمامی حوادث.')}
          </p>
        </div>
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

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{error}</div>
      )}

      {mode === 'actions' && (
        <div className={`p-4 rounded-2xl ${panelCls} flex flex-wrap items-center gap-3`}>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${inputCls} max-w-[220px]`}>
            <option value="all">{isEn ? 'All Action Statuses' : 'همه وضعیت‌ها'}</option>
            {Object.entries(INC_ACTION_STATUS_META).map(([k, v]) => <option key={k} value={k}>{isEn ? v.en : v.fa}</option>)}
          </select>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} className="accent-cyan-500" />
            <span>{isEn ? 'Assigned to me only' : 'فقط اقدامات من'}</span>
          </label>
        </div>
      )}

      {mode === 'cases' ? (
        <div className={`rounded-2xl ${panelCls} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-white/5 text-slate-400">
                <tr>
                  <th className="px-3 py-3 text-start">{isEn ? 'Ref' : 'کد'}</th>
                  <th className="px-3 py-3 text-start">{isEn ? 'Title' : 'عنوان'}</th>
                  <th className="px-3 py-3 text-start">{isEn ? 'Building' : 'ساختمان'}</th>
                  <th className="px-3 py-3 text-start">{isEn ? 'Severity' : 'شدت'}</th>
                  <th className="px-3 py-3 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
                  <th className="px-3 py-3 text-start">{isEn ? 'Assignee' : 'مسئول'}</th>
                  <th className="px-3 py-3 text-end">{isEn ? 'Open' : 'مشاهده'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {cases.length === 0 ? (
                  <tr><td colSpan={7} className="p-8 text-center text-slate-400">{isEn ? 'No active investigation cases.' : 'پرونده فعالی برای بررسی یافت نشد.'}</td></tr>
                ) : cases.map((c) => (
                  <tr key={c.id} className="hover:bg-white/[0.03]">
                    <td className="px-3 py-2.5 font-mono text-[11px]">{c.referenceCode}</td>
                    <td className="px-3 py-2.5 font-semibold">{c.isRedacted ? (isEn ? '[Restricted]' : '[محرمانه]') : c.title}</td>
                    <td className="px-3 py-2.5">{c.buildingName || '-'}</td>
                    <td className="px-3 py-2.5"><IncBadge value={c.severity} map={INC_SEVERITY_META} isEn={isEn} /></td>
                    <td className="px-3 py-2.5"><IncBadge value={c.status} map={INC_STATUS_META} isEn={isEn} /></td>
                    <td className="px-3 py-2.5">{c.assignedToName || '-'}</td>
                    <td className="px-3 py-2.5 text-end">
                      <button
                        type="button"
                        onClick={() => onSelectIncident(c.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-purple-500/20 text-purple-300 border border-purple-500/30 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        <span>{isEn ? 'Inspect' : 'بررسی'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {actions.length === 0 ? (
            <div className={`p-8 rounded-2xl ${panelCls} text-center text-xs text-slate-400`}>
              {isEn ? 'No actions match these filters.' : 'اقدامی با این فیلترها یافت نشد.'}
            </div>
          ) : actions.map((a) => (
            <div key={a.id} className={`p-4 rounded-2xl ${panelCls} text-xs space-y-2`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectIncident(a.incidentId)}
                    className="font-mono text-[11px] text-amber-400 hover:underline cursor-pointer"
                  >
                    {a.incidentRefCode || a.incidentId}
                  </button>
                  <span className="font-bold">{a.title}</span>
                  <IncBadge value={a.status} map={INC_ACTION_STATUS_META} isEn={isEn} />
                  <IncBadge value={a.priority} map={INC_PRIORITY_META} isEn={isEn} />
                  {a.isMandatory && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[10px] font-bold">
                      {isEn ? 'Mandatory' : 'الزامی'}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-400 font-mono">
                  {a.responsibleName || '-'} · {isEn ? 'Due:' : 'مهلت:'} {a.dueDate ? formatPanelDate(a.dueDate, isEn) : '-'}
                </div>
              </div>
              {a.description && <p className="text-slate-300">{a.description}</p>}
              {a.completionEvidence && (
                <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-200">
                  {isEn ? 'Completion Evidence: ' : 'مستند انجام: '}{a.completionEvidence}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {perms['incident.action.complete'] && !['completed', 'cancelled'].includes(a.status) && (
                  completingId === a.id ? (
                    <div className="flex flex-wrap items-center gap-2 w-full">
                      <input
                        value={evidenceText}
                        onChange={(e) => setEvidenceText(e.target.value)}
                        placeholder={isEn ? 'Completion evidence / note...' : 'شرح یا مستند انجام...'}
                        className={`${inputCls} flex-1 min-w-[200px]`}
                      />
                      <button type="button" onClick={() => completeAction(a.id)} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer">
                        {isEn ? 'Confirm' : 'تایید'}
                      </button>
                      <button type="button" onClick={() => setCompletingId(null)} className="px-3 py-1.5 rounded-lg bg-white/5 cursor-pointer">
                        {isEn ? 'Cancel' : 'لغو'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => { setCompletingId(a.id); setEvidenceText(''); }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{isEn ? 'Mark Complete' : 'تکمیل اقدام'}</span>
                    </button>
                  )
                )}
                {perms['incident.action.review'] && a.status === 'completed' && !a.reviewedAt && (
                  <button
                    type="button"
                    onClick={() => reviewAction(a.id)}
                    className="px-2.5 py-1 rounded-lg bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-semibold cursor-pointer"
                  >
                    {isEn ? 'Verify Review' : 'تایید بازبینی'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
