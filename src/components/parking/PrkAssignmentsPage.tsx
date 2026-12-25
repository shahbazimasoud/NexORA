import React, { useEffect, useState, useCallback } from 'react';
import { ParkingSquare, Plus, Check, X, LogOut, RefreshCw } from 'lucide-react';
import { useLanguage } from '../../i18n';
import {
  actOnPrkAssignment,
  createPrkAssignment,
  fetchPrkAssignments,
  fetchPrkMetadata,
  fetchPrkSpaces,
} from '../../services/parkingApi';
import { PrkAssignment, PrkMetadata, PrkSpace } from '../../types/parking';
import { PrkBadge, prkInputClass, prkPanelClass } from './PrkShared';
import { LocalizedDateInput } from '../common/LocalizedDateInput';
import { LicensePlateInput } from '../common/LicensePlateInput';
import { formatPanelDate } from '../../utils/dateLocale';
import { useTabRefresh } from '../../hooks/useTabRefresh';

interface Props {
  isLightMode: boolean;
}

export const PrkAssignmentsPage: React.FC<Props> = ({ isLightMode }) => {
  const { isEn } = useLanguage();
  const [meta, setMeta] = useState<PrkMetadata | null>(null);
  const [spaces, setSpaces] = useState<PrkSpace[]>([]);
  const [assignments, setAssignments] = useState<PrkAssignment[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [showModal, setShowModal] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [form, setForm] = useState({
    spaceId: '',
    personName: '',
    licensePlate: '',
    allocationMethod: 'admin_direct' as 'admin_direct' | 'employee_request',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: '',
    releaseExistingOnReassign: false,
    notes: '',
  });

  const load = useCallback(async () => {
    try {
      const [m, s, a] = await Promise.all([
        fetchPrkMetadata(),
        fetchPrkSpaces(),
        fetchPrkAssignments({ status: statusFilter }),
      ]);
      setMeta(m);
      setSpaces(s.spaces);
      setAssignments(a.assignments);
      if (!form.spaceId && s.spaces[0]) setForm((prev) => ({ ...prev, spaceId: s.spaces[0].id }));
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Load failed' });
    }
  }, [statusFilter]);

  useEffect(() => { load(); }, [load]);

  useTabRefresh('prk-assignments', load);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createPrkAssignment({
        ...form,
        endDate: form.endDate || undefined,
      });
      setShowModal(false);
      setMsg({ type: 'ok', text: isEn ? 'Assignment saved (history preserved).' : 'تخصیص فضا با حفظ تاریخچه ثبت شد.' });
      await load();
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Assignment failed' });
    }
  };

  const handleAction = async (id: string, action: 'approve' | 'reject' | 'release') => {
    try {
      await actOnPrkAssignment(id, action);
      setMsg({ type: 'ok', text: isEn ? `Assignment ${action} completed.` : 'وضعیت تخصیص به‌روزرسانی شد.' });
      await load();
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Action failed' });
    }
  };

  const canManage = Boolean(meta?.permissions?.['parking.assignment.manage']);

  return (
    <div className="space-y-4 animate-fadeIn">
      <div className={`p-4 rounded-2xl ${prkPanelClass(isLightMode)} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <ParkingSquare className="w-5 h-5 text-indigo-400" />
            {isEn ? 'Dedicated Space Assignments' : 'تخصیص و درخواست فضاهای اختصاصی'}
          </h2>
          <p className="text-xs opacity-70">
            {isEn
              ? 'Prevents duplicate active assignments and preserves full history. Does not infer occupancy.'
              : 'جلوگیری از تخصیص فعال تکراری و حفظ تاریخچه کامل؛ به‌معنای اشغال لحظه‌ای فضا نیست.'}
          </p>
        </div>
        <div className="flex gap-2">
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${prkInputClass(isLightMode)} !w-auto`}>
            <option value="all">{isEn ? 'All Statuses' : 'همه وضعیت‌ها'}</option>
            <option value="active">{isEn ? 'Active' : 'فعال'}</option>
            <option value="pending">{isEn ? 'Pending' : 'در انتظار تایید'}</option>
            <option value="released">{isEn ? 'Released (History)' : 'آزادشده (تاریخچه)'}</option>
            <option value="expired">{isEn ? 'Expired' : 'منقضی‌شده'}</option>
          </select>
          <button type="button" onClick={() => setShowModal(true)} className="px-3 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white flex items-center gap-1.5 cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            {canManage ? (isEn ? 'Assign / Request' : 'تخصیص / درخواست') : (isEn ? 'Request Space' : 'درخواست فضا')}
          </button>
          <button type="button" onClick={load} className="p-2 rounded-xl bg-white/5 border border-white/10 cursor-pointer"><RefreshCw className="w-4 h-4" /></button>
        </div>
      </div>

      {msg && (
        <div className={`p-3 rounded-xl text-xs border ${msg.type === 'ok' ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-rose-500/15 border-rose-500/30 text-rose-300'}`}>
          {msg.text}
        </div>
      )}

      <div className={`p-4 rounded-2xl ${prkPanelClass(isLightMode)} overflow-x-auto`}>
        <table className="w-full text-xs">
          <thead>
            <tr className="opacity-65 border-b border-white/10">
              <th className="p-2 text-start">{isEn ? 'Space' : 'شماره فضا'}</th>
              <th className="p-2 text-start">{isEn ? 'Area' : 'محدوده'}</th>
              <th className="p-2 text-start">{isEn ? 'Person' : 'شخص'}</th>
              <th className="p-2 text-start">{isEn ? 'Plate' : 'پلاک'}</th>
              <th className="p-2 text-start">{isEn ? 'Method' : 'روش تخصیص'}</th>
              <th className="p-2 text-start">{isEn ? 'Period' : 'بازه'}</th>
              <th className="p-2 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
              <th className="p-2 text-end">{isEn ? 'Actions' : 'عملیات'}</th>
            </tr>
          </thead>
          <tbody>
            {assignments.length === 0 && (
              <tr><td colSpan={8} className="p-6 text-center opacity-60">{isEn ? 'No assignments recorded.' : 'تخصیصی ثبت نشده است.'}</td></tr>
            )}
            {assignments.map((a) => (
              <tr key={a.id} className="border-b border-white/5">
                <td className="p-2 font-mono font-bold">{a.spaceNumber}</td>
                <td className="p-2">{a.areaName}</td>
                <td className="p-2 font-semibold">{a.personName}</td>
                <td className="p-2 font-mono">{a.licensePlate || '-'}</td>
                <td className="p-2">{a.allocationMethod === 'admin_direct' ? (isEn ? 'Admin Direct' : 'تخصیص مستقیم') : (isEn ? 'Employee Request' : 'درخواست کارمند')}</td>
                <td className="p-2 font-mono text-[11px]">{formatPanelDate(a.startDate, isEn)} → {a.endDate ? formatPanelDate(a.endDate, isEn) : '∞'}</td>
                <td className="p-2"><PrkBadge value={a.status} isEn={isEn} /></td>
                <td className="p-2 text-end">
                  {canManage && (
                    <div className="inline-flex gap-1">
                      {a.status === 'pending' && (
                        <>
                          <button type="button" onClick={() => handleAction(a.id, 'approve')} className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 cursor-pointer" title="Approve"><Check className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={() => handleAction(a.id, 'reject')} className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 cursor-pointer" title="Reject"><X className="w-3.5 h-3.5" /></button>
                        </>
                      )}
                      {a.status === 'active' && (
                        <button type="button" onClick={() => handleAction(a.id, 'release')} className="px-2 py-1 rounded-lg bg-slate-500/20 text-slate-200 text-[10px] flex items-center gap-1 cursor-pointer">
                          <LogOut className="w-3 h-3" /> {isEn ? 'Release' : 'آزادسازی'}
                        </button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-[200] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleSubmit} className={`w-full max-w-md rounded-2xl p-5 space-y-3 ${prkPanelClass(isLightMode)}`}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">{isEn ? 'Assign / Request Parking Space' : 'تخصیص یا درخواست فضای پارک'}</h3>
              <button type="button" onClick={() => setShowModal(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-2.5">
              <div>
                <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Parking Space' : 'جای پارک'}</label>
                <select required value={form.spaceId} onChange={(e) => setForm({ ...form, spaceId: e.target.value })} className={prkInputClass(isLightMode)}>
                  {spaces.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.spaceNumber} — {s.areaName} ({s.category}){s.activeAssignment ? ` [${s.activeAssignment.personName}]` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Person Name' : 'نام شخص'}</label>
                <input required value={form.personName} onChange={(e) => setForm({ ...form, personName: e.target.value })} className={prkInputClass(isLightMode)} />
              </div>
              <div>
                <label className="text-[11px] font-semibold block mb-1">{isEn ? 'License Plate (Optional)' : 'پلاک خودرو (اختیاری)'}</label>
                <LicensePlateInput
                  value={form.licensePlate}
                  onChange={(v) => setForm({ ...form, licensePlate: v })}
                  isEn={isEn}
                  isLightMode={isLightMode}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Start Date' : 'تاریخ شروع'}</label>
                  <LocalizedDateInput isEn={isEn} required value={form.startDate} onChange={(v) => setForm({ ...form, startDate: v })} className={prkInputClass(isLightMode)} />
                </div>
                <div>
                  <label className="text-[11px] font-semibold block mb-1">{isEn ? 'End Date (Optional)' : 'تاریخ پایان (موقت)'}</label>
                  <LocalizedDateInput isEn={isEn} value={form.endDate} onChange={(v) => setForm({ ...form, endDate: v })} className={prkInputClass(isLightMode)} />
                </div>
              </div>
              {canManage && (
                <>
                  <select value={form.allocationMethod} onChange={(e) => setForm({ ...form, allocationMethod: e.target.value as any })} className={prkInputClass(isLightMode)}>
                    <option value="admin_direct">{isEn ? 'Admin Direct Assignment' : 'تخصیص مستقیم مدیر پارکینگ'}</option>
                    <option value="employee_request">{isEn ? 'Submit as Request (Pending Approval)' : 'ثبت به‌صورت درخواست منتظر تایید'}</option>
                  </select>
                  <label className="flex items-center gap-2 text-[11px] cursor-pointer">
                    <input type="checkbox" checked={form.releaseExistingOnReassign} onChange={(e) => setForm({ ...form, releaseExistingOnReassign: e.target.checked })} />
                    {isEn ? 'Release previous active assignment & preserve history if occupied' : 'آزادسازی تخصیص قبلی با حفظ تاریخچه در صورت تداخل'}
                  </label>
                </>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="px-3 py-2 rounded-xl text-xs bg-white/5 cursor-pointer">{isEn ? 'Cancel' : 'انصراف'}</button>
              <button type="submit" className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white cursor-pointer">{isEn ? 'Save' : 'ثبت'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
