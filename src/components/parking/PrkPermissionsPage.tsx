import React, { useEffect, useState, useCallback } from 'react';
import { KeyRound, Plus, Check, X, Ban, Pause, RefreshCw } from 'lucide-react';
import { useLanguage } from '../../i18n';
import {
  createPrkPermission,
  decidePrkPermission,
  fetchPrkMetadata,
  fetchPrkPermissions,
} from '../../services/parkingApi';
import { PrkMetadata, PrkPermission, PrkPermissionType } from '../../types/parking';
import { PrkBadge, prkInputClass, prkPanelClass, PRK_PERMISSION_TYPE_LABELS } from './PrkShared';
import { LocalizedDateInput } from '../common/LocalizedDateInput';
import { LicensePlateDisplay, LicensePlateInput } from '../common/LicensePlateInput';
import { formatPanelDate } from '../../utils/dateLocale';
import { useTabRefresh } from '../../hooks/useTabRefresh';

interface Props {
  isLightMode: boolean;
}

export const PrkPermissionsPage: React.FC<Props> = ({ isLightMode }) => {
  const { isEn } = useLanguage();
  const [subjectTab, setSubjectTab] = useState<'employee' | 'visitor'>('employee');
  const [meta, setMeta] = useState<PrkMetadata | null>(null);
  const [items, setItems] = useState<PrkPermission[]>([]);
  const [search, setSearch] = useState('');
  const [plateDraft, setPlateDraft] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [form, setForm] = useState({
    personName: '',
    personId: '',
    visitRequestId: '',
    plateText: '',
    areaId: '',
    permissionType: 'permanent' as PrkPermissionType,
    startDate: new Date().toISOString().slice(0, 10),
    endDate: '',
    allowedTimeFrom: '00:00',
    allowedTimeTo: '23:59',
    maxSimultaneousVehicles: 1,
    notes: '',
  });

  const load = useCallback(async () => {
    try {
      const [m, p] = await Promise.all([
        fetchPrkMetadata(),
        fetchPrkPermissions({ subjectType: subjectTab, search }),
      ]);
      setMeta(m);
      setItems(p.permissions);
      if (!form.areaId && m.areas[0]) setForm((prev) => ({ ...prev, areaId: m.areas[0].id }));
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Failed loading permissions' });
    }
  }, [subjectTab, search]);

  useEffect(() => { load(); }, [load]);

  useTabRefresh('prk-permissions', load);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const area = meta?.areas.find((a) => a.id === form.areaId);
    if (!area) { setMsg({ type: 'err', text: isEn ? 'Select a parking area' : 'محدوده پارکینگ را انتخاب کنید' }); return; }
    const parsedList = form.plateText.split(',').map((s) => s.trim()).filter(Boolean);
    const mergedPlates = Array.from(
      new Set([...parsedList, ...(plateDraft.trim() ? [plateDraft.trim()] : [])])
    );
    try {
      await createPrkPermission({
        subjectType: subjectTab,
        personId: form.personId || undefined,
        personName: form.personName,
        visitRequestId: subjectTab === 'visitor' ? form.visitRequestId || undefined : undefined,
        vehiclePlates: mergedPlates,
        organizationId: area.organizationId,
        buildingId: area.buildingId,
        areaId: area.id,
        permissionType: subjectTab === 'visitor' ? 'visitor' : form.permissionType,
        startDate: form.startDate,
        endDate: form.endDate || undefined,
        allowedTimeFrom: form.allowedTimeFrom,
        allowedTimeTo: form.allowedTimeTo,
        maxSimultaneousVehicles: form.maxSimultaneousVehicles,
        notes: form.notes,
      });
      setPlateDraft('');
      setShowModal(false);
      setMsg({ type: 'ok', text: isEn ? 'Parking permission created.' : 'درخواست مجوز پارکینگ ثبت شد.' });
      await load();
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Create failed' });
    }
  };

  const handleDecision = async (id: string, action: 'approve' | 'reject' | 'suspend' | 'revoke') => {
    try {
      await decidePrkPermission(id, action);
      setMsg({ type: 'ok', text: isEn ? `Permission ${action}d.` : 'وضعیت مجوز بروزرسانی شد.' });
      await load();
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Action failed' });
    }
  };

  const canCreate = Boolean(meta?.permissions?.['parking.permission.create']);
  const canApprove = Boolean(meta?.permissions?.['parking.permission.approve']);
  const canRevoke = Boolean(meta?.permissions?.['parking.permission.revoke']);

  return (
    <div className="space-y-4 animate-fadeIn">
      <div className={`p-4 rounded-2xl ${prkPanelClass(isLightMode)} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-emerald-400" />
            {isEn ? 'Parking Permissions (Entitlement)' : 'مجوزهای پارکینگ (استحقاق استفاده)'}
          </h2>
          <p className="text-xs opacity-70">
            {isEn ? 'Separate from space assignments; visitor permissions link to existing Visit Requests.' : 'مجزا از تخصیص فضای ثابت؛ مجوز مراجعان به درخواست‌های ملاقات موجود متصل می‌شود.'}
          </p>
        </div>
        <div className="flex gap-2">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={isEn ? 'Search person/plate...' : 'جستجوی شخص/پلاک...'} className={`${prkInputClass(isLightMode)} !w-44`} />
          {canCreate && (
            <button type="button" onClick={() => setShowModal(true)} className="px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white flex items-center gap-1.5 cursor-pointer">
              <Plus className="w-3.5 h-3.5" />
              {isEn ? 'New Permission' : 'مجوز جدید'}
            </button>
          )}
          <button type="button" onClick={load} className="p-2 rounded-xl bg-white/5 border border-white/10 cursor-pointer"><RefreshCw className="w-4 h-4" /></button>
        </div>
      </div>

      {msg && (
        <div className={`p-3 rounded-xl text-xs border ${msg.type === 'ok' ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-rose-500/15 border-rose-500/30 text-rose-300'}`}>
          {msg.text}
        </div>
      )}

      <div className="flex gap-2">
        <button type="button" onClick={() => setSubjectTab('employee')} className={`px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer ${subjectTab === 'employee' ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300' : prkPanelClass(isLightMode)}`}>
          {isEn ? 'Employee Permissions' : 'مجوزهای پرسنل'}
        </button>
        <button type="button" onClick={() => setSubjectTab('visitor')} className={`px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer ${subjectTab === 'visitor' ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300' : prkPanelClass(isLightMode)}`}>
          {isEn ? 'Visitor Parking Permissions' : 'مجوزهای پارکینگ مراجعان'}
        </button>
      </div>

      <div className={`p-4 rounded-2xl ${prkPanelClass(isLightMode)} overflow-x-auto`}>
        <table className="w-full text-xs">
          <thead>
            <tr className="opacity-65 border-b border-white/10">
              <th className="p-2 text-start">{isEn ? 'Ref' : 'شماره مرجع'}</th>
              <th className="p-2 text-start">{isEn ? 'Person' : 'شخص'}</th>
              <th className="p-2 text-start">{isEn ? 'Vehicles' : 'پلاک خودرو'}</th>
              <th className="p-2 text-start">{isEn ? 'Area' : 'محدوده'}</th>
              <th className="p-2 text-start">{isEn ? 'Type' : 'نوع'}</th>
              <th className="p-2 text-start">{isEn ? 'Validity' : 'اعتبار'}</th>
              {subjectTab === 'visitor' && <th className="p-2 text-start">{isEn ? 'Visit Ref' : 'مرجع ملاقات'}</th>}
              <th className="p-2 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
              <th className="p-2 text-end">{isEn ? 'Actions' : 'عملیات'}</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 && (
              <tr><td colSpan={subjectTab === 'visitor' ? 9 : 8} className="p-6 text-center opacity-60">{isEn ? 'No permissions found.' : 'مجوزی ثبت نشده است.'}</td></tr>
            )}
            {items.map((p) => (
              <tr key={p.id} className="border-b border-white/5">
                <td className="p-2 font-mono">{p.referenceNo}</td>
                <td className="p-2 font-semibold">{p.personName}</td>
                <td className="p-2 font-mono">{(p.vehiclePlates || []).join(', ') || '-'}</td>
                <td className="p-2">{p.areaName}</td>
                <td className="p-2">{isEn ? PRK_PERMISSION_TYPE_LABELS[p.permissionType]?.en : PRK_PERMISSION_TYPE_LABELS[p.permissionType]?.fa}</td>
                <td className="p-2 font-mono text-[11px]">{formatPanelDate(p.startDate, isEn)} → {p.endDate ? formatPanelDate(p.endDate, isEn) : '∞'}</td>
                {subjectTab === 'visitor' && <td className="p-2 font-mono">{p.visitRefNo || '-'}</td>}
                <td className="p-2"><PrkBadge value={p.status} isEn={isEn} /></td>
                <td className="p-2 text-end">
                  <div className="inline-flex gap-1">
                    {p.status === 'pending' && canApprove && (
                      <>
                        <button type="button" onClick={() => handleDecision(p.id, 'approve')} className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 cursor-pointer" title="Approve"><Check className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={() => handleDecision(p.id, 'reject')} className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 cursor-pointer" title="Reject"><X className="w-3.5 h-3.5" /></button>
                      </>
                    )}
                    {p.status === 'active' && canRevoke && (
                      <>
                        <button type="button" onClick={() => handleDecision(p.id, 'suspend')} className="p-1.5 rounded-lg bg-amber-500/20 text-amber-300 cursor-pointer" title="Suspend"><Pause className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={() => handleDecision(p.id, 'revoke')} className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 cursor-pointer" title="Revoke"><Ban className="w-3.5 h-3.5" /></button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-[200] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className={`w-full max-w-lg rounded-2xl p-5 space-y-3 ${prkPanelClass(isLightMode)}`}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">{subjectTab === 'visitor' ? (isEn ? 'Link Visitor Parking Permission' : 'صدور مجوز پارکینگ مراجع') : (isEn ? 'Create Parking Permission' : 'ثبت مجوز پارکینگ پرسنل')}</h3>
              <button type="button" onClick={() => setShowModal(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            {subjectTab === 'visitor' && (
              <div>
                <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Linked Visit Request (from Visitor Management)' : 'درخواست ملاقات متصل (از ماژول مراجعان)'}</label>
                <select
                  value={form.visitRequestId}
                  onChange={(e) => {
                    const vr = meta?.visitRequests.find((r) => r.id === e.target.value);
                    setForm({
                      ...form,
                      visitRequestId: e.target.value,
                      personId: vr?.personId || form.personId,
                      personName: vr?.visitorName || form.personName,
                      plateText: vr?.vehiclePlate || form.plateText,
                      startDate: vr?.visitDate || form.startDate,
                      endDate: vr?.visitDate || form.endDate,
                    });
                  }}
                  className={prkInputClass(isLightMode)}
                >
                  <option value="">{isEn ? '-- Select Visit Request --' : '-- انتخاب درخواست ملاقات --'}</option>
                  {(meta?.visitRequests || []).map((r) => (
                    <option key={r.id} value={r.id}>{r.referenceNo} — {r.visitorName} ({formatPanelDate(r.visitDate, isEn)} · {r.status})</option>
                  ))}
                </select>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Person Name' : 'نام شخص'}</label>
                <input required value={form.personName} onChange={(e) => setForm({ ...form, personName: e.target.value })} className={prkInputClass(isLightMode)} />
              </div>
              <div>
                <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Parking Area' : 'محدوده پارکینگ'}</label>
                <select required value={form.areaId} onChange={(e) => setForm({ ...form, areaId: e.target.value })} className={prkInputClass(isLightMode)}>
                  {(meta?.areas || []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2 space-y-2">
                <label className="text-[11px] font-semibold block">{isEn ? 'License Plate(s)' : 'پلاک خودرو (امکان ثبت چند پلاک)'}</label>
                <div className="flex flex-wrap items-start gap-2">
                  <div className="flex-1 min-w-[260px]">
                    <LicensePlateInput
                      value={plateDraft}
                      onChange={setPlateDraft}
                      isEn={isEn}
                      isLightMode={isLightMode}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = plateDraft.trim();
                      if (!next) return;
                      const list = form.plateText.split(',').map((s) => s.trim()).filter(Boolean);
                      if (!list.includes(next)) {
                        setForm({ ...form, plateText: [...list, next].join(', ') });
                      }
                      setPlateDraft('');
                    }}
                    className="mt-6 px-3 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {isEn ? 'Add' : 'افزودن'}
                  </button>
                </div>
                {form.plateText.split(',').map((s) => s.trim()).filter(Boolean).length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {form.plateText
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean)
                      .map((pl) => (
                        <span key={pl} className="inline-flex items-center gap-1">
                          <LicensePlateDisplay value={pl} />
                          <button
                            type="button"
                            onClick={() => {
                              const next = form.plateText
                                .split(',')
                                .map((s) => s.trim())
                                .filter((s) => s && s !== pl);
                              setForm({ ...form, plateText: next.join(', ') });
                            }}
                            className="p-0.5 rounded bg-rose-500/20 text-rose-400 hover:bg-rose-500/30 cursor-pointer"
                            title={isEn ? 'Remove' : 'حذف'}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                  </div>
                )}
              </div>
              {subjectTab !== 'visitor' && (
                <div>
                  <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Permission Type' : 'نوع مجوز'}</label>
                  <select value={form.permissionType} onChange={(e) => setForm({ ...form, permissionType: e.target.value as PrkPermissionType })} className={prkInputClass(isLightMode)}>
                    <option value="permanent">{isEn ? 'Permanent' : 'دائم'}</option>
                    <option value="temporary">{isEn ? 'Temporary' : 'موقت'}</option>
                    <option value="shared">{isEn ? 'Shared Parking' : 'اشتراکی / عمومی'}</option>
                    <option value="special">{isEn ? 'Special Authorization' : 'مجوز ویژه'}</option>
                  </select>
                </div>
              )}
              <div>
                <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Start Date' : 'تاریخ شروع'}</label>
                <LocalizedDateInput isEn={isEn} required value={form.startDate} onChange={(v) => setForm({ ...form, startDate: v })} className={prkInputClass(isLightMode)} />
              </div>
              <div>
                <label className="text-[11px] font-semibold block mb-1">{isEn ? 'End Date (Optional)' : 'تاریخ پایان (اختیاری)'}</label>
                <LocalizedDateInput isEn={isEn} value={form.endDate} onChange={(v) => setForm({ ...form, endDate: v })} className={prkInputClass(isLightMode)} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="px-3 py-2 rounded-xl text-xs bg-white/5 cursor-pointer">{isEn ? 'Cancel' : 'انصراف'}</button>
              <button type="submit" className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white cursor-pointer">{isEn ? 'Submit' : 'ثبت مجوز'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
