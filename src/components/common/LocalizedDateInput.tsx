import React, { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';
import { useLanguage } from '../../i18n';
import {
  formatIsoDateFromParts,
  getJalaliMonthLength,
  getJalaliWeekdayIndex,
  gregorianToJalali,
  JALALI_MONTH_NAMES,
  JALALI_WEEKDAY_SHORT,
  jalaliToGregorian,
  toPersianDigits,
} from '../../utils/dateLocale';

export interface LocalizedDateInputProps {
  value: string;
  onChange: (value: string) => void;
  type?: 'date' | 'datetime-local';
  className?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  isEn?: boolean;
  'aria-label'?: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseIsoInput(raw: string, includeTime: boolean): {
  gy: number;
  gm: number;
  gd: number;
  hh: number;
  mm: number;
} | null {
  if (!raw) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(raw.trim());
  if (!m) return null;
  return {
    gy: Number(m[1]),
    gm: Number(m[2]),
    gd: Number(m[3]),
    hh: includeTime && m[4] ? Number(m[4]) : 0,
    mm: includeTime && m[5] ? Number(m[5]) : 0,
  };
}

export const LocalizedDateInput: React.FC<LocalizedDateInputProps> = ({
  value,
  onChange,
  type = 'date',
  className = '',
  placeholder,
  required,
  disabled,
  isEn: isEnProp,
  'aria-label': ariaLabel,
}) => {
  const { isEn: ctxIsEn } = useLanguage();
  const isEn = typeof isEnProp === 'boolean' ? isEnProp : ctxIsEn;
  const includeTime = type === 'datetime-local';

  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const now = new Date();
  const nowJ = gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const parsed = parseIsoInput(value, includeTime);
  const selectedJ = parsed ? gregorianToJalali(parsed.gy, parsed.gm, parsed.gd) : null;

  const [viewYear, setViewYear] = useState(selectedJ?.jy ?? nowJ.jy);
  const [viewMonth, setViewMonth] = useState(selectedJ?.jm ?? nowJ.jm);
  const [hour, setHour] = useState(parsed?.hh ?? now.getHours());
  const [minute, setMinute] = useState(parsed?.mm ?? now.getMinutes());

  useEffect(() => {
    if (open) {
      const p = parseIsoInput(value, includeTime);
      if (p) {
        const j = gregorianToJalali(p.gy, p.gm, p.gd);
        setViewYear(j.jy);
        setViewMonth(j.jm);
        setHour(p.hh);
        setMinute(p.mm);
      } else {
        const cur = new Date();
        const j = gregorianToJalali(cur.getFullYear(), cur.getMonth() + 1, cur.getDate());
        setViewYear(j.jy);
        setViewMonth(j.jm);
        setHour(cur.getHours());
        setMinute(cur.getMinutes());
      }
    }
  }, [open, value, includeTime]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  // English mode: native Gregorian date / datetime-local input
  if (isEn) {
    return (
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={className}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        aria-label={ariaLabel}
      />
    );
  }

  // Persian mode: Jalali (Shamsi) calendar picker emitting canonical ISO YYYY-MM-DD / YYYY-MM-DDTHH:mm
  const displayValue = selectedJ
    ? includeTime
      ? `${toPersianDigits(`${selectedJ.jy}/${pad2(selectedJ.jm)}/${pad2(selectedJ.jd)}`)} ${toPersianDigits(`${pad2(parsed?.hh ?? 0)}:${pad2(parsed?.mm ?? 0)}`)}`
      : toPersianDigits(`${selectedJ.jy}/${pad2(selectedJ.jm)}/${pad2(selectedJ.jd)}`)
    : '';

  const emitJalali = (jy: number, jm: number, jd: number, h = hour, m = minute) => {
    const g = jalaliToGregorian(jy, jm, jd);
    const isoDate = formatIsoDateFromParts(g.gy, g.gm, g.gd);
    onChange(includeTime ? `${isoDate}T${pad2(h)}:${pad2(m)}` : isoDate);
  };

  const handleDayClick = (jd: number) => {
    emitJalali(viewYear, viewMonth, jd);
    if (!includeTime) setOpen(false);
  };

  const shiftMonth = (delta: number) => {
    let ny = viewYear;
    let nm = viewMonth + delta;
    if (nm < 1) {
      nm = 12;
      ny -= 1;
    } else if (nm > 12) {
      nm = 1;
      ny += 1;
    }
    setViewYear(ny);
    setViewMonth(nm);
  };

  const monthLen = getJalaliMonthLength(viewYear, viewMonth);
  const startOffset = getJalaliWeekdayIndex(viewYear, viewMonth, 1);

  return (
    <div ref={rootRef} className="relative w-full">
      <div className="relative flex items-center">
        <input
          type="text"
          readOnly
          value={displayValue}
          required={required}
          disabled={disabled}
          aria-label={ariaLabel}
          placeholder={placeholder || (includeTime ? 'انتخاب تاریخ و ساعت شمسی' : 'انتخاب تاریخ شمسی')}
          onClick={() => !disabled && setOpen((v) => !v)}
          className={`${className} cursor-pointer pe-14`}
        />
        <div className="absolute end-2 flex items-center gap-1">
          {value && !disabled && !required && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
              }}
              className="p-0.5 rounded opacity-60 hover:opacity-100"
              title="پاک کردن"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={() => !disabled && setOpen((v) => !v)}
            className="p-0.5 rounded opacity-70 hover:opacity-100"
            title="تقویم شمسی"
          >
            <Calendar className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {open && (
        <div
          dir="rtl"
          className="absolute z-50 mt-1.5 w-64 rounded-2xl border border-slate-300/60 dark:border-white/15 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl p-3 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="p-1 rounded-lg hover:bg-slate-500/15"
              title="ماه قبل"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <div className="text-xs font-extrabold">
              {JALALI_MONTH_NAMES[viewMonth - 1]} {toPersianDigits(viewYear)}
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="p-1 rounded-lg hover:bg-slate-500/15"
              title="ماه بعد"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold opacity-65">
            {JALALI_WEEKDAY_SHORT.map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {Array.from({ length: startOffset }).map((_, i) => (
              <div key={`e-${i}`} />
            ))}
            {Array.from({ length: monthLen }).map((_, idx) => {
              const jd = idx + 1;
              const isSelected =
                selectedJ?.jy === viewYear && selectedJ?.jm === viewMonth && selectedJ?.jd === jd;
              const isToday =
                nowJ.jy === viewYear && nowJ.jm === viewMonth && nowJ.jd === jd;
              return (
                <button
                  key={jd}
                  type="button"
                  onClick={() => handleDayClick(jd)}
                  className={`h-7 rounded-lg text-[11px] font-semibold transition ${
                    isSelected
                      ? 'bg-sky-600 text-white'
                      : isToday
                        ? 'border border-sky-500/60 text-sky-500 hover:bg-sky-500/15'
                        : 'hover:bg-slate-500/15'
                  }`}
                >
                  {toPersianDigits(jd)}
                </button>
              );
            })}
          </div>

          {includeTime && (
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-500/20 text-xs">
              <span className="inline-flex items-center gap-1 opacity-75">
                <Clock className="w-3.5 h-3.5" />
                ساعت:
              </span>
              <div className="flex items-center gap-1" dir="ltr">
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={hour}
                  onChange={(e) => {
                    const h = Math.max(0, Math.min(23, Number(e.target.value) || 0));
                    setHour(h);
                    if (selectedJ) emitJalali(selectedJ.jy, selectedJ.jm, selectedJ.jd, h, minute);
                  }}
                  className="w-12 px-1.5 py-1 rounded-lg border border-slate-500/30 bg-transparent text-center text-xs"
                />
                <span>:</span>
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={minute}
                  onChange={(e) => {
                    const m = Math.max(0, Math.min(59, Number(e.target.value) || 0));
                    setMinute(m);
                    if (selectedJ) emitJalali(selectedJ.jy, selectedJ.jm, selectedJ.jd, hour, m);
                  }}
                  className="w-12 px-1.5 py-1 rounded-lg border border-slate-500/30 bg-transparent text-center text-xs"
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-500/20 text-[11px]">
            <button
              type="button"
              onClick={() => {
                const cur = new Date();
                const j = gregorianToJalali(cur.getFullYear(), cur.getMonth() + 1, cur.getDate());
                setViewYear(j.jy);
                setViewMonth(j.jm);
                emitJalali(j.jy, j.jm, j.jd, cur.getHours(), cur.getMinutes());
                if (!includeTime) setOpen(false);
              }}
              className="px-2 py-1 rounded-lg bg-sky-500/15 text-sky-400 font-bold hover:bg-sky-500/25"
            >
              امروز
            </button>
            <div className="flex gap-1">
              {value && !required && (
                <button
                  type="button"
                  onClick={() => {
                    onChange('');
                    setOpen(false);
                  }}
                  className="px-2 py-1 rounded-lg bg-slate-500/15 hover:bg-slate-500/25"
                >
                  پاک کردن
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="px-2 py-1 rounded-lg bg-emerald-600/20 text-emerald-400 font-bold hover:bg-emerald-600/30"
              >
                تایید
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
