import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Globe2, X } from 'lucide-react';
import type { LicensePlateFormat } from '../../types';
import { loadGeneralSettings } from '../../services/settingsStorage';

export type { LicensePlateFormat };

export interface IranLetterOption {
  value: string;
  label: string;
  categoryFa: string;
  categoryEn: string;
  group: 'private' | 'special';
  bgClass: string;
  textClass: string;
  borderClass: string;
  bandClass: string;
  subLabel?: string;
  isProtocol?: boolean;
  isTemporary?: boolean;
  matchKeys?: string[];
}

// Exact private vehicle letters specified by user:
// ب، ج، د، س، ص، ط، ق، ل، م، ن، و، هـ، ی
export const IRAN_PRIVATE_LETTERS: IranLetterOption[] = [
  { value: 'ب', label: 'ب', categoryFa: 'شخصی', categoryEn: 'Private', group: 'private', bgClass: 'bg-white', textClass: 'text-slate-950', borderClass: 'border-slate-900', bandClass: 'bg-[#003399] text-white', matchKeys: ['ب', 'b'] },
  { value: 'ج', label: 'ج', categoryFa: 'شخصی', categoryEn: 'Private', group: 'private', bgClass: 'bg-white', textClass: 'text-slate-950', borderClass: 'border-slate-900', bandClass: 'bg-[#003399] text-white', matchKeys: ['ج', 'j'] },
  { value: 'د', label: 'د', categoryFa: 'شخصی', categoryEn: 'Private', group: 'private', bgClass: 'bg-white', textClass: 'text-slate-950', borderClass: 'border-slate-900', bandClass: 'bg-[#003399] text-white', matchKeys: ['د', 'd'] },
  { value: 'س', label: 'س', categoryFa: 'شخصی', categoryEn: 'Private', group: 'private', bgClass: 'bg-white', textClass: 'text-slate-950', borderClass: 'border-slate-900', bandClass: 'bg-[#003399] text-white', matchKeys: ['س', 's'] },
  { value: 'ص', label: 'ص', categoryFa: 'شخصی', categoryEn: 'Private', group: 'private', bgClass: 'bg-white', textClass: 'text-slate-950', borderClass: 'border-slate-900', bandClass: 'bg-[#003399] text-white', matchKeys: ['ص', 'c'] },
  { value: 'ط', label: 'ط', categoryFa: 'شخصی', categoryEn: 'Private', group: 'private', bgClass: 'bg-white', textClass: 'text-slate-950', borderClass: 'border-slate-900', bandClass: 'bg-[#003399] text-white', matchKeys: ['ط', 'x'] },
  { value: 'ق', label: 'ق', categoryFa: 'شخصی', categoryEn: 'Private', group: 'private', bgClass: 'bg-white', textClass: 'text-slate-950', borderClass: 'border-slate-900', bandClass: 'bg-[#003399] text-white', matchKeys: ['ق', 'q'] },
  { value: 'ل', label: 'ل', categoryFa: 'شخصی', categoryEn: 'Private', group: 'private', bgClass: 'bg-white', textClass: 'text-slate-950', borderClass: 'border-slate-900', bandClass: 'bg-[#003399] text-white', matchKeys: ['ل', 'l'] },
  { value: 'م', label: 'م', categoryFa: 'شخصی', categoryEn: 'Private', group: 'private', bgClass: 'bg-white', textClass: 'text-slate-950', borderClass: 'border-slate-900', bandClass: 'bg-[#003399] text-white', matchKeys: ['م', 'm'] },
  { value: 'ن', label: 'ن', categoryFa: 'شخصی', categoryEn: 'Private', group: 'private', bgClass: 'bg-white', textClass: 'text-slate-950', borderClass: 'border-slate-900', bandClass: 'bg-[#003399] text-white', matchKeys: ['ن', 'n'] },
  { value: 'و', label: 'و', categoryFa: 'شخصی', categoryEn: 'Private', group: 'private', bgClass: 'bg-white', textClass: 'text-slate-950', borderClass: 'border-slate-900', bandClass: 'bg-[#003399] text-white', matchKeys: ['و', 'v'] },
  { value: 'هـ', label: 'هـ', categoryFa: 'شخصی', categoryEn: 'Private', group: 'private', bgClass: 'bg-white', textClass: 'text-slate-950', borderClass: 'border-slate-900', bandClass: 'bg-[#003399] text-white', matchKeys: ['ه', 'هـ', 'h'] },
  { value: 'ی', label: 'ی', categoryFa: 'شخصی', categoryEn: 'Private', group: 'private', bgClass: 'bg-white', textClass: 'text-slate-950', borderClass: 'border-slate-900', bandClass: 'bg-[#003399] text-white', matchKeys: ['ی', 'ي', 'ى', 'y'] },
];

