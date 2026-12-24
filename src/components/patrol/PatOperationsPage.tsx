import React, { useCallback, useEffect, useState } from 'react';
import { Play, RefreshCw, CheckCircle2, QrCode, ShieldCheck, AlertTriangle } from 'lucide-react';
import { useLanguage } from '../../i18n';
import {
  fetchPatExecutionDetail,
  fetchPatExecutions,
  fetchPatRoutes,
  finishPatExecution,
  startPatExecution,
  verifyPatCheckpoint,
} from '../../services/patrolApi';
import { PatExecution, PatRoute } from '../../types/patrol';
import { PatBadge, patInputClass, patPanelClass } from './PatShared';
import { useTabRefresh } from '../../hooks/useTabRefresh';

interface Props {
  isLightMode: boolean;
}

export const PatOperationsPage: React.FC<Props> = ({ isLightMode }) => {
  const { isEn } = useLanguage();
  const [statusFilter, setStatusFilter] = useState('all');
  const [executions, setExecutions] = useState<PatExecution[]>([]);
  const [routes, setRoutes] = useState<PatRoute[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<any | null>(null);
  const [quickRouteId, setQuickRouteId] = useState('');
  const [qrInput, setQrInput] = useState('');
  const [manualReason, setManualReason] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [ex, rt] = await Promise.all([fetchPatExecutions(statusFilter), fetchPatRoutes()]);
      setExecutions(ex.executions || []);
      setRoutes(rt.routes || []);
      if (!quickRouteId && rt.routes?.[0]) setQuickRouteId(rt.routes[0].id);
      if (selectedId) {
        const d = await fetchPatExecutionDetail(selectedId);
        setDetail(d);
      }
    } catch (e: any) {
      setErr(e?.message || 'Error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, quickRouteId, selectedId]);

  useEffect(() => { load(); }, [load]);

  useTabRefresh('pat-operations', load);

  const openDetail = async (id: string) => {
    setSelectedId(id);
    setErr(''); setMsg('');
    const d = await fetchPatExecutionDetail(id);
    setDetail(d);
  };

  const handleVerify = async (cpId: string, method: 'qr' | 'manual') => {
    if (!selectedId) return;
    setErr(''); setMsg('');
    try {
      await verifyPatCheckpoint(selectedId, {
        checkpointId: cpId,
        verificationMethod: method,
        qrToken: method === 'qr' ? qrInput : undefined,
        overrideReason: method === 'manual' ? manualReason : undefined,
      });
      setQrInput(''); setManualReason('');
      setMsg(isEn ? 'Checkpoint verified.' : 'نقطه کنترل ثبت شد.');
      await openDetail(selectedId);
      load();
    } catch (e: any) {
      setErr(e?.message || 'Verification failed');
    }
  };

  return (
    <div className="space-y-4 animate-fadeIn">
      <div className={`p-4 rounded-2xl ${patPanelClass(isLightMode)} flex flex-wrap items-center justify-between gap-3`}>
        <h2 className="text-lg font-extrabold flex items-center gap-2">
          <Play className="w-5 h-5 text-sky-400" />
          {isEn ? 'Patrol Operations & Guard Execution' : 'اجرای گشت و کنترل نقاط'}
        </h2>
        <div className="flex flex-wrap gap-2">
          <select value={quickRouteId} onChange={(e) => setQuickRouteId(e.target.value)} className={`${patInputClass(isLightMode)} !w-auto`}>
            {routes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
          <button
            type="button"
            disabled={!quickRouteId}
            onClick={async () => {
              setErr(''); setMsg('');
              try {
                const res = await startPatExecution({ routeId: quickRouteId, deviceInfo: navigator.userAgent.slice(0, 80) });
                setMsg(isEn ? `Started ${res.execution.referenceCode}` : `گشت ${res.execution.referenceCode} شروع شد`);
                await openDetail(res.execution.id);
                load();
              } catch (e: any) { setErr(e?.message || 'Error'); }
            }}
            className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {isEn ? 'Start Ad-hoc Patrol' : 'شروع گشت فوری'}
          </button>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${patInputClass(isLightMode)} !w-auto`}>
            <option value="all">{isEn ? 'All' : 'همه'}</option>
            <option value="in_progress">{isEn ? 'Active' : 'در حال اجرا'}</option>
            <option value="completed">{isEn ? 'Completed' : 'تکمیل شده'}</option>
            <option value="incomplete">{isEn ? 'Incomplete' : 'ناقص'}</option>
            <option value="missed">{isEn ? 'Missed' : 'از دست رفته'}</option>
          </select>
          <button type="button" onClick={load} className="p-2 rounded-xl bg-white/5 border border-white/10 cursor-pointer"><RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /></button>
        </div>
      </div>

      {err && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{err}</div>}
      {msg && <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <div className={`lg:col-span-2 p-4 rounded-2xl ${patPanelClass(isLightMode)} space-y-2 max-h-[540px] overflow-y-auto`}>
          {executions.length === 0 && <div className="p-6 text-center opacity-60 text-xs">{isEn ? 'No patrols yet.' : 'گشتی ثبت نشده.'}</div>}
          {executions.map((ex) => (
            <button
              key={ex.id}
              type="button"
              onClick={() => openDetail(ex.id)}
              className={`w-full text-start p-3 rounded-xl border transition cursor-pointer ${
                selectedId === ex.id ? 'bg-sky-500/15 border-sky-500/40' : 'bg-white/5 border-white/10 hover:bg-white/10'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-xs">{ex.referenceCode}</span>
                <PatBadge value={ex.status} isEn={isEn} />
              </div>
              <div className="text-xs font-semibold mt-1">{ex.routeName}</div>
              <div className="flex justify-between text-[10px] opacity-70 mt-1">
                <span>{ex.guardName}</span>
                <span className="font-mono">{ex.verifiedCheckpoints}/{ex.requiredCheckpoints} CP</span>
              </div>
            </button>
          ))}
        </div>

        <div className={`lg:col-span-3 p-4 rounded-2xl ${patPanelClass(isLightMode)} space-y-4`}>
          {!detail ? (
            <div className="p-10 text-center opacity-60 text-xs">{isEn ? 'Select a patrol execution to verify checkpoints.' : 'یک گشت را برای بررسی و ثبت نقاط کنترل انتخاب کنید.'}</div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <div className="font-mono font-black text-sm">{detail.execution.referenceCode}</div>
                  <div className="text-xs opacity-70">{detail.route?.name} — {detail.execution.guardName}</div>
                </div>
                <div className="flex items-center gap-2">
                  <PatBadge value={detail.execution.status} isEn={isEn} />
                  {detail.execution.status === 'in_progress' && (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          await finishPatExecution(detail.execution.id, { action: 'complete' });
                          await openDetail(detail.execution.id);
                          load();
                        }}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 inline me-1" />{isEn ? 'Finish Patrol' : 'پایان گشت'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await finishPatExecution(detail.execution.id, { action: 'mark_missed', reason: 'Marked missed by supervisor' });
                          await openDetail(detail.execution.id);
                          load();
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs font-bold cursor-pointer"
                      >
                        <AlertTriangle className="w-3.5 h-3.5 inline me-1" />{isEn ? 'Mark Missed' : 'ازدست‌رفته'}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {detail.execution.status === 'in_progress' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input value={qrInput} onChange={(e) => setQrInput(e.target.value)} placeholder={isEn ? 'Paste/scan checkpoint QR token' : 'اسکن/وارد کردن توکن QR نقطه'} className={patInputClass(isLightMode)} />
                  <input value={manualReason} onChange={(e) => setManualReason(e.target.value)} placeholder={isEn ? 'Manual override justification' : 'دلیل موجه برای تایید دستی'} className={patInputClass(isLightMode)} />
                </div>
              )}

              <div className="space-y-2">
                {(detail.checkpoints || []).map((cp: any) => (
                  <div key={cp.id} className="p-3 rounded-xl bg-white/5 border border-white/10 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold">{cp.order}. {cp.name} <span className="font-mono text-[10px] opacity-60">({cp.referenceCode})</span></div>
                      <div className="text-[10px] opacity-65">{cp.floorZone} {cp.guardInstructions && `· ${cp.guardInstructions}`}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <PatBadge value={cp.status} isEn={isEn} />
                      {detail.execution.status === 'in_progress' && cp.status === 'not_visited' && (
                        <>
                          <button type="button" onClick={() => handleVerify(cp.id, 'qr')} className="px-2 py-1 rounded bg-sky-600 text-white text-[10px] font-bold cursor-pointer inline-flex items-center gap-1">
                            <QrCode className="w-3 h-3" /> QR
                          </button>
                          <button type="button" onClick={() => handleVerify(cp.id, 'manual')} className="px-2 py-1 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold cursor-pointer">
                            {isEn ? 'Manual' : 'دستی'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
