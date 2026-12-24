import React, { useEffect, useState, useCallback } from 'react';
import { ArrowLeft, Check, X, ShieldCheck, Truck, PackageCheck, QrCode, AlertTriangle, Handshake, Lock } from 'lucide-react';
import { useLanguage } from '../../i18n';
import {
  acknowledgeMovCustody,
  createMovDiscrepancy,
  decideMovApproval,
  fetchMovDetails,
  issueMovQrToken,
  recordMovCustody,
  recordMovReceipt,
  runMovAction,
} from '../../services/movementApi';
import { MovApproval, MovCustodyTransfer, MovDiscrepancy, MovDiscrepancyType, MovEvent, MovItem, MovReceipt, MovRequest } from '../../types/movement';
import { MovBadge, movInputClass, movPanelClass, MOV_TYPE_LABELS } from './MovShared';
import { formatPanelDateTime } from '../../utils/dateLocale';

interface Props {
  isLightMode: boolean;
  movementId: string;
  onBack: () => void;
}

export const MovDetailPage: React.FC<Props> = ({ isLightMode, movementId, onBack }) => {
  const { isEn } = useLanguage();
  const [req, setReq] = useState<MovRequest | null>(null);
  const [items, setItems] = useState<MovItem[]>([]);
  const [approvals, setApprovals] = useState<MovApproval[]>([]);
  const [custody, setCustody] = useState<MovCustodyTransfer[]>([]);
  const [receipts, setReceipts] = useState<MovReceipt[]>([]);
  const [discrepancies, setDiscrepancies] = useState<MovDiscrepancy[]>([]);
  const [events, setEvents] = useState<MovEvent[]>([]);
  const [issuedQr, setIssuedQr] = useState('');
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [newCustodian, setNewCustodian] = useState('');
  const [handoverLoc, setHandoverLoc] = useState('');
  const [stageLabel, setStageLabel] = useState('Handover to Carrier');
  const [ackNow, setAckNow] = useState(true);
  const [receiptQty, setReceiptQty] = useState<Record<string, number>>({});
  const [discDesc, setDiscDesc] = useState('');
  const [discType, setDiscType] = useState<MovDiscrepancyType>('quantity_mismatch');

  const load = useCallback(async () => {
    try {
      const d = await fetchMovDetails(movementId);
      setReq(d.request);
      setItems(d.items);
      setApprovals(d.approvals);
      setCustody(d.custodyTransfers);
      setReceipts(d.receipts);
      setDiscrepancies(d.discrepancies);
      setEvents(d.events);
      const qmap: Record<string, number> = {};
      d.items.forEach((it) => { qmap[it.id] = Math.max(0, it.quantity - it.receivedQuantity); });
      setReceiptQty(qmap);
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Failed loading details' });
    }
  }, [movementId]);

  useEffect(() => { load(); }, [load]);

  const act = async (fn: () => Promise<any>, okText: string) => {
    setMsg(null);
    try {
      await fn();
      setMsg({ type: 'ok', text: okText });
      await load();
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Operation failed' });
    }
  };

  if (!req) return <div className="p-6 text-xs opacity-60">{isEn ? 'Loading movement details...' : 'در حال بارگذاری...'}</div>;

  return (
    <div className="space-y-4 animate-fadeIn">
      <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)} flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-3">
          <button type="button" onClick={onBack} className="p-2 rounded-xl bg-white/5 hover:bg-white/10 cursor-pointer"><ArrowLeft className="w-4 h-4" /></button>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-extrabold font-mono">{req.referenceNo}</h2>
              <MovBadge value={req.status} isEn={isEn} />
            </div>
            <p className="text-xs opacity-70">{isEn ? MOV_TYPE_LABELS[req.movementType]?.en : MOV_TYPE_LABELS[req.movementType]?.fa} · {req.sourceBuildingName} → {req.destinationBuildingName || req.externalRecipient || '-'}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={async () => { const r = await issueMovQrToken(req.id); setIssuedQr(r.token); setMsg({ type: 'ok', text: isEn ? 'Secure QR token generated (non-predictable, replay-protected).' : 'توکن امن QR صادر شد.' }); }} className="px-3 py-1.5 rounded-xl text-xs bg-white/5 border border-white/10 flex items-center gap-1 cursor-pointer">
            <QrCode className="w-3.5 h-3.5" /> {isEn ? 'Issue QR Token' : 'صدور توکن QR'}
          </button>
          {req.status === 'approved' && (
            <button type="button" onClick={() => act(() => runMovAction(req.id, { action: 'authorize_dispatch' }), isEn ? 'Dispatch authorized.' : 'مجوز ارسال صادر شد.')} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-cyan-600 text-white cursor-pointer">
              {isEn ? 'Authorize Dispatch' : 'مجوز خروج از مبدا'}
            </button>
          )}
          {(req.status === 'approved' || req.status === 'ready_for_dispatch') && (
            <button type="button" onClick={() => act(() => runMovAction(req.id, { action: 'confirm_release', carrierName: req.carrierName || 'Security Gate Carrier' }), isEn ? 'Released from source.' : 'خروج از مبدا تایید شد.')} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-600 text-white flex items-center gap-1 cursor-pointer">
              <ShieldCheck className="w-3.5 h-3.5" /> {isEn ? 'Security Release' : 'تایید خروج حراست'}
            </button>
          )}
          {req.status === 'released' && (
            <button type="button" onClick={() => act(() => runMovAction(req.id, { action: 'mark_in_transit' }), isEn ? 'Marked in transit.' : 'وضعیت در مسیر ثبت شد.')} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 text-white flex items-center gap-1 cursor-pointer">
              <Truck className="w-3.5 h-3.5" /> {isEn ? 'In Transit' : 'در مسیر انتقال'}
            </button>
          )}
          {(req.status === 'released' || req.status === 'in_transit') && (
            <button type="button" onClick={() => act(() => runMovAction(req.id, { action: 'confirm_arrival' }), isEn ? 'Arrival confirmed.' : 'ورود به مقصد تایید شد.')} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-purple-600 text-white cursor-pointer">
              {isEn ? 'Confirm Arrival' : 'تایید ورود به مقصد'}
            </button>
          )}
          {['received', 'returned', 'cancelled', 'rejected'].includes(req.status) && (
            <button type="button" onClick={() => act(() => runMovAction(req.id, { action: 'close' }), isEn ? 'Movement closed.' : 'پرونده بسته شد.')} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-700 text-white flex items-center gap-1 cursor-pointer">
              <Lock className="w-3.5 h-3.5" /> {isEn ? 'Close' : 'بستن نهایی'}
            </button>
          )}
        </div>
      </div>

      {msg && <div className={`p-3 rounded-xl text-xs border ${msg.type === 'ok' ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-rose-500/15 border-rose-500/30 text-rose-300'}`}>{msg.text}</div>}

      {issuedQr && (
        <div className={`p-3 rounded-xl border border-cyan-500/30 bg-cyan-500/10 text-xs`}>
          <span className="font-bold">{isEn ? 'QR Verification Token (Reference Check Only — Not Proof of Delivery): ' : 'توکن تایید QR (صرفاً ارجاع، نه اثبات تحویل فیزیکی): '}</span>
          <span className="font-mono break-all">{req.referenceNo}:{issuedQr}</span>
        </div>
      )}

      {/* Approvals */}
      <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)} space-y-2`}>
        <h3 className="text-xs font-bold text-amber-400">{isEn ? 'Approval Workflow Stages' : 'مراحل تایید'}</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          {approvals.map((ap) => (
            <div key={ap.id} className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold">{isEn ? ap.stageLabelEn : ap.stageLabelFa}</span>
                <MovBadge value={ap.decision === 'approved' ? 'approved' : ap.decision === 'rejected' ? 'rejected' : 'pending_approval'} isEn={isEn} />
              </div>
              <div className="text-[10px] opacity-65">{ap.approverName ? `${ap.approverName} · ${ap.decidedAt ? formatPanelDateTime(ap.decidedAt, isEn) : '—'}` : ap.requiredRole}</div>
              {ap.decision === 'pending' && req.status === 'pending_approval' && (
                <div className="flex gap-1.5 pt-1">
                  <button type="button" onClick={() => act(() => decideMovApproval(req.id, { approvalId: ap.id, decision: 'approved' }), isEn ? 'Stage approved.' : 'مرحله تایید شد.')} className="px-2 py-1 rounded bg-emerald-500/20 text-emerald-300 text-[10px] flex items-center gap-1 cursor-pointer"><Check className="w-3 h-3" /> {isEn ? 'Approve' : 'تایید'}</button>
                  <button type="button" onClick={() => act(() => decideMovApproval(req.id, { approvalId: ap.id, decision: 'rejected', rejectionReason: 'Rejected during review' }), isEn ? 'Stage rejected.' : 'مرحله رد شد.')} className="px-2 py-1 rounded bg-rose-500/20 text-rose-300 text-[10px] flex items-center gap-1 cursor-pointer"><X className="w-3 h-3" /> {isEn ? 'Reject' : 'رد'}</button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Items & Receipt Confirmation */}
      <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)} space-y-3`}>
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-violet-400 flex items-center gap-1.5"><PackageCheck className="w-4 h-4" /> {isEn ? 'Items & Receipt Tracking (Full / Partial)' : 'اقلام و ثبت تحویل (کامل / جزئی)'}</h3>
          {['released', 'in_transit', 'arrived', 'awaiting_receipt', 'partially_received', 'disputed'].includes(req.status) && (
            <button
              type="button"
              onClick={() => act(() => recordMovReceipt(req.id, { items: items.map((it) => ({ itemId: it.id, receivedQty: receiptQty[it.id] ?? 0, condition: 'good' })) }), isEn ? 'Receipt confirmed.' : 'تحویل کالا ثبت شد.')}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
            >
              {isEn ? 'Confirm Receipt' : 'تایید تحویل مقادیر'}
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="opacity-65 border-b border-white/10">
                <th className="p-2 text-start">{isEn ? 'Item' : 'قلم'}</th>
                <th className="p-2 text-start">{isEn ? 'Asset / Serial' : 'اموال / سریال'}</th>
                <th className="p-2 text-center">{isEn ? 'Requested' : 'درخواست'}</th>
                <th className="p-2 text-center">{isEn ? 'Received' : 'تحویل‌شده'}</th>
                <th className="p-2 text-center">{isEn ? 'Returned' : 'برگشت'}</th>
                <th className="p-2 text-center">{isEn ? 'Receive Now' : 'تحویل اکنون'}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <tr key={it.id} className="border-b border-white/5">
                  <td className="p-2 font-semibold">{it.itemName}</td>
                  <td className="p-2 font-mono text-[10px]">{it.assetTag || '-'} / {it.serialNumber || '-'}</td>
                  <td className="p-2 text-center tabular-nums">{it.quantity} {it.unit}</td>
                  <td className="p-2 text-center tabular-nums text-emerald-400 font-bold">{it.receivedQuantity}</td>
                  <td className="p-2 text-center tabular-nums">{it.returnRequired ? it.returnedQuantity : '-'}</td>
                  <td className="p-2 text-center">
                    <input type="number" min={0} max={it.quantity} value={receiptQty[it.id] ?? 0} onChange={(e) => setReceiptQty({ ...receiptQty, [it.id]: Number(e.target.value) })} className={`${movInputClass(isLightMode)} !w-20 mx-auto text-center`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {receipts.length > 0 && <div className="text-[11px] opacity-65">{isEn ? `${receipts.length} receipt event(s) recorded.` : `${receipts.length} رکورد تحویل ثبت شده است.`}</div>}
      </div>

      {/* Immutable Chain of Custody */}
      <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)} space-y-3`}>
        <h3 className="text-xs font-bold text-cyan-400 flex items-center gap-1.5"><Handshake className="w-4 h-4" /> {isEn ? 'Immutable Chain of Custody Ledger' : 'زنجیره تحویل و مسئولیت (غیرقابل بازنویسی)'}</h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <input value={newCustodian} onChange={(e) => setNewCustodian(e.target.value)} placeholder={isEn ? 'New Custodian Name' : 'تحویل‌گیرنده جدید'} className={movInputClass(isLightMode)} />
          <input value={stageLabel} onChange={(e) => setStageLabel(e.target.value)} placeholder={isEn ? 'Stage Label' : 'مرحله تحویل'} className={movInputClass(isLightMode)} />
          <input value={handoverLoc} onChange={(e) => setHandoverLoc(e.target.value)} placeholder={isEn ? 'Location' : 'محل تحویل'} className={movInputClass(isLightMode)} />
          <div className="flex items-center gap-2">
            <label className="text-[10px] flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={ackNow} onChange={(e) => setAckNow(e.target.checked)} /> {isEn ? 'Ack' : 'تایید'}</label>
            <button type="button" onClick={() => act(() => recordMovCustody(req.id, { newCustodianName: newCustodian, stageLabel, handoverLocation: handoverLoc, acknowledged: ackNow }), isEn ? 'Custody transfer logged.' : 'انتقال مسئولیت ثبت شد.')} className="px-3 py-2 rounded-xl bg-cyan-600 text-white text-xs font-bold cursor-pointer flex-1">
              {isEn ? 'Transfer' : 'ثبت تحویل'}
            </button>
          </div>
        </div>
        <div className="space-y-1.5">
          {custody.length === 0 && <div className="text-xs opacity-60">{isEn ? 'No custody handovers logged yet.' : 'هنوز انتقال مسئولیتی ثبت نشده است.'}</div>}
          {custody.map((c) => (
            <div key={c.id} className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 text-xs flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-bold">{c.previousCustodianName}</span> → <span className="font-bold text-cyan-300">{c.newCustodianName}</span>
                <span className="opacity-60 mx-2">· {c.stageLabel}</span>
                <span className="opacity-50 font-mono text-[10px]">{formatPanelDateTime(c.handoverTime, isEn)}</span>
              </div>
              {c.acknowledged ? (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">{isEn ? 'Acknowledged' : 'تاییدشده'}</span>
              ) : (
                <button type="button" onClick={() => act(() => acknowledgeMovCustody(c.id), isEn ? 'Custody acknowledged.' : 'مسئولیت تایید شد.')} className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] cursor-pointer">
                  {isEn ? 'Acknowledge' : 'تایید تحویل'}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Discrepancy Quick Entry */}
      <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)} space-y-2.5`}>
        <h3 className="text-xs font-bold text-rose-400 flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" /> {isEn ? 'Discrepancies & Disputes' : 'مغایرت‌ها و اختلافات'} ({discrepancies.length})</h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <select value={discType} onChange={(e) => setDiscType(e.target.value as MovDiscrepancyType)} className={movInputClass(isLightMode)}>
            <option value="quantity_mismatch">{isEn ? 'Quantity Mismatch' : 'مغایرت تعداد'}</option>
            <option value="missing_item">{isEn ? 'Missing Item' : 'مفقودی'}</option>
            <option value="damaged_item">{isEn ? 'Damaged Item' : 'آسیب‌دیدگی'}</option>
            <option value="serial_mismatch">{isEn ? 'Serial Mismatch' : 'عدم تطابق سریال'}</option>
            <option value="custody_dispute">{isEn ? 'Custody Dispute' : 'اختلاف تحویل'}</option>
          </select>
          <input value={discDesc} onChange={(e) => setDiscDesc(e.target.value)} placeholder={isEn ? 'Describe discrepancy...' : 'شرح مغایرت...'} className={`${movInputClass(isLightMode)} md:col-span-2`} />
          <button type="button" onClick={() => act(() => createMovDiscrepancy({ movementId: req.id, discrepancyType: discType, description: discDesc, severity: 'high' }), isEn ? 'Discrepancy reported.' : 'مغایرت ثبت شد.')} className="px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer">
            {isEn ? 'Report Discrepancy' : 'ثبت مغایرت'}
          </button>
        </div>
      </div>

      {/* Audit Timeline */}
      <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)} space-y-1.5`}>
        <h3 className="text-xs font-bold opacity-80">{isEn ? 'Movement History Timeline' : 'تاریخچه کامل رویدادها'}</h3>
        {events.map((ev) => (
          <div key={ev.id} className="text-[11px] flex justify-between gap-2 border-b border-white/5 py-1">
            <span><span className="font-mono text-violet-300">{ev.eventType}</span> — {ev.details}</span>
            <span className="opacity-50 font-mono shrink-0">{formatPanelDateTime(ev.eventTime, isEn)}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
