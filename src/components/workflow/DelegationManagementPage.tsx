import React, { useEffect, useState, useCallback } from 'react';
import {
  UserCheck,
  Plus,
  RefreshCw,
  Ban,
  AlertTriangle,
  CheckCircle2,
  History,
} from 'lucide-react';
import { workflowApi, WfMetadataResponse } from '../../services/workflowApi';
import { WfDelegation } from '../../types/workflow';
import { formatPanelDateTime } from '../../utils/dateLocale';
import { LocalizedDateInput } from '../common/LocalizedDateInput';

interface DelegationManagementPageProps {
  isEn?: boolean;
  isLightMode?: boolean;
}

const MODULES = [
  { id: 'visitor', en: 'Visitor Management', fa: 'مدیریت مراجعان' },
  { id: 'material_movement', en: 'Material Movement', fa: 'ورود و خروج کالا' },
  { id: 'parking', en: 'Parking Management', fa: 'مدیریت پارکینگ' },
  { id: 'access_restriction', en: 'Access Restriction', fa: 'محدودیت تردد' },
  { id: 'keys', en: 'Key Management', fa: 'مدیریت کلیدها' },
  { id: 'incident', en: 'Incident Management', fa: 'مدیریت حوادث' },
  { id: 'general', en: 'General Workflows', fa: 'درخواست‌های عمومی' },
];