// Official special Iranian plate categories matching the user's reference chart
export const IRAN_SPECIAL_LETTERS: IranLetterOption[] = [
  { value: 'ت', label: 'ت', categoryFa: 'تاکسی', categoryEn: 'Taxi', group: 'special', bgClass: 'bg-[#facc15]', textClass: 'text-slate-950', borderClass: 'border-slate-900', bandClass: 'bg-[#003399] text-white', subLabel: 'TAXI', matchKeys: ['ت', 't'] },
  { value: 'ع', label: 'ع', categoryFa: 'عمومی', categoryEn: 'Public', group: 'special', bgClass: 'bg-[#facc15]', textClass: 'text-slate-950', borderClass: 'border-slate-900', bandClass: 'bg-[#003399] text-white', matchKeys: ['ع', 'e'] },
  { value: 'ک', label: 'ک', categoryFa: 'ادوات کشاورزی', categoryEn: 'Agricultural', group: 'special', bgClass: 'bg-[#facc15]', textClass: 'text-slate-950', borderClass: 'border-slate-900', bandClass: 'bg-[#003399] text-white', matchKeys: ['ک', 'ك', 'k'] },
  { value: 'الف', label: 'الف', categoryFa: 'دولتی', categoryEn: 'Government', group: 'special', bgClass: 'bg-[#dc2626]', textClass: 'text-white', borderClass: 'border-red-950', bandClass: 'bg-[#003399] text-white', matchKeys: ['ا', 'آ', 'الف', 'a'] },
  { value: 'تشریفات', label: 'تشریفات', categoryFa: 'تشریفات', categoryEn: 'Protocol', group: 'special', bgClass: 'bg-[#dc2626]', textClass: 'text-white', borderClass: 'border-red-950', bandClass: 'bg-[#003399] text-white', subLabel: 'PROTOCOL', isProtocol: true },
  { value: 'پ', label: 'پ', categoryFa: 'ناجا (پلیس)', categoryEn: 'Police (NAJA)', group: 'special', bgClass: 'bg-[#14532d]', textClass: 'text-white', borderClass: 'border-emerald-950', bandClass: 'bg-[#003399] text-white', matchKeys: ['پ', 'p'] },
  { value: 'ث', label: 'ث', categoryFa: 'سپاه پاسداران', categoryEn: 'IRGC (Sepah)', group: 'special', bgClass: 'bg-[#14532d]', textClass: 'text-white', borderClass: 'border-emerald-950', bandClass: 'bg-[#003399] text-white', matchKeys: ['ث', 'w'] },
  { value: 'ف', label: 'ف', categoryFa: 'ستاد کل نیروهای مسلح', categoryEn: 'Armed Forces', group: 'special', bgClass: 'bg-[#1d4ed8]', textClass: 'text-white', borderClass: 'border-blue-950', bandClass: 'bg-[#002878] text-white', matchKeys: ['ف', 'f'] },
  { value: 'ز', label: 'ز', categoryFa: 'وزارت دفاع', categoryEn: 'Ministry of Defense', group: 'special', bgClass: 'bg-[#1d4ed8]', textClass: 'text-white', borderClass: 'border-blue-950', bandClass: 'bg-[#002878] text-white', matchKeys: ['ز', 'z'] },
  { value: 'ش', label: 'ش', categoryFa: 'ارتش', categoryEn: 'Army', group: 'special', bgClass: 'bg-[#d8c8a2]', textClass: 'text-slate-950', borderClass: 'border-stone-800', bandClass: 'bg-[#003399] text-white', matchKeys: ['ش', 'r'] },
  { value: 'D', label: 'D', categoryFa: 'سیاسی / دیپلمات', categoryEn: 'Diplomatic', group: 'special', bgClass: 'bg-[#7dd3fc]', textClass: 'text-slate-950', borderClass: 'border-sky-900', bandClass: 'bg-[#003399] text-white', matchKeys: ['D'] },
  { value: 'S', label: 'S', categoryFa: 'سرویس / خدمت', categoryEn: 'Service Staff', group: 'special', bgClass: 'bg-[#7dd3fc]', textClass: 'text-slate-950', borderClass: 'border-sky-900', bandClass: 'bg-[#003399] text-white', matchKeys: ['S'] },
  { value: 'گ', label: 'گ', categoryFa: 'گذر موقت', categoryEn: 'Temporary Import', group: 'special', bgClass: 'bg-white', textClass: 'text-slate-950', borderClass: 'border-slate-900', bandClass: 'bg-[#003399] text-white', isTemporary: true, matchKeys: ['گ', 'g'] },
];

export const ALL_IRAN_LETTERS: IranLetterOption[] = [
  ...IRAN_PRIVATE_LETTERS,
  ...IRAN_SPECIAL_LETTERS,
];

export const PLATE_FORMAT_OPTIONS: Array<{
  id: LicensePlateFormat;
  labelFa: string;
  labelEn: string;
  shortLabel: string;
  bandCode?: string;
  placeholder: string;
}> = [
  { id: 'iran', labelFa: 'ایران (ملی و خاص)', labelEn: 'Iran (National & Official)', shortLabel: 'IR', bandCode: 'IR', placeholder: '12ب345-67' },
  { id: 'eu', labelFa: 'اروپا (EU)', labelEn: 'Europe (EU)', shortLabel: 'EU', bandCode: 'EU', placeholder: 'AB 123 CD' },
  { id: 'de', labelFa: 'آلمان (DE)', labelEn: 'Germany (DE)', shortLabel: 'DE', bandCode: 'D', placeholder: 'B MW 1234' },
  { id: 'uk', labelFa: 'انگلیس (UK)', labelEn: 'United Kingdom (UK)', shortLabel: 'UK', bandCode: 'UK', placeholder: 'AB12 CDE' },
  { id: 'us', labelFa: 'آمریکا (USA)', labelEn: 'United States (US)', shortLabel: 'US', placeholder: '7ABC123' },
  { id: 'tr', labelFa: 'ترکیه (TR)', labelEn: 'Turkey (TR)', shortLabel: 'TR', bandCode: 'TR', placeholder: '34 ABC 123' },
  { id: 'ae', labelFa: 'امارات (UAE)', labelEn: 'UAE', shortLabel: 'UAE', bandCode: 'UAE', placeholder: 'A 12345' },
  { id: 'custom', labelFa: 'متنی آزاد (سایر کشورها)', labelEn: 'Free Text (Other)', shortLabel: 'TXT', placeholder: 'e.g. 12A345-67' },
];

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function toEnglishDigits(input: string): string {
  let out = input;
  PERSIAN_DIGITS.forEach((d, i) => { out = out.split(d).join(String(i)); });
  ARABIC_DIGITS.forEach((d, i) => { out = out.split(d).join(String(i)); });
  return out;
}

