/**
 * NEXORA Unified Calendar & Date Localization Rule
 * ------------------------------------------------
 * - Persian ('fa'): ALWAYS display & accept dates in Jalali (Solar Hijri / شمسی)
 * - English ('en'): ALWAYS display & accept dates in Gregorian (میلادی)
 * - Canonical storage / API format: ISO-8601 ('YYYY-MM-DD' or full ISO timestamp)
 */

export type CalendarLanguage = 'fa' | 'en';
export type CalendarSystem = 'jalali' | 'gregorian';

export const PANEL_CALENDAR_POLICY: Record<CalendarLanguage, CalendarSystem> = {
  fa: 'jalali',
  en: 'gregorian',
};

let currentPanelLanguage: CalendarLanguage = 'fa';

export function setActivePanelLanguage(lang: CalendarLanguage): void {
  currentPanelLanguage = lang === 'en' ? 'en' : 'fa';
}

export function getActivePanelLanguage(): CalendarLanguage {
  try {
    if (typeof document !== 'undefined') {
      const docLang = document.documentElement.lang;
      if (docLang === 'en' || docLang === 'fa') return docLang;
    }
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem('app_language');
      if (saved === 'en' || saved === 'fa') return saved;
    }
  } catch {}
  return currentPanelLanguage;
}

export function resolveIsEn(isEnOrLang?: boolean | CalendarLanguage): boolean {
  if (typeof isEnOrLang === 'boolean') return isEnOrLang;
  if (isEnOrLang === 'en') return true;
  if (isEnOrLang === 'fa') return false;
  return getActivePanelLanguage() === 'en';
}

export function getCalendarSystem(isEnOrLang?: boolean | CalendarLanguage): CalendarSystem {
  return resolveIsEn(isEnOrLang) ? 'gregorian' : 'jalali';
}

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

export function toLatinDigits(input: string): string {
  return String(input)
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

export const JALALI_MONTH_NAMES = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

// Saturday-first weekday labels (standard Iranian week)
export const JALALI_WEEKDAY_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

// Pure Gregorian <-> Jalali conversion (Borkowski / jalaali algorithm, zero deps)
const BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210,
  1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178,
];

function div(a: number, b: number): number {
  return Math.trunc(a / b);
}

function mod(a: number, b: number): number {
  return a - Math.trunc(a / b) * b;
}

function jalCal(jy: number): { leap: number; gy: number; march: number } {
  const bl = BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = BREAKS[0];
  let jump = 0;

  if (jy < jp || jy >= BREAKS[bl - 1]) {
    throw new Error(`Invalid Jalali year: ${jy}`);
  }

  for (let i = 1; i < bl; i += 1) {
    const jm = BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }

  let n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) {
    leapJ += 1;
  }

  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;

  if (jump - n < 6) {
    n = n - jump + div(jump + 4, 33) * 33;
  }
  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;

  return { leap, gy, march };
}

function g2d(gy: number, gm: number, gd: number): number {
  let d =
    div((gy + div(gm - 8, 6) + 100100) * 1461, 4) +
    div(153 * mod(gm + 9, 12) + 2, 5) +
    gd -
    34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

function d2g(jdn: number): { gy: number; gm: number; gd: number } {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

function j2d(jy: number, jm: number, jd: number): number {
  const r = jalCal(jy);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
}

function d2j(jdn: number): { jy: number; jm: number; jd: number } {
  const gy = d2g(jdn).gy;
  let jy = gy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f;
  let jm = 0;
  let jd = 0;

  if (k >= 0) {
    if (k <= 185) {
      jm = 1 + div(k, 31);
      jd = mod(k, 31) + 1;
      return { jy, jm, jd };
    }
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  jm = 7 + div(k, 30);
  jd = mod(k, 30) + 1;
  return { jy, jm, jd };
}

export function gregorianToJalali(gy: number, gm: number, gd: number): { jy: number; jm: number; jd: number } {
  return d2j(g2d(gy, gm, gd));
}

export function jalaliToGregorian(jy: number, jm: number, jd: number): { gy: number; gm: number; gd: number } {
  return d2g(j2d(jy, jm, jd));
}

export function isJalaliLeapYear(jy: number): boolean {
  return jalCal(jy).leap === 0;
}

export function getJalaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
}

/** Saturday=0 .. Friday=6 */
export function getJalaliWeekdayIndex(jy: number, jm: number, jd: number): number {
  const g = jalaliToGregorian(jy, jm, jd);
  const d = new Date(g.gy, g.gm - 1, g.gd);
  return (d.getDay() + 1) % 7;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseDateValue(value: string | Date | number | null | undefined): {
  date: Date;
  dateOnly: boolean;
  y: number;
  m: number;
  d: number;
} | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (dateOnlyMatch) {
      const y = Number(dateOnlyMatch[1]);
      const m = Number(dateOnlyMatch[2]);
      const d = Number(dateOnlyMatch[3]);
      const dt = new Date(y, m - 1, d);
      if (Number.isNaN(dt.getTime())) return null;
      return { date: dt, dateOnly: true, y, m, d };
    }
    const dt = new Date(trimmed);
    if (Number.isNaN(dt.getTime())) return null;
    return { date: dt, dateOnly: false, y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate() };
  }
  const dt = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(dt.getTime())) return null;
  return { date: dt, dateOnly: false, y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate() };
}