export const DelegationManagementPage: React.FC<DelegationManagementPageProps> = ({
  isEn = false,
  isLightMode = false,
}) => {
  const [delegations, setDelegations] = useState<WfDelegation[]>([]);
  const [meta, setMeta] = useState<WfMetadataResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [delegateUserId, setDelegateUserId] = useState('');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [scope, setScope] = useState<'all' | 'specific_modules'>('all');
  const [sourceModules, setSourceModules] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [m, d] = await Promise.all([workflowApi.getMetadata(), workflowApi.listDelegations()]);
      setMeta(m);
      setDelegations(d.delegations || []);
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Failed to load delegations' : 'خطا در دریافت تفویض اختیارها'));
    } finally {
      setLoading(false);
    }
  }, [isEn]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const cardCls = isLightMode
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-900/70 border-white/10 text-slate-100';
  const inputCls = isLightMode
    ? 'bg-slate-50 border-slate-300 text-slate-900'
    : 'bg-slate-950/70 border-white/15 text-white';

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delegateUserId || !startDate || !endDate) {
      setError(isEn ? 'Delegate user, start date, and end date are required.' : 'انتخاب جانشین، تاریخ شروع و تاریخ پایان الزامی است.');
      return;
    }
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      await workflowApi.createDelegation({
        delegateUserId,
        startDate: `${startDate}T00:00:00.000Z`,
        endDate: `${endDate}T23:59:59.000Z`,
        scope,
        sourceModules: scope === 'specific_modules' ? sourceModules : [],
        reason,
      });
      setNotice(isEn ? 'Delegation created and logged in audit center.' : 'تفویض اختیار با موفقیت ثبت و در مرکز ممیزی لاگ شد.');
      setDelegateUserId('');
      setReason('');
      setSourceModules([]);
      await loadData();
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Failed to create delegation' : 'خطا در ثبت تفویض اختیار'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (id: string) => {
    setError('');
    setNotice('');
    try {
      await workflowApi.revokeDelegation(id, isEn ? 'Revoked by user' : 'لغو توسط کاربر');
      setNotice(isEn ? 'Delegation revoked.' : 'تفویض اختیار لغو شد.');
      await loadData();
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Failed to revoke delegation' : 'خطا در لغو تفویض اختیار'));
    }
  };

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-emerald-400" />
            <span>{isEn ? 'Delegation Management' : 'مدیریت تفویض اختیار تایید'}</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {isEn
              ? 'Time-bound and scope-limited approval delegations. Delegators cannot grant authority they do not possess.'
              : 'تفویض اختیار زمان‌بندی‌شده و محدود به دامنه ماژول‌ها. کاربر نمی‌تواند مجوزی فراتر از اختیارات خود تفویض کند.'}
          </p>
        </div>
        <button onClick={loadData} className="p-2 rounded-lg border border-white/10 text-slate-300 hover:bg-white/5 cursor-pointer">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Create Form */}
      <form onSubmit={handleCreate} className={`rounded-xl border p-4 space-y-3 ${cardCls}`}>
        <div className="text-xs font-bold flex items-center gap-1.5">
          <Plus className="w-4 h-4 text-emerald-400" />
          {isEn ? 'Create New Delegation' : 'ثبت تفویض اختیار جدید'}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[10px] text-slate-400 mb-1">{isEn ? 'Delegate To *' : 'جانشین (دریافت‌کننده اختیار) *'}</label>
            <select value={delegateUserId} onChange={(e) => setDelegateUserId(e.target.value)} className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`}>
              <option value="">{isEn ? '-- Select User --' : '-- انتخاب کاربر --'}</option>
              {(meta?.users || []).map((u) => (
                <option key={u.userId} value={u.userId}>
                  {u.displayName} ({u.username}) {u.userType === 'ad' ? '[AD]' : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-slate-400 mb-1">{isEn ? 'Start Date *' : 'تاریخ شروع *'}</label>
            <LocalizedDateInput value={startDate} onChange={setStartDate} isEn={isEn} />
          </div>
          <div>
            <label className="block text-[10px] text-slate-400 mb-1">{isEn ? 'End Date *' : 'تاریخ پایان *'}</label>
            <LocalizedDateInput value={endDate} onChange={setEndDate} isEn={isEn} />
          </div>
          <div>
            <label className="block text-[10px] text-slate-400 mb-1">{isEn ? 'Scope' : 'دامنه اختیار'}</label>
            <select value={scope} onChange={(e) => setScope(e.target.value as any)} className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`}>
              <option value="all">{isEn ? 'All eligible approvals' : 'همه تاییدهای مجاز'}</option>
              <option value="specific_modules">{isEn ? 'Specific modules only' : 'فقط ماژول‌های مشخص'}</option>
            </select>
          </div>
        </div>
        {scope === 'specific_modules' && (
          <div className="flex flex-wrap gap-1.5">
            {MODULES.map((m) => {
              const selected = sourceModules.includes(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    setSourceModules((prev) => (selected ? prev.filter((x) => x !== m.id) : [...prev, m.id]))
                  }
                  className={`px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer ${
                    selected ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300' : 'border-white/10 text-slate-400'
                  }`}
                >
                  {isEn ? m.en : m.fa}
                </button>
              );
            })}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={isEn ? 'Reason (e.g. annual leave)...' : 'دلیل تفویض (مثلاً: مرخصی)...'}
            className={`flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`}
          />
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
          >
            {isEn ? 'Create Delegation' : 'ثبت تفویض اختیار'}
          </button>
        </div>
      </form>

      {/* Delegations Table */}
      <div className={`rounded-xl border overflow-hidden ${cardCls}`}>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className={isLightMode ? 'bg-slate-100 text-slate-600' : 'bg-slate-950/60 text-slate-400'}>
              <tr>
                <th className="p-3 text-start">{isEn ? 'Delegator' : 'تفویض‌کننده'}</th>
                <th className="p-3 text-start">{isEn ? 'Delegate' : 'جانشین'}</th>
                <th className="p-3 text-start">{isEn ? 'Validity Period' : 'بازه اعتبار'}</th>
                <th className="p-3 text-start">{isEn ? 'Scope' : 'دامنه'}</th>
                <th className="p-3 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
                <th className="p-3 text-start">{isEn ? 'Reason' : 'علت'}</th>
                <th className="p-3 text-end">{isEn ? 'Actions' : 'عملیات'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {delegations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-slate-400">
                    {isEn ? 'No delegations recorded.' : 'هیچ تفویض اختیاری ثبت نشده است.'}
                  </td>
                </tr>
              ) : (
                delegations.map((d) => (
                  <tr key={d.id} className="hover:bg-white/5">
                    <td className="p-3 font-medium">{d.delegatorDisplayName} <span className="text-[10px] text-slate-400 font-mono">({d.delegatorUsername})</span></td>
                    <td className="p-3 font-medium">{d.delegateDisplayName} <span className="text-[10px] text-slate-400 font-mono">({d.delegateUsername})</span></td>
                    <td className="p-3 text-[11px] font-mono">
                      {formatPanelDateTime(d.startDate, isEn ? 'en' : 'fa').slice(0, 10)} → {formatPanelDateTime(d.endDate, isEn ? 'en' : 'fa').slice(0, 10)}
                    </td>
                    <td className="p-3 text-[11px]">
                      {d.scope === 'all' ? (isEn ? 'All' : 'همه') : (d.sourceModules || []).join(', ') || '—'}
                    </td>
                    <td className="p-3">
                      <span
                        className={`text-[11px] font-semibold ${
                          d.status === 'active'
                            ? 'text-emerald-400'
                            : d.status === 'revoked'
                            ? 'text-rose-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {d.status === 'active' ? (isEn ? 'Active' : 'فعال') : d.status === 'revoked' ? (isEn ? 'Revoked' : 'لغوشده') : (isEn ? 'Expired' : 'منقضی')}
                      </span>
                    </td>
                    <td className="p-3 text-slate-400 max-w-[200px] truncate">{d.reason || '—'}</td>
                    <td className="p-3 text-end">
                      {d.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => handleRevoke(d.id)}
                          className="px-2.5 py-1 rounded border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Ban className="w-3 h-3" />
                          {isEn ? 'Revoke' : 'لغو'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {delegations.some((d) => d.auditTrail?.length > 0) && (
          <div className="p-3 border-t border-white/10 text-[11px] text-slate-400 flex items-center gap-1.5">
            <History className="w-3.5 h-3.5" />
            <span>{isEn ? 'All delegation events are permanently recorded in the Audit & Log Center.' : 'تمام تغییرات تفویض اختیار در مرکز ممیزی و لاگ‌ها ثبت می‌شوند.'}</span>
          </div>
        )}
      </div>
    </div>
  );
};
