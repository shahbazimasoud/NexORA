import React, { useCallback, useEffect, useState } from 'react';
import { RotateCcw, RefreshCw, AlertTriangle, CheckCircle2, Clock, ExternalLink, X } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { fetchMovReturns, recordMovReturn } from '../../services/movementApi';
import { MovReturn } from '../../types/movement';
import { MovBadge, movInputClass, movPanelClass } from './MovShared';
import { formatPanelDate, formatPanelDateTime } from '../../utils/dateLocale';

interface Props {
  isLightMode: boolean;
  onOpenDetail?: (id: string) => void;
}

export const MovReturnsPage: React.FC<Props> = ({ isLightMode, onOpenDetail }) => {
  const { isEn } = useLanguage();
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [returnableItems, setReturnableItems] = useState<any[]>([]);
  const [history, setHistory] = useState<MovReturn[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [selectedItem, setSelectedItem] = useState<any | null>(null);
  const [returnedQuantity, setReturnedQuantity] = useState('');
  const [conditionOnReturn, setConditionOnReturn] = useState('good');
  const [returnedByName, setReturnedByName] = useState('');
  const [verificationStatus, setVerificationStatus] = useState<'pending_verification' | 'verified' | 'damaged' | 'missing' | 'exception'>('verified');
  const [exceptionReason, setExceptionReason] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchMovReturns(overdueOnly);
      setReturnableItems(res.returnableItems || []);
      setHistory(res.history || []);
    } catch (e: any) {
      setError(e?.message || (isEn ? 'Failed to load returns' : 'خطا در دریافت لیست اقلام قابل برگشت'));
    } finally {
      setLoading(false);
    }
  }, [overdueOnly, isEn]);

  useEffect(() => {
    load();
  }, [load]);

  const openModal = (item: any) => {
    setSelectedItem(item);
    setReturnedQuantity(String(item.outstandingQty || item.quantity || 1));
    setConditionOnReturn('good');
    setReturnedByName(item.externalRecipient || item.responsiblePerson || '');
    setVerificationStatus('verified');
    setExceptionReason('');
    setNotes('');
    setError('');
    setNotice('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      await recordMovReturn({
        movementId: selectedItem.movementId,
        itemId: selectedItem.id,
        returnedQuantity: Number(returnedQuantity),
        conditionOnReturn,
        returnedByName,
        verificationStatus,
        exceptionReason,
        notes,
      });
      setNotice(isEn ? 'Return recorded successfully.' : 'برگشت کالا با موفقیت ثبت شد.');
      setSelectedItem(null);
      await load();
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Failed to record return' : 'خطا در ثبت برگشت کالا'));
    } finally {
      setSubmitting(false);
    }
  };

  const overdueCount = returnableItems.filter((i) => i.isOverdue).length;
  const pendingCount = returnableItems.filter((i) => i.outstandingQty > 0).length;

  return (
    <div className="space-y-4 animate-fadeIn">
      <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <RotateCcw className="w-5 h-5 text-violet-400" />
            {isEn ? 'Temporary Exits & Returns' : 'خروج‌های موقت و پیگیری برگشت'}
          </h2>
          <p className="text-xs opacity-70 mt-0.5">
            {isEn
              ? 'Track outstanding returnable quantities, overdue deadlines, and verified return conditions.'
              : 'پایش اقلام قابل برگشت، تعداد باقی‌مانده، موارد معوق و وضعیت سلامت کالا در زمان بازگشت.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOverdueOnly((v) => !v)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
              overdueOnly
                ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                : 'bg-white/5 border-white/10 opacity-80 hover:opacity-100'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            {isEn ? 'Overdue Only' : 'فقط معوق‌ها'}
          </button>
          <button
            type="button"
            onClick={load}
            className="p-2 rounded-xl bg-white/5 border border-white/10 cursor-pointer hover:bg-white/10"
            title={isEn ? 'Refresh' : 'بروزرسانی'}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)} flex items-center justify-between`}>
          <div>
            <div className="text-[11px] opacity-65">{isEn ? 'Returnable Items' : 'کل اقلام قابل برگشت'}</div>
            <div className="text-2xl font-black mt-1">{returnableItems.length}</div>
          </div>
          <RotateCcw className="w-6 h-6 text-violet-400 opacity-80" />
        </div>
        <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)} flex items-center justify-between`}>
          <div>
            <div className="text-[11px] opacity-65">{isEn ? 'Pending Return' : 'دارای مانده برگشتی'}</div>
            <div className="text-2xl font-black mt-1 text-amber-400">{pendingCount}</div>
          </div>
          <Clock className="w-6 h-6 text-amber-400 opacity-80" />
        </div>
        <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)} flex items-center justify-between`}>
          <div>
            <div className="text-[11px] opacity-65">{isEn ? 'Overdue Returns' : 'برگشت‌های معوق'}</div>
            <div className="text-2xl font-black mt-1 text-rose-400">{overdueCount}</div>
          </div>
          <AlertTriangle className="w-6 h-6 text-rose-400 opacity-80" />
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
        <h3 className="text-sm font-bold mb-3">
          {isEn ? 'Returnable Items Tracking' : 'فهرست اقلام ملزم به برگشت'}
        </h3>
        <table className="w-full text-xs">
          <thead>
            <tr className="opacity-65 border-b border-white/10">
              <th className="p-2 text-start">{isEn ? 'Request' : 'درخواست'}</th>
              <th className="p-2 text-start">{isEn ? 'Item' : 'کالا / تجهیز'}</th>
              <th className="p-2 text-start">{isEn ? 'Custodian / Recipient' : 'تحویل‌گیرنده / مسئول'}</th>
              <th className="p-2 text-start">{isEn ? 'Returned / Total' : 'برگشتی / کل'}</th>
              <th className="p-2 text-start">{isEn ? 'Due Date' : 'سررسید برگشت'}</th>
              <th className="p-2 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
              <th className="p-2 text-end">{isEn ? 'Action' : 'عملیات'}</th>
            </tr>
          </thead>
          <tbody>
            {returnableItems.length === 0 && (
              <tr>
                <td colSpan={7} className="p-6 text-center opacity-60">
                  {isEn ? 'No returnable items found.' : 'موردی برای برگشت یافت نشد.'}
                </td>
              </tr>
            )}
            {returnableItems.map((it) => (
              <tr
                key={it.id}
                className={`border-b border-white/5 ${it.isOverdue ? 'bg-rose-500/10' : ''}`}
              >
                <td className="p-2">
                  <button
                    type="button"
                    onClick={() => onOpenDetail?.(it.movementId)}
                    className="font-mono font-bold text-violet-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    {it.movementRefNo}
                    {onOpenDetail && <ExternalLink className="w-3 h-3" />}
                  </button>
                </td>
                <td className="p-2 font-semibold">
                  {it.itemName}
                  {it.assetTag && <div className="text-[10px] opacity-60 font-mono">{it.assetTag}</div>}
                </td>
                <td className="p-2">
                  {it.externalRecipient || it.responsiblePerson || '-'}
                </td>
                <td className="p-2 font-mono">
                  <span className={it.outstandingQty > 0 ? 'text-amber-400 font-bold' : 'text-emerald-400 font-bold'}>
                    {it.returnedQuantity} / {it.quantity}
                  </span>
                  {it.outstandingQty > 0 && (
                    <span className="text-[10px] opacity-70 ms-1">
                      ({isEn ? 'rem:' : 'مانده:'} {it.outstandingQty})
                    </span>
                  )}
                </td>
                <td className="p-2 font-mono text-[11px]">
                  <span className={it.isOverdue ? 'text-rose-400 font-bold' : ''}>
                    {it.expectedReturnDate ? formatPanelDate(it.expectedReturnDate, isEn) : '-'}
                  </span>
                  {it.isOverdue && (
                    <span className="ms-1.5 inline-flex items-center px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[9px] font-bold">
                      {isEn ? 'OVERDUE' : 'معوق'}
                    </span>
                  )}
                </td>
                <td className="p-2">
                  <MovBadge value={it.movementStatus} isEn={isEn} />
                </td>
                <td className="p-2 text-end">
                  {it.outstandingQty > 0 ? (
                    <button
                      type="button"
                      onClick={() => openModal(it)}
                      className="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-[11px] font-bold cursor-pointer"
                    >
                      {isEn ? 'Record Return' : 'ثبت برگشت'}
                    </button>
                  ) : (
                    <span className="text-emerald-400 text-[11px] font-bold inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {isEn ? 'Returned' : 'تکمیل شده'}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)} overflow-x-auto`}>
        <h3 className="text-sm font-bold mb-3">
          {isEn ? 'Return Verification History' : 'تاریخچه ثبت برگشت‌ها'}
        </h3>
        <table className="w-full text-xs">
          <thead>
            <tr className="opacity-65 border-b border-white/10">
              <th className="p-2 text-start">{isEn ? 'Request' : 'درخواست'}</th>
              <th className="p-2 text-start">{isEn ? 'Item' : 'کالا'}</th>
              <th className="p-2 text-start">{isEn ? 'Qty' : 'تعداد'}</th>
              <th className="p-2 text-start">{isEn ? 'Condition' : 'وضعیت فیزیکی'}</th>
              <th className="p-2 text-start">{isEn ? 'Verification' : 'تاییدیه'}</th>
              <th className="p-2 text-start">{isEn ? 'Returned By / Verified By' : 'تحویل‌دهنده / تاییدکننده'}</th>
              <th className="p-2 text-start">{isEn ? 'Date' : 'زمان ثبت'}</th>
            </tr>
          </thead>
          <tbody>
            {history.length === 0 && (
              <tr>
                <td colSpan={7} className="p-6 text-center opacity-60">
                  {isEn ? 'No return records yet.' : 'هنوز برگشتی ثبت نشده است.'}
                </td>
              </tr>
            )}
            {history.map((rt) => (
              <tr key={rt.id} className="border-b border-white/5">
                <td className="p-2 font-mono font-bold">{rt.movementRefNo}</td>
                <td className="p-2">{rt.itemName}</td>
                <td className="p-2 font-mono font-bold">{rt.returnedQuantity}</td>
                <td className="p-2">{rt.conditionOnReturn}</td>
                <td className="p-2">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      rt.verificationStatus === 'verified'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                        : rt.verificationStatus === 'damaged' || rt.verificationStatus === 'missing'
                          ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                          : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                    }`}
                  >
                    {rt.verificationStatus}
                  </span>
                </td>
                <td className="p-2">
                  {rt.returnedByName || '-'} / {rt.verifiedByName || '-'}
                </td>
                <td className="p-2 font-mono text-[10px]">{formatPanelDateTime(rt.returnedAt, isEn)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedItem && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className={`w-full max-w-md rounded-2xl p-5 ${movPanelClass(isLightMode)} space-y-4`}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold">
                {isEn ? 'Record Item Return' : 'ثبت برگشت کالا'} — {selectedItem.movementRefNo}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs opacity-75">
              {selectedItem.itemName} ({isEn ? 'Outstanding:' : 'مانده:'} {selectedItem.outstandingQty})
            </div>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] opacity-75 block mb-1">{isEn ? 'Returned Qty' : 'تعداد برگشتی'}</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    max={selectedItem.outstandingQty}
                    value={returnedQuantity}
                    onChange={(e) => setReturnedQuantity(e.target.value)}
                    className={movInputClass(isLightMode)}
                    required
                  />
                </div>
                <div>
                  <label className="text-[11px] opacity-75 block mb-1">{isEn ? 'Verification Status' : 'وضعیت بررسی'}</label>
                  <select
                    value={verificationStatus}
                    onChange={(e) => setVerificationStatus(e.target.value as any)}
                    className={movInputClass(isLightMode)}
                  >
                    <option value="verified">{isEn ? 'Verified' : 'تاییدشده'}</option>
                    <option value="pending_verification">{isEn ? 'Pending Verification' : 'در انتظار بررسی'}</option>
                    <option value="damaged">{isEn ? 'Damaged' : 'آسیب‌دیده'}</option>
                    <option value="missing">{isEn ? 'Missing' : 'مفقود'}</option>
                    <option value="exception">{isEn ? 'Exception' : 'استثناء'}</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] opacity-75 block mb-1">{isEn ? 'Condition on Return' : 'وضعیت سلامت'}</label>
                  <input
                    value={conditionOnReturn}
                    onChange={(e) => setConditionOnReturn(e.target.value)}
                    className={movInputClass(isLightMode)}
                    placeholder={isEn ? 'good / scratched / faulty' : 'سالم / خط‌وخش / معیوب'}
                    required
                  />
                </div>
                <div>
                  <label className="text-[11px] opacity-75 block mb-1">{isEn ? 'Returned By' : 'تحویل‌دهنده'}</label>
                  <input
                    value={returnedByName}
                    onChange={(e) => setReturnedByName(e.target.value)}
                    className={movInputClass(isLightMode)}
                  />
                </div>
              </div>
              {(verificationStatus === 'exception' || verificationStatus === 'damaged' || verificationStatus === 'missing') && (
                <div>
                  <label className="text-[11px] opacity-75 block mb-1">{isEn ? 'Exception / Damage Reason' : 'توضیح استثناء / خسارت'}</label>
                  <input
                    value={exceptionReason}
                    onChange={(e) => setExceptionReason(e.target.value)}
                    className={movInputClass(isLightMode)}
                    required
                  />
                </div>
              )}
              <div>
                <label className="text-[11px] opacity-75 block mb-1">{isEn ? 'Notes' : 'یادداشت'}</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  className={movInputClass(isLightMode)}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedItem(null)}
                  className="px-3 py-1.5 rounded-xl text-xs bg-white/5 border border-white/10 cursor-pointer"
                >
                  {isEn ? 'Cancel' : 'انصراف'}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 rounded-xl text-xs font-bold bg-violet-600 hover:bg-violet-500 text-white cursor-pointer disabled:opacity-50"
                >
                  {submitting ? (isEn ? 'Saving...' : 'در حال ثبت...') : isEn ? 'Confirm Return' : 'ثبت نهایی برگشت'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
