import React, { useCallback, useEffect, useState } from 'react';
import {
  Car,
  Plus,
  Search,
  RefreshCw,
  Edit3,
  LogIn,
  LogOut,
  AlertTriangle,
  History,
  CheckCircle2,
} from 'lucide-react';
import { ModalHeader } from '../common/ModalHeader';
import { LicensePlateDisplay, LicensePlateInput } from '../common/LicensePlateInput';
import { VamMetadata, VamPerson, VamVehicle, VamVisitEvent } from '../../types/visitor';
import {
  fetchVamEvents,
  fetchVamMetadata,
  fetchVamPersons,
  fetchVamVehicles,
  recordVamVehicleAccess,
} from '../../services/visitorApi';
import { VehicleFormModal } from './VamModals';
import { vamInputClass, vamPanelClass } from './VamShared';
import { formatPanelDateTime } from '../../utils/dateLocale';
import { useTabRefresh } from '../../hooks/useTabRefresh';

export const VamVehiclesPage: React.FC<{
  mode: 'records' | 'history';
  isEn: boolean;
  isLightMode: boolean;
}> = ({ mode, isEn, isLightMode }) => {
  const [metadata, setMetadata] = useState<VamMetadata | null>(null);
  const [persons, setPersons] = useState<VamPerson[]>([]);
  const [vehicles, setVehicles] = useState<VamVehicle[]>([]);
  const [events, setEvents] = useState<VamVisitEvent[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(null);

  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<VamVehicle | null>(null);

  const [accessModal, setAccessModal] = useState<{
    vehicle: VamVehicle;
    direction: 'entry' | 'exit';
  } | null>(null);
  const [buildingId, setBuildingId] = useState('');
  const [entranceId, setEntranceId] = useState('');
  const [observedPlate, setObservedPlate] = useState('');
  const [savingAccess, setSavingAccess] = useState(false);

  const showToast = (type: 'success' | 'warning' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const meta = await fetchVamMetadata();
      setMetadata(meta);
      if (mode === 'history') {
        const res = await fetchVamEvents({ vehicleOnly: true, search: search.trim() || undefined, limit: 200 });
        setEvents(res.events || []);
      } else {
        const [vehRes, perRes] = await Promise.all([
          fetchVamVehicles(search.trim() || undefined),
          fetchVamPersons().catch(() => ({ persons: [] })),
        ]);
        setVehicles(vehRes.vehicles || []);
        setPersons(perRes.persons || []);
      }
    } catch (err: any) {
      showToast('error', err?.message || (isEn ? 'Failed loading vehicle data.' : 'خطا در بارگذاری اطلاعات خودروها.'));
    } finally {
      setLoading(false);
    }
  }, [mode, search, isEn]);

  useEffect(() => {
    if (!search.trim()) {
      void load();
      return;
    }
    const t = setTimeout(() => void load(), 180);
    return () => clearTimeout(t);
  }, [load, search]);

  useTabRefresh(mode === 'history' ? 'vam-vehicle-history' : 'vam-vehicles', load);

  const openAccessModal = (vehicle: VamVehicle, direction: 'entry' | 'exit') => {
    const defaultBId = metadata?.buildings?.[0]?.id || '';
    setBuildingId(defaultBId);
    const vehicleEntrances = (metadata?.entrances || []).filter((e) => e.buildingId === defaultBId && e.supportsVehicle);
    setEntranceId(vehicleEntrances[0]?.id || '');
    setObservedPlate(vehicle.licensePlate);
    setAccessModal({ vehicle, direction });
  };

  const handleRecordAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessModal || !buildingId) return;
    setSavingAccess(true);
    try {
      const res = await recordVamVehicleAccess(accessModal.vehicle.id, {
        direction: accessModal.direction,
        buildingId,
        entranceId: entranceId || undefined,
        observedPlate: observedPlate.trim() || undefined,
      });
      setAccessModal(null);
      if (res.plateMismatch) {
        showToast(
          'warning',
          isEn
            ? 'Vehicle movement logged with a plate mismatch alert!'
            : 'تردد خودرو ثبت شد — هشدار عدم تطابق پلاک صادر گردید!'
        );
      } else {
        showToast('success', isEn ? 'Vehicle movement recorded.' : 'تردد خودرو با موفقیت ثبت شد.');
      }
      await load();
    } catch (err: any) {
      showToast('error', err?.message || (isEn ? 'Failed recording movement.' : 'خطا در ثبت تردد خودرو.'));
    } finally {
      setSavingAccess(false);
    }
  };

  const panelCls = vamPanelClass(isLightMode);
  const inputCls = vamInputClass(isLightMode);
  const canCreate = Boolean(metadata?.permissions?.['visitor_vehicle.create']);
  const canEdit = Boolean(metadata?.permissions?.['visitor_vehicle.edit']);

  const vehicleEntrances = (metadata?.entrances || []).filter(
    (e) => e.buildingId === buildingId && e.supportsVehicle
  );

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-5 py-4 space-y-4">
      <div className={`${panelCls} rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3`}>
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400">
            {mode === 'history' ? <History className="w-5 h-5" /> : <Car className="w-5 h-5" />}
          </div>
          <div>
            <h1 className="text-base font-bold">
              {mode === 'history'
                ? isEn ? 'Vehicle Access History' : 'تاریخچه تردد خودروها'
                : isEn ? 'Visitor Vehicle Records' : 'خودروهای مراجعان'}
            </h1>
            <p className={`text-xs ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
              {mode === 'history'
                ? isEn ? 'Vehicle entry/exit records and manual plate mismatch alerts.' : 'سوابق ورود و خروج خودروها و هشدارهای عدم تطابق پلاک.'
                : isEn ? 'Register visitor vehicles, parking authorization, and gate movements.' : 'ثبت خودرو، وضعیت مجوز پارکینگ و ثبت ورود/خروج خودرو.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {mode === 'records' && canCreate && (
            <button
              type="button"
              onClick={() => {
                setEditingVehicle(null);
                setVehicleModalOpen(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {isEn ? 'Register Vehicle' : 'ثبت خودرو جدید'}
            </button>
          )}
          <button
            type="button"
            onClick={() => void load()}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`p-3 rounded-xl border text-xs flex justify-between items-center ${
            toast.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
              : toast.type === 'warning'
              ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
              : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="cursor-pointer">×</button>
        </div>
      )}

      <div className={`${panelCls} rounded-2xl p-3`}>
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-3 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isEn ? 'Search license plate, model, or owner...' : 'جستجوی پلاک، مدل یا مالک خودرو...'}
            className={`${inputCls} ps-8`}
          />
        </div>
      </div>

      {mode === 'records' ? (
        <div className={`${panelCls} rounded-2xl overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className={isLightMode ? 'bg-slate-100 text-slate-700' : 'bg-white/5 text-slate-300'}>
                <tr>
                  <th className="px-3 py-2.5 text-start">{isEn ? 'Plate' : 'پلاک'}</th>
                  <th className="px-3 py-2.5 text-start">{isEn ? 'Vehicle' : 'مدل / رنگ'}</th>
                  <th className="px-3 py-2.5 text-start">{isEn ? 'Owner' : 'شخص مرتبط'}</th>
                  <th className="px-3 py-2.5 text-start">{isEn ? 'Parking' : 'مجوز پارکینگ'}</th>
                  <th className="px-3 py-2.5 text-start">{isEn ? 'Last Access' : 'آخرین تردد'}</th>
                  <th className="px-3 py-2.5 text-end">{isEn ? 'Actions' : 'عملیات'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {vehicles.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      {loading ? (isEn ? 'Loading...' : 'در حال بارگذاری...') : (isEn ? 'No vehicles registered.' : 'خودرویی ثبت نشده است.')}
                    </td>
                  </tr>
                ) : (
                  vehicles.map((v) => (
                    <tr key={v.id} className={isLightMode ? 'hover:bg-slate-50' : 'hover:bg-white/[0.03]'}>
                      <td className="px-3 py-2.5"><LicensePlateDisplay value={v.licensePlate} /></td>
                      <td className="px-3 py-2.5">{[v.makeModel, v.color].filter(Boolean).join(' · ') || '—'}</td>
                      <td className="px-3 py-2.5">{v.personName || '—'}</td>
                      <td className="px-3 py-2.5">
                        {v.parkingAuthorized ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                            <CheckCircle2 className="w-3 h-3" /> {isEn ? 'Authorized' : 'مجاز'}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-slate-500/20 text-slate-400 border border-slate-500/30 text-[10px] font-bold">
                            {isEn ? 'Not Authorized' : 'غیرمجاز'}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-400">
                        {v.lastAccessAt ? formatPanelDateTime(v.lastAccessAt, isEn) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-end whitespace-nowrap space-x-1.5 space-x-reverse">
                        <button
                          type="button"
                          onClick={() => openAccessModal(v, 'entry')}
                          className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <LogIn className="w-3 h-3" /> {isEn ? 'Entry' : 'ورود'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openAccessModal(v, 'exit')}
                          className="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <LogOut className="w-3 h-3" /> {isEn ? 'Exit' : 'خروج'}
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingVehicle(v);
                              setVehicleModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 inline-flex cursor-pointer"
                            title={isEn ? 'Edit' : 'ویرایش'}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className={`${panelCls} rounded-2xl overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className={isLightMode ? 'bg-slate-100 text-slate-700' : 'bg-white/5 text-slate-300'}>
                <tr>
                  <th className="px-3 py-2.5 text-start">{isEn ? 'Time' : 'زمان'}</th>
                  <th className="px-3 py-2.5 text-start">{isEn ? 'Event' : 'نوع رویداد'}</th>
                  <th className="px-3 py-2.5 text-start">{isEn ? 'Expected Plate' : 'پلاک ثبت‌شده'}</th>
                  <th className="px-3 py-2.5 text-start">{isEn ? 'Observed Plate' : 'پلاک مشاهده‌شده'}</th>
                  <th className="px-3 py-2.5 text-start">{isEn ? 'Building / Gate' : 'ساختمان / گیت'}</th>
                  <th className="px-3 py-2.5 text-start">{isEn ? 'Actor' : 'اپراتور'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {events.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      {loading ? (isEn ? 'Loading...' : 'در حال بارگذاری...') : (isEn ? 'No vehicle access logs yet.' : 'سابقه تردد خودرویی یافت نشد.')}
                    </td>
                  </tr>
                ) : (
                  events.map((ev) => (
                    <tr key={ev.id} className={isLightMode ? 'hover:bg-slate-50' : 'hover:bg-white/[0.03]'}>
                      <td className="px-3 py-2.5 font-mono text-[11px]">{formatPanelDateTime(ev.createdAt, isEn)}</td>
                      <td className="px-3 py-2.5">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          ev.plateMismatch
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                            : ev.eventType === 'vehicle_entry'
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                            : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
                        }`}>
                          {ev.plateMismatch ? (isEn ? 'Plate Mismatch' : 'عدم تطابق پلاک') : ev.eventType === 'vehicle_entry' ? (isEn ? 'Entry' : 'ورود') : (isEn ? 'Exit' : 'خروج')}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-mono">{ev.expectedPlate || '—'}</td>
                      <td className="px-3 py-2.5 font-mono">
                        <span className={ev.plateMismatch ? 'text-amber-300 font-bold inline-flex items-center gap-1' : ''}>
                          {ev.plateMismatch && <AlertTriangle className="w-3.5 h-3.5" />}
                          {ev.observedPlate || '—'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">{ev.buildingName || '—'}{ev.entranceName ? ` / ${ev.entranceName}` : ''}</td>
                      <td className="px-3 py-2.5 text-slate-400">{ev.actorName || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Record Vehicle Access Modal */}
      {accessModal && (
        <div className="fixed inset-0 z-[2100] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
          <form
            onSubmit={handleRecordAccess}
            className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${
              isLightMode ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-white/15 text-slate-100'
            }`}
          >
            <ModalHeader
              title={accessModal.direction === 'entry' ? (isEn ? 'Vehicle Entry' : 'ثبت ورود خودرو') : (isEn ? 'Vehicle Exit' : 'ثبت خروج خودرو')}
              subtitle={accessModal.vehicle.licensePlate}
              icon={<div className="p-2 rounded-xl bg-sky-500/20 text-sky-400 border border-sky-500/30"><Car className="w-4 h-4" /></div>}
              onClose={() => setAccessModal(null)}
              isLightMode={isLightMode}
              isEn={isEn}
            />
            <div className="p-5 space-y-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Building *' : 'ساختمان *'}</label>
                <select value={buildingId} onChange={(e) => setBuildingId(e.target.value)} className={inputCls} required>
                  {(metadata?.buildings || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
              {vehicleEntrances.length > 0 && (
                <div>
                  <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Vehicle Gate' : 'گیت خودرو'}</label>
                  <select value={entranceId} onChange={(e) => setEntranceId(e.target.value)} className={inputCls}>
                    {vehicleEntrances.map((en) => <option key={en.id} value={en.id}>{en.name}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Observed Plate (manual check)' : 'پلاک مشاهده‌شده'}</label>
                <LicensePlateInput
                  value={observedPlate}
                  onChange={setObservedPlate}
                  isEn={isEn}
                  isLightMode={isLightMode}
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-white/10 flex justify-end gap-2">
              <button type="button" onClick={() => setAccessModal(null)} className="px-3.5 py-2 rounded-xl bg-white/5 text-xs font-semibold cursor-pointer">
                {isEn ? 'Cancel' : 'انصراف'}
              </button>
              <button type="submit" disabled={savingAccess} className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
                {savingAccess ? (isEn ? 'Saving...' : 'در حال ثبت...') : (isEn ? 'Confirm' : 'تایید')}
              </button>
            </div>
          </form>
        </div>
      )}

      <VehicleFormModal
        isOpen={vehicleModalOpen}
        onClose={() => setVehicleModalOpen(false)}
        vehicleToEdit={editingVehicle}
        persons={persons}
        onSaved={() => void load()}
        isEn={isEn}
        isLightMode={isLightMode}
      />
    </div>
  );
};
