import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarPlus,
  CheckCircle2,
  XCircle,
  Ban,
  QrCode,
  Search,
  Settings2,
  ShieldAlert,
} from 'lucide-react';
import {
  VamAccessPass,
  VamMetadata,
  VamPerson,
  VamVisitRequest,
} from '../../types/visitor';
import {
  decideVamRequest,
  fetchVamMetadata,
  fetchVamPersons,
  fetchVamRequests,
  reissueVamPass,
  saveVamWorkflowConfig,
} from '../../services/visitorApi';
import { AccessPassModal, VisitRequestModal } from './VamModals';
import { StatusBadge, vamInputClass, vamPanelClass } from './VamShared';
import { formatPanelDate, formatPanelTimeString } from '../../utils/dateLocale';
import { useTabRefresh } from '../../hooks/useTabRefresh';

export const VamRequestsPage: React.FC<{ isEn: boolean; isLightMode: boolean }> = ({ isEn, isLightMode }) => {
  const [requests, setRequests] = useState<VamVisitRequest[]>([]);
  const [persons, setPersons] = useState<VamPerson[]>([]);
  const [metadata, setMetadata] = useState<VamMetadata | null>(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [isNewOpen, setIsNewOpen] = useState(false);
  const [activePass, setActivePass] = useState<{ pass: VamAccessPass; name?: string; host?: string } | null>(null);
  const [showWorkflowCfg, setShowWorkflowCfg] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const [meta, reqRes, perRes] = await Promise.all([
        fetchVamMetadata(),
        fetchVamRequests({ status: statusFilter, search }),
        fetchVamPersons().catch(() => ({ persons: [] })),
      ]);
      setMetadata(meta);
      setRequests(reqRes.requests || []);
      setPersons(perRes.persons || []);
    } catch (err: any) {
      setFeedback(err?.message || (isEn ? 'Failed loading visit requests.' : 'خطا در بارگذاری درخواست‌های ملاقات.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, isEn]);

  useEffect(() => {
    if (!search.trim()) {
      void load();
      return;
    }
    const t = setTimeout(() => void load(), 180);
    return () => clearTimeout(t);
  }, [load, search]);

  useTabRefresh('vam-requests', load);

  const handleDecision = async (req: VamVisitRequest, decision: 'approved' | 'rejected' | 'cancelled') => {
    try {
      setFeedback(null);
      const res = await decideVamRequest(req.id, decision);
      if (res.pass) {
        setActivePass({ pass: res.pass, name: req.personName, host: req.hostName });
      }
      void load();
    } catch (err: any) {
      setFeedback(err?.message || 'Action failed');
    }
  };

  const handleReissuePass = async (req: VamVisitRequest) => {
    try {
      setFeedback(null);
      const res = await reissueVamPass(req.id);
      setActivePass({ pass: res.pass, name: req.personName, host: req.hostName });
      void load();
    } catch (err: any) {
      setFeedback(err?.message || 'Failed issuing pass');
    }
  };

  const wf = metadata?.workflowConfigs?.[0];
  const canCreate = Boolean(metadata?.permissions['visit_request.create']);
  const canApprove = Boolean(metadata?.permissions['visit_request.approve']);
  const canReject = Boolean(metadata?.permissions['visit_request.reject']);
  const canCancel = Boolean(metadata?.permissions['visit_request.cancel']);

  const panelCls = vamPanelClass(isLightMode);
  const inputCls = vamInputClass(isLightMode);

  return (
    <div className="p-3 sm:p-5 md:p-6 space-y-5 max-w-[1600px] mx-auto animate-fadeIn">
      <div className={`p-5 rounded-2xl ${panelCls} flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
        <div>
          <h1 className="text-lg md:text-xl font-bold">{isEn ? 'Visit Requests & Approvals' : 'درخواست‌های ملاقات و فرآیند تایید'}</h1>
          <p className="text-xs text-slate-400 mt-1">
            {isEn
              ? 'Configurable multi-stage approval workflow (Host → Department → Security) with secure QR pass issuance.'
              : 'گردش کار تایید چندمرحله‌ای قابل تنظیم (میزبان ← واحد ← حراست) همراه با صدور کارت تردد QR.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canApprove && (
            <button
              type="button"
              onClick={() => setShowWorkflowCfg((v) => !v)}
              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>{isEn ? 'Approval Stages' : 'تنظیم مراحل تایید'}</span>
            </button>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={() => setIsNewOpen(true)}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <CalendarPlus className="w-4 h-4" />
              <span>{isEn ? 'New Request' : 'درخواست جدید'}</span>
            </button>
          )}
        </div>
      </div>

      {showWorkflowCfg && wf && (
        <div className={`p-4 rounded-2xl ${panelCls} flex flex-wrap items-center gap-4 text-xs`}>
          <span className="font-bold text-cyan-400">{isEn ? 'Required Approval Stages:' : 'مراحل تایید الزامی:'}</span>
          {([
            { key: 'requireHostApproval', en: 'Host', fa: 'میزبان' },
            { key: 'requireDepartmentApproval', en: 'Department Manager', fa: 'مدیر واحد' },
            { key: 'requireSecurityApproval', en: 'Security', fa: 'حراست' },
          ] as const).map((item) => (
            <label key={item.key} className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(wf[item.key])}
                onChange={async (e) => {
                  await saveVamWorkflowConfig({ ...wf, [item.key]: e.target.checked });
                  void load();
                }}
                className="accent-cyan-500"
              />
              <span>{isEn ? item.en : item.fa}</span>
            </label>
          ))}
        </div>
      )}

      {feedback && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{feedback}</div>
      )}

      <div className={`p-4 rounded-2xl ${panelCls} flex flex-col sm:flex-row gap-3`}>
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute top-2.5 start-3" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={isEn ? 'Search ref, visitor, host, building...' : 'جستجو کد پیگیری، مراجع، میزبان...'} className={`${inputCls} ps-9`} />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${inputCls} sm:w-52`}>
          <option value="all">{isEn ? 'All Statuses' : 'همه وضعیت‌ها'}</option>
          <option value="pending_approval">{isEn ? 'Pending Approval' : 'در انتظار تایید'}</option>
          <option value="approved">{isEn ? 'Approved' : 'تایید شده'}</option>
          <option value="checked_in">{isEn ? 'Checked In' : 'حاضر'}</option>
          <option value="checked_out">{isEn ? 'Checked Out' : 'خارج شده'}</option>
          <option value="rejected">{isEn ? 'Rejected' : 'رد شده'}</option>
          <option value="cancelled">{isEn ? 'Cancelled' : 'لغو شده'}</option>
          <option value="expired">{isEn ? 'Expired' : 'منقضی'}</option>
        </select>
      </div>

      <div className={`rounded-2xl overflow-hidden ${panelCls}`}>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-white/5 text-slate-400">
              <tr>
                <th className="px-4 py-3 text-start">{isEn ? 'Ref Code' : 'کد پیگیری'}</th>
                <th className="px-4 py-3 text-start">{isEn ? 'Visitor' : 'مراجع'}</th>
                <th className="px-4 py-3 text-start">{isEn ? 'Host / Dept' : 'میزبان / واحد'}</th>
                <th className="px-4 py-3 text-start">{isEn ? 'Building' : 'ساختمان'}</th>
                <th className="px-4 py-3 text-start">{isEn ? 'Schedule' : 'زمان'}</th>
                <th className="px-4 py-3 text-start">{isEn ? 'Status / Stage' : 'وضعیت / مرحله'}</th>
                <th className="px-4 py-3 text-end">{isEn ? 'Actions' : 'عملیات'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {loading ? (
                <tr><td colSpan={7} className="p-8 text-center text-slate-400">{isEn ? 'Loading...' : 'در حال بارگذاری...'}</td></tr>
              ) : requests.length === 0 ? (
                <tr><td colSpan={7} className="p-8 text-center text-slate-400">{isEn ? 'No visit requests found.' : 'درخواستی یافت نشد.'}</td></tr>
              ) : requests.map((r) => (
                <tr key={r.id} className="hover:bg-white/[0.03]">
                  <td className="px-4 py-3 font-mono font-bold text-cyan-400">{r.referenceCode}</td>
                  <td className="px-4 py-3">
                    <div className="font-bold flex items-center gap-1.5">
                      <span>{r.personName}</span>
                      {r.hasActiveRestriction && (
                        <span title={r.restrictionAction || 'Restricted'} className="text-rose-400">
                          <ShieldAlert className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400">{r.purpose}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div>{r.hostName}</div>
                    <div className="text-[10px] text-slate-400">{r.departmentName || '-'}</div>
                  </td>
                  <td className="px-4 py-3">{r.buildingName}</td>
                  <td className="px-4 py-3 font-mono text-[11px] whitespace-nowrap">
                    {formatPanelDate(r.visitDate, isEn)}
                    <br />
                    {formatPanelTimeString(r.expectedArrival, isEn)}–{formatPanelTimeString(r.expectedDeparture, isEn)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={r.status} isEn={isEn} />
                    {r.currentStage && (
                      <div className="text-[10px] text-amber-400 mt-1">{isEn ? 'Stage' : 'مرحله'}: {r.currentStage}</div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      {r.status === 'pending_approval' && canApprove && (
                        <button type="button" onClick={() => handleDecision(r, 'approved')} className="p-1.5 rounded-lg hover:bg-emerald-500/20 text-emerald-400 cursor-pointer" title={isEn ? 'Approve' : 'تایید'}><CheckCircle2 className="w-4 h-4" /></button>
                      )}
                      {r.status === 'pending_approval' && canReject && (
                        <button type="button" onClick={() => handleDecision(r, 'rejected')} className="p-1.5 rounded-lg hover:bg-rose-500/20 text-rose-400 cursor-pointer" title={isEn ? 'Reject' : 'رد'}><XCircle className="w-4 h-4" /></button>
                      )}
                      {(r.status === 'approved' || r.status === 'checked_in') && canApprove && (
                        <button type="button" onClick={() => handleReissuePass(r)} className="p-1.5 rounded-lg hover:bg-cyan-500/20 text-cyan-400 cursor-pointer" title={isEn ? 'Issue / Show QR Pass' : 'صدور کارت تردد QR'}><QrCode className="w-4 h-4" /></button>
                      )}
                      {(r.status === 'pending_approval' || r.status === 'approved') && canCancel && (
                        <button type="button" onClick={() => handleDecision(r, 'cancelled')} className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 cursor-pointer" title={isEn ? 'Cancel' : 'لغو'}><Ban className="w-4 h-4" /></button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <VisitRequestModal
        isOpen={isNewOpen}
        onClose={() => setIsNewOpen(false)}
        persons={persons}
        metadata={metadata}
        onCreated={({ pass }) => {
          if (pass) setActivePass({ pass });
          void load();
        }}
        isEn={isEn}
        isLightMode={isLightMode}
      />

      <AccessPassModal
        pass={activePass?.pass || null}
        visitorName={activePass?.name}
        hostName={activePass?.host}
        onClose={() => setActivePass(null)}
        isEn={isEn}
        isLightMode={isLightMode}
      />
    </div>
  );
};
