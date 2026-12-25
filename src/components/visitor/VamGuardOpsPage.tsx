import React, { useCallback, useEffect, useState } from 'react';
import {
  QrCode,
  LogIn,
  LogOut,
  Search,
  RefreshCw,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  CalendarPlus,
  Clock,
  History,
  Car,
  XCircle,
  Edit3,
} from 'lucide-react';
import { ModalHeader } from '../common/ModalHeader';
import { LicensePlateDisplay, LicensePlateInput } from '../common/LicensePlateInput';
import {
  VamAccessPass,
  VamMetadata,
  VamPerson,
  VamVisitEvent,
  VamVisitRequest,
} from '../../types/visitor';
import {
  fetchVamEvents,
  fetchVamMetadata,
  fetchVamPersons,
  fetchVamRequests,
  registerVamEntry,
  registerVamExit,
  verifyVamPass,
} from '../../services/visitorApi';
import { AccessPassModal, PersonFormModal, VisitRequestModal } from './VamModals';
import { StatusBadge, vamInputClass, vamPanelClass } from './VamShared';
import { formatPanelDateTime, formatPanelTime, formatPanelTimeString, getLocalIsoDate, toPersianDigits } from '../../utils/dateLocale';
import { useTabRefresh } from '../../hooks/useTabRefresh';

const EVENT_TYPE_LABELS: Record<string, { fa: string; en: string }> = {
  visitor_entry: { fa: 'ورود مراجع', en: 'Visitor Entry' },
  visitor_exit: { fa: 'خروج مراجع', en: 'Visitor Exit' },
  qr_validation_success: { fa: 'تایید کد QR', en: 'QR Validated' },
  qr_validation_failed: { fa: 'کد QR نامعتبر', en: 'QR Invalid' },
  unauthorized_attempt: { fa: 'تلاش غیرمجاز', en: 'Unauthorized Attempt' },
  restricted_access_attempt: { fa: 'تلاش فرد محدودشده', en: 'Restricted Attempt' },
  exceptional_access_granted: { fa: 'صدور مجوز استثنایی', en: 'Exception Granted' },
  exceptional_entry: { fa: 'ورود استثنایی', en: 'Exceptional Entry' },
  manual_correction: { fa: 'اصلاح دستی', en: 'Manual Correction' },
  vehicle_entry: { fa: 'ورود خودرو', en: 'Vehicle Entry' },
  vehicle_exit: { fa: 'خروج خودرو', en: 'Vehicle Exit' },
  plate_mismatch: { fa: 'عدم تطابق پلاک', en: 'Plate Mismatch' },
};

