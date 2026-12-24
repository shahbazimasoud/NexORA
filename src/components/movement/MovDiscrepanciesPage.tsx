import React, { useCallback, useEffect, useState } from 'react';
import { ShieldAlert, RefreshCw, ExternalLink, CheckCircle2, X } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { fetchMovDiscrepancies, resolveMovDiscrepancy } from '../../services/movementApi';
import { MovDiscrepancy, MovDiscrepancyStatus } from '../../types/movement';
import { MOV_DISCREPANCY_LABELS, MovBadge, movInputClass, movPanelClass } from './MovShared';
import { useTabRefresh } from '../../hooks/useTabRefresh';

interface Props {
  isLightMode: boolean;
  onOpenDetail?: (id: string) => void;
}

const SEVERITY_CLS: Record<string, string> = {
  low: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
  medium: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  high: 'bg-orange-500/20 text-orange-300 border-orange-500/30',
  critical: 'bg-rose-500/25 text-rose-300 border-rose-500/40',
};

export const MovDiscrepanciesPage: React.FC<Props> = ({ isLightMode, onOpenDetail }) => {
  const { isEn } = useLanguage();
  const [statusFilter, setStatusFilter] = useState('all');
  const [discrepancies, setDiscrepancies] = useState<MovDiscrepancy[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [selected, setSelected] = useState<MovDiscrepancy | null>(null);
  const [nextStatus, setNextStatus] = useState<MovDiscrepancyStatus>('investigating');
  const [investigator, setInvestigator] = useState('');
  const [resolution, setResolution] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchMovDiscrepancies(statusFilter === 'all' ? undefined : { status: statusFilter });
      setDiscrepancies(res.discrepancies || []);
    } catch (e: any) {
      setError(e?.message || (isEn ? 'Failed to load discrepancies' : 'خطا در دریافت مغایرت‌ها'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, isEn]);

  useEffect(() => {
    load();
  }, [load]);

  useTabRefresh('mov-discrepancies', load);

  const openManage = (d: MovDiscrepancy) => {
    setSelected(d);
    setNextStatus(d.status === 'open' ? 'investigating' : d.status === 'investigating' ? 'resolved' : d.status);
    setInvestigator(d.assignedInvestigatorName || '');
    setResolution(d.resolution || '');
    setError('');
    setNotice('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      await resolveMovDiscrepancy(selected.id, {
        status: nextStatus,
        assignedInvestigatorName: investigator,
        resolution,
      });
      setNotice(isEn ? 'Discrepancy updated.' : 'وضعیت مغایرت بروزرسانی شد.');
      setSelected(null);
      await load();
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Failed to update discrepancy' : 'خطا در بروزرسانی مغایرت'));
    } finally {
      setSubmitting(false);
    }
  };

  const openCount = discrepancies.filter((d) => d.status === 'open' || d.status === 'investigating').length;
  const criticalCount = discrepancies.filter((d) => d.severity === 'critical' && d.status !== 'closed' && d.status !== 'resolved').length;

  return (
    <div className="space-y-4 animate-fadeIn">
      <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-rose-400" />
            {isEn ? 'Movement Discrepancies & Disputes' : 'مغایرت‌ها و اختلاف‌های جابجایی'}
          </h2>
          <p className="text-xs opacity-70 mt-0.5">
            {isEn
              ? 'Unresolved critical/high discrepancies block movement closure unless authorized override reason is recorded.'
              : 'مغایرت‌های بحرانی/بالای باز مانع بستن درخواست جابجایی می‌شوند مگر با دلیل مجاز.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={`${movInputClass(isLightMode)} !w-auto`}
          >
            <option value="all">{isEn ? 'All Statuses' : 'همه وضعیت‌ها'}</option>
            <option value="open">{isEn ? 'Open' : 'باز'}</option>
            <option value="investigating">{isEn ? 'Investigating' : 'در حال بررسی'}</option>
            <option value="resolved">{isEn ? 'Resolved' : 'حل‌شده'}</option>
            <option value="closed">{isEn ? 'Closed' : 'بسته‌شده'}</option>
          </select>
          <button
            type="button"
            onClick={load}
            className="p-2 rounded-xl bg-white/5 border border-white/10 cursor-pointer hover:bg-white/10"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)}`}>
          <div className="text-[11px] opacity-65">{isEn ? 'Total Listed' : 'تعداد کل'}</div>
          <div className="text-2xl font-black mt-1">{discrepancies.length}</div>
        </div>
        <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)}`}>
          <div className="text-[11px] opacity-65">{isEn ? 'Open / Investigating' : 'باز / در حال بررسی'}</div>
          <div className="text-2xl font-black mt-1 text-amber-400">{openCount}</div>
        </div>
        <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)}`}>
          <div className="text-[11px] opacity-65">{isEn ? 'Active Critical' : 'بحرانی فعال'}</div>
          <div className="text-2xl font-black mt-1 text-rose-400">{criticalCount}</div>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{error}</div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {notice}
        </div>
      )}

      <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)} overflow-x-auto`}>
        <table className="w-full text-xs">
          <thead>
            <tr className="opacity-65 border-b border-white/10">
              <th className="p-2 text-start">{isEn ? 'Ref' : 'کد'}</th>
              <th className="p-2 text-start">{isEn ? 'Movement' : 'درخواست'}</th>
              <th className="p-2 text-start">{isEn ? 'Type / Item' : 'نوع / کالا'}</th>
              <th className="p-2 text-start">{isEn ? 'Severity' : 'شدت'}</th>
              <th className="p-2 text-start">{isEn ? 'Description' : 'شرح'}</th>
              <th className="p-2 text-start">{isEn ? 'Investigator' : 'بررسی‌کننده'}</th>
              <th className="p-2 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
              <th className="p-2 text-end">{isEn ? 'Action' : 'عملیات'}</th>
            </tr>
          </thead>
          <tbody>
            {discrepancies.length === 0 && (
              <tr>
                <td colSpan={8} className="p-6 text-center opacity-60">
                  {isEn ? 'No discrepancies found.' : 'مغایرتی ثبت نشده است.'}
                </td>
              </tr>
            )}
            {discrepancies.map((d) => {
              const typeLabel = MOV_DISCREPANCY_LABELS[d.discrepancyType];
              return (
                <tr key={d.id} className="border-b border-white/5 align-top">
                  <td className="p-2 font-mono font-bold whitespace-nowrap">{d.referenceNo}</td>
                  <td className="p-2">
                    <button
                      type="button"
                      onClick={() => onOpenDetail?.(d.movementId)}
                      className="font-mono font-bold text-violet-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      {d.movementRefNo || d.movementId}
                      {onOpenDetail && <ExternalLink className="w-3 h-3" />}
                    </button>
                  </td>
                  <td className="p-2">
                    <div className="font-semibold">{typeLabel ? (isEn ? typeLabel.en : typeLabel.fa) : d.discrepancyType}</div>
                    {d.itemName && <div className="text-[10px] opacity-65">{d.itemName}</div>}
                  </td>
                  <td className="p-2">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase ${SEVERITY_CLS[d.severity] || ''}`}>
                      {d.severity}
                    </span>
                  </td>
                  <td className="p-2 max-w-xs">
                    <div>{d.description}</div>
                    {d.resolution && (
                      <div className="text-[10px] text-emerald-400 mt-1">
                        {isEn ? 'Resolution:' : 'نتیجه:'} {d.resolution}
                      </div>
                    )}
                  </td>
                  <td className="p-2">{d.assignedInvestigatorName || '-'}</td>
                  <td className="p-2">
                    <MovBadge value={d.status} isEn={isEn} />
                  </td>
                  <td className="p-2 text-end">
                    <button
                      type="button"
                      onClick={() => openManage(d)}
                      className="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-[11px] font-bold cursor-pointer"
                    >
                      {isEn ? 'Manage' : 'مدیریت'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className={`w-full max-w-md rounded-2xl p-5 ${movPanelClass(isLightMode)} space-y-4`}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold">
                {isEn ? 'Manage Discrepancy' : 'مدیریت مغایرت'} — {selected.referenceNo}
              </h3>
              <button type="button" onClick={() => setSelected(null)} className="p-1 rounded-lg hover:bg-white/10 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs opacity-75">{selected.description}</p>
            <form onSubmit={handleSave} className="space-y-3">
              <div>
                <label className="text-[11px] opacity-75 block mb-1">{isEn ? 'Status' : 'وضعیت'}</label>
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as MovDiscrepancyStatus)}
                  className={movInputClass(isLightMode)}
                >
                  <option value="open">{isEn ? 'Open' : 'باز'}</option>
                  <option value="investigating">{isEn ? 'Investigating' : 'در حال بررسی'}</option>
                  <option value="resolved">{isEn ? 'Resolved' : 'حل‌شده'}</option>
                  <option value="closed">{isEn ? 'Closed' : 'بسته‌شده'}</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] opacity-75 block mb-1">{isEn ? 'Assigned Investigator' : 'کارشناس بررسی'}</label>
                <input
                  value={investigator}
                  onChange={(e) => setInvestigator(e.target.value)}
                  className={movInputClass(isLightMode)}
                />
              </div>
              <div>
                <label className="text-[11px] opacity-75 block mb-1">{isEn ? 'Resolution Notes' : 'شرح نتیجه و اقدام'}</label>
                <textarea
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value)}
                  rows={3}
                  className={movInputClass(isLightMode)}
                  required={nextStatus === 'resolved' || nextStatus === 'closed'}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="px-3 py-1.5 rounded-xl text-xs bg-white/5 border border-white/10 cursor-pointer"
                >
                  {isEn ? 'Cancel' : 'انصراف'}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 rounded-xl text-xs font-bold bg-violet-600 hover:bg-violet-500 text-white cursor-pointer disabled:opacity-50"
                >
                  {submitting ? (isEn ? 'Saving...' : 'در حال ثبت...') : isEn ? 'Update' : 'ذخیره تغییرات'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
