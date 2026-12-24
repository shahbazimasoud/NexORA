import React, { useEffect, useState, useCallback } from 'react';
import {
  Car,
  ParkingSquare,
  KeyRound,
  CalendarClock,
  ShieldAlert,
  AlertTriangle,
  RefreshCw,
  ArrowRight,
  Info,
} from 'lucide-react';
import { useLanguage } from '../../i18n';
import { fetchPrkDashboard, fetchPrkMetadata } from '../../services/parkingApi';
import { PrkDashboardSummary, PrkMetadata } from '../../types/parking';
import { prkInputClass, prkPanelClass } from './PrkShared';

interface Props {
  isLightMode: boolean;
  onNavigate?: (tab: string) => void;
}

export const PrkDashboardPage: React.FC<Props> = ({ isLightMode, onNavigate }) => {
  const { isEn } = useLanguage();
  const [summary, setSummary] = useState<PrkDashboardSummary | null>(null);
  const [meta, setMeta] = useState<PrkMetadata | null>(null);
  const [buildingId, setBuildingId] = useState('all');
  const [areaId, setAreaId] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [m, d] = await Promise.all([
        fetchPrkMetadata(),
        fetchPrkDashboard({ buildingId, areaId }),
      ]);
      setMeta(m);
      setSummary(d.summary);
    } catch (err: any) {
      setError(err?.message || 'Error loading parking dashboard');
    } finally {
      setLoading(false);
    }
  }, [buildingId, areaId]);

  useEffect(() => { load(); }, [load]);

  const kpis = summary
    ? [
        { label: isEn ? 'Total Capacity' : 'ظرفیت کل', value: summary.totalCapacity, sub: isEn ? `${summary.spacesDefined} spaces defined` : `${summary.spacesDefined} جای پارک تعریف‌شده`, icon: ParkingSquare, cls: 'text-teal-400', tab: 'prk-areas' },
        { label: isEn ? 'Dedicated Spaces' : 'فضاهای اختصاصی', value: summary.dedicatedSpaces, sub: isEn ? `${summary.assignedSpaces} assigned (Concept B)` : `${summary.assignedSpaces} تخصیص فعال`, icon: KeyRound, cls: 'text-indigo-400', tab: 'prk-assignments' },
        { label: isEn ? 'General / Shared' : 'عمومی / اشتراکی', value: summary.generalSpaces, sub: isEn ? `${summary.visitorSpaces} visitor spaces` : `${summary.visitorSpaces} فضای مراجعان`, icon: Car, cls: 'text-sky-400', tab: 'prk-areas' },
        { label: isEn ? 'Recorded Occupied' : 'اشغال ثبت‌شده', value: summary.recordedOccupiedSpaces, sub: isEn ? `${summary.recordedAvailableSpaces} recorded available` : `${summary.recordedAvailableSpaces} آزاد ثبت‌شده`, icon: Car, cls: 'text-rose-400', tab: 'prk-operations' },
        { label: isEn ? 'Active Permissions' : 'مجوزهای فعال (استحقاق)', value: summary.activePermissions, sub: isEn ? `${summary.expiringPermissions} expiring (7d)` : `${summary.expiringPermissions} نزدیک انقضا`, icon: KeyRound, cls: 'text-emerald-400', tab: 'prk-permissions' },
        { label: isEn ? 'Visitor Permissions' : 'مجوز پارکینگ مراجعان', value: summary.visitorPermissionsActive, sub: isEn ? 'Linked to Visit Requests' : 'متصل به درخواست ملاقات', icon: Car, cls: 'text-cyan-400', tab: 'prk-permissions' },
        { label: isEn ? 'Active Reservations' : 'رزروهای فعال', value: summary.activeReservations, sub: isEn ? 'Does not guarantee occupancy' : 'تضمین اشغال فیزیکی نیست', icon: CalendarClock, cls: 'text-amber-400', tab: 'prk-operations' },
        { label: isEn ? 'Open Violations' : 'تخلفات باز', value: summary.openViolations, sub: isEn ? 'Require follow-up' : 'نیازمند پیگیری', icon: ShieldAlert, cls: 'text-rose-400', tab: 'prk-violations' },
      ]
    : [];

  return (
    <div className="space-y-4 animate-fadeIn">
      <div className={`p-4 rounded-2xl ${prkPanelClass(isLightMode)} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <ParkingSquare className="w-5 h-5 text-teal-400" />
            {isEn ? 'Parking Management Dashboard' : 'داشبورد مدیریت پارکینگ'}
          </h2>
          <p className="text-xs opacity-70 mt-0.5">
            {isEn
              ? 'Separation enforced: Entitlement (Permission) · Assignment (Space) · Recorded Occupancy'
              : 'تفکیک سه‌گانه: استحقاق استفاده (مجوز) · تخصیص فضا · وضعیت اشغال ثبت‌شده'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={buildingId} onChange={(e) => { setBuildingId(e.target.value); setAreaId('all'); }} className={`${prkInputClass(isLightMode)} !w-auto`}>
            <option value="all">{isEn ? 'All Buildings' : 'همه ساختمان‌ها'}</option>
            {(meta?.buildings || []).map((b) => (
              <option key={b.id} value={b.id}>{isEn ? b.name : b.nameFa || b.name}</option>
            ))}
          </select>
          <select value={areaId} onChange={(e) => setAreaId(e.target.value)} className={`${prkInputClass(isLightMode)} !w-auto`}>
            <option value="all">{isEn ? 'All Parking Areas' : 'همه محدوده‌های پارکینگ'}</option>
            {(meta?.areas || []).filter((a) => buildingId === 'all' || a.buildingId === buildingId).map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
          <button type="button" onClick={load} className="px-3 py-2 rounded-xl text-xs font-semibold bg-teal-500/15 text-teal-400 border border-teal-500/30 hover:bg-teal-500/25 flex items-center gap-1.5 cursor-pointer">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {isEn ? 'Refresh' : 'بروزرسانی'}
          </button>
        </div>
      </div>

      {/* Explicit Transparency Notice on Recorded vs Sensor Occupancy */}
      <div className={`p-3 rounded-xl border flex items-start gap-2.5 text-xs ${isLightMode ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-amber-500/10 border-amber-500/30 text-amber-200'}`}>
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
        <div>
          <span className="font-bold">
            {isEn ? 'Occupancy Source Transparency: ' : 'شفافیت منبع وضعیت اشغال: '}
          </span>
          {isEn
            ? `Occupancy counts reflect last recorded operational status from manual/gate logs (${summary?.manualRecordedCount ?? 0} manual/gate, ${summary?.sensorConfirmedCount ?? 0} sensor-confirmed). Assignments and reservations do not imply physical occupancy.`
            : `آمار اشغال بر اساس آخرین وضعیت عملیاتی ثبت‌شده از طریق گیت یا ثبت دستی است (${summary?.manualRecordedCount ?? 0} ثبت دستی/گیت و ${summary?.sensorConfirmedCount ?? 0} تاییدشده با سنسور). تخصیص یا رزرو به‌معنای اشغال فیزیکی واقعی نیست.`}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" />
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <button
              key={k.label}
              type="button"
              onClick={() => onNavigate?.(k.tab)}
              className={`p-4 rounded-2xl ${prkPanelClass(isLightMode)} text-start hover:border-teal-500/40 transition cursor-pointer group`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-semibold opacity-75">{k.label}</span>
                <Icon className={`w-4 h-4 ${k.cls}`} />
              </div>
              <div className="text-2xl font-extrabold tabular-nums">{k.value}</div>
              <div className="text-[10px] opacity-60 mt-1 flex items-center justify-between">
                <span>{k.sub}</span>
                <ArrowRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Three Separate Concepts Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className={`p-4 rounded-2xl ${prkPanelClass(isLightMode)}`}>
          <div className="text-xs font-bold text-emerald-400 mb-1">
            {isEn ? 'A. Entitlement (Permission)' : 'الف) استحقاق استفاده (مجوز)'}
          </div>
          <p className="text-[11px] opacity-75 leading-relaxed">
            {isEn
              ? 'Who is authorized to enter a parking area (employees, managers, or linked visitors). Having permission does not require a fixed space.'
              : 'مشخص می‌کند چه افرادی (پرسنل، مدیران یا مراجعان متصل به درخواست ملاقات) مجاز به ورود به محدوده پارکینگ هستند. داشتن مجوز به معنای فضای ثابت نیست.'}
          </p>
        </div>
        <div className={`p-4 rounded-2xl ${prkPanelClass(isLightMode)}`}>
          <div className="text-xs font-bold text-indigo-400 mb-1">
            {isEn ? 'B. Assignment (Space Allocation)' : 'ب) تخصیص فضا (جای پارک ثابت)'}
          </div>
          <p className="text-[11px] opacity-75 leading-relaxed">
            {isEn
              ? 'A dedicated space assigned exclusively to a person/vehicle with duplicate-active prevention and full history preservation.'
              : 'تخصیص یک جای پارک مشخص به فرد یا خودرو با جلوگیری از تخصیص تکراری فعال و حفظ کامل تاریخچه تخصیص‌ها و آزادسازی‌ها.'}
          </p>
        </div>
        <div className={`p-4 rounded-2xl ${prkPanelClass(isLightMode)}`}>
          <div className="text-xs font-bold text-rose-400 mb-1">
            {isEn ? 'C. Occupancy (Recorded Status)' : 'ج) اشغال (وضعیت ثبت‌شده)'}
          </div>
          <p className="text-[11px] opacity-75 leading-relaxed">
            {isEn
              ? 'Last operational status updated by gate entry/exit logs or authorized manual update—never inferred automatically from assignment.'
              : 'آخرین وضعیت ثبت‌شده از طریق تردد گیت یا به‌روزرسانی دستی مجاز؛ هرگز صرفاً بر اساس تخصیص یا رزرو به‌عنوان اشغال فیزیکی فرض نمی‌شود.'}
          </p>
        </div>
      </div>
    </div>
  );
};