export const VamGuardOpsPage: React.FC<{
  mode: 'today' | 'inside' | 'history';
  isEn: boolean;
  isLightMode: boolean;
}> = ({ mode, isEn, isLightMode }) => {
  const [metadata, setMetadata] = useState<VamMetadata | null>(null);
  const [requests, setRequests] = useState<VamVisitRequest[]>([]);
  const [events, setEvents] = useState<VamVisitEvent[]>([]);
  const [persons, setPersons] = useState<VamPerson[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [buildingId, setBuildingId] = useState('all');
  const [eventTypeFilter, setEventTypeFilter] = useState('all');

  // QR verification state
  const [qrInput, setQrInput] = useState('');
  const [qrVerifying, setQrVerifying] = useState(false);
  const [qrResult, setQrResult] = useState<{
    valid: boolean;
    reason: string;
    message: string;
    operationalAction?: string | null;
    restrictionType?: string | null;
    request?: VamVisitRequest;
  } | null>(null);

  // Entry / Exit modal state
  const [actionModal, setActionModal] = useState<{
    type: 'entry' | 'exit';
    request: VamVisitRequest;
    qrToken?: string;
  } | null>(null);
  const [selectedEntranceId, setSelectedEntranceId] = useState('');
  const [observedPlate, setObservedPlate] = useState('');
  const [isManualCorrection, setIsManualCorrection] = useState(false);
  const [correctionNote, setCorrectionNote] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Modals for unscheduled visitor
  const [personModalOpen, setPersonModalOpen] = useState(false);
  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [defaultRequestPersonId, setDefaultRequestPersonId] = useState<string | undefined>(undefined);
  const [issuedPass, setIssuedPass] = useState<VamAccessPass | null>(null);

  // Toast feedback
  const [toast, setToast] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(null);

  const today = getLocalIsoDate();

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
        const evRes = await fetchVamEvents({
          eventType: eventTypeFilter,
          buildingId,
          search: search.trim() || undefined,
          limit: 200,
        });
        setEvents(evRes.events || []);
      } else {
        const [reqRes, perRes] = await Promise.all([
          fetchVamRequests({
            date: mode === 'today' ? today : undefined,
            status: mode === 'inside' ? 'checked_in' : undefined,
            buildingId: buildingId !== 'all' ? buildingId : undefined,
            search: search.trim() || undefined,
          }),
          fetchVamPersons().catch(() => ({ persons: [] })),
        ]);
        setRequests(reqRes.requests || []);
        setPersons(perRes.persons || []);
      }
    } catch (err: any) {
      showToast('error', err?.message || (isEn ? 'Failed loading operational data.' : 'خطا در بارگذاری اطلاعات.'));
    } finally {
      setLoading(false);
    }
  }, [mode, today, buildingId, eventTypeFilter, search, isEn]);

  useEffect(() => {
    if (!search.trim()) {
      void load();
      return;
    }
    const timer = setTimeout(() => void load(), 180);
    return () => clearTimeout(timer);
  }, [load, search]);

  useTabRefresh(mode === 'today' ? 'vam-today' : mode === 'inside' ? 'vam-inside' : 'vam-history', load);

  const handleVerifyQr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qrInput.trim()) return;
    setQrVerifying(true);
    setQrResult(null);
    try {
      const res = await verifyVamPass(qrInput.trim(), buildingId !== 'all' ? buildingId : undefined);
      setQrResult(res);
    } catch (err: any) {
      setQrResult({
        valid: false,
        reason: 'error',
        message: err?.message || (isEn ? 'Verification failed.' : 'اعتبارسنجی ناموفق بود.'),
      });
    } finally {
      setQrVerifying(false);
    }
  };

  const openActionModal = (type: 'entry' | 'exit', req: VamVisitRequest, qrToken?: string) => {
    setActionError(null);
    setActionModal({ type, request: req, qrToken });
    const bEntrances = (metadata?.entrances || []).filter((e) => e.buildingId === req.buildingId);
    setSelectedEntranceId(req.entranceId || bEntrances[0]?.id || '');
    setObservedPlate(req.vehiclePlate || '');
    setIsManualCorrection(false);
    setCorrectionNote('');
  };

  const submitEntryExit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModal) return;
    if (isManualCorrection && !correctionNote.trim()) {
      setActionError(isEn ? 'Please enter a reason for the manual correction.' : 'لطفاً علت اصلاح دستی را وارد کنید.');
      return;
    }
    setSubmittingAction(true);
    setActionError(null);
    try {
      if (actionModal.type === 'entry') {
        const res = await registerVamEntry({
          visitRequestId: actionModal.request.id,
          entranceId: selectedEntranceId || undefined,
          observedPlate: observedPlate.trim() || undefined,
          qrToken: actionModal.qrToken,
          isManualCorrection,
          correctionNote: correctionNote.trim() || undefined,
        });
        if (res.plateMismatch) {
          showToast(
            'warning',
            isEn
              ? 'Entry recorded with a vehicle plate mismatch alert!'
              : 'ورود ثبت شد — هشدار عدم تطابق پلاک خودرو صادر گردید!'
          );
        } else {
          showToast('success', isEn ? 'Visitor entry recorded successfully.' : 'ورود مراجع با موفقیت ثبت شد.');
        }
      } else {
        await registerVamExit({
          visitRequestId: actionModal.request.id,
          entranceId: selectedEntranceId || undefined,
          observedPlate: observedPlate.trim() || undefined,
          isManualCorrection,
          correctionNote: correctionNote.trim() || undefined,
        });
        showToast('success', isEn ? 'Visitor exit recorded successfully.' : 'خروج مراجع با موفقیت ثبت شد.');
      }
      setActionModal(null);
      setQrResult(null);
      setQrInput('');
      await load();
    } catch (err: any) {
      setActionError(err?.message || (isEn ? 'Operation failed.' : 'عملیات ناموفق بود.'));
    } finally {
      setSubmittingAction(false);
    }
  };

  const panelCls = vamPanelClass(isLightMode);
  const inputCls = vamInputClass(isLightMode);

  const canRegisterEntry = Boolean(metadata?.permissions?.['visit_entry.register']);
  const canRegisterExit = Boolean(metadata?.permissions?.['visit_exit.register']);
  const canCreatePerson = Boolean(metadata?.permissions?.['visitor.create']);
  const canUnscheduledVisit = canRegisterEntry;

  const pageTitle =
    mode === 'today'
      ? isEn ? "Today's Visits & Guard Gate" : 'ملاقات‌های امروز و گیت نگهبانی'
      : mode === 'inside'
      ? isEn ? 'People Currently Inside' : 'افراد حاضر در سازمان'
      : isEn ? 'Entry & Exit History' : 'تاریخچه ورود و خروج';

  const pageSubtitle =
    mode === 'today'
      ? isEn ? 'Verify QR passes, register entry/exit, and handle unscheduled visitors.' : 'اعتبارسنجی کد QR، ثبت ورود و خروج و پذیرش مراجعان بدون هماهنگی.'
      : mode === 'inside'
      ? isEn ? 'Live list of visitors currently checked in across authorized buildings.' : 'فهرست لحظه‌ای مراجعان حاضر در ساختمان‌های مجاز.'
      : isEn ? 'Complete immutable log of visitor movements, QR checks, denials, and corrections.' : 'سوابق کامل و غیرقابل‌تغییر تردد، بررسی‌های QR، ممانعت‌ها و اصلاحات دستی.';

  const availableEntrances = actionModal
    ? (metadata?.entrances || []).filter((e) => e.buildingId === actionModal.request.buildingId)
    : [];

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-5 py-4 space-y-4">
      {/* Header */}
      <div className={`${panelCls} rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3`}>
        <div className="flex items-center gap-3">
          <div className={`p-2.5 rounded-xl border ${
            mode === 'inside'
              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
              : mode === 'history'
              ? 'bg-indigo-500/15 border-indigo-500/30 text-indigo-400'
              : 'bg-cyan-500/15 border-cyan-500/30 text-cyan-400'
          }`}>
            {mode === 'inside' ? <Clock className="w-5 h-5" /> : mode === 'history' ? <History className="w-5 h-5" /> : <QrCode className="w-5 h-5" />}
          </div>
          <div>
            <h1 className="text-base font-bold">{pageTitle}</h1>
            <p className={`text-xs ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>{pageSubtitle}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {mode === 'today' && canUnscheduledVisit && metadata?.workflowConfigs?.[0]?.allowUnscheduledVisits !== false && (
            <button
              type="button"
              onClick={() => {
                setDefaultRequestPersonId(undefined);
                if (canCreatePerson) {
                  setPersonModalOpen(true);
                } else {
                  setRequestModalOpen(true);
                }
              }}
              className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              {isEn ? 'Unscheduled Visitor' : 'مراجع بدون هماهنگی'}
            </button>
          )}
          <button
            type="button"
            onClick={() => void load()}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 cursor-pointer"
            title={isEn ? 'Refresh' : 'بروزرسانی'}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            toast.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
              : toast.type === 'warning'
              ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
              : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="text-[11px] opacity-75 hover:opacity-100 cursor-pointer">×</button>
        </div>
      )}

      {/* QR Pass Verification Bar (Today's Visits only) */}
      {mode === 'today' && (
        <div className={`${panelCls} rounded-2xl p-4 space-y-3`}>
          <div className="flex items-center gap-2 text-xs font-bold">
            <QrCode className="w-4 h-4 text-cyan-400" />
            <span>{isEn ? 'QR Pass / Token Verification' : 'اعتبارسنجی کد QR / توکن تردد'}</span>
          </div>
          <form onSubmit={handleVerifyQr} className="flex flex-col sm:flex-row gap-2">
            <input
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              placeholder={isEn ? 'Scan or paste pass token (NX-...)...' : 'توکن کارت تردد (NX-...) را اسکن یا وارد کنید...'}
              className={`${inputCls} font-mono flex-1`}
            />
            <button
              type="submit"
              disabled={qrVerifying || !qrInput.trim()}
              className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
            >
              {qrVerifying ? (isEn ? 'Verifying...' : 'در حال بررسی...') : (isEn ? 'Verify Pass' : 'بررسی اعتبار')}
            </button>
          </form>

          {qrResult && (
            <div
              className={`p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                qrResult.valid
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-500/35 text-rose-200'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 font-bold">
                  {qrResult.valid ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
                  <span>{qrResult.message}</span>
                </div>
                {qrResult.request && (
                  <div className="text-[11px] opacity-90">
                    {qrResult.request.personName} · {qrResult.request.referenceCode} · {qrResult.request.buildingName}
                  </div>
                )}
                {/* Operational instruction only — confidential restriction reason is never returned or shown */}
                {qrResult.operationalAction && (
                  <div className="mt-1 px-2.5 py-1.5 rounded-lg bg-rose-950/50 border border-rose-400/40 text-amber-200 font-semibold flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                    <span>{isEn ? 'Operational Action: ' : 'اقدام عملیاتی: '}{qrResult.operationalAction}</span>
                  </div>
                )}
              </div>
              {qrResult.valid && qrResult.request && canRegisterEntry && qrResult.request.status !== 'checked_in' && (
                <button
                  type="button"
                  onClick={() => openActionModal('entry', qrResult.request!, qrInput.trim())}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  {isEn ? 'Register Entry' : 'ثبت ورود'}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Search & Filters */}
      <div className={`${panelCls} rounded-2xl p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5`}>
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-3 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isEn ? 'Search visitor, ref, host, plate...' : 'جستجوی مراجع، کد پیگیری، میزبان، پلاک...'}
            className={`${inputCls} ps-8`}
          />
        </div>
        <select value={buildingId} onChange={(e) => setBuildingId(e.target.value)} className={inputCls}>
          <option value="all">{isEn ? 'All Authorized Buildings' : 'همه ساختمان‌های مجاز'}</option>
          {(metadata?.buildings || []).map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
        {mode === 'history' ? (
          <select value={eventTypeFilter} onChange={(e) => setEventTypeFilter(e.target.value)} className={inputCls}>
            <option value="all">{isEn ? 'All Event Types' : 'همه رویدادها'}</option>
            {Object.entries(EVENT_TYPE_LABELS).map(([key, lbl]) => (
              <option key={key} value={key}>{isEn ? lbl.en : lbl.fa}</option>
            ))}
          </select>
        ) : (
          <div className={`flex items-center px-3 rounded-xl text-xs font-semibold ${isLightMode ? 'bg-slate-100 text-slate-700' : 'bg-white/5 text-slate-300'}`}>
            {isEn ? `${requests.length} record(s)` : `${requests.length} رکورد`}
          </div>
        )}
      </div>

      {/* Today's Parking Demand Summary Banner */}
      {mode === 'today' && (() => {
        const activeToday = requests.filter(
          (r) => r.status !== 'rejected' && r.status !== 'cancelled' && r.status !== 'expired'
        );
        const vehRequests = activeToday.filter(
          (r) => Boolean(r.hasVehicle || (r.vehiclePlate && r.vehiclePlate.trim()))
        );
        const withPlateCount = vehRequests.filter(
          (r) => Boolean(r.vehiclePlate && r.vehiclePlate.trim())
        ).length;
        const withoutPlateCount = vehRequests.length - withPlateCount;
        const fmt = (n: number) => (isEn ? String(n) : toPersianDigits(n));
        return (
          <div
            className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
              isLightMode
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
            }`}
          >
            <div className="flex items-center gap-2.5 text-xs font-bold">
              <div className="p-2 rounded-xl bg-amber-500/20 border border-amber-500/30 text-amber-400">
                <Car className="w-4 h-4" />
              </div>
              <div>
                <div>
                  {isEn
                    ? `${fmt(vehRequests.length)} vehicle(s) expected for today's visits`
                    : `${fmt(vehRequests.length)} خودرو برای ملاقات‌های امروز ثبت شده است`}
                </div>
                <div className={`text-[11px] font-normal ${isLightMode ? 'text-amber-800/80' : 'text-amber-200/80'}`}>
                  {isEn
                    ? 'Please reserve sufficient parking spaces for scheduled visitors.'
                    : 'لطفاً به همین تعداد فضای پارکینگ آزاد برای مراجعان امروز در نظر بگیرید.'}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
              <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-300">
                {isEn ? `${fmt(withPlateCount)} with plate` : `${fmt(withPlateCount)} دارای پلاک`}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-orange-500/15 border border-orange-500/30 text-orange-300">
                {isEn ? `${fmt(withoutPlateCount)} without plate` : `${fmt(withoutPlateCount)} بدون پلاک`}
              </span>
            </div>
          </div>
        );
      })()}

      {/* Main Content */}
      {mode === 'history' ? (
        <div className={`${panelCls} rounded-2xl overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className={isLightMode ? 'bg-slate-100 text-slate-700' : 'bg-white/5 text-slate-300'}>
                <tr>
                  <th className="px-3 py-2.5 text-start">{isEn ? 'Time' : 'زمان'}</th>
                  <th className="px-3 py-2.5 text-start">{isEn ? 'Event' : 'رویداد'}</th>
                  <th className="px-3 py-2.5 text-start">{isEn ? 'Visitor' : 'مراجع'}</th>
                  <th className="px-3 py-2.5 text-start">{isEn ? 'Building / Gate' : 'ساختمان / گیت'}</th>
                  <th className="px-3 py-2.5 text-start">{isEn ? 'Result' : 'نتیجه'}</th>
                  <th className="px-3 py-2.5 text-start">{isEn ? 'Details' : 'جزئیات'}</th>
                  <th className="px-3 py-2.5 text-start">{isEn ? 'Actor' : 'اپراتور'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {events.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      {loading ? (isEn ? 'Loading...' : 'در حال بارگذاری...') : (isEn ? 'No movement events found.' : 'رویدادی یافت نشد.')}
                    </td>
                  </tr>
                ) : (
                  events.map((ev) => {
                    const label = EVENT_TYPE_LABELS[ev.eventType] || { fa: ev.eventType, en: ev.eventType };
                    return (
                      <tr key={ev.id} className={isLightMode ? 'hover:bg-slate-50' : 'hover:bg-white/[0.03]'}>
                        <td className="px-3 py-2.5 font-mono text-[11px] whitespace-nowrap">
                          {formatPanelDateTime(ev.createdAt, isEn)}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span className="font-semibold">{isEn ? label.en : label.fa}</span>
                          {ev.isManualCorrection && (
                            <span className="ms-1.5 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-bold">
                              {isEn ? 'Manual' : 'دستی'}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-medium">{ev.personName || '—'}</div>
                          {ev.referenceCode && <div className="text-[10px] font-mono text-slate-400">{ev.referenceCode}</div>}
                        </td>
                        <td className="px-3 py-2.5 text-[11px]">
                          {ev.buildingName || '—'}
                          {ev.entranceName ? ` / ${ev.entranceName}` : ''}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              ev.result === 'success'
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                                : ev.result === 'warning'
                                ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                                : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                            }`}
                          >
                            {ev.result}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 max-w-xs">
                          <div className="truncate" title={ev.details || ''}>{ev.details || '—'}</div>
                          {ev.plateMismatch && (
                            <div className="text-[10px] text-amber-300 flex items-center gap-1 mt-0.5">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              {ev.expectedPlate} ≠ {ev.observedPlate}
                            </div>
                          )}
                          {ev.correctionNote && (
                            <div className="text-[10px] text-cyan-300 mt-0.5">
                              {isEn ? 'Note: ' : 'یادداشت: '}{ev.correctionNote}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-slate-400 whitespace-nowrap">
                          {ev.actorName || '—'}
                        </td>
                      </tr>
                    );
                  })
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
                  <th className="px-3 py-2.5 text-start">{isEn ? 'Ref / Time' : 'کد / زمان'}</th>
                  <th className="px-3 py-2.5 text-start">{isEn ? 'Visitor' : 'مراجع'}</th>
                  <th className="px-3 py-2.5 text-start">{isEn ? 'Host & Dept' : 'میزبان و واحد'}</th>
                  <th className="px-3 py-2.5 text-start">{isEn ? 'Building' : 'ساختمان'}</th>
                  <th className="px-3 py-2.5 text-start">{isEn ? 'Vehicle' : 'خودرو'}</th>
                  <th className="px-3 py-2.5 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
                  <th className="px-3 py-2.5 text-end">{isEn ? 'Actions' : 'عملیات'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {requests.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      {loading
                        ? (isEn ? 'Loading...' : 'در حال بارگذاری...')
                        : mode === 'inside'
                        ? (isEn ? 'No visitors currently checked in.' : 'در حال حاضر هیچ مراجعی داخل سازمان نیست.')
                        : (isEn ? 'No scheduled visits for today.' : 'ملاقاتی برای امروز ثبت نشده است.')}
                    </td>
                  </tr>
                ) : (
                  requests.map((req) => (
                    <tr key={req.id} className={isLightMode ? 'hover:bg-slate-50' : 'hover:bg-white/[0.03]'}>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="font-mono font-bold text-cyan-400">{req.referenceCode}</div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {formatPanelTimeString(req.expectedArrival, isEn)} – {formatPanelTimeString(req.expectedDeparture, isEn)}
                        </div>
                        {req.checkedInAt && (
                          <div className="text-[10px] text-emerald-400 font-mono">
                            {isEn ? 'IN' : 'ورود'}: {formatPanelTime(req.checkedInAt, isEn)}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold flex items-center gap-1.5">
                          <span>{req.personName}</span>
                          {req.isUnscheduled && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-bold">
                              {isEn ? 'Walk-in' : 'بدون هماهنگی'}
                            </span>
                          )}
                        </div>
                        {req.personCompany && <div className="text-[10px] text-slate-400">{req.personCompany}</div>}
                        {/* Operational warning ONLY — never shows confidential restriction reason */}
                        {req.hasActiveRestriction && (
                          <div className="mt-1 px-2 py-0.5 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-200 text-[10px] font-semibold inline-flex items-center gap-1">
                            <ShieldAlert className="w-3 h-3 shrink-0" />
                            <span>{req.restrictionAction || (isEn ? 'Restricted — contact supervisor' : 'دارای محدودیت — تماس با سرپرست')}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div>{req.hostName}</div>
                        <div className="text-[10px] text-slate-400">{req.departmentName || '—'}</div>
                      </td>
                      <td className="px-3 py-2.5">{req.buildingName || '—'}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px]">
                        {req.vehiclePlate ? (
                          <LicensePlateDisplay value={req.vehiclePlate} />
                        ) : req.hasVehicle ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-bold font-sans">
                            <Car className="w-3 h-3 shrink-0" />
                            {isEn ? 'Has vehicle (no plate)' : 'خودرو دارد (بدون پلاک)'}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusBadge status={req.status} isEn={isEn} />
                      </td>
                      <td className="px-3 py-2.5 text-end whitespace-nowrap space-x-1.5 space-x-reverse">
                        {canRegisterEntry && (req.status === 'approved' || (req.isUnscheduled && req.status === 'pending_approval')) && (
                          <button
                            type="button"
                            onClick={() => openActionModal('entry', req)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <LogIn className="w-3.5 h-3.5" />
                            {isEn ? 'Entry' : 'ورود'}
                          </button>
                        )}
                        {canRegisterExit && req.status === 'checked_in' && (
                          <button
                            type="button"
                            onClick={() => openActionModal('exit', req)}
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            {isEn ? 'Exit' : 'خروج'}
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
      )}

      {/* Entry / Exit Action Modal */}
      {actionModal && (
        <div className="fixed inset-0 z-[2100] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
          <form
            onSubmit={submitEntryExit}
            className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${
              isLightMode ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-white/15 text-slate-100'
            }`}
          >
            <ModalHeader
              title={
                actionModal.type === 'entry'
                  ? isEn ? 'Register Visitor Entry' : 'ثبت ورود مراجع'
                  : isEn ? 'Register Visitor Exit' : 'ثبت خروج مراجع'
              }
              subtitle={`${actionModal.request.personName} · ${actionModal.request.referenceCode}`}
              icon={
                <div className={`p-2 rounded-xl border ${
                  actionModal.type === 'entry'
                    ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                    : 'bg-indigo-500/20 text-indigo-400 border-indigo-500/30'
                }`}>
                  {actionModal.type === 'entry' ? <LogIn className="w-4 h-4" /> : <LogOut className="w-4 h-4" />}
                </div>
              }
              onClose={() => setActionModal(null)}
              isLightMode={isLightMode}
              isEn={isEn}
            />
            <div className="p-5 space-y-3">
              {actionError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{actionError}</div>
              )}
              {actionModal.request.hasActiveRestriction && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-amber-200 text-xs flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                  <div>
                    <div className="font-bold">{isEn ? 'Active Access Restriction' : 'هشدار محدودیت دسترسی'}</div>
                    <div>{actionModal.request.restrictionAction}</div>
                  </div>
                </div>
              )}
              {availableEntrances.length > 0 && (
                <div>
                  <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Gate / Entrance' : 'ورودی / گیت'}</label>
                  <select value={selectedEntranceId} onChange={(e) => setSelectedEntranceId(e.target.value)} className={inputCls}>
                    {availableEntrances.map((en) => (
                      <option key={en.id} value={en.id}>{en.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-[11px] font-semibold mb-1">
                  {isEn ? 'Observed Vehicle Plate (Optional)' : 'پلاک مشاهده‌شده خودرو (اختیاری)'}
                </label>
                <LicensePlateInput
                  value={observedPlate}
                  onChange={setObservedPlate}
                  isEn={isEn}
                  isLightMode={isLightMode}
                  placeholder={actionModal.request.vehiclePlate || 'e.g. 12A345-67'}
                />
                {actionModal.request.vehiclePlate && observedPlate.trim() && observedPlate.trim().toUpperCase() !== actionModal.request.vehiclePlate.toUpperCase() && (
                  <div className="mt-1 text-[11px] text-amber-300 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{isEn ? 'Plate differs from registered request plate!' : 'پلاک وارد شده با پلاک ثبت‌شده در درخواست مطابقت ندارد!'}</span>
                  </div>
                )}
              </div>
              <label className="flex items-center gap-2 text-xs cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={isManualCorrection}
                  onChange={(e) => setIsManualCorrection(e.target.checked)}
                  className="accent-amber-500"
                />
                <Edit3 className="w-3.5 h-3.5 text-amber-400" />
                <span>{isEn ? 'Mark as manual correction / delayed entry' : 'ثبت به عنوان اصلاح دستی / تاخیر در ثبت'}</span>
              </label>
              {isManualCorrection && (
                <div>
                  <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Correction Note *' : 'توضیح اصلاح دستی *'}</label>
                  <textarea
                    value={correctionNote}
                    onChange={(e) => setCorrectionNote(e.target.value)}
                    rows={2}
                    className={inputCls}
                    required
                  />
                </div>
              )}
            </div>
            <div className="px-5 py-3 border-t border-white/10 flex justify-end gap-2">
              <button type="button" onClick={() => setActionModal(null)} className="px-3.5 py-2 rounded-xl bg-white/5 text-xs font-semibold cursor-pointer">
                {isEn ? 'Cancel' : 'انصراف'}
              </button>
              <button
                type="submit"
                disabled={submittingAction}
                className={`px-4 py-2 rounded-xl text-white text-xs font-bold cursor-pointer disabled:opacity-50 ${
                  actionModal.type === 'entry' ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-indigo-600 hover:bg-indigo-500'
                }`}
              >
                {submittingAction
                  ? isEn ? 'Saving...' : 'در حال ثبت...'
                  : actionModal.type === 'entry'
                  ? isEn ? 'Confirm Entry' : 'تایید ورود'
                  : isEn ? 'Confirm Exit' : 'تایید خروج'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Unscheduled Visitor Modals: Register Person first, then open Unscheduled Visit modal */}
      <PersonFormModal
        isOpen={personModalOpen}
        onClose={() => setPersonModalOpen(false)}
        metadata={metadata}
        includeVisitRequestOption={false}
        onSaved={(person) => {
          setPersons((prev) => [person, ...prev.filter((p) => p.id !== person.id)]);
          setDefaultRequestPersonId(person.id);
          if (canUnscheduledVisit) setRequestModalOpen(true);
        }}
        onSelectExisting={(existing) => {
          setPersons((prev) => (prev.some((p) => p.id === existing.id) ? prev : [existing, ...prev]));
          setDefaultRequestPersonId(existing.id);
          if (canUnscheduledVisit) setRequestModalOpen(true);
        }}
        isEn={isEn}
        isLightMode={isLightMode}
      />

      <VisitRequestModal
        isOpen={requestModalOpen}
        onClose={() => setRequestModalOpen(false)}
        persons={persons}
        metadata={metadata}
        defaultPersonId={defaultRequestPersonId}
        isUnscheduled={true}
        onCreated={({ pass }) => {
          if (pass) setIssuedPass(pass);
          void load();
        }}
        isEn={isEn}
        isLightMode={isLightMode}
      />

      <AccessPassModal
        pass={issuedPass}
        onClose={() => setIssuedPass(null)}
        isEn={isEn}
        isLightMode={isLightMode}
      />
    </div>
  );
};
