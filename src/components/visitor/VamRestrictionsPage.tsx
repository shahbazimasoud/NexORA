import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldAlert,
  Plus,
  Search,
  RefreshCw,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Ban,
  CalendarPlus,
  KeyRound,
  Lock,
  History,
  Info,
} from 'lucide-react';
import { ModalHeader } from '../common/ModalHeader';
import {
  VamAccessRestriction,
  VamExceptionalAuthorization,
  VamMetadata,
  VamPerson,
  VamRestrictionHistoryEntry,
} from '../../types/visitor';
import {
  fetchVamMetadata,
  fetchVamPersons,
  fetchVamRestrictionHistory,
  fetchVamRestrictions,
  transitionVamRestriction,
} from '../../services/visitorApi';
import { ExceptionAuthModal, RestrictionFormModal } from './VamModals';
import { RESTRICTION_STATUS_META, StatusBadge, vamInputClass, vamPanelClass } from './VamShared';
import { LocalizedDateInput } from '../common/LocalizedDateInput';
import { formatPanelDate, formatPanelDateTime } from '../../utils/dateLocale';
import { useTabRefresh } from '../../hooks/useTabRefresh';

const ACTION_LABELS: Record<string, { fa: string; en: string }> = {
  created: { fa: 'ثبت محدودیت', en: 'Created' },
  approved: { fa: 'تایید و فعال‌سازی', en: 'Approved' },
  edited: { fa: 'ویرایش', en: 'Edited' },
  suspended: { fa: 'تعلیق', en: 'Suspended' },
  resumed: { fa: 'رفع تعلیق', en: 'Resumed' },
  cancelled: { fa: 'لغو', en: 'Cancelled' },
  extended: { fa: 'تمدید اعتبار', en: 'Extended' },
  expired: { fa: 'انقضا', en: 'Expired' },
  exception_authorized: { fa: 'صدور مجوز استثنایی', en: 'Exception Authorized' },
};

