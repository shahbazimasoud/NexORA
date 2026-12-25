import React, { useEffect, useState, useCallback } from 'react';
import { Car, CalendarClock, Search, CheckCircle2, XCircle, LogIn, LogOut, RefreshCw, Plus, X } from 'lucide-react';
import { useLanguage } from '../../i18n';
import {
  actOnPrkReservation,
  createPrkReservation,
  fetchPrkEvents,
  fetchPrkMetadata,
  fetchPrkReservations,
  fetchPrkSpaces,
  recordPrkEvent,
  validatePrkVehicle,
} from '../../services/parkingApi';
import { PrkMetadata, PrkOccupancyEvent, PrkOccupancyStatus, PrkReservation, PrkSpace } from '../../types/parking';
import { PrkBadge, prkInputClass, prkPanelClass, PRK_OCCUPANCY_LABELS } from './PrkShared';
import { LocalizedDateInput } from '../common/LocalizedDateInput';
import { LicensePlateInput } from '../common/LicensePlateInput';
import { formatPanelDate, formatPanelDateTime, formatPanelTimeString } from '../../utils/dateLocale';
import { useTabRefresh } from '../../hooks/useTabRefresh';

interface Props {
  isLightMode: boolean;
}

export const PrkOperationsPage: React.FC<Props> = ({ isLightMode }) => {
  const { isEn } = useLanguage();
  const [tab, setTab] = useState<'gate' | 'occupancy' | 'reservations' | 'history'>('gate');
  const [meta, setMeta] = useState<PrkMetadata | null>(null);
  const [spaces, setSpaces] = useState<PrkSpace[]>([]);
  const [reservations, setReservations] = useState<PrkReservation[]>([]);
  const [events, setEvents] = useState<PrkOccupancyEvent[]>([]);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Gate Lookup
  const [plateQuery, setPlateQuery] = useState('');
  const [selectedAreaId, setSelectedAreaId] = useState('');
  const [selectedSpaceId, setSelectedSpaceId] = useState('');
  const [validation, setValidation] = useState<any | null>(null);

  // Reservation modal
  const [resModal, setResModal] = useState(false);
  const [resForm, setResForm] = useState({
    areaId: '',
    spaceId: '',
    personName: '',
    licensePlate: '',
    requestedDate: new Date().toISOString().slice(0, 10),
    startTime: '09:00',
    endTime: '17:00',
    parkingType: 'shared' as 'dedicated' | 'shared' | 'visitor' | 'ev_charging' | 'accessible',
    notes: '',
  });

  const load = useCallback(async () => {
    try {
      const [m, sp, rs, ev] = await Promise.all([
        fetchPrkMetadata(),
        fetchPrkSpaces(),
        fetchPrkReservations(),
        fetchPrkEvents(),
      ]);
      setMeta(m);
      setSpaces(sp.spaces);
      setReservations(rs.reservations);
      setEvents(ev.events);
      if (!selectedAreaId && m.areas[0]) setSelectedAreaId(m.areas[0].id);
      if (!resForm.areaId && m.areas[0]) setResForm((p) => ({ ...p, areaId: m.areas[0].id }));
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Load failed' });
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useTabRefresh('prk-operations', load);

  const handleValidate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await validatePrkVehicle({ plate: plateQuery, areaId: selectedAreaId || undefined });
      setValidation(res);
      if (res.assignedSpace) setSelectedSpaceId(res.assignedSpace.id);
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Validation failed' });
    }
  };

  const handleGateEvent = async (eventType: 'entry' | 'exit' | 'unauthorized_attempt') => {
    if (!selectedAreaId) { setMsg({ type: 'err', text: isEn ? 'Select parking area' : 'محدوده پارکینگ را انتخاب کنید' }); return; }
    try {
      await recordPrkEvent({
        eventType,
        areaId: selectedAreaId,
        spaceId: selectedSpaceId || undefined,
        licensePlate: plateQuery,
        personId: validation?.person?.id,
        personName: validation?.person?.fullName || validation?.permission?.personName || '',
        permissionId: validation?.permission?.id,
        assignmentId: validation?.assignment?.id,
        validationResult: eventType === 'unauthorized_attempt' ? 'denied' : validation?.authorized ? 'allowed' : 'warning',
        validationReason: validation?.reason || '',
      });
      setMsg({ type: 'ok', text: isEn ? `Recorded ${eventType.replace('_', ' ')}.` : 'رویداد پارکینگ ثبت شد.' });
      await load();
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Failed recording event' });
    }
  };

  const handleManualOccupancy = async (space: PrkSpace, status: PrkOccupancyStatus) => {
    try {
      await recordPrkEvent({
        eventType: 'manual_occupancy',
        areaId: space.areaId,
        spaceId: space.id,
        occupancyStatusAfter: status,
        occupancySource: 'manual_recorded',
        validationReason: 'Manual operational update',
      });
      setMsg({ type: 'ok', text: isEn ? `Space ${space.spaceNumber} updated to ${status}.` : `وضعیت اشغال ${space.spaceNumber} بروزرسانی شد.` });
      await load();
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Update failed' });
    }
  };

  const handleCreateRes = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createPrkReservation({ ...resForm, spaceId: resForm.spaceId || undefined });
      setResModal(false);
      setMsg({ type: 'ok', text: isEn ? 'Reservation created.' : 'رزرو ثبت شد.' });
      await load();
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Reservation failed' });
    }
  };

  return (
    <div className="space-y-4 animate-fadeIn">
      <div className={`p-4 rounded-2xl ${prkPanelClass(isLightMode)} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <Car className="w-5 h-5 text-sky-400" />
            {isEn ? 'Parking Operations' : 'عملیات پارکینگ، رزرو و تردد'}
          </h2>
          <p className="text-xs opacity-70">
            {isEn
              ? 'Manual/gate recorded operations — no automated barrier/LPR/sensor claim.'
              : 'ثبت عملیاتی دستی/گیت — بدون ادعای اتصال خودکار به راهبند، LPR یا سنسور.'}
          </p>
        </div>
        <button type="button" onClick={load} className="p-2 rounded-xl bg-white/5 border border-white/10 cursor-pointer"><RefreshCw className="w-4 h-4" /></button>
      </div>

      {msg && (
        <div className={`p-3 rounded-xl text-xs border ${msg.type === 'ok' ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-rose-500/15 border-rose-500/30 text-rose-300'}`}>
          {msg.text}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'gate', fa: 'ثبت ورود و خروج (گیت)', en: 'Gate Entry & Exit' },
          { id: 'occupancy', fa: 'اشغال ثبت‌شده فعلی', en: 'Current Occupancy' },
          { id: 'reservations', fa: 'رزروهای پارکینگ', en: 'Reservations' },
          { id: 'history', fa: 'تاریخچه تردد', en: 'Entry & Exit History' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as any)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${tab === t.id ? 'bg-sky-500/20 border-sky-500/40 text-sky-300' : prkPanelClass(isLightMode)}`}
          >
            {isEn ? t.en : t.fa}
          </button>
        ))}
      </div>

      {tab === 'gate' && (
        <div className={`p-5 rounded-2xl ${prkPanelClass(isLightMode)} space-y-4`}>
          <form onSubmit={handleValidate} className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <div>
                <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Parking Area' : 'محدوده پارکینگ'}</label>
                <select value={selectedAreaId} onChange={(e) => setSelectedAreaId(e.target.value)} className={prkInputClass(isLightMode)}>
                  {(meta?.areas || []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Space (Optional)' : 'فضای پارک (اختیاری)'}</label>
                <select value={selectedSpaceId} onChange={(e) => setSelectedSpaceId(e.target.value)} className={prkInputClass(isLightMode)}>
                  <option value="">{isEn ? 'Any / General Space' : 'فضای عمومی / اختیاری'}</option>
                  {spaces.filter((s) => !selectedAreaId || s.areaId === selectedAreaId).map((s) => (
                    <option key={s.id} value={s.id}>{s.spaceNumber} ({s.recordedOccupancyStatus})</option>
                  ))}
                </select>
              </div>
              <button type="submit" className="px-4 py-2.5 rounded-xl text-xs font-bold bg-sky-600 text-white flex items-center justify-center gap-1.5 cursor-pointer">
                <Search className="w-3.5 h-3.5" />
                {isEn ? 'Validate Vehicle' : 'بررسی مجوز خودرو'}
              </button>
            </div>
            <div>
              <label className="text-[11px] font-semibold block mb-1">{isEn ? 'License Plate' : 'شماره پلاک خودرو'}</label>
              <LicensePlateInput
                value={plateQuery}
                onChange={setPlateQuery}
                isEn={isEn}
                isLightMode={isLightMode}
                required
              />
            </div>
          </form>

          {validation && (
            <div className={`p-4 rounded-xl border space-y-2 text-xs ${validation.authorized ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-rose-500/10 border-rose-500/30'}`}>
              <div className="flex items-center gap-2 font-bold text-sm">
                {validation.authorized ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <XCircle className="w-4 h-4 text-rose-400" />}
                {validation.authorized ? (isEn ? 'Authorized Parking Entitlement' : 'دارای مجوز پارکینگ معتبر') : (isEn ? 'Not Authorized / Denied' : 'فاقد مجوز معتبر / ردشده')}
              </div>
              <div className="opacity-85">{validation.reason}</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-[11px]">
                <div><span className="opacity-60">{isEn ? 'Person:' : 'شخص:'}</span> {validation.person?.fullName || validation.permission?.personName || '-'}</div>
                <div><span className="opacity-60">{isEn ? 'Assigned Space:' : 'فضای اختصاصی:'}</span> {validation.assignedSpace?.spaceNumber || '-'}</div>
                <div><span className="opacity-60">{isEn ? 'Last Recorded:' : 'آخرین اشغال:'}</span> {validation.assignedSpace?.recordedOccupancyStatus || '-'}</div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => handleGateEvent('entry')} className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white flex items-center gap-1.5 cursor-pointer">
              <LogIn className="w-3.5 h-3.5" /> {isEn ? 'Register Entry' : 'ثبت ورود'}
            </button>
            <button type="button" onClick={() => handleGateEvent('exit')} className="px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 text-white flex items-center gap-1.5 cursor-pointer">
              <LogOut className="w-3.5 h-3.5" /> {isEn ? 'Register Exit' : 'ثبت خروج'}
            </button>
            <button type="button" onClick={() => handleGateEvent('unauthorized_attempt')} className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 text-white flex items-center gap-1.5 cursor-pointer">
              <XCircle className="w-3.5 h-3.5" /> {isEn ? 'Log Unauthorized Attempt' : 'ثبت تلاش غیرمجاز'}
            </button>
          </div>
        </div>
      )}

      {tab === 'occupancy' && (
        <div className={`p-4 rounded-2xl ${prkPanelClass(isLightMode)} overflow-x-auto`}>
          <table className="w-full text-xs">
            <thead>
              <tr className="opacity-65 border-b border-white/10">
                <th className="p-2 text-start">{isEn ? 'Space' : 'فضا'}</th>
                <th className="p-2 text-start">{isEn ? 'Area' : 'محدوده'}</th>
                <th className="p-2 text-start">{isEn ? 'Recorded Status' : 'وضعیت ثبت‌شده'}</th>
                <th className="p-2 text-start">{isEn ? 'Source' : 'منبع'}</th>
                <th className="p-2 text-start">{isEn ? 'Plate' : 'پلاک'}</th>
                <th className="p-2 text-end">{isEn ? 'Manual Update' : 'بروزرسانی دستی'}</th>
              </tr>
            </thead>
            <tbody>
              {spaces.map((s) => (
                <tr key={s.id} className="border-b border-white/5">
                  <td className="p-2 font-mono font-bold">{s.spaceNumber}</td>
                  <td className="p-2">{s.areaName}</td>
                  <td className="p-2"><PrkBadge value={s.recordedOccupancyStatus} map={PRK_OCCUPANCY_LABELS} isEn={isEn} /></td>
                  <td className="p-2 font-mono text-[10px] opacity-75">{s.occupancySource}</td>
                  <td className="p-2 font-mono">{s.lastOccupancyPlate || '-'}</td>
                  <td className="p-2 text-end">
                    <div className="inline-flex gap-1">
                      {(['available', 'occupied', 'reserved', 'unavailable'] as PrkOccupancyStatus[]).map((st) => (
                        <button key={st} type="button" onClick={() => handleManualOccupancy(s, st)} className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/15 border border-white/10 text-[10px] cursor-pointer">
                          {st}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'reservations' && (
        <div className={`p-4 rounded-2xl ${prkPanelClass(isLightMode)} space-y-3`}>
          <div className="flex justify-end">
            <button type="button" onClick={() => setResModal(true)} className="px-3 py-2 rounded-xl text-xs font-bold bg-amber-600 text-white flex items-center gap-1.5 cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> {isEn ? 'New Reservation' : 'رزرو جدید'}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="opacity-65 border-b border-white/10">
                  <th className="p-2 text-start">{isEn ? 'Ref' : 'مرجع'}</th>
                  <th className="p-2 text-start">{isEn ? 'Person' : 'شخص'}</th>
                  <th className="p-2 text-start">{isEn ? 'Area / Space' : 'محدوده / فضا'}</th>
                  <th className="p-2 text-start">{isEn ? 'Date & Window' : 'تاریخ و بازه'}</th>
                  <th className="p-2 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
                  <th className="p-2 text-end">{isEn ? 'Actions' : 'عملیات'}</th>
                </tr>
              </thead>
              <tbody>
                {reservations.length === 0 && (
                  <tr><td colSpan={6} className="p-6 text-center opacity-60">{isEn ? 'No reservations.' : 'رزروی ثبت نشده است.'}</td></tr>
                )}
                {reservations.map((r) => (
                  <tr key={r.id} className="border-b border-white/5">
                    <td className="p-2 font-mono">{r.referenceNo}</td>
                    <td className="p-2">{r.personName} {r.licensePlate ? `(${r.licensePlate})` : ''}</td>
                    <td className="p-2">{r.areaName} {r.spaceNumber ? `· ${r.spaceNumber}` : ''}</td>
                    <td className="p-2 font-mono text-[11px]">{formatPanelDate(r.requestedDate, isEn)} {formatPanelTimeString(r.startTime, isEn)}–{formatPanelTimeString(r.endTime, isEn)}</td>
                    <td className="p-2"><PrkBadge value={r.status} isEn={isEn} /></td>
                    <td className="p-2 text-end">
                      <div className="inline-flex gap-1">
                        {r.status === 'pending' && (
                          <button type="button" onClick={async () => { await actOnPrkReservation(r.id, 'approve'); load(); }} className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] cursor-pointer">{isEn ? 'Approve' : 'تایید'}</button>
                        )}
                        {(r.status === 'pending' || r.status === 'approved') && (
                          <button type="button" onClick={async () => { await actOnPrkReservation(r.id, 'cancel'); load(); }} className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] cursor-pointer">{isEn ? 'Cancel' : 'لغو'}</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className={`p-4 rounded-2xl ${prkPanelClass(isLightMode)} overflow-x-auto`}>
          <table className="w-full text-xs">
            <thead>
              <tr className="opacity-65 border-b border-white/10">
                <th className="p-2 text-start">{isEn ? 'Time' : 'زمان'}</th>
                <th className="p-2 text-start">{isEn ? 'Event' : 'نوع رویداد'}</th>
                <th className="p-2 text-start">{isEn ? 'Plate' : 'پلاک'}</th>
                <th className="p-2 text-start">{isEn ? 'Area / Space' : 'محدوده / فضا'}</th>
                <th className="p-2 text-start">{isEn ? 'Result' : 'نتیجه'}</th>
                <th className="p-2 text-start">{isEn ? 'By' : 'ثبت‌کننده'}</th>
              </tr>
            </thead>
            <tbody>
              {events.length === 0 && (
                <tr><td colSpan={6} className="p-6 text-center opacity-60">{isEn ? 'No events logged yet.' : 'رویدادی ثبت نشده است.'}</td></tr>
              )}
              {events.map((e) => (
                <tr key={e.id} className="border-b border-white/5">
                  <td className="p-2 font-mono text-[10px]">{formatPanelDateTime(e.eventTime, isEn)}</td>
                  <td className="p-2 font-semibold">{e.eventType}</td>
                  <td className="p-2 font-mono">{e.licensePlate || '-'}</td>
                  <td className="p-2">{e.areaName} {e.spaceNumber ? `· ${e.spaceNumber}` : ''}</td>
                  <td className="p-2"><span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${e.validationResult === 'denied' ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'}`}>{e.validationResult}</span></td>
                  <td className="p-2">{e.recordedByName || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {resModal && (
        <div className="fixed inset-0 z-[200] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleCreateRes} className={`w-full max-w-md rounded-2xl p-5 space-y-3 ${prkPanelClass(isLightMode)}`}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-1.5"><CalendarClock className="w-4 h-4 text-amber-400" /> {isEn ? 'New Parking Reservation' : 'ثبت رزرو پارکینگ'}</h3>
              <button type="button" onClick={() => setResModal(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-2.5">
              <select required value={resForm.areaId} onChange={(e) => setResForm({ ...resForm, areaId: e.target.value })} className={prkInputClass(isLightMode)}>
                {(meta?.areas || []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              <select value={resForm.spaceId} onChange={(e) => setResForm({ ...resForm, spaceId: e.target.value })} className={prkInputClass(isLightMode)}>
                <option value="">{isEn ? 'Shared Area Capacity (no fixed space)' : 'ظرفیت اشتراکی (بدون فضای ثابت)'}</option>
                {spaces.filter((s) => s.areaId === resForm.areaId).map((s) => <option key={s.id} value={s.id}>{s.spaceNumber} ({s.category})</option>)}
              </select>
              <input required placeholder={isEn ? 'Person Name' : 'نام شخص'} value={resForm.personName} onChange={(e) => setResForm({ ...resForm, personName: e.target.value })} className={prkInputClass(isLightMode)} />
              <div>
                <label className="text-[11px] font-semibold block mb-1">{isEn ? 'License Plate' : 'پلاک خودرو'}</label>
                <LicensePlateInput
                  value={resForm.licensePlate}
                  onChange={(v) => setResForm({ ...resForm, licensePlate: v })}
                  isEn={isEn}
                  isLightMode={isLightMode}
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <LocalizedDateInput isEn={isEn} required value={resForm.requestedDate} onChange={(v) => setResForm({ ...resForm, requestedDate: v })} className={prkInputClass(isLightMode)} />
                <input type="time" required value={resForm.startTime} onChange={(e) => setResForm({ ...resForm, startTime: e.target.value })} className={prkInputClass(isLightMode)} />
                <input type="time" required value={resForm.endTime} onChange={(e) => setResForm({ ...resForm, endTime: e.target.value })} className={prkInputClass(isLightMode)} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setResModal(false)} className="px-3 py-2 rounded-xl text-xs bg-white/5 cursor-pointer">{isEn ? 'Cancel' : 'انصراف'}</button>
              <button type="submit" className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-600 text-white cursor-pointer">{isEn ? 'Reserve' : 'ثبت رزرو'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
