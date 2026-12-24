import React, { useEffect, useState, useCallback } from 'react';
import { ShieldCheck, QrCode, Search, Eye, RefreshCw } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { fetchMovRequests, validateMovQrToken } from '../../services/movementApi';
import { MovRequest } from '../../types/movement';
import { MovBadge, movInputClass, movPanelClass } from './MovShared';

interface Props {
  isLightMode: boolean;
  onOpenDetail: (id: string) => void;
}

export const MovOperationsPage: React.FC<Props> = ({ isLightMode, onOpenDetail }) => {
  const { isEn } = useLanguage();
  const [requests, setRequests] = useState<MovRequest[]>([]);
  const [refInput, setRefInput] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [qrResult, setQrResult] = useState<any | null>(null);

  const load = useCallback(async () => {
    const res = await fetchMovRequests({ operationsOnly: 'true' });
    setRequests(res.requests);
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await validateMovQrToken({ referenceNo: refInput, token: tokenInput, stage: 'checkpoint' });
      setQrResult(res);
    } catch (err: any) {
      setQrResult({ valid: false, reason: err?.message || 'Error' });
    }
  };

  return (
    <div className="space-y-4 animate-fadeIn">
      <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-sky-400" />
            {isEn ? 'Security Checkpoint & Movement Operations' : 'گیت حراست و عملیات جابجایی'}
          </h2>
          <p className="text-xs opacity-70">{isEn ? 'Verify movement authorizations before release. Original requests cannot be modified here.' : 'بررسی اعتبار مجوز خروج پیش از آزادسازی؛ امکان ویرایش درخواست اصلی وجود ندارد.'}</p>
        </div>
        <button type="button" onClick={load} className="p-2 rounded-xl bg-white/5 border border-white/10 cursor-pointer"><RefreshCw className="w-4 h-4" /></button>
      </div>

      <form onSubmit={handleVerify} className={`p-4 rounded-2xl ${movPanelClass(isLightMode)} space-y-3`}>
        <h3 className="text-xs font-bold text-cyan-400 flex items-center gap-1.5"><QrCode className="w-4 h-4" /> {isEn ? 'QR Token Verification' : 'اعتبارسنجی توکن QR'}</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <input required value={refInput} onChange={(e) => setRefInput(e.target.value)} placeholder={isEn ? 'Movement Ref (MOV-...)' : 'شماره مرجع (MOV-...)'} className={movInputClass(isLightMode)} />
          <input required value={tokenInput} onChange={(e) => setTokenInput(e.target.value)} placeholder={isEn ? 'QR Security Token' : 'توکن امنیتی QR'} className={movInputClass(isLightMode)} />
          <button type="submit" className="px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 text-white flex items-center justify-center gap-1.5 cursor-pointer"><Search className="w-3.5 h-3.5" /> {isEn ? 'Verify' : 'بررسی اعتبار'}</button>
        </div>
        {qrResult && (
          <div className={`p-3 rounded-xl text-xs border ${qrResult.valid ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-rose-500/10 border-rose-500/30 text-rose-300'}`}>
            {qrResult.valid ? `${qrResult.referenceNo} (${qrResult.status}) — ${qrResult.notice}` : qrResult.reason}
          </div>
        )}
      </form>

      <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)} overflow-x-auto`}>
        <table className="w-full text-xs">
          <thead>
            <tr className="opacity-65 border-b border-white/10">
              <th className="p-2 text-start">{isEn ? 'Ref' : 'مرجع'}</th>
              <th className="p-2 text-start">{isEn ? 'Route' : 'مسیر'}</th>
              <th className="p-2 text-start">{isEn ? 'Custodian' : 'تحویل‌دار'}</th>
              <th className="p-2 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
              <th className="p-2 text-end">{isEn ? 'Action' : 'باز کردن'}</th>
            </tr>
          </thead>
          <tbody>
            {requests.length === 0 && <tr><td colSpan={5} className="p-6 text-center opacity-60">{isEn ? 'No active operations.' : 'عملیات فعالی وجود ندارد.'}</td></tr>}
            {requests.map((r) => (
              <tr key={r.id} className="border-b border-white/5">
                <td className="p-2 font-mono font-bold">{r.referenceNo}</td>
                <td className="p-2">{r.sourceBuildingName} → {r.destinationBuildingName || r.externalRecipient || '-'}</td>
                <td className="p-2">{r.currentCustodianName || '-'}</td>
                <td className="p-2"><MovBadge value={r.status} isEn={isEn} /></td>
                <td className="p-2 text-end"><button type="button" onClick={() => onOpenDetail(r.id)} className="px-2.5 py-1 rounded-lg bg-sky-500/20 text-sky-300 text-[10px] inline-flex items-center gap-1 cursor-pointer"><Eye className="w-3 h-3" /> {isEn ? 'Inspect' : 'بررسی'}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
