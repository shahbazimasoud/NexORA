import React, { useCallback, useEffect, useState } from 'react';
import { Package, RefreshCw, CheckCircle2, AlertTriangle, ShieldAlert } from 'lucide-react';
import { useLanguage } from '../../i18n';
import {
  checkoutKeyItem,
  createKeyRequest,
  decideKeyRequest,
  fetchKeyCheckouts,
  fetchKeyItems,
  fetchKeyRequests,
  returnKeyItem,
} from '../../services/keyApi';
import { KeyCheckout, KeyItem, KeyRequest } from '../../types/keys';
import { KeyBadge, keyInputClass, keyPanelClass } from './KeyShared';
import { LocalizedDateInput } from '../common/LocalizedDateInput';
import { formatPanelDateTime } from '../../utils/dateLocale';
import { useTabRefresh } from '../../hooks/useTabRefresh';

interface Props {
  isLightMode: boolean;
}

export const KeyOperationsPage: React.FC<Props> = ({ isLightMode }) => {
  const { isEn } = useLanguage();
  const [tab, setTab] = useState<'issued' | 'overdue' | 'requests' | 'issue'>('issued');
  const [keys, setKeys] = useState<KeyItem[]>([]);
  const [requests, setRequests] = useState<KeyRequest[]>([]);
  const [checkouts, setCheckouts] = useState<KeyCheckout[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Issue / Request form
  const [keyId, setKeyId] = useState('');
  const [person, setPerson] = useState('');
  const [purpose, setPurpose] = useState('');
  const [expectedReturn, setExpectedReturn] = useState(new Date(Date.now() + 4 * 3600_000).toISOString().slice(0, 16));
  const [isEmergency, setIsEmergency] = useState(false);
  const [emergencyReason, setEmergencyReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [ks, rq, co] = await Promise.all([
        fetchKeyItems(),
        fetchKeyRequests(),
        fetchKeyCheckouts({ overdueOnly: tab === 'overdue' }),
      ]);
      setKeys(ks.keys || []);
      setRequests(rq.requests || []);
      setCheckouts(co.checkouts || []);
      if (!keyId && ks.keys?.[0]) setKeyId(ks.keys[0].id);
    } catch (e: any) {
      setErr(e?.message || 'Error');
    } finally {
      setLoading(false);
    }
  }, [tab, keyId]);

  useEffect(() => { load(); }, [load]);

  useTabRefresh('key-operations', load);

  const handleRequest = async () => {
    setErr(''); setMsg('');
    try {
      const r = await createKeyRequest({
        keyId,
        receivingPersonName: person,
        purpose,
        expectedReturnAt: new Date(expectedReturn).toISOString(),
        isEmergency,
        emergencyJustification: emergencyReason,
      });
      setPerson(''); setPurpose(''); setEmergencyReason(''); setIsEmergency(false);
      setMsg(isEn ? `Request ${r.request.referenceCode} submitted (${r.request.status}).` : `درخواست ${r.request.referenceCode} ثبت شد.`);
      load();
    } catch (e: any) { setErr(e?.message || 'Error'); }
  };

  const handleDirectCheckout = async () => {
    setErr(''); setMsg('');
    try {
      const r = await checkoutKeyItem({
        keyId,
        receivingPersonName: person,
        purpose,
        expectedReturnAt: new Date(expectedReturn).toISOString(),
        isEmergency,
        emergencyJustification: emergencyReason,
      });
      setPerson(''); setPurpose(''); setEmergencyReason(''); setIsEmergency(false);
      setMsg(isEn ? `Issued ${r.checkout.referenceCode}.` : `تحویل کلید ${r.checkout.referenceCode} ثبت شد.`);
      load();
    } catch (e: any) { setErr(e?.message || 'Error'); }
  };

  return (
    <div className="space-y-4 animate-fadeIn">
      <div className={`p-4 rounded-2xl ${keyPanelClass(isLightMode)} flex flex-wrap items-center justify-between gap-3`}>
        <h2 className="text-lg font-extrabold flex items-center gap-2"><Package className="w-5 h-5 text-amber-400" />{isEn ? 'Key Operations & Custody' : 'عملیات تحویل، برگشت و معوقات کلید'}</h2>
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'issued', label: isEn ? 'Issued / History' : 'تحویل‌ها و سوابق' },
            { id: 'overdue', label: isEn ? 'Overdue Keys' : 'کلیدهای معوق' },
            { id: 'requests', label: isEn ? 'Requests & Approvals' : 'درخواست و تاییدها' },
            { id: 'issue', label: isEn ? 'Request / Checkout' : 'ثبت تحویل / درخواست' },
          ].map((t) => (
            <button key={t.id} type="button" onClick={() => setTab(t.id as any)} className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer border ${tab === t.id ? 'bg-amber-600 text-white border-amber-500' : 'bg-white/5 border-white/10 opacity-75 hover:opacity-100'}`}>
              {t.label}
            </button>
          ))}
          <button type="button" onClick={load} className="p-2 rounded-xl bg-white/5 border border-white/10 cursor-pointer"><RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /></button>
        </div>
      </div>

      {err && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{err}</div>}
      {msg && <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />{msg}</div>}

      {(tab === 'issued' || tab === 'overdue') && (
        <div className={`p-4 rounded-2xl ${keyPanelClass(isLightMode)} overflow-x-auto`}>
          <table className="w-full text-xs">
            <thead>
              <tr className="opacity-65 border-b border-white/10">
                <th className="p-2 text-start">{isEn ? 'Ref' : 'کد'}</th>
                <th className="p-2 text-start">{isEn ? 'Key' : 'کلید'}</th>
                <th className="p-2 text-start">{isEn ? 'Custodian' : 'تحویل‌گیرنده'}</th>
                <th className="p-2 text-start">{isEn ? 'Expected Return' : 'موعد برگشت'}</th>
                <th className="p-2 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
                <th className="p-2 text-end">{isEn ? 'Return Action' : 'ثبت برگشت'}</th>
              </tr>
            </thead>
            <tbody>
              {checkouts.length === 0 && <tr><td colSpan={6} className="p-6 text-center opacity-60">{isEn ? 'No checkout records.' : 'رکوردی یافت نشد.'}</td></tr>}
              {checkouts.map((co) => (
                <tr key={co.id} className={`border-b border-white/5 ${co.isOverdue ? 'bg-rose-500/10' : ''}`}>
                  <td className="p-2 font-mono font-bold">{co.referenceCode}{co.isEmergency && <span className="ms-1 text-rose-400 text-[9px]">EMG</span>}</td>
                  <td className="p-2">{co.keyRefCode} — {co.keyName}</td>
                  <td className="p-2">{co.receivingPersonName}</td>
                  <td className="p-2 font-mono text-[10px]">
                    <span className={co.isOverdue ? 'text-rose-400 font-bold' : ''}>{formatPanelDateTime(co.expectedReturnAt, isEn)}</span>
                    {co.isOverdue && <span className="ms-1 text-rose-400 font-bold">({co.overdueMinutes}m)</span>}
                  </td>
                  <td className="p-2"><KeyBadge value={co.status} isEn={isEn} /></td>
                  <td className="p-2 text-end space-x-1 whitespace-nowrap">
                    {co.status === 'active' && (
                      <>
                        <button type="button" onClick={async () => { await returnKeyItem(co.id, { returnCondition: 'good' }); load(); }} className="px-2 py-1 rounded bg-emerald-600 text-white text-[10px] font-bold cursor-pointer">{isEn ? 'Return Good' : 'برگشت سالم'}</button>
                        <button type="button" onClick={async () => { await returnKeyItem(co.id, { returnCondition: 'damaged', returnNotes: 'Returned damaged' }); load(); }} className="px-2 py-1 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold cursor-pointer">{isEn ? 'Damaged' : 'آسیب‌دیده'}</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'requests' && (
        <div className={`p-4 rounded-2xl ${keyPanelClass(isLightMode)} overflow-x-auto`}>
          <table className="w-full text-xs">
            <thead>
              <tr className="opacity-65 border-b border-white/10">
                <th className="p-2 text-start">{isEn ? 'Ref' : 'کد'}</th>
                <th className="p-2 text-start">{isEn ? 'Key' : 'کلید'}</th>
                <th className="p-2 text-start">{isEn ? 'Recipient / Purpose' : 'گیرنده / دلیل'}</th>
                <th className="p-2 text-start">{isEn ? 'Approvals' : 'تاییدیه‌ها'}</th>
                <th className="p-2 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
                <th className="p-2 text-end">{isEn ? 'Action' : 'عملیات'}</th>
              </tr>
            </thead>
            <tbody>
              {requests.length === 0 && <tr><td colSpan={6} className="p-6 text-center opacity-60">{isEn ? 'No key requests.' : 'درخواستی ثبت نشده.'}</td></tr>}
              {requests.map((r) => (
                <tr key={r.id} className="border-b border-white/5">
                  <td className="p-2 font-mono font-bold">{r.referenceCode}</td>
                  <td className="p-2">{r.keyRefCode} — {r.keyName}</td>
                  <td className="p-2"><div>{r.receivingPersonName}</div><div className="text-[10px] opacity-65">{r.purpose}</div></td>
                  <td className="p-2 font-mono">{r.approvalCount}/{r.requiredApprovals}</td>
                  <td className="p-2"><KeyBadge value={r.status} isEn={isEn} /></td>
                  <td className="p-2 text-end space-x-1 whitespace-nowrap">
                    {r.status === 'pending_approval' && (
                      <>
                        <button type="button" onClick={async () => { try { await decideKeyRequest(r.id, { decision: 'approved' }); load(); } catch (e: any) { setErr(e?.message || 'Error'); } }} className="px-2 py-1 rounded bg-emerald-600 text-white text-[10px] font-bold cursor-pointer">{isEn ? 'Approve' : 'تایید'}</button>
                        <button type="button" onClick={async () => { await decideKeyRequest(r.id, { decision: 'rejected' }); load(); }} className="px-2 py-1 rounded bg-rose-500/20 text-rose-300 text-[10px] font-bold cursor-pointer">{isEn ? 'Reject' : 'رد'}</button>
                      </>
                    )}
                    {r.status === 'approved' && (
                      <button type="button" onClick={async () => { try { await checkoutKeyItem({ keyId: r.keyId, requestId: r.id, receivingPersonName: r.receivingPersonName, purpose: r.purpose, expectedReturnAt: r.expectedReturnAt }); load(); } catch (e: any) { setErr(e?.message || 'Error'); } }} className="px-2 py-1 rounded bg-sky-600 text-white text-[10px] font-bold cursor-pointer">{isEn ? 'Issue Key' : 'تحویل کلید'}</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'issue' && (
        <div className={`p-5 rounded-2xl ${keyPanelClass(isLightMode)} max-w-lg space-y-3`}>
          <h3 className="text-sm font-bold">{isEn ? 'Request or Issue Physical Key' : 'ثبت درخواست یا تحویل کلید فیزیکی'}</h3>
          <select value={keyId} onChange={(e) => setKeyId(e.target.value)} className={keyInputClass(isLightMode)}>
            {keys.map((k) => <option key={k.id} value={k.id}>{k.referenceCode} — {k.name} [{k.status}]</option>)}
          </select>
          <input value={person} onChange={(e) => setPerson(e.target.value)} placeholder={isEn ? 'Receiving person name' : 'نام تحویل‌گیرنده'} className={keyInputClass(isLightMode)} />
          <input value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder={isEn ? 'Purpose' : 'علت نیاز به کلید'} className={keyInputClass(isLightMode)} />
          <LocalizedDateInput isEn={isEn} type="datetime-local" value={expectedReturn} onChange={(v) => setExpectedReturn(v)} className={keyInputClass(isLightMode)} />
          <label className="flex items-center gap-2 text-xs cursor-pointer text-amber-400 font-bold">
            <input type="checkbox" checked={isEmergency} onChange={(e) => setIsEmergency(e.target.checked)} />
            <ShieldAlert className="w-3.5 h-3.5" />{isEn ? 'Emergency Access Override (audited)' : 'دسترسی اضطراری (با ثبت ممیزی)'}
          </label>
          {isEmergency && (
            <input value={emergencyReason} onChange={(e) => setEmergencyReason(e.target.value)} placeholder={isEn ? 'Mandatory emergency justification' : 'دلیل اضطراری الزامی'} className={keyInputClass(isLightMode)} />
          )}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={handleRequest} className="flex-1 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer">{isEn ? 'Submit Request' : 'ثبت درخواست'}</button>
            <button type="button" onClick={handleDirectCheckout} className="flex-1 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer">{isEn ? 'Direct Checkout' : 'تحویل مستقیم'}</button>
          </div>
          <p className="text-[10px] opacity-65 flex items-center gap-1"><AlertTriangle className="w-3 h-3" />{isEn ? 'Restricted/master keys require approved request or emergency justification.' : 'کلیدهای مادر/محدود نیازمند تایید یا توجیه اضطراری هستند.'}</p>
        </div>
      )}
    </div>
  );
};