export const VamRestrictionsPage: React.FC<{
  mode: 'list' | 'history';
  isEn: boolean;
  isLightMode: boolean;
}> = ({ mode, isEn, isLightMode }) => {
  const [metadata, setMetadata] = useState<VamMetadata | null>(null);
  const [persons, setPersons] = useState<VamPerson[]>([]);
  const [restrictions, setRestrictions] = useState<VamAccessRestriction[]>([]);
  const [canViewReason, setCanViewReason] = useState(false);
  const [history, setHistory] = useState<VamRestrictionHistoryEntry[]>([]);
  const [exceptions, setExceptions] = useState<VamExceptionalAuthorization[]>([]);

  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [exceptionTarget, setExceptionTarget] = useState<VamAccessRestriction | null>(null);

  // Transition modal (for suspend/cancel/extend notes without window.prompt)
  const [transitionModal, setTransitionModal] = useState<{
    restriction: VamAccessRestriction;
    action: 'approve' | 'suspend' | 'resume' | 'cancel' | 'extend';
  } | null>(null);
  const [transitionNotes, setTransitionNotes] = useState('');
  const [transitionEndDate, setTransitionEndDate] = useState('');
  const [transitioning, setTransitioning] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const meta = await fetchVamMetadata();
      setMetadata(meta);
      if (mode === 'history') {
        const histRes = await fetchVamRestrictionHistory();
        setHistory(histRes.history || []);
        setExceptions(histRes.exceptions || []);
      } else {
        const [resList, perList] = await Promise.all([
          fetchVamRestrictions({ status: statusFilter, search: search.trim() || undefined }),
          fetchVamPersons().catch(() => ({ persons: [] })),
        ]);
        setRestrictions(resList.restrictions || []);
        setCanViewReason(Boolean(resList.canViewReason));
        setPersons(perList.persons || []);
      }
    } catch (err: any) {
      setFeedback(err?.message || (isEn ? 'Failed loading restrictions.' : 'خطا در بارگذاری محدودیت‌ها.'));
    } finally {
      setLoading(false);
    }
  }, [mode, statusFilter, search, isEn]);

  useEffect(() => {
    if (!search.trim()) {
      void load();
      return;
    }
    const t = setTimeout(() => void load(), 180);
    return () => clearTimeout(t);
  }, [load, search]);

  useTabRefresh(mode === 'history' ? 'vam-restriction-history' : 'vam-restrictions', load);

  const openTransition = (
    restriction: VamAccessRestriction,
    action: 'approve' | 'suspend' | 'resume' | 'cancel' | 'extend'
  ) => {
    setTransitionModal({ restriction, action });
    setTransitionNotes('');
    setTransitionEndDate(restriction.endDate || '');
  };

  const confirmTransition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transitionModal) return;
    setTransitioning(true);
    try {
      await transitionVamRestriction(transitionModal.restriction.id, transitionModal.action, {
        notes: transitionNotes.trim() || undefined,
        endDate: transitionModal.action === 'extend' ? transitionEndDate : undefined,
      });
      setTransitionModal(null);
      setFeedback(isEn ? 'Restriction status updated.' : 'وضعیت محدودیت با موفقیت بروزرسانی شد.');
      await load();
    } catch (err: any) {
      setFeedback(err?.message || (isEn ? 'Failed updating restriction.' : 'خطا در تغییر وضعیت محدودیت.'));
    } finally {
      setTransitioning(false);
    }
  };

  const panelCls = vamPanelClass(isLightMode);
  const inputCls = vamInputClass(isLightMode);

  const canCreate = Boolean(metadata?.permissions?.['access_restriction.create']);
  const canApprove = Boolean(metadata?.permissions?.['access_restriction.approve']);
  const canSuspend = Boolean(metadata?.permissions?.['access_restriction.suspend']);
  const canCancel = Boolean(metadata?.permissions?.['access_restriction.cancel']);
  const canEdit = Boolean(metadata?.permissions?.['access_restriction.edit']);
  const canException = Boolean(metadata?.permissions?.['access_restriction.exception_authorize']);

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-5 py-4 space-y-4">
      {/* Header */}
      <div className={`${panelCls} rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3`}>
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400">
            {mode === 'history' ? <History className="w-5 h-5" /> : <ShieldAlert className="w-5 h-5" />}
          </div>
          <div>
            <h1 className="text-base font-bold">
              {mode === 'history'
                ? isEn ? 'Restriction History & Exceptions' : 'تاریخچه محدودیت‌ها و مجوزهای استثنایی'
                : isEn ? 'Restricted & Prohibited Individuals' : 'افراد دارای محدودیت دسترسی'}
            </h1>
            <p className={`text-xs ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
              {mode === 'history'
                ? isEn ? 'Lifecycle changes and time-limited exceptional access authorizations.' : 'سوابق تغییر وضعیت محدودیت‌ها و مجوزهای ورود استثنایی.'
                : isEn ? 'Physical premises access restrictions — separate from application/IP blocking.' : 'محدودیت‌های ورود فیزیکی — کاملاً جدا از مسدودیت حساب کاربری و IP در مرکز لاگ.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {mode === 'list' && canCreate && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {isEn ? 'New Restriction' : 'ثبت محدودیت جدید'}
            </button>
          )}
          <button
            type="button"
            onClick={() => void load()}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Policy Notice */}
      <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/25 text-xs flex items-start gap-2.5 text-indigo-200">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-indigo-400" />
        <span>
          {isEn
            ? 'Note: Former employees are NOT automatically restricted. Physical access restrictions require explicit creation and approval here and do not affect application login or IP blocking.'
            : 'توجه: کارکنان سابق به‌طور خودکار در لیست محدودیت قرار نمی‌گیرند. محدودیت‌های ورود فیزیکی مستقل از مسدودیت کاربران/IP پنل هستند و نیازمند ثبت و تایید صریح می‌باشند.'}
        </span>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-200 text-xs flex justify-between items-center">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">×</button>
        </div>
      )}

      {mode === 'list' ? (
        <>
          <div className={`${panelCls} rounded-2xl p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5`}>
            <div className="relative sm:col-span-2">
              <Search className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-3 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isEn ? 'Search person or company...' : 'جستجوی نام شخص یا شرکت...'}
                className={`${inputCls} ps-8`}
              />
            </div>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={inputCls}>
              <option value="all">{isEn ? 'All Statuses' : 'همه وضعیت‌ها'}</option>
              {Object.entries(RESTRICTION_STATUS_META).map(([k, v]) => (
                <option key={k} value={k}>{isEn ? v.en : v.fa}</option>
              ))}
            </select>
          </div>

          <div className="space-y-3">
            {restrictions.length === 0 ? (
              <div className={`${panelCls} rounded-2xl p-8 text-center text-xs text-slate-400`}>
                {loading ? (isEn ? 'Loading...' : 'در حال بارگذاری...') : (isEn ? 'No access restrictions found.' : 'محدودیتی ثبت نشده است.')}
              </div>
            ) : (
              restrictions.map((r) => (
                <div key={r.id} className={`${panelCls} rounded-2xl p-4 space-y-3`}>
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm">{r.personName}</span>
                        {r.personCompany && <span className="text-xs text-slate-400">({r.personCompany})</span>}
                        <StatusBadge status={r.status} map={RESTRICTION_STATUS_META} isEn={isEn} />
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-slate-300 border border-white/15">
                          {r.restrictionType === 'permanent' ? (isEn ? 'Permanent' : 'دائم') : (isEn ? 'Temporary' : 'موقت')}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {isEn ? 'Scope' : 'محدوده'}:{' '}
                        {r.scope === 'organization'
                          ? (isEn ? 'Organization-wide' : 'کل سازمان')
                          : ((r.buildingNames && r.buildingNames.length > 0)
                              ? r.buildingNames.join(', ')
                              : (isEn ? 'Selected Buildings' : 'ساختمان‌های منتخب'))}{' '}
                        · {formatPanelDate(r.startDate, isEn)} {r.endDate ? `→ ${formatPanelDate(r.endDate, isEn)}` : ''}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {canApprove && r.status === 'pending_approval' && (
                        <button
                          type="button"
                          onClick={() => openTransition(r, 'approve')}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> {isEn ? 'Approve' : 'تایید'}
                        </button>
                      )}
                      {canSuspend && r.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => openTransition(r, 'suspend')}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <PauseCircle className="w-3.5 h-3.5" /> {isEn ? 'Suspend' : 'تعلیق'}
                        </button>
                      )}
                      {canSuspend && r.status === 'suspended' && (
                        <button
                          type="button"
                          onClick={() => openTransition(r, 'resume')}
                          className="px-2.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <PlayCircle className="w-3.5 h-3.5" /> {isEn ? 'Resume' : 'فعال‌سازی مجدد'}
                        </button>
                      )}
                      {canEdit && r.restrictionType === 'temporary' && ['active', 'suspended'].includes(r.status) && (
                        <button
                          type="button"
                          onClick={() => openTransition(r, 'extend')}
                          className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CalendarPlus className="w-3.5 h-3.5" /> {isEn ? 'Extend' : 'تمدید'}
                        </button>
                      )}
                      {canException && r.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => setExceptionTarget(r)}
                          className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" /> {isEn ? 'Exception' : 'مجوز استثنایی'}
                        </button>
                      )}
                      {canCancel && !['cancelled', 'expired'].includes(r.status) && (
                        <button
                          type="button"
                          onClick={() => openTransition(r, 'cancel')}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/30 text-rose-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" /> {isEn ? 'Cancel' : 'لغو'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Operational Action (visible to guards) */}
                  <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs">
                    <span className="font-bold text-rose-300">{isEn ? 'Guard Operational Action: ' : 'اقدام عملیاتی نگهبان: '}</span>
                    <span>{r.operationalAction}</span>
                  </div>

                  {/* Confidential Reason (stripped server-side unless user has access_restriction.view_reason) */}
                  <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 text-xs flex items-start gap-2">
                    <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
                    {!r.reasonRedacted && canViewReason ? (
                      <div>
                        <span className="font-bold text-amber-300">{isEn ? 'Confidential Reason: ' : 'علت محرمانه: '}</span>
                        <span>{r.confidentialReason || '—'}</span>
                      </div>
                    ) : (
                      <span className="text-slate-400 italic">
                        {isEn ? 'Confidential reason restricted to authorized security roles.' : 'علت محرمانه فقط برای نقش‌های امنیتی مجاز قابل مشاهده است.'}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Restriction Lifecycle History */}
          <div className={`${panelCls} rounded-2xl overflow-hidden`}>
            <div className="px-4 py-3 border-b border-white/10 font-bold text-xs">
              {isEn ? 'Lifecycle History' : 'تاریخچه تغییرات محدودیت'}
            </div>
            <div className="divide-y divide-white/10 max-h-[60vh] overflow-y-auto">
              {history.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">{isEn ? 'No history entries.' : 'سابقه‌ای ثبت نشده است.'}</div>
              ) : (
                history.map((h) => {
                  const lbl = ACTION_LABELS[h.action] || { fa: h.action, en: h.action };
                  return (
                    <div key={h.id} className="p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold">{h.personName} — {isEn ? lbl.en : lbl.fa}</span>
                        <span className="text-[10px] font-mono text-slate-400">{formatPanelDateTime(h.createdAt, isEn)}</span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {h.previousStatus ? `${h.previousStatus} → ` : ''}{h.newStatus || ''} · {h.actorName || 'System'}
                      </div>
                      {h.notes && <div className="text-[11px] text-cyan-300">{h.notes}</div>}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Exceptional Authorizations */}
          <div className={`${panelCls} rounded-2xl overflow-hidden`}>
            <div className="px-4 py-3 border-b border-white/10 font-bold text-xs">
              {isEn ? 'Exceptional Access Authorizations' : 'مجوزهای ورود استثنایی'}
            </div>
            <div className="divide-y divide-white/10 max-h-[60vh] overflow-y-auto">
              {exceptions.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">{isEn ? 'No exceptional authorizations.' : 'مجوز استثنایی ثبت نشده است.'}</div>
              ) : (
                exceptions.map((ex) => (
                  <div key={ex.id} className="p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">{ex.personName}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        {ex.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {ex.buildingName} · {formatPanelDateTime(ex.validFrom, isEn)} → {formatPanelDateTime(ex.validUntil, isEn)}
                    </div>
                    <div>{ex.purpose}</div>
                    {ex.conditions && <div className="text-[11px] text-indigo-300">{ex.conditions}</div>}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Transition Modal */}
      {transitionModal && (
        <div className="fixed inset-0 z-[2100] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
          <form
            onSubmit={confirmTransition}
            className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${
              isLightMode ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-white/15 text-slate-100'
            }`}
          >
            <ModalHeader
              title={
                isEn
                  ? `Confirm ${transitionModal.action.toUpperCase()}`
                  : `تایید عملیات: ${transitionModal.action}`
              }
              subtitle={transitionModal.restriction.personName}
              icon={<div className="p-2 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30"><ShieldAlert className="w-4 h-4" /></div>}
              onClose={() => setTransitionModal(null)}
              isLightMode={isLightMode}
              isEn={isEn}
            />
            <div className="p-5 space-y-3">
              {transitionModal.action === 'extend' && (
                <div>
                  <label className="block text-[11px] font-semibold mb-1">{isEn ? 'New End Date *' : 'تاریخ پایان جدید *'}</label>
                  <LocalizedDateInput
                    isEn={isEn}
                    value={transitionEndDate}
                    onChange={(v) => setTransitionEndDate(v)}
                    className={inputCls}
                    required
                  />
                </div>
              )}
              <div>
                <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Notes (Optional)' : 'یادداشت (اختیاری)'}</label>
                <textarea
                  value={transitionNotes}
                  onChange={(e) => setTransitionNotes(e.target.value)}
                  rows={2}
                  className={inputCls}
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-white/10 flex justify-end gap-2">
              <button type="button" onClick={() => setTransitionModal(null)} className="px-3.5 py-2 rounded-xl bg-white/5 text-xs font-semibold cursor-pointer">
                {isEn ? 'Cancel' : 'انصراف'}
              </button>
              <button type="submit" disabled={transitioning} className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
                {transitioning ? (isEn ? 'Updating...' : 'در حال ثبت...') : (isEn ? 'Confirm' : 'تایید')}
              </button>
            </div>
          </form>
        </div>
      )}

      <RestrictionFormModal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        persons={persons}
        metadata={metadata}
        canApprove={canApprove}
        onSaved={() => void load()}
        isEn={isEn}
        isLightMode={isLightMode}
      />

      <ExceptionAuthModal
        restriction={exceptionTarget}
        metadata={metadata}
        onClose={() => setExceptionTarget(null)}
        onSaved={() => void load()}
        isEn={isEn}
        isLightMode={isLightMode}
      />
    </div>
  );
};
