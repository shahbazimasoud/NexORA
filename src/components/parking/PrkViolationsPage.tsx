import React, { useEffect, useState, useCallback } from 'react';
import { ShieldAlert, Plus, CheckCircle2, RefreshCw, X } from 'lucide-react';
import { useLanguage } from '../../i18n';
import {
  createPrkViolation,
  fetchPrkMetadata,
  fetchPrkSpaces,
  fetchPrkViolations,
  resolvePrkViolation,
} from '../../services/parkingApi';
import { PrkMetadata, PrkSpace, PrkViolation, PrkViolationType } from '../../types/parking';
import { PrkBadge, prkInputClass, prkPanelClass, PRK_VIOLATION_TYPE_LABELS } from './PrkShared';
import { LicensePlateInput } from '../common/LicensePlateInput';

interface Props {
  isLightMode: boolean;
}

export const PrkViolationsPage: React.FC<Props> = ({ isLightMode }) => {
  const { isEn } = useLanguage();
  const [meta, setMeta] = useState<PrkMetadata | null>(null);
  const [spaces, setSpaces] = useState<PrkSpace[]>([]);
  const [items, setItems] = useState<PrkViolation[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [form, setForm] = useState({
    areaId: '',
    spaceId: '',
    licensePlate: '',
    personName: '',
    violationType: 'unauthorized_vehicle' as PrkViolationType,
    severity: 'medium' as 'low' | 'medium' | 'high' | 'critical',
    description: '',
  });

  const load = useCallback(async () => {
    try {
      const [m, s, v] = await Promise.all([fetchPrkMetadata(), fetchPrkSpaces(), fetchPrkViolations()]);
      setMeta(m);
      setSpaces(s.spaces);
      setItems(v.violations);
      if (!form.areaId && m.areas[0]) setForm((p) => ({ ...p, areaId: m.areas[0].id }));
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Load failed' });
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createPrkViolation({ ...form, spaceId: form.spaceId || undefined });
      setShowModal(false);
      setMsg({ type: 'ok', text: isEn ? 'Violation recorded.' : 'تخلف پارکینگ ثبت شد.' });
      await load();
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Failed creating violation' });
    }
  };

  return (
    <div className="space-y-4 animate-fadeIn">
      <div className={`p-4 rounded-2xl ${prkPanelClass(isLightMode)} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-rose-400" />
            {isEn ? 'Parking Violations' : 'مدیریت تخلفات پارکینگ'}
          </h2>
          <p className="text-xs opacity-70">
            {isEn ? 'No automatic financial penalties are imposed.' : 'هیچ جریمه مالی خودکاری بدون سیاست مصوب اعمال نمی‌شود.'}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setShowModal(true)} className="px-3 py-2 rounded-xl text-xs font-bold bg-rose-600 text-white flex items-center gap-1.5 cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> {isEn ? 'Register Violation' : 'ثبت تخلف جدید'}
          </button>
          <button type="button" onClick={load} className="p-2 rounded-xl bg-white/5 border border-white/10 cursor-pointer"><RefreshCw className="w-4 h-4" /></button>
        </div>
      </div>

      {msg && <div className={`p-3 rounded-xl text-xs border ${msg.type === 'ok' ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-rose-500/15 border-rose-500/30 text-rose-300'}`}>{msg.text}</div>}

      <div className={`p-4 rounded-2xl ${prkPanelClass(isLightMode)} overflow-x-auto`}>
        <table className="w-full text-xs">
          <thead>
            <tr className="opacity-65 border-b border-white/10">
              <th className="p-2 text-start">{isEn ? 'Ref' : 'مرجع'}</th>
              <th className="p-2 text-start">{isEn ? 'Plate' : 'پلاک'}</th>
              <th className="p-2 text-start">{isEn ? 'Type' : 'نوع تخلف'}</th>
              <th className="p-2 text-start">{isEn ? 'Area / Space' : 'محدوده / فضا'}</th>
              <th className="p-2 text-start">{isEn ? 'Description' : 'شرح'}</th>
              <th className="p-2 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
              <th className="p-2 text-end">{isEn ? 'Actions' : 'عملیات'}</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 && <tr><td colSpan={7} className="p-6 text-center opacity-60">{isEn ? 'No violations recorded.' : 'تخلفی ثبت نشده است.'}</td></tr>}
            {items.map((v) => (
              <tr key={v.id} className="border-b border-white/5">
                <td className="p-2 font-mono">{v.referenceNo}</td>
                <td className="p-2 font-mono font-bold">{v.licensePlate}</td>
                <td className="p-2">{isEn ? PRK_VIOLATION_TYPE_LABELS[v.violationType]?.en : PRK_VIOLATION_TYPE_LABELS[v.violationType]?.fa}</td>
                <td className="p-2">{v.areaName} {v.spaceNumber ? `· ${v.spaceNumber}` : ''}</td>
                <td className="p-2 max-w-[240px] truncate">{v.description}</td>
                <td className="p-2"><PrkBadge value={v.status} isEn={isEn} /></td>
                <td className="p-2 text-end">
                  {(v.status === 'open' || v.status === 'under_review') && (
                    <button
                      type="button"
                      onClick={async () => {
                        await resolvePrkViolation(v.id, { status: 'resolved', resolutionDetails: 'Resolved by authorized operator' });
                        load();
                      }}
                      className="px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-[10px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3 h-3" /> {isEn ? 'Resolve' : 'بستن/حل'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-[200] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className={`w-full max-w-md rounded-2xl p-5 space-y-3 ${prkPanelClass(isLightMode)}`}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">{isEn ? 'Register Parking Violation' : 'ثبت تخلف پارکینگ'}</h3>
              <button type="button" onClick={() => setShowModal(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-2.5">
              <select required value={form.areaId} onChange={(e) => setForm({ ...form, areaId: e.target.value })} className={prkInputClass(isLightMode)}>
                {(meta?.areas || []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              <select value={form.spaceId} onChange={(e) => setForm({ ...form, spaceId: e.target.value })} className={prkInputClass(isLightMode)}>
                <option value="">{isEn ? 'Space (optional)' : 'فضا (اختیاری)'}</option>
                {spaces.filter((s) => s.areaId === form.areaId).map((s) => <option key={s.id} value={s.id}>{s.spaceNumber}</option>)}
              </select>
              <div>
                <label className="text-[11px] font-semibold block mb-1">{isEn ? 'License Plate *' : 'پلاک خودرو *'}</label>
                <LicensePlateInput
                  value={form.licensePlate}
                  onChange={(v) => setForm({ ...form, licensePlate: v })}
                  isEn={isEn}
                  isLightMode={isLightMode}
                  required
                />
              </div>
              <select value={form.violationType} onChange={(e) => setForm({ ...form, violationType: e.target.value as PrkViolationType })} className={prkInputClass(isLightMode)}>
                {Object.entries(PRK_VIOLATION_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{isEn ? v.en : v.fa}</option>)}
              </select>
              <textarea required rows={3} placeholder={isEn ? 'Describe violation...' : 'شرح تخلف...'} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={prkInputClass(isLightMode)} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="px-3 py-2 rounded-xl text-xs bg-white/5 cursor-pointer">{isEn ? 'Cancel' : 'انصراف'}</button>
              <button type="submit" className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 text-white cursor-pointer">{isEn ? 'Register' : 'ثبت تخلف'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
