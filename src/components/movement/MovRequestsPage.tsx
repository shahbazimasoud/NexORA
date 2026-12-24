import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Trash2, RefreshCw, Eye, FileText, ArrowLeft } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { createMovRequest, fetchMovMetadata, fetchMovRequests } from '../../services/movementApi';
import { MovMetadata, MovRequest, MovType } from '../../types/movement';
import { MovBadge, movInputClass, movPanelClass, MOV_TYPE_LABELS } from './MovShared';
import { LocalizedDateInput } from '../common/LocalizedDateInput';
import { useTabRefresh } from '../../hooks/useTabRefresh';

interface Props {
  isLightMode: boolean;
  externalOnly?: boolean;
  onOpenDetail: (id: string) => void;
}

export const MovRequestsPage: React.FC<Props> = ({ isLightMode, externalOnly = false, onOpenDetail }) => {
  const { isEn } = useLanguage();
  const [mode, setMode] = useState<'list' | 'create'>('list');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [meta, setMeta] = useState<MovMetadata | null>(null);
  const [requests, setRequests] = useState<MovRequest[]>([]);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [form, setForm] = useState({
    movementType: (externalOnly ? 'temporary_exit' : 'internal_transfer') as MovType,
    organizationId: '',
    departmentId: '',
    requesterName: '',
    sourceBuildingId: '',
    sourceLocation: '',
    destinationBuildingId: '',
    destinationLocation: '',
    externalRecipient: '',
    carrierName: '',
    carrierContact: '',
    plannedMovementDate: new Date().toISOString().slice(0, 10),
    expectedArrivalTime: '',
    expectedReturnDate: '',
    reason: '',
    notes: '',
  });
  const [items, setItems] = useState<Array<{
    itemName: string;
    quantity: number;
    unit: string;
    assetTag: string;
    serialNumber: string;
    conditionBefore: string;
    returnRequired: boolean;
    expectedReturnDate: string;
    description: string;
  }>>([
    { itemName: '', quantity: 1, unit: 'pcs', assetTag: '', serialNumber: '', conditionBefore: 'good', returnRequired: externalOnly, expectedReturnDate: '', description: '' },
  ]);

  const load = useCallback(async () => {
    try {
      const [m, r] = await Promise.all([
        fetchMovMetadata(),
        fetchMovRequests({
          status: statusFilter,
          search,
          ...(externalOnly ? { externalOnly: 'true' } : {}),
        }),
      ]);
      setMeta(m);
      setRequests(r.requests);
      setForm((prev) => ({
        ...prev,
        organizationId: prev.organizationId || m.organizations[0]?.id || '',
        sourceBuildingId: prev.sourceBuildingId || m.buildings[0]?.id || '',
      }));
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Load failed' });
    }
  }, [statusFilter, search, externalOnly]);

  useEffect(() => { load(); }, [load]);

  useTabRefresh(externalOnly ? 'mov-external' : 'mov-requests', load);

  const handleSubmit = async (e: React.FormEvent, submitNow = true) => {
    e.preventDefault();
    try {
      const res = await createMovRequest({
        ...form,
        destinationBuildingId: form.destinationBuildingId || undefined,
        departmentId: form.departmentId || undefined,
        submitNow,
        items: items.filter((i) => i.itemName.trim()),
      });
      setMode('list');
      setMsg({ type: 'ok', text: isEn ? `Created ${res.request.referenceNo}` : `درخواست ${res.request.referenceNo} ثبت شد.` });
      onOpenDetail(res.request.id);
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Create failed' });
    }
  };

  if (mode === 'create') {
    return (
      <form onSubmit={(e) => handleSubmit(e, true)} className="space-y-4 animate-fadeIn">
        <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)} flex items-center justify-between`}>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setMode('list')} className="p-2 rounded-xl bg-white/5 hover:bg-white/10 cursor-pointer"><ArrowLeft className="w-4 h-4" /></button>
            <h2 className="text-base font-extrabold">{isEn ? 'Create Material Movement Request' : 'ثبت درخواست جدید جابجایی و خروج کالا'}</h2>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={(e) => handleSubmit(e as any, false)} className="px-3 py-2 rounded-xl text-xs bg-white/10 cursor-pointer">{isEn ? 'Save Draft' : 'ذخیره پیش‌نویس'}</button>
            <button type="submit" className="px-4 py-2 rounded-xl text-xs font-bold bg-violet-600 text-white cursor-pointer">{isEn ? 'Submit for Approval' : 'ارسال برای تایید'}</button>
          </div>
        </div>

        {msg && <div className="p-3 rounded-xl text-xs bg-rose-500/15 border border-rose-500/30 text-rose-300">{msg.text}</div>}

        <div className={`p-5 rounded-2xl ${movPanelClass(isLightMode)} grid grid-cols-1 md:grid-cols-3 gap-3`}>
          <div>
            <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Movement Type' : 'نوع جابجایی'}</label>
            <select value={form.movementType} onChange={(e) => setForm({ ...form, movementType: e.target.value as MovType })} className={movInputClass(isLightMode)}>
              {Object.entries(MOV_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{isEn ? v.en : v.fa}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Organization' : 'سازمان'}</label>
            <select required value={form.organizationId} onChange={(e) => setForm({ ...form, organizationId: e.target.value })} className={movInputClass(isLightMode)}>
              {(meta?.organizations || []).map((o) => <option key={o.id} value={o.id}>{isEn ? o.name : o.nameFa || o.name}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Requester Name' : 'نام درخواست‌دهنده'}</label>
            <input required value={form.requesterName} onChange={(e) => setForm({ ...form, requesterName: e.target.value })} className={movInputClass(isLightMode)} />
          </div>
          <div>
            <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Source Building' : 'ساختمان مبدا'}</label>
            <select required value={form.sourceBuildingId} onChange={(e) => setForm({ ...form, sourceBuildingId: e.target.value })} className={movInputClass(isLightMode)}>
              {(meta?.buildings || []).map((b) => <option key={b.id} value={b.id}>{isEn ? b.name : b.nameFa || b.name}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Source Location' : 'محل دقیق مبدا'}</label>
            <input value={form.sourceLocation} onChange={(e) => setForm({ ...form, sourceLocation: e.target.value })} placeholder={isEn ? 'Room / Warehouse / Floor' : 'اتاق / انبار / طبقه'} className={movInputClass(isLightMode)} />
          </div>
          <div>
            <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Destination Building' : 'ساختمان مقصد (اختیاری)'}</label>
            <select value={form.destinationBuildingId} onChange={(e) => setForm({ ...form, destinationBuildingId: e.target.value })} className={movInputClass(isLightMode)}>
              <option value="">{isEn ? 'External / Contractor' : 'خارج از سازمان / پیمانکار'}</option>
              {(meta?.buildings || []).map((b) => <option key={b.id} value={b.id}>{isEn ? b.name : b.nameFa || b.name}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Destination / External Recipient' : 'مقصد / تحویل‌گیرنده خارجی'}</label>
            <input value={form.externalRecipient} onChange={(e) => setForm({ ...form, externalRecipient: e.target.value })} className={movInputClass(isLightMode)} />
          </div>
          <div>
            <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Planned Date' : 'تاریخ جابجایی'}</label>
            <LocalizedDateInput isEn={isEn} required value={form.plannedMovementDate} onChange={(v) => setForm({ ...form, plannedMovementDate: v })} className={movInputClass(isLightMode)} />
          </div>
          <div>
            <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Expected Return Date' : 'تاریخ برگشت مورد انتظار'}</label>
            <LocalizedDateInput isEn={isEn} value={form.expectedReturnDate} onChange={(v) => setForm({ ...form, expectedReturnDate: v })} className={movInputClass(isLightMode)} />
          </div>
          <div className="md:col-span-3">
            <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Movement Reason' : 'علت جابجایی'}</label>
            <textarea required rows={2} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className={movInputClass(isLightMode)} />
          </div>
        </div>

        <div className={`p-5 rounded-2xl ${movPanelClass(isLightMode)} space-y-3`}>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">{isEn ? 'Items List' : 'فهرست اقلام'}</h3>
            <button
              type="button"
              onClick={() => setItems([...items, { itemName: '', quantity: 1, unit: 'pcs', assetTag: '', serialNumber: '', conditionBefore: 'good', returnRequired: form.movementType === 'temporary_exit', expectedReturnDate: form.expectedReturnDate, description: '' }])}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-violet-500/20 text-violet-300 border border-violet-500/30 flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> {isEn ? 'Add Item' : 'افزودن قلم'}
            </button>
          </div>
          {items.map((it, idx) => (
            <div key={idx} className="grid grid-cols-1 md:grid-cols-6 gap-2 p-3 rounded-xl bg-white/[0.03] border border-white/10 items-end">
              <div className="md:col-span-2">
                <label className="text-[10px] opacity-70 block mb-1">{isEn ? 'Item Name' : 'نام کالا/تجهیز'}</label>
                <input required value={it.itemName} onChange={(e) => { const n = [...items]; n[idx].itemName = e.target.value; setItems(n); }} className={movInputClass(isLightMode)} />
              </div>
              <div>
                <label className="text-[10px] opacity-70 block mb-1">{isEn ? 'Qty' : 'تعداد'}</label>
                <input type="number" min={1} required value={it.quantity} onChange={(e) => { const n = [...items]; n[idx].quantity = Number(e.target.value); setItems(n); }} className={movInputClass(isLightMode)} />
              </div>
              <div>
                <label className="text-[10px] opacity-70 block mb-1">{isEn ? 'Asset Tag' : 'برچسب اموال'}</label>
                <input value={it.assetTag} onChange={(e) => { const n = [...items]; n[idx].assetTag = e.target.value; setItems(n); }} className={movInputClass(isLightMode)} />
              </div>
              <div>
                <label className="text-[10px] opacity-70 block mb-1">{isEn ? 'Serial #' : 'شماره سریال'}</label>
                <input value={it.serialNumber} onChange={(e) => { const n = [...items]; n[idx].serialNumber = e.target.value; setItems(n); }} className={movInputClass(isLightMode)} />
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-[10px] cursor-pointer">
                  <input type="checkbox" checked={it.returnRequired} onChange={(e) => { const n = [...items]; n[idx].returnRequired = e.target.checked; setItems(n); }} />
                  {isEn ? 'Return' : 'برگشتی'}
                </label>
                {items.length > 1 && (
                  <button type="button" onClick={() => setItems(items.filter((_, i) => i !== idx))} className="p-1.5 text-rose-400 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                )}
              </div>
            </div>
          ))}
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-4 animate-fadeIn">
      <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <FileText className="w-5 h-5 text-violet-400" />
            {externalOnly ? (isEn ? 'External Movements (Temp / Permanent / Contractor)' : 'خروج‌های خارجی (موقت / دائم / پیمانکار)') : (isEn ? 'Movement Requests' : 'درخواست‌های جابجایی و خروج کالا')}
          </h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={isEn ? 'Search ref/item...' : 'جستجو...'} className={`${movInputClass(isLightMode)} !w-40`} />
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${movInputClass(isLightMode)} !w-auto`}>
            <option value="all">{isEn ? 'All Statuses' : 'همه وضعیت‌ها'}</option>
            <option value="pending_approval">{isEn ? 'Pending Approval' : 'در انتظار تایید'}</option>
            <option value="approved_group">{isEn ? 'Approved / Ready' : 'تاییدشده / آماده ارسال'}</option>
            <option value="in_transit">{isEn ? 'In Transit' : 'در مسیر'}</option>
            <option value="disputed">{isEn ? 'Disputed' : 'دارای اختلاف'}</option>
            <option value="closed">{isEn ? 'Closed' : 'بسته‌شده'}</option>
          </select>
          <button type="button" onClick={() => setMode('create')} className="px-3 py-2 rounded-xl text-xs font-bold bg-violet-600 text-white flex items-center gap-1.5 cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> {isEn ? 'New Request' : 'درخواست جدید'}
          </button>
          <button type="button" onClick={load} className="p-2 rounded-xl bg-white/5 border border-white/10 cursor-pointer"><RefreshCw className="w-4 h-4" /></button>
        </div>
      </div>

      {msg && <div className={`p-3 rounded-xl text-xs border ${msg.type === 'ok' ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-rose-500/15 border-rose-500/30 text-rose-300'}`}>{msg.text}</div>}

      <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)} overflow-x-auto`}>
        <table className="w-full text-xs">
          <thead>
            <tr className="opacity-65 border-b border-white/10">
              <th className="p-2 text-start">{isEn ? 'Ref' : 'شماره مرجع'}</th>
              <th className="p-2 text-start">{isEn ? 'Type' : 'نوع'}</th>
              <th className="p-2 text-start">{isEn ? 'Requester' : 'درخواست‌دهنده'}</th>
              <th className="p-2 text-start">{isEn ? 'Route' : 'مسیر'}</th>
              <th className="p-2 text-start">{isEn ? 'Custodian' : 'تحویل‌دار فعلی'}</th>
              <th className="p-2 text-center">{isEn ? 'Items' : 'اقلام'}</th>
              <th className="p-2 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
              <th className="p-2 text-end">{isEn ? 'Open' : 'جزئیات'}</th>
            </tr>
          </thead>
          <tbody>
            {requests.length === 0 && <tr><td colSpan={8} className="p-6 text-center opacity-60">{isEn ? 'No movement requests.' : 'درخواستی ثبت نشده است.'}</td></tr>}
            {requests.map((r) => (
              <tr key={r.id} className="border-b border-white/5 hover:bg-white/[0.03]">
                <td className="p-2 font-mono font-bold">{r.referenceNo}</td>
                <td className="p-2">{isEn ? MOV_TYPE_LABELS[r.movementType]?.en : MOV_TYPE_LABELS[r.movementType]?.fa}</td>
                <td className="p-2">{r.requesterName}</td>
                <td className="p-2">{r.sourceBuildingName} → {r.destinationBuildingName || r.externalRecipient || '-'}</td>
                <td className="p-2">{r.currentCustodianName || '-'}</td>
                <td className="p-2 text-center tabular-nums">{r.itemCount ?? 0}</td>
                <td className="p-2"><MovBadge value={r.status} isEn={isEn} /></td>
                <td className="p-2 text-end">
                  <button type="button" onClick={() => onOpenDetail(r.id)} className="px-2.5 py-1 rounded-lg bg-violet-500/20 text-violet-300 text-[10px] inline-flex items-center gap-1 cursor-pointer">
                    <Eye className="w-3 h-3" /> {isEn ? 'View' : 'مشاهده'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
