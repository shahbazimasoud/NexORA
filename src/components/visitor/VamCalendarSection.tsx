import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Car,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  RefreshCw,
  Users,
  Building2,
} from 'lucide-react';
import { VamMetadata, VamVisitRequest } from '../../types/visitor';
import { fetchVamMetadata, fetchVamRequests } from '../../services/visitorApi';
import { StatusBadge, vamInputClass, vamPanelClass } from './VamShared';
import { LicensePlateDisplay } from '../common/LicensePlateInput';
import {
  JALALI_MONTH_NAMES,
  JALALI_WEEKDAY_SHORT,
  formatIsoDateFromParts,
  formatPanelDate,
  formatPanelTimeString,
  getJalaliMonthLength,
  getJalaliWeekdayIndex,
  getLocalIsoDate,
  gregorianToJalali,
  jalaliToGregorian,
  toPersianDigits,
} from '../../utils/dateLocale';
import { useTabRefresh } from '../../hooks/useTabRefresh';

const GREGORIAN_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const GREGORIAN_WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const INACTIVE_VISIT_STATUSES = new Set(['rejected', 'cancelled', 'expired']);

interface DayCell {
  isoDate: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

interface DaySummary {
  totalActiveVisits: number;
  vehicleCount: number;
  withPlateCount: number;
  withoutPlateCount: number;
  visits: VamVisitRequest[];
}

function getInitialMonth(isEn: boolean): { year: number; month: number } {
  const now = new Date();
  if (isEn) {
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  }
  const j = gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
  return { year: j.jy, month: j.jm };
}

function visitHasVehicle(v: VamVisitRequest): boolean {
  return Boolean(v.hasVehicle || (v.vehiclePlate && v.vehiclePlate.trim()));
}

function visitHasPlate(v: VamVisitRequest): boolean {
  return Boolean(v.vehiclePlate && v.vehiclePlate.trim());
}

export const VamCalendarSection: React.FC<{
  isEn: boolean;
  isLightMode: boolean;
  metadata: VamMetadata | null;
  onNavigate?: (tab: string) => void;
  defaultBuildingId?: string;
  sectionId?: string;
}> = ({
  isEn,
  isLightMode,
  metadata,
  onNavigate,
  defaultBuildingId = 'all',
  sectionId,
}) => {
  const todayIso = useMemo(() => getLocalIsoDate(), []);
  const [monthState, setMonthState] = useState<{ year: number; month: number }>(() => getInitialMonth(isEn));
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [buildingId, setBuildingId] = useState<string>(defaultBuildingId || 'all');
  const [requests, setRequests] = useState<VamVisitRequest[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState<boolean>(false);
  const [pickerYear, setPickerYear] = useState<number>(() => getInitialMonth(isEn).year);
  const pickerRef = useRef<HTMLDivElement | null>(null);

  const currentRealMonth = useMemo(() => getInitialMonth(isEn), [isEn]);

  const yearOptions = useMemo(() => {
    const base = currentRealMonth.year;
    const min = Math.min(base - 10, monthState.year - 2, pickerYear - 2);
    const max = Math.max(base + 10, monthState.year + 2, pickerYear + 2);
    const list: number[] = [];
    for (let y = min; y <= max; y += 1) list.push(y);
    return list;
  }, [currentRealMonth.year, monthState.year, pickerYear]);

  useEffect(() => {
    if (!pickerOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPickerOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [pickerOpen]);

  // Sync month calendar system when language switches
  useEffect(() => {
    const parts = selectedDate.split('-').map(Number);
    if (parts.length === 3 && !parts.some(Number.isNaN)) {
      if (isEn) {
        setMonthState({ year: parts[0], month: parts[1] });
      } else {
        const j = gregorianToJalali(parts[0], parts[1], parts[2]);
        setMonthState({ year: j.jy, month: j.jm });
      }
    } else {
      setMonthState(getInitialMonth(isEn));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEn]);

  // Sync building filter if parent filter changes
  useEffect(() => {
    if (defaultBuildingId !== undefined) {
      setBuildingId(defaultBuildingId || 'all');
    }
  }, [defaultBuildingId]);

  const { cells, dateFrom, dateTo, monthTitle, weekdayLabels } = useMemo(() => {
    const { year, month } = monthState;
    const gridCells: DayCell[] = [];

    if (isEn) {
      const daysInMonth = new Date(year, month, 0).getDate();
      const firstWeekday = new Date(year, month - 1, 1).getDay(); // Sun=0..Sat=6
      for (let i = 0; i < firstWeekday; i += 1) {
        gridCells.push({ isoDate: `empty-start-${i}`, dayNumber: 0, inCurrentMonth: false });
      }
      for (let d = 1; d <= daysInMonth; d += 1) {
        gridCells.push({
          isoDate: formatIsoDateFromParts(year, month, d),
          dayNumber: d,
          inCurrentMonth: true,
        });
      }
      const trailing = (7 - (gridCells.length % 7)) % 7;
      for (let i = 0; i < trailing; i += 1) {
        gridCells.push({ isoDate: `empty-end-${i}`, dayNumber: 0, inCurrentMonth: false });
      }
      return {
        cells: gridCells,
        dateFrom: formatIsoDateFromParts(year, month, 1),
        dateTo: formatIsoDateFromParts(year, month, daysInMonth),
        monthTitle: `${GREGORIAN_MONTH_NAMES[month - 1]} ${year}`,
        weekdayLabels: GREGORIAN_WEEKDAY_SHORT,
      };
    }

    const daysInMonth = getJalaliMonthLength(year, month);
    const firstWeekday = getJalaliWeekdayIndex(year, month, 1); // Sat=0..Fri=6
    for (let i = 0; i < firstWeekday; i += 1) {
      gridCells.push({ isoDate: `empty-start-${i}`, dayNumber: 0, inCurrentMonth: false });
    }
    let firstIso = '';
    let lastIso = '';
    for (let d = 1; d <= daysInMonth; d += 1) {
      const g = jalaliToGregorian(year, month, d);
      const iso = formatIsoDateFromParts(g.gy, g.gm, g.gd);
      if (d === 1) firstIso = iso;
      if (d === daysInMonth) lastIso = iso;
      gridCells.push({
        isoDate: iso,
        dayNumber: d,
        inCurrentMonth: true,
      });
    }
    const trailing = (7 - (gridCells.length % 7)) % 7;
    for (let i = 0; i < trailing; i += 1) {
      gridCells.push({ isoDate: `empty-end-${i}`, dayNumber: 0, inCurrentMonth: false });
    }
    return {
      cells: gridCells,
      dateFrom: firstIso,
      dateTo: lastIso,
      monthTitle: `${JALALI_MONTH_NAMES[month - 1]} ${toPersianDigits(year)}`,
      weekdayLabels: JALALI_WEEKDAY_SHORT,
    };
  }, [monthState, isEn]);

  const loadMonthVisits = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchVamRequests({
        dateFrom,
        dateTo,
        buildingId: buildingId !== 'all' ? buildingId : undefined,
      });
      setRequests(res.requests || []);
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Failed loading calendar visits.' : 'خطا در بارگذاری اطلاعات تقویم ملاقات‌ها.'));
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, buildingId, isEn]);

  useEffect(() => {
    void loadMonthVisits();
  }, [loadMonthVisits]);

  useTabRefresh('vam-calendar', loadMonthVisits);

  const byDate = useMemo(() => {
    const map = new Map<string, DaySummary>();
    for (const req of requests) {
      const key = req.visitDate;
      if (!key) continue;
      let entry = map.get(key);
      if (!entry) {
        entry = {
          totalActiveVisits: 0,
          vehicleCount: 0,
          withPlateCount: 0,
          withoutPlateCount: 0,
          visits: [],
        };
        map.set(key, entry);
      }
      entry.visits.push(req);
      if (!INACTIVE_VISIT_STATUSES.has(req.status)) {
        entry.totalActiveVisits += 1;
        if (visitHasVehicle(req)) {
          entry.vehicleCount += 1;
          if (visitHasPlate(req)) {
            entry.withPlateCount += 1;
          } else {
            entry.withoutPlateCount += 1;
          }
        }
      }
    }
    return map;
  }, [requests]);

  const monthTotals = useMemo(() => {
    let activeVisits = 0;
    let vehicles = 0;
    let withPlate = 0;
    let withoutPlate = 0;
    byDate.forEach((d) => {
      activeVisits += d.totalActiveVisits;
      vehicles += d.vehicleCount;
      withPlate += d.withPlateCount;
      withoutPlate += d.withoutPlateCount;
    });
    return { activeVisits, vehicles, withPlate, withoutPlate };
  }, [byDate]);

  const selectedSummary: DaySummary = useMemo(() => {
    return (
      byDate.get(selectedDate) || {
        totalActiveVisits: 0,
        vehicleCount: 0,
        withPlateCount: 0,
        withoutPlateCount: 0,
        visits: [],
      }
    );
  }, [byDate, selectedDate]);

  const shiftMonth = (delta: number) => {
    setMonthState((prev) => {
      let nextMonth = prev.month + delta;
      let nextYear = prev.year;
      if (nextMonth > 12) {
        nextMonth = 1;
        nextYear += 1;
      } else if (nextMonth < 1) {
        nextMonth = 12;
        nextYear -= 1;
      }
      return { year: nextYear, month: nextMonth };
    });
  };

  const goToToday = () => {
    setMonthState(getInitialMonth(isEn));
    setSelectedDate(todayIso);
  };

  const formatNum = (n: number) => (isEn ? String(n) : toPersianDigits(n));

  const panelCls = vamPanelClass(isLightMode);
  const inputCls = vamInputClass(isLightMode);

  return (
    <section id={sectionId} className={`p-4 sm:p-5 rounded-2xl ${panelCls} space-y-4`}>
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-sm sm:text-base font-bold flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>
              {isEn
                ? 'Visits & Parking Reservation Calendar'
                : 'تقویم ملاقات‌ها و مدیریت فضای پارکینگ'}
            </span>
          </h2>
          <p className={`text-[11px] ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
            {isEn
              ? 'Check daily scheduled visits and vehicle counts to reserve sufficient parking spaces in advance.'
              : 'تعداد ملاقات‌ها و خودروهای هر روز را بررسی کنید تا حراست بتواند فضای پارکینگ موردنیاز را آزاد نگه دارد.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-44">
            <select
              value={buildingId}
              onChange={(e) => setBuildingId(e.target.value)}
              className={inputCls}
              aria-label={isEn ? 'Filter by building' : 'فیلتر ساختمان'}
            >
              <option value="all">{isEn ? 'All Authorized Buildings' : 'همه ساختمان‌های مجاز'}</option>
              {(metadata?.buildings || []).map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>

          <div ref={pickerRef} className="relative">
            <div
              className={`inline-flex items-center rounded-xl border overflow-hidden ${
                isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-white/[0.04] border-white/10'
              }`}
            >
              <button
                type="button"
                onClick={() => shiftMonth(isEn ? -1 : 1)}
                className="p-2 hover:bg-white/10 cursor-pointer"
                title={isEn ? 'Previous Month' : 'ماه بعد'}
              >
                {isEn ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPickerYear(monthState.year);
                  setPickerOpen((prev) => !prev);
                }}
                className={`px-3 py-1.5 text-xs font-bold min-w-[132px] text-center select-none inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  isLightMode ? 'hover:bg-slate-200/70' : 'hover:bg-white/10'
                }`}
                aria-expanded={pickerOpen}
                aria-haspopup="dialog"
                title={isEn ? 'Click to select month and year' : 'برای انتخاب ماه و سال کلیک کنید'}
              >
                <span>{monthTitle}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 opacity-70 transition-transform ${pickerOpen ? 'rotate-180' : ''}`}
                />
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(isEn ? 1 : -1)}
                className="p-2 hover:bg-white/10 cursor-pointer"
                title={isEn ? 'Next Month' : 'ماه قبل'}
              >
                {isEn ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              </button>
            </div>

            {pickerOpen && (
              <div
                role="dialog"
                aria-label={isEn ? 'Select month and year' : 'انتخاب ماه و سال'}
                className={`absolute top-full mt-2 end-0 z-50 w-72 rounded-2xl border shadow-2xl p-3 space-y-3 ${
                  isLightMode
                    ? 'bg-white border-slate-200 text-slate-900'
                    : 'bg-slate-900 border-white/15 text-slate-100'
                }`}
              >
                {/* Year selector */}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setPickerYear((y) => y + (isEn ? -1 : 1))}
                    className={`p-1.5 rounded-lg border cursor-pointer ${
                      isLightMode
                        ? 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                        : 'bg-white/5 border-white/10 hover:bg-white/10'
                    }`}
                    title={isEn ? 'Previous Year' : 'سال بعد'}
                  >
                    {isEn ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  </button>

                  <select
                    value={pickerYear}
                    onChange={(e) => setPickerYear(Number(e.target.value))}
                    className={`${inputCls} text-center font-bold font-mono flex-1 py-1`}
                    aria-label={isEn ? 'Year' : 'سال'}
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {formatNum(y)}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => setPickerYear((y) => y + (isEn ? 1 : -1))}
                    className={`p-1.5 rounded-lg border cursor-pointer ${
                      isLightMode
                        ? 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                        : 'bg-white/5 border-white/10 hover:bg-white/10'
                    }`}
                    title={isEn ? 'Next Year' : 'سال قبل'}
                  >
                    {isEn ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {/* Month grid */}
                <div className="grid grid-cols-3 gap-1.5">
                  {(isEn ? GREGORIAN_MONTH_NAMES : JALALI_MONTH_NAMES).map((name, idx) => {
                    const mNum = idx + 1;
                    const isActive = pickerYear === monthState.year && mNum === monthState.month;
                    const isRealCurrent = pickerYear === currentRealMonth.year && mNum === currentRealMonth.month;
                    return (
                      <button
                        key={name}
                        type="button"
                        onClick={() => {
                          setMonthState({ year: pickerYear, month: mNum });
                          setPickerOpen(false);
                        }}
                        className={`px-2 py-2 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                          isActive
                            ? 'bg-cyan-500 text-white border-cyan-400 shadow-sm'
                            : isRealCurrent
                            ? isLightMode
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-300 hover:border-cyan-400'
                              : 'bg-indigo-500/15 text-indigo-300 border-indigo-400/50 hover:border-cyan-400'
                            : isLightMode
                            ? 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-cyan-50 hover:border-cyan-300'
                            : 'bg-white/[0.04] text-slate-200 border-white/10 hover:bg-white/10 hover:border-cyan-400/50'
                        }`}
                      >
                        {isEn ? name.slice(0, 3) : name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={goToToday}
            className="px-3 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-xs font-bold cursor-pointer"
          >
            {isEn ? 'Today' : 'امروز'}
          </button>

          <button
            type="button"
            onClick={() => void loadMonthVisits()}
            disabled={loading}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 cursor-pointer disabled:opacity-50"
            title={isEn ? 'Refresh' : 'بروزرسانی'}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-cyan-400' : ''}`} />
          </button>
        </div>
      </div>

      {/* Month Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className={`p-3 rounded-xl border ${isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-white/[0.03] border-white/10'}`}>
          <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-cyan-400" />
            <span>{isEn ? 'Month Active Visits' : 'ملاقات‌های فعال ماه'}</span>
          </div>
          <div className="text-lg font-bold font-mono tabular-nums mt-0.5">{formatNum(monthTotals.activeVisits)}</div>
        </div>
        <div className={`p-3 rounded-xl border ${isLightMode ? 'bg-amber-50 border-amber-200' : 'bg-amber-500/10 border-amber-500/25'}`}>
          <div className="text-[11px] text-amber-400 flex items-center gap-1.5">
            <Car className="w-3.5 h-3.5" />
            <span>{isEn ? 'Month Vehicles (Parking)' : 'خودروهای ماه (پارکینگ)'}</span>
          </div>
          <div className="text-lg font-bold font-mono tabular-nums mt-0.5 text-amber-400">{formatNum(monthTotals.vehicles)}</div>
        </div>
        <div className={`p-3 rounded-xl border ${isLightMode ? 'bg-sky-50 border-sky-200' : 'bg-sky-500/10 border-sky-500/25'}`}>
          <div className="text-[11px] text-sky-400">{isEn ? 'With Plate' : 'دارای پلاک ثبت‌شده'}</div>
          <div className="text-lg font-bold font-mono tabular-nums mt-0.5 text-sky-400">{formatNum(monthTotals.withPlate)}</div>
        </div>
        <div className={`p-3 rounded-xl border ${isLightMode ? 'bg-orange-50 border-orange-200' : 'bg-orange-500/10 border-orange-500/25'}`}>
          <div className="text-[11px] text-orange-400">{isEn ? 'Without Plate' : 'خودرو بدون پلاک'}</div>
          <div className="text-lg font-bold font-mono tabular-nums mt-0.5 text-orange-400">{formatNum(monthTotals.withoutPlate)}</div>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{error}</div>
      )}

      {/* Main Split: Calendar Grid + Selected Day Details */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Calendar Grid */}
        <div className="xl:col-span-7 space-y-2">
          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold text-slate-400">
            {weekdayLabels.map((lbl) => (
              <div key={lbl} className="py-1">{lbl}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {cells.map((cell) => {
              if (!cell.inCurrentMonth) {
                return <div key={cell.isoDate} className="min-h-[76px] sm:min-h-[86px] rounded-xl opacity-20" />;
              }
              const stat = byDate.get(cell.isoDate);
              const isToday = cell.isoDate === todayIso;
              const isSelected = cell.isoDate === selectedDate;
              const hasVehicles = Boolean(stat && stat.vehicleCount > 0);
              const hasVisits = Boolean(stat && stat.totalActiveVisits > 0);

              return (
                <button
                  key={cell.isoDate}
                  type="button"
                  onClick={() => setSelectedDate(cell.isoDate)}
                  className={`min-h-[76px] sm:min-h-[86px] p-1.5 sm:p-2 rounded-xl border text-start flex flex-col justify-between transition cursor-pointer ${
                    isSelected
                      ? 'bg-cyan-500/15 border-cyan-400 ring-1 ring-cyan-400/50'
                      : isToday
                      ? isLightMode
                        ? 'bg-indigo-50 border-indigo-400'
                        : 'bg-indigo-500/10 border-indigo-400/60'
                      : hasVehicles
                      ? isLightMode
                        ? 'bg-amber-50/70 border-amber-200 hover:border-amber-400'
                        : 'bg-amber-500/[0.06] border-amber-500/25 hover:border-amber-400/60'
                      : isLightMode
                      ? 'bg-white border-slate-200 hover:border-cyan-400'
                      : 'bg-white/[0.02] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between w-full gap-1">
                    <span
                      className={`text-xs font-bold font-mono ${
                        isToday ? 'text-indigo-400' : isSelected ? 'text-cyan-300' : ''
                      }`}
                    >
                      {formatNum(cell.dayNumber)}
                    </span>
                    {isToday && (
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0" />
                    )}
                  </div>

                  <div className="space-y-1 w-full">
                    {hasVisits && (
                      <div
                        className={`flex items-center justify-between px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                          isLightMode ? 'bg-cyan-100 text-cyan-800' : 'bg-cyan-500/20 text-cyan-200'
                        }`}
                        title={isEn ? 'Active visits' : 'ملاقات‌های فعال'}
                      >
                        <Users className="w-2.5 h-2.5 shrink-0" />
                        <span className="font-mono">{formatNum(stat!.totalActiveVisits)}</span>
                      </div>
                    )}
                    {hasVehicles && (
                      <div
                        className={`flex items-center justify-between px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                          isLightMode ? 'bg-amber-200/80 text-amber-900' : 'bg-amber-500/25 text-amber-200'
                        }`}
                        title={isEn ? 'Vehicles needing parking' : 'خودرو (فضای پارکینگ موردنیاز)'}
                      >
                        <Car className="w-2.5 h-2.5 shrink-0" />
                        <span className="font-mono">{formatNum(stat!.vehicleCount)}</span>
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-cyan-500/25 border border-cyan-500/40 inline-block" />
              {isEn ? 'Scheduled visits' : 'تعداد ملاقات فعال'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-amber-500/25 border border-amber-500/40 inline-block" />
              {isEn ? 'Vehicles (reserve parking)' : 'تعداد خودرو (فضای پارکینگ آزاد)'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-indigo-400 inline-block" />
              {isEn ? 'Today' : 'امروز'}
            </span>
          </div>
        </div>

        {/* Selected Day Detail Panel */}
        <div
          className={`xl:col-span-5 rounded-2xl border p-4 space-y-3 ${
            isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-white/[0.03] border-white/10'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] text-slate-400">
                {isEn ? 'Selected Day Summary' : 'خلاصه روز انتخاب‌شده'}
              </div>
              <div className="text-sm font-bold flex items-center gap-2 mt-0.5">
                <span className="font-mono">{formatPanelDate(selectedDate, isEn)}</span>
                {selectedDate === todayIso && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    {isEn ? 'Today' : 'امروز'}
                  </span>
                )}
              </div>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('vam-today')}
                className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <span>{isEn ? 'Guard Gate' : 'گیت نگهبانی'}</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-2 gap-2">
            <div className={`p-2.5 rounded-xl border ${isLightMode ? 'bg-white border-slate-200' : 'bg-black/20 border-white/10'}`}>
              <div className="text-[10px] text-slate-400">{isEn ? 'Active Visits' : 'ملاقات‌های فعال'}</div>
              <div className="text-base font-bold font-mono">{formatNum(selectedSummary.totalActiveVisits)}</div>
            </div>
            <div className={`p-2.5 rounded-xl border ${isLightMode ? 'bg-amber-50 border-amber-200' : 'bg-amber-500/10 border-amber-500/30'}`}>
              <div className="text-[10px] text-amber-400">{isEn ? 'Parking Needed (Vehicles)' : 'پارکینگ موردنیاز (خودرو)'}</div>
              <div className="text-base font-bold font-mono text-amber-400">{formatNum(selectedSummary.vehicleCount)}</div>
            </div>
            <div className={`p-2.5 rounded-xl border ${isLightMode ? 'bg-sky-50 border-sky-200' : 'bg-sky-500/10 border-sky-500/25'}`}>
              <div className="text-[10px] text-sky-400">{isEn ? 'With Plate' : 'با پلاک'}</div>
              <div className="text-base font-bold font-mono text-sky-400">{formatNum(selectedSummary.withPlateCount)}</div>
            </div>
            <div className={`p-2.5 rounded-xl border ${isLightMode ? 'bg-orange-50 border-orange-200' : 'bg-orange-500/10 border-orange-500/25'}`}>
              <div className="text-[10px] text-orange-400">{isEn ? 'Without Plate' : 'بدون پلاک'}</div>
              <div className="text-base font-bold font-mono text-orange-400">{formatNum(selectedSummary.withoutPlateCount)}</div>
            </div>
          </div>

          <div className="space-y-2 max-h-[360px] overflow-y-auto pe-1">
            {selectedSummary.visits.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                {loading
                  ? isEn
                    ? 'Loading visits...'
                    : 'در حال بارگذاری...'
                  : isEn
                  ? 'No visits scheduled for this day.'
                  : 'هیچ ملاقاتی برای این روز ثبت نشده است.'}
              </div>
            ) : (
              selectedSummary.visits.map((v) => {
                const hasVeh = visitHasVehicle(v);
                const hasPlt = visitHasPlate(v);
                const isInactive = INACTIVE_VISIT_STATUSES.has(v.status);
                return (
                  <div
                    key={v.id}
                    className={`p-3 rounded-xl border space-y-2 text-xs ${
                      isInactive ? 'opacity-60' : ''
                    } ${
                      isLightMode ? 'bg-white border-slate-200' : 'bg-black/25 border-white/10'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold truncate">{v.personName}</div>
                        <div className="text-[10px] text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Clock className="w-3 h-3" />
                            {formatPanelTimeString(v.expectedArrival, isEn)} – {formatPanelTimeString(v.expectedDeparture, isEn)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Building2 className="w-3 h-3" />
                            {v.buildingName || '—'}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {isEn ? 'Host' : 'میزبان'}: {v.hostName}
                          {v.departmentName ? ` (${v.departmentName})` : ''}
                        </div>
                      </div>
                      <StatusBadge status={v.status} isEn={isEn} />
                    </div>

                    {hasVeh && (
                      <div className="pt-1.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold text-amber-400 inline-flex items-center gap-1">
                          <Car className="w-3 h-3" />
                          {isEn ? 'Vehicle / Parking Required' : 'دارای خودرو (نیازمند پارکینگ)'}
                        </span>
                        {hasPlt ? (
                          <LicensePlateDisplay value={v.vehiclePlate} />
                        ) : (
                          <span className="px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-500/35 text-amber-300 text-[10px] font-bold">
                            {isEn ? 'Has vehicle (no plate)' : 'خودرو دارد (پلاک ثبت نشده)'}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

export const VamCalendarPage: React.FC<{
  isEn: boolean;
  isLightMode: boolean;
  onNavigate?: (tab: string) => void;
}> = ({ isEn, isLightMode, onNavigate }) => {
  const [metadata, setMetadata] = useState<VamMetadata | null>(null);

  useEffect(() => {
    fetchVamMetadata()
      .then((res) => setMetadata(res))
      .catch(() => {});
  }, []);

  return (
    <div className="p-3 sm:p-5 md:p-6 space-y-4 max-w-[1600px] mx-auto animate-fadeIn">
      <VamCalendarSection
        isEn={isEn}
        isLightMode={isLightMode}
        metadata={metadata}
        onNavigate={onNavigate}
      />
    </div>
  );
};