export function toPersianDigits(input: string): string {
  return toEnglishDigits(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

function getIranLetterOption(letter: string): IranLetterOption {
  const normalized = (letter || 'ب').replace(/ي/g, 'ی').replace(/ى/g, 'ی').replace(/ك/g, 'ک');
  return (
    ALL_IRAN_LETTERS.find(
      (opt) =>
        opt.value === normalized ||
        (normalized === 'ه' && opt.value === 'هـ') ||
        (normalized === 'ا' && opt.value === 'الف')
    ) || IRAN_PRIVATE_LETTERS[0]
  );
}

function matchLetterByKey(key: string): IranLetterOption | null {
  if (!key || key.length > 3) return null;
  if (key === 'D') return IRAN_SPECIAL_LETTERS.find((l) => l.value === 'D') || null;
  if (key === 'S') return IRAN_SPECIAL_LETTERS.find((l) => l.value === 'S') || null;
  const lower = key.toLowerCase();
  const normalized = lower === 'ي' || lower === 'ى' ? 'ی' : lower === 'ك' ? 'ک' : lower;
  return (
    ALL_IRAN_LETTERS.find((l) =>
      (l.matchKeys || []).some((mk) => mk === key || mk.toLowerCase() === normalized)
    ) || null
  );
}

export interface ParsedIranPlate {
  isProtocol: boolean;
  p1: string;      // 2 digits
  letter: string;  // Iranian letter or D/S/الف/تشریفات
  p2: string;      // 3 digits (or 4-5 digits when protocol)
  city: string;    // 2 digits
}

export function parseIranPlate(raw: string): ParsedIranPlate {
  const cleaned = toEnglishDigits(String(raw || ''))
    .replace(/ي/g, 'ی')
    .replace(/ى/g, 'ی')
    .replace(/ك/g, 'ک')
    .trim();

  if (!cleaned) {
    return { isProtocol: false, p1: '', letter: 'ب', p2: '', city: '' };
  }

  // Protocol plate: "PROTOCOL-13901" or "تشریفات 13901"
  const protoMatch = /(?:protocol|تشریفات)\s*[-:]?\s*(\d{1,5})/i.exec(cleaned);
  if (protoMatch) {
    return { isProtocol: true, p1: '', letter: 'تشریفات', p2: protoMatch[1], city: '' };
  }

  // Standard Iranian plate: 2 digits + letter(s) + 3 digits + optional Iran/dash + 2 digits
  const m = /^(\d{1,2})\s*(الف|هـ|ه|[^\d\s-]+)\s*(\d{1,3})\s*(?:ایران|ir|iran|-|\/|\s)*(\d{0,2})$/i.exec(cleaned);
  if (m) {
    const rawLetter = m[2] === 'ه' ? 'هـ' : m[2] === 'ا' ? 'الف' : m[2];
    const opt = ALL_IRAN_LETTERS.find(
      (l) => l.value === rawLetter || l.value.toLowerCase() === rawLetter.toLowerCase()
    );
    return {
      isProtocol: false,
      p1: m[1].slice(0, 2),
      letter: opt ? opt.value : 'ب',
      p2: m[3].slice(0, 3),
      city: (m[4] || '').slice(0, 2),
    };
  }

  // Partial fallback: pull digits/letter softly
  const digits = cleaned.replace(/[^\d]/g, '');
  const letterMatch = /(الف|هـ|ه|[آابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهیDS])/i.exec(cleaned);
  const opt = letterMatch ? matchLetterByKey(letterMatch[1]) : null;
  return {
    isProtocol: false,
    p1: digits.slice(0, 2),
    letter: opt ? opt.value : 'ب',
    p2: digits.slice(2, 5),
    city: digits.slice(5, 7),
  };
}

export function formatIranPlateValue(state: ParsedIranPlate): string {
  if (state.isProtocol || state.letter === 'تشریفات') {
    const num = toEnglishDigits(state.p2).replace(/[^\d]/g, '').slice(0, 5);
    return num ? `PROTOCOL-${num}` : '';
  }
  const p1 = toEnglishDigits(state.p1).replace(/[^\d]/g, '').slice(0, 2);
  const p2 = toEnglishDigits(state.p2).replace(/[^\d]/g, '').slice(0, 3);
  const city = toEnglishDigits(state.city).replace(/[^\d]/g, '').slice(0, 2);
  if (!p1 && !p2 && !city) return '';
  const base = `${p1}${state.letter || 'ب'}${p2}`;
  return city ? `${base}-${city}` : base;
}

export function getStoredDefaultPlateFormat(): LicensePlateFormat {
  try {
    const s = loadGeneralSettings();
    const fmt = s?.defaultPlateFormat;
    if (fmt && PLATE_FORMAT_OPTIONS.some((o) => o.id === fmt)) {
      return fmt;
    }
  } catch {}
  return 'iran';
}

export function useDefaultPlateFormat(): LicensePlateFormat {
  const [format, setFormat] = useState<LicensePlateFormat>(() => getStoredDefaultPlateFormat());

  useEffect(() => {
    const onChanged = (e: Event) => {
      const next = (e as CustomEvent)?.detail?.settings?.defaultPlateFormat;
      if (next && PLATE_FORMAT_OPTIONS.some((o) => o.id === next)) {
        setFormat(next);
      } else {
        setFormat(getStoredDefaultPlateFormat());
      }
    };
    window.addEventListener('nettopology_general_settings_changed', onChanged);
    return () => window.removeEventListener('nettopology_general_settings_changed', onChanged);
  }, []);

  return format;
}

function detectFormatFromValue(val: string, fallback: LicensePlateFormat): LicensePlateFormat {
  const s = String(val || '').trim();
  if (!s) return fallback;
  if (/[\u0600-\u06FF]/.test(s) || /^PROTOCOL-\d+/i.test(s) || /^\d{2}[DS]\d{3}-\d{2}$/i.test(s)) {
    return 'iran';
  }
  return fallback;
}

const IranMiniFlag: React.FC = () => (
  <span className="inline-flex flex-col w-4 h-2.5 rounded-[1px] overflow-hidden border border-white/30 shrink-0">
    <span className="flex-1 bg-[#239f40]" />
    <span className="flex-1 bg-white" />
    <span className="flex-1 bg-[#da0000]" />
  </span>
);

const EuStarsMini: React.FC = () => (
  <span className="inline-flex items-center justify-center w-4 h-4 rounded-full border border-dotted border-amber-300 text-[6px] text-amber-300 leading-none shrink-0">
    ★
  </span>
);

/**
 * Compact static preview of any license plate format (used in General Settings selector & lists).
 */
export const LicensePlatePreview: React.FC<{ format: LicensePlateFormat; isEn?: boolean }> = ({
  format,
  isEn = false,
}) => {
  if (format === 'iran') {
    return (
      <div dir="ltr" className="inline-flex items-stretch h-7 rounded border-2 border-slate-900 bg-white text-slate-950 overflow-hidden shadow-xs text-[11px] font-black">
        <div className="w-4 bg-[#003399] text-white flex flex-col items-center justify-between py-0.5 px-0.5">
          <IranMiniFlag />
          <span className="text-[5px] leading-none font-bold">IR</span>
        </div>
        <div className="flex items-center gap-1 px-1.5 tabular-nums">
          <span>۱۲</span>
          <span className="text-xs">ب</span>
          <span>۳۴۵</span>
        </div>
        <div className="border-l border-slate-900 px-1 flex flex-col items-center justify-center leading-none">
          <span className="text-[5px] font-bold">ایران</span>
          <span className="text-[10px]">۱۱</span>
        </div>
      </div>
    );
  }
  if (format === 'eu' || format === 'de' || format === 'tr') {
    const code = format === 'de' ? 'D' : format === 'tr' ? 'TR' : 'EU';
    const sample = format === 'de' ? 'B MW 123' : format === 'tr' ? '34 AB 12' : 'AB 123';
    return (
      <div dir="ltr" className="inline-flex items-stretch h-7 rounded border-2 border-slate-900 bg-white text-slate-950 overflow-hidden shadow-xs">
        <div className="w-4 bg-[#003399] text-white flex flex-col items-center justify-between py-0.5">
          {format === 'tr' ? <span className="w-2.5 h-2 rounded-[1px] bg-red-600" /> : <EuStarsMini />}
          <span className="text-[6px] font-black leading-none">{code}</span>
        </div>
        <span className="px-2 flex items-center font-mono font-black text-[11px] tracking-wider">{sample}</span>
      </div>
    );
  }
  if (format === 'uk') {
    return (
      <div dir="ltr" className="inline-flex items-stretch h-7 rounded border-2 border-slate-900 bg-[#facc15] text-slate-950 overflow-hidden shadow-xs">
        <div className="w-4 bg-[#003399] text-white flex flex-col items-center justify-center">
          <span className="text-[6px] font-black">UK</span>
        </div>
        <span className="px-2 flex items-center font-mono font-black text-[11px] tracking-wider">AB12 CDE</span>
      </div>
    );
  }
  if (format === 'us') {
    return (
      <div dir="ltr" className="inline-flex flex-col justify-between h-7 px-2 py-0.5 rounded border-2 border-slate-700 bg-gradient-to-b from-sky-100 via-white to-slate-100 text-[#0f2b5c] shadow-xs">
        <span className="text-[5px] font-black tracking-widest text-red-600 text-center leading-none">USA</span>
        <span className="font-mono font-black text-[11px] tracking-widest leading-none">7ABC123</span>
      </div>
    );
  }
  if (format === 'ae') {
    return (
      <div dir="ltr" className="inline-flex items-stretch h-7 rounded border-2 border-slate-900 bg-white text-slate-950 overflow-hidden shadow-xs">
        <div className="px-1 bg-red-600 text-white flex items-center justify-center text-[7px] font-black">UAE</div>
        <span className="px-2 flex items-center font-mono font-black text-[11px] tracking-wider">A 12345</span>
      </div>
    );
  }
  return (
    <div className="inline-flex items-center h-7 px-2.5 rounded border border-dashed border-slate-400 bg-slate-500/10 text-[10px] font-mono font-semibold opacity-85">
      {isEn ? 'Free Text' : 'متنی آزاد'}
    </div>
  );
};

/**
 * Lightweight visual plate badge for read-only tables/cards.
 */
export const LicensePlateDisplay: React.FC<{ value?: string | null; className?: string }> = ({
  value,
  className = '',
}) => {
  const raw = String(value || '').trim();
  if (!raw) return <span className="opacity-50">—</span>;

  const isIran = /[\u0600-\u06FF]/.test(raw) || /^PROTOCOL-\d+/i.test(raw) || /^\d{2}[DS]\d{3}-\d{2}$/i.test(raw);
  if (!isIran) {
    return (
      <span
        dir="ltr"
        className={`inline-flex items-center px-2 py-0.5 rounded border border-slate-400/50 bg-white/90 text-slate-900 font-mono text-[11px] font-bold tracking-wider whitespace-nowrap ${className}`}
      >
        {raw}
      </span>
    );
  }

  const parsed = parseIranPlate(raw);
  const opt = getIranLetterOption(parsed.letter);
  if (parsed.isProtocol) {
    return (
      <span
        dir="ltr"
        className={`inline-flex items-stretch h-6 rounded border border-red-950 bg-[#dc2626] text-white overflow-hidden text-[10px] font-black whitespace-nowrap ${className}`}
      >
        <span className="w-3 bg-[#003399]" />
        <span className="px-1.5 flex flex-col justify-center leading-none text-[7px]">
          <span>تشریفات</span>
          <span className="text-[5px] opacity-90">PROTOCOL</span>
        </span>
        <span className="px-1.5 flex items-center tabular-nums text-[11px]">
          {toPersianDigits(parsed.p2 || '----')}
        </span>
      </span>
    );
  }

  return (
    <span
      dir="ltr"
      className={`inline-flex items-stretch h-6 rounded border ${opt.borderClass} ${opt.bgClass} ${opt.textClass} overflow-hidden text-[11px] font-black whitespace-nowrap shadow-xs ${className}`}
    >
      <span className={`w-3 ${opt.bandClass} flex flex-col items-center justify-center`}>
        <span className="text-[5px] font-bold leading-none">IR</span>
      </span>
      <span className="px-1.5 flex items-center gap-1 tabular-nums">
        <span>{toPersianDigits(parsed.p1 || '--')}</span>
        <span className="inline-flex flex-col items-center leading-none">
          {opt.subLabel && <span className="text-[4.5px] font-bold tracking-tighter">{opt.subLabel}</span>}
          <span className="text-[11px]">{opt.label}</span>
        </span>
        <span>{toPersianDigits(parsed.p2 || '---')}</span>
      </span>
      {parsed.city && (
        <span className={`px-1 border-l ${opt.borderClass} flex flex-col items-center justify-center leading-none`}>
          <span className="text-[4.5px] font-bold">ایران</span>
          <span className="text-[9px] tabular-nums">{toPersianDigits(parsed.city)}</span>
        </span>
      )}
    </span>
  );
};

export interface LicensePlateInputProps {
  value: string;
  onChange: (value: string) => void;
  isEn?: boolean;
  isLightMode?: boolean;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
  defaultFormatOverride?: LicensePlateFormat;
  hideFormatSelector?: boolean;
  className?: string;
}

export const LicensePlateInput: React.FC<LicensePlateInputProps> = ({
  value,
  onChange,
  isEn = false,
  isLightMode = false,
  disabled = false,
  required = false,
  placeholder,
  defaultFormatOverride,
  hideFormatSelector = false,
  className = '',
}) => {
  const globalDefault = useDefaultPlateFormat();
  const baseFormat = defaultFormatOverride || globalDefault;

  const [format, setFormat] = useState<LicensePlateFormat>(() =>
    detectFormatFromValue(value, baseFormat)
  );
  const [letterOpen, setLetterOpen] = useState(false);
  const [formatOpen, setFormatOpen] = useState(false);
  const [letterPos, setLetterPos] = useState<{ top: number; left: number; openUp: boolean } | null>(null);
  const [formatPos, setFormatPos] = useState<{ top: number; left: number } | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const formatBtnRef = useRef<HTMLButtonElement | null>(null);
  const formatMenuRef = useRef<HTMLDivElement | null>(null);
  const letterMenuRef = useRef<HTMLDivElement | null>(null);
  const p1Ref = useRef<HTMLInputElement | null>(null);
  const letterBtnRef = useRef<HTMLButtonElement | null>(null);
  const p2Ref = useRef<HTMLInputElement | null>(null);
  const cityRef = useRef<HTMLInputElement | null>(null);

  // Sync format when global default changes (only if field is currently empty)
  useEffect(() => {
    if (!String(value || '').trim()) {
      setFormat(baseFormat);
    }
  }, [baseFormat, value]);

  // If an existing Iranian plate string is loaded into the form (e.g. Edit modal), switch visually to Iran format
  useEffect(() => {
    if (String(value || '').trim()) {
      const detected = detectFormatFromValue(value, format);
      if (detected === 'iran' && format !== 'iran') {
        setFormat('iran');
      }
    }
  }, [value]);

  // Compute viewport-safe coordinates for portaled popovers
  useEffect(() => {
    const updatePositions = () => {
      if (letterOpen && letterBtnRef.current) {
        const rect = letterBtnRef.current.getBoundingClientRect();
        const menuW = Math.min(320, window.innerWidth - 24);
        const menuH = 310;
        const spaceBelow = window.innerHeight - rect.bottom - 12;
        const openUp = spaceBelow < menuH && rect.top > menuH * 0.6;
        const top = openUp ? Math.max(12, rect.top - menuH - 6) : Math.min(window.innerHeight - 12 - 120, rect.bottom + 6);
        const left = Math.max(12, Math.min(rect.left - menuW / 2 + rect.width / 2, window.innerWidth - menuW - 12));
        setLetterPos({ top, left, openUp });
      }
      if (formatOpen && formatBtnRef.current) {
        const rect = formatBtnRef.current.getBoundingClientRect();
        const menuW = Math.min(288, window.innerWidth - 24);
        const menuH = 280;
        const spaceBelow = window.innerHeight - rect.bottom - 12;
        const top = spaceBelow < menuH && rect.top > menuH * 0.6 ? Math.max(12, rect.top - menuH - 6) : rect.bottom + 6;
        const left = isEn
          ? Math.max(12, Math.min(rect.left, window.innerWidth - menuW - 12))
          : Math.max(12, Math.min(rect.right - menuW, window.innerWidth - menuW - 12));
        setFormatPos({ top, left });
      }
    };
    if (letterOpen || formatOpen) {
      updatePositions();
      window.addEventListener('resize', updatePositions);
      window.addEventListener('scroll', updatePositions, true);
      return () => {
        window.removeEventListener('resize', updatePositions);
        window.removeEventListener('scroll', updatePositions, true);
      };
    }
  }, [letterOpen, formatOpen, isEn]);

  // Close dropdowns on outside click
  useEffect(() => {
    if (!letterOpen && !formatOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (containerRef.current?.contains(target)) return;
      if (letterMenuRef.current?.contains(target)) return;
      if (formatMenuRef.current?.contains(target)) return;
      setLetterOpen(false);
      setFormatOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => window.removeEventListener('pointerdown', onPointerDown, true);
  }, [letterOpen, formatOpen]);

  const parsedIran = useMemo(() => parseIranPlate(value), [value]);
  const currentLetterOpt = useMemo(
    () => getIranLetterOption(parsedIran.letter),
    [parsedIran.letter]
  );

  const updateIran = (patch: Partial<ParsedIranPlate>) => {
    const next: ParsedIranPlate = {
      ...parsedIran,
      ...patch,
    };
    if (patch.letter !== undefined) {
      next.isProtocol = patch.letter === 'تشریفات';
    }
    onChange(formatIranPlateValue(next));
  };

  const handleSelectLetter = (opt: IranLetterOption) => {
    setLetterOpen(false);
    updateIran({ letter: opt.value, isProtocol: Boolean(opt.isProtocol) });
    requestAnimationFrame(() => p2Ref.current?.focus());
  };

  const handleLetterKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === 'Escape') {
      setLetterOpen(false);
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setLetterOpen((o) => !o);
      return;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      p1Ref.current?.focus();
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      p2Ref.current?.focus();
      return;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const matched = matchLetterByKey(e.key);
      if (matched) {
        e.preventDefault();
        handleSelectLetter(matched);
      }
    }
  };

  const activeFormatMeta =
    PLATE_FORMAT_OPTIONS.find((f) => f.id === format) || PLATE_FORMAT_OPTIONS[0];

  const handleFormatSwitch = (nextFmt: LicensePlateFormat) => {
    setFormat(nextFmt);
    setFormatOpen(false);
    setLetterOpen(false);
    if (nextFmt !== format && value) {
      // Preserve value only for text-like transitions; clear when toggling between structured Iran & foreign
      if (nextFmt === 'iran' || format === 'iran') {
        onChange('');
      }
    }
  };

  const isForeignEuStyle = format === 'eu' || format === 'de' || format === 'tr';

  const selectorBtnCls = isLightMode
    ? 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
    : 'bg-slate-900/70 hover:bg-slate-800 border-white/15 text-slate-200';

  const dropdownCls = isLightMode
    ? 'bg-white border-slate-200 text-slate-900 shadow-2xl'
    : 'bg-slate-900 border-white/15 text-slate-100 shadow-2xl';

  return (
    <div ref={containerRef} className={`relative space-y-1.5 ${className}`}>
      {/* Compact Format Bar */}
      {!hideFormatSelector && (
        <div className="flex items-center justify-between gap-2">
          <button
            ref={formatBtnRef}
            type="button"
            disabled={disabled}
            onClick={() => {
              setLetterOpen(false);
              setFormatOpen((o) => !o);
            }}
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg border text-[10px] font-bold transition cursor-pointer disabled:opacity-50 ${selectorBtnCls}`}
            title={isEn ? 'Select plate country/format' : 'انتخاب نوع / کشور پلاک'}
          >
            <Globe2 className="w-3 h-3 opacity-75" />
            <span>{isEn ? activeFormatMeta.labelEn : activeFormatMeta.labelFa}</span>
            <ChevronDown className="w-3 h-3 opacity-70" />
          </button>

          {value && !disabled && (
            <button
              type="button"
              onClick={() => onChange('')}
              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] opacity-65 hover:opacity-100 cursor-pointer transition ${
                isLightMode ? 'hover:bg-slate-200 text-slate-600' : 'hover:bg-white/10 text-slate-300'
              }`}
              title={isEn ? 'Clear plate' : 'پاک کردن پلاک'}
            >
              <X className="w-3 h-3" />
              <span>{isEn ? 'Clear' : 'پاک'}</span>
            </button>
          )}
        </div>
      )}

      {/* Format Dropdown (Portaled) */}
      {formatOpen && formatPos && typeof document !== 'undefined' && createPortal(
        <div
          ref={formatMenuRef}
          dir={isEn ? 'ltr' : 'rtl'}
          style={{ top: formatPos.top, left: formatPos.left }}
          className={`fixed z-[3000] w-72 max-w-[calc(100vw-24px)] p-2 rounded-2xl border backdrop-blur-xl ${dropdownCls}`}
        >
          <div className="text-[10px] font-bold opacity-65 px-2 pb-1.5">
            {isEn ? 'Plate Country / Format' : 'انتخاب قالب و کشور پلاک'}
          </div>
          <div className="space-y-1 max-h-64 overflow-y-auto custom-scrollbar">
            {PLATE_FORMAT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleFormatSwitch(opt.id)}
                className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer transition border ${
                  format === opt.id
                    ? 'bg-teal-500/20 border-teal-500/40 text-teal-400'
                    : isLightMode
                      ? 'border-transparent hover:bg-slate-100'
                      : 'border-transparent hover:bg-white/5'
                }`}
              >
                <span className="truncate">{isEn ? opt.labelEn : opt.labelFa}</span>
                <LicensePlatePreview format={opt.id} isEn={isEn} />
              </button>
            ))}
          </div>
        </div>,
        document.body
      )}

      {/* ────────── 1. IRANIAN VISUAL PLATE ────────── */}
      {format === 'iran' && (
        <div className="relative">
          <div
            dir="ltr"
            className={`w-full max-w-[330px] h-12 rounded-xl border-2 ${currentLetterOpt.borderClass} ${currentLetterOpt.bgClass} ${currentLetterOpt.textClass} shadow-md flex items-stretch overflow-hidden transition-colors ${
              disabled ? 'opacity-60 pointer-events-none' : 'focus-within:ring-2 focus-within:ring-teal-500/60'
            }`}
          >
            {/* Blue Left Band (I.R. IRAN) */}
            <div className={`w-8 shrink-0 ${currentLetterOpt.bandClass} flex flex-col items-center justify-between py-1.5 px-0.5 select-none`}>
              <IranMiniFlag />
              <div className="text-[7px] leading-[1.05] font-black tracking-tight text-center">
                <div>I.R.</div>
                <div>IRAN</div>
              </div>
            </div>

            {currentLetterOpt.isProtocol ? (
              /* Protocol Red Plate (تشریفات / PROTOCOL + 5 digits) */
              <>
                <button
                  ref={letterBtnRef}
                  type="button"
                  onClick={() => setLetterOpen((o) => !o)}
                  onKeyDown={handleLetterKeyDown}
                  className="px-2.5 flex flex-col items-center justify-center border-r border-white/25 hover:bg-black/10 transition cursor-pointer shrink-0"
                  title={isEn ? 'Change plate type' : 'تغییر نوع پلاک'}
                >
                  <span className="text-xs font-black leading-none">تشریفات</span>
                  <span className="text-[8px] font-bold tracking-wider opacity-95 mt-0.5">PROTOCOL</span>
                </button>
                <input
                  ref={p2Ref}
                  type="text"
                  inputMode="numeric"
                  maxLength={5}
                  required={required}
                  value={toPersianDigits(parsedIran.p2)}
                  onChange={(e) => {
                    const clean = toEnglishDigits(e.target.value).replace(/[^\d]/g, '').slice(0, 5);
                    updateIran({ p2: clean, isProtocol: true, letter: 'تشریفات' });
                  }}
                  placeholder="۱۳۹۰۱"
                  className="flex-1 min-w-0 bg-transparent text-center text-xl font-black tracking-[0.2em] outline-none placeholder:text-white/40 tabular-nums"
                />
              </>
            ) : (
              /* Standard 4-part Iranian Plate */
              <>
                {/* 2 digits */}
                <input
                  ref={p1Ref}
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  required={required && !parsedIran.p1}
                  value={toPersianDigits(parsedIran.p1)}
                  onChange={(e) => {
                    const clean = toEnglishDigits(e.target.value).replace(/[^\d]/g, '').slice(0, 2);
                    updateIran({ p1: clean });
                    if (clean.length === 2) {
                      letterBtnRef.current?.focus();
                    }
                  }}
                  placeholder="۱۲"
                  aria-label={isEn ? 'First two digits' : 'دو رقم اول پلاک'}
                  className={`w-14 shrink-0 bg-transparent text-center text-xl font-black outline-none tabular-nums ${
                    currentLetterOpt.textClass === 'text-white'
                      ? 'placeholder:text-white/40'
                      : 'placeholder:text-slate-400/80'
                  }`}
                />

                {/* Interactive Letter Selector (click with mouse OR press letter on keyboard) */}
                <button
                  ref={letterBtnRef}
                  type="button"
                  onClick={() => {
                    setFormatOpen(false);
                    setLetterOpen((o) => !o);
                  }}
                  onKeyDown={handleLetterKeyDown}
                  title={
                    isEn
                      ? 'Click or press a letter key to select'
                      : 'برای انتخاب حرف کلیک کنید یا کلید حرف را روی کیبورد بزنید'
                  }
                  className={`relative min-w-[3.2rem] px-1 shrink-0 flex flex-col items-center justify-center border-x ${
                    currentLetterOpt.textClass === 'text-white' ? 'border-white/25 hover:bg-white/10' : 'border-slate-900/15 hover:bg-black/5'
                  } focus:outline-none focus:ring-2 focus:ring-inset focus:ring-sky-500 transition cursor-pointer`}
                >
                  {currentLetterOpt.subLabel && (
                    <span className="text-[6px] font-black leading-none tracking-tighter -mb-0.5 opacity-90">
                      {currentLetterOpt.subLabel}
                    </span>
                  )}
                  <span className={`font-black leading-none ${currentLetterOpt.value === 'الف' ? 'text-base' : 'text-xl'}`}>
                    {currentLetterOpt.label}
                  </span>
                </button>

                {/* 3 digits */}
                <input
                  ref={p2Ref}
                  type="text"
                  inputMode="numeric"
                  maxLength={3}
                  required={required && !parsedIran.p2}
                  value={toPersianDigits(parsedIran.p2)}
                  onChange={(e) => {
                    const clean = toEnglishDigits(e.target.value).replace(/[^\d]/g, '').slice(0, 3);
                    updateIran({ p2: clean });
                    if (clean.length === 3) {
                      cityRef.current?.focus();
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Backspace' && !parsedIran.p2) {
                      letterBtnRef.current?.focus();
                    }
                  }}
                  placeholder="۳۴۵"
                  aria-label={isEn ? 'Three digits' : 'سه رقم میانی پلاک'}
                  className={`flex-1 min-w-[3.4rem] bg-transparent text-center text-xl font-black tracking-wider outline-none tabular-nums ${
                    currentLetterOpt.textClass === 'text-white'
                      ? 'placeholder:text-white/40'
                      : 'placeholder:text-slate-400/80'
                  }`}
                />

                {/* City Code Section (Right Box: ایران / XX) */}
                <div
                  className={`w-14 shrink-0 border-l-2 ${currentLetterOpt.borderClass} flex flex-col items-center justify-center px-1`}
                >
                  <span className="text-[8px] font-black leading-none mb-0.5 opacity-90 select-none">
                    {currentLetterOpt.isTemporary ? (isEn ? 'TEMP' : 'گذرموقت') : 'ایران'}
                  </span>
                  <input
                    ref={cityRef}
                    type="text"
                    inputMode="numeric"
                    maxLength={2}
                    required={required && !parsedIran.city}
                    value={toPersianDigits(parsedIran.city)}
                    onChange={(e) => {
                      const clean = toEnglishDigits(e.target.value).replace(/[^\d]/g, '').slice(0, 2);
                      updateIran({ city: clean });
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Backspace' && !parsedIran.city) {
                        p2Ref.current?.focus();
                      }
                    }}
                    placeholder="۱۱"
                    aria-label={isEn ? 'Iran city code' : 'کد استان پلاک'}
                    className={`w-full bg-transparent text-center text-lg font-black leading-none outline-none tabular-nums ${
                      currentLetterOpt.textClass === 'text-white'
                        ? 'placeholder:text-white/40'
                        : 'placeholder:text-slate-400/80'
                    }`}
                  />
                </div>
              </>
            )}
          </div>

          {/* Subtle active plate category caption */}
          <div className="mt-1 flex items-center justify-between text-[10px] opacity-65 max-w-[330px]">
            <span>
              {isEn ? currentLetterOpt.categoryEn : `نوع پلاک: ${currentLetterOpt.categoryFa}`}
            </span>
            <span className="text-[9px]">
              {isEn ? 'Click letter or press key' : 'کلیک یا فشردن حرف روی کیبورد'}
            </span>
          </div>

          {/* Interactive Letter Picker Popover (Portaled) */}
          {letterOpen && letterPos && typeof document !== 'undefined' && createPortal(
            <div
              ref={letterMenuRef}
              dir={isEn ? 'ltr' : 'rtl'}
              style={{ top: letterPos.top, left: letterPos.left }}
              className={`fixed z-[3000] w-[320px] max-w-[calc(100vw-24px)] p-3 rounded-2xl border backdrop-blur-xl space-y-2.5 ${dropdownCls}`}
            >
              <div>
                <div className="text-[10px] font-bold opacity-65 mb-1.5">
                  {isEn ? 'Private Vehicle Letters' : 'حروف پلاک خودروهای شخصی'}
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {IRAN_PRIVATE_LETTERS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleSelectLetter(opt)}
                      className={`h-9 rounded-lg border font-black text-sm cursor-pointer transition flex items-center justify-center ${
                        parsedIran.letter === opt.value
                          ? 'bg-teal-600 text-white border-teal-400 ring-2 ring-teal-500/40'
                          : isLightMode
                            ? 'bg-slate-50 hover:bg-slate-200 border-slate-300 text-slate-900'
                            : 'bg-white/95 hover:bg-teal-50 border-slate-400 text-slate-950'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className={`border-t pt-2 ${isLightMode ? 'border-slate-200' : 'border-white/10'}`}>
                <div className="text-[10px] font-bold opacity-65 mb-1.5">
                  {isEn ? 'Official & Special Categories' : 'پلاک‌های ویژه، دولتی، عمومی و نظامی'}
                </div>
                <div className="grid grid-cols-2 gap-1.5 max-h-48 overflow-y-auto custom-scrollbar">
                  {IRAN_SPECIAL_LETTERS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleSelectLetter(opt)}
                      className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg border cursor-pointer transition text-[10px] font-bold ${
                        parsedIran.letter === opt.value
                          ? 'ring-2 ring-teal-400 border-teal-400 bg-teal-500/15'
                          : isLightMode
                            ? 'border-slate-200 hover:bg-slate-100'
                            : 'border-white/10 hover:bg-white/10'
                      }`}
                    >
                      <span className="truncate">{isEn ? opt.categoryEn : opt.categoryFa}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded border ${opt.borderClass} ${opt.bgClass} ${opt.textClass} text-[10px] font-black shrink-0`}
                      >
                        {opt.value === 'تشریفات' ? 'P' : opt.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>,
            document.body
          )}
        </div>
      )}

      {/* ────────── 2. EUROPE / GERMANY / TURKEY VISUAL PLATE ────────── */}
      {isForeignEuStyle && (
        <div
          dir="ltr"
          className={`w-full max-w-[330px] h-12 rounded-xl border-2 border-slate-900 bg-white text-slate-950 shadow-md flex items-stretch overflow-hidden ${
            disabled ? 'opacity-60 pointer-events-none' : 'focus-within:ring-2 focus-within:ring-blue-500/60'
          }`}
        >
          <div className="w-9 shrink-0 bg-[#003399] text-white flex flex-col items-center justify-between py-1.5 select-none">
            {format === 'tr' ? (
              <span className="w-4 h-3 rounded-[1px] bg-red-600 flex items-center justify-center text-[7px]">★</span>
            ) : (
              <EuStarsMini />
            )}
            <span className="text-[10px] font-black leading-none">
              {activeFormatMeta.bandCode}
            </span>
          </div>
          <input
            type="text"
            required={required}
            value={value}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            placeholder={placeholder || activeFormatMeta.placeholder}
            className="flex-1 min-w-0 bg-transparent px-3 text-center text-xl font-mono font-black tracking-[0.18em] text-slate-950 placeholder:text-slate-400 outline-none uppercase"
          />
        </div>
      )}

      {/* ────────── 3. UK YELLOW VISUAL PLATE ────────── */}
      {format === 'uk' && (
        <div
          dir="ltr"
          className={`w-full max-w-[330px] h-12 rounded-xl border-2 border-slate-900 bg-[#facc15] text-slate-950 shadow-md flex items-stretch overflow-hidden ${
            disabled ? 'opacity-60 pointer-events-none' : 'focus-within:ring-2 focus-within:ring-amber-500/60'
          }`}
        >
          <div className="w-9 shrink-0 bg-[#003399] text-white flex flex-col items-center justify-center select-none">
            <span className="text-[11px] font-black leading-none">UK</span>
          </div>
          <input
            type="text"
            required={required}
            value={value}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            placeholder={placeholder || activeFormatMeta.placeholder}
            className="flex-1 min-w-0 bg-transparent px-3 text-center text-xl font-mono font-black tracking-[0.2em] text-slate-950 placeholder:text-slate-700/50 outline-none uppercase"
          />
        </div>
      )}

      {/* ────────── 4. USA VISUAL PLATE ────────── */}
      {format === 'us' && (
        <div
          dir="ltr"
          className={`w-full max-w-[330px] h-12 rounded-xl border-2 border-slate-700 bg-gradient-to-b from-sky-100 via-white to-slate-100 text-[#0f2b5c] shadow-md flex flex-col justify-between px-3 py-1 relative ${
            disabled ? 'opacity-60 pointer-events-none' : 'focus-within:ring-2 focus-within:ring-sky-500/60'
          }`}
        >
          <div className="flex items-center justify-between px-1 select-none">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-500/70" />
            <span className="text-[8px] font-black tracking-[0.25em] text-red-600 uppercase">USA · UNITED STATES</span>
            <span className="w-1.5 h-1.5 rounded-full bg-slate-500/70" />
          </div>
          <input
            type="text"
            required={required}
            value={value}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            placeholder={placeholder || activeFormatMeta.placeholder}
            className="w-full bg-transparent text-center text-xl font-mono font-black tracking-[0.22em] text-[#0f2b5c] placeholder:text-slate-400 outline-none uppercase leading-none pb-0.5"
          />
        </div>
      )}

      {/* ────────── 5. UAE VISUAL PLATE ────────── */}
      {format === 'ae' && (
        <div
          dir="ltr"
          className={`w-full max-w-[330px] h-12 rounded-xl border-2 border-slate-900 bg-white text-slate-950 shadow-md flex items-stretch overflow-hidden ${
            disabled ? 'opacity-60 pointer-events-none' : 'focus-within:ring-2 focus-within:ring-rose-500/60'
          }`}
        >
          <div className="px-2.5 shrink-0 bg-gradient-to-b from-red-600 to-red-700 text-white flex flex-col items-center justify-center select-none">
            <span className="text-[9px] font-black tracking-wider leading-none">UAE</span>
            <span className="text-[7px] opacity-90 mt-0.5 leading-none">الإمارات</span>
          </div>
          <input
            type="text"
            required={required}
            value={value}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            placeholder={placeholder || activeFormatMeta.placeholder}
            className="flex-1 min-w-0 bg-transparent px-3 text-center text-xl font-mono font-black tracking-[0.2em] text-slate-950 placeholder:text-slate-400 outline-none uppercase"
          />
        </div>
      )}

      {/* ────────── 6. CUSTOM / FREE TEXT FALLBACK ────────── */}
      {format === 'custom' && (
        <input
          type="text"
          dir="ltr"
          required={required}
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder || activeFormatMeta.placeholder}
          className={`w-full px-3 py-2 rounded-xl border font-mono text-xs focus:outline-none focus:ring-2 focus:ring-teal-500/40 ${
            isLightMode
              ? 'border-slate-300 bg-slate-50 text-slate-900'
              : 'border-white/15 bg-slate-950/70 text-slate-100'
          }`}
        />
      )}
    </div>
  );
};