export function formatIsoDateFromParts(gy: number, gm: number, gd: number): string {
  return `${String(gy).padStart(4, '0')}-${pad2(gm)}-${pad2(gd)}`;
}

export function formatPanelDate(
  value: string | Date | number | null | undefined,
  isEnOrLang?: boolean | CalendarLanguage,
  fallback = '—'
): string {
  const parsed = parseDateValue(value);
  if (!parsed) return typeof value === 'string' && value.trim() ? value : fallback;
  const isEn = resolveIsEn(isEnOrLang);
  if (isEn) {
    return `${String(parsed.y).padStart(4, '0')}-${pad2(parsed.m)}-${pad2(parsed.d)}`;
  }
  const { jy, jm, jd } = gregorianToJalali(parsed.y, parsed.m, parsed.d);
  return toPersianDigits(`${jy}/${pad2(jm)}/${pad2(jd)}`);
}

export function formatPanelTime(
  value: string | Date | number | null | undefined,
  isEnOrLang?: boolean | CalendarLanguage,
  options?: { withSeconds?: boolean; fallback?: string }
): string {
  const parsed = parseDateValue(value);
  if (!parsed) return options?.fallback ?? '—';
  const hh = pad2(parsed.date.getHours());
  const mm = pad2(parsed.date.getMinutes());
  const ss = pad2(parsed.date.getSeconds());
  const str = options?.withSeconds ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`;
  return resolveIsEn(isEnOrLang) ? str : toPersianDigits(str);
}

export function formatPanelDateTime(
  value: string | Date | number | null | undefined,
  isEnOrLang?: boolean | CalendarLanguage,
  options?: { withSeconds?: boolean; fallback?: string }
): string {
  const parsed = parseDateValue(value);
  if (!parsed) return typeof value === 'string' && value.trim() ? value : options?.fallback ?? '—';
  if (parsed.dateOnly) {
    return formatPanelDate(value, isEnOrLang, options?.fallback ?? '—');
  }
  const isEn = resolveIsEn(isEnOrLang);
  const dStr = formatPanelDate(parsed.date, isEn);
  const tStr = formatPanelTime(parsed.date, isEn, { withSeconds: options?.withSeconds });
  return isEn ? `${dStr} ${tStr}` : `${dStr}، ${tStr}`;
}

/** Formats standalone time strings (e.g. "09:30" or "09:30:15") with Persian digits when in Persian mode. */
export function formatPanelTimeString(
  timeStr: string | null | undefined,
  isEnOrLang?: boolean | CalendarLanguage,
  fallback = '—'
): string {
  if (!timeStr) return fallback;
  const trimmed = String(timeStr).trim();
  if (!trimmed) return fallback;
  return resolveIsEn(isEnOrLang) ? toLatinDigits(trimmed) : toPersianDigits(trimmed);
}

/** Returns local calendar date in canonical ISO YYYY-MM-DD (avoids UTC day shift near midnight). */
export function getLocalIsoDate(date: Date = new Date()): string {
  return formatIsoDateFromParts(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

/** Returns local wall-clock time in HH:mm format. */
export function getLocalTimeString(date: Date = new Date()): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

