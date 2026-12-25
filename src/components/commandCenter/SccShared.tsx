import React from 'react';
import { Clock, Info, Sparkles, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { SccDataKind, SccFreshnessState, SccSourceModule } from '../../types/commandCenter';

export function sccPanelClass(isLightMode: boolean): string {
  return isLightMode
    ? 'bg-white border border-slate-200 rounded-xl shadow-sm'
    : 'bg-slate-900/70 border border-white/10 rounded-xl backdrop-blur-sm';
}

export function sccInputClass(isLightMode: boolean): string {
  return isLightMode
    ? 'bg-white border border-slate-300 text-slate-900 placeholder-slate-400 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-cyan-500/40'
    : 'bg-slate-950/70 border border-white/15 text-slate-100 placeholder-slate-500 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-cyan-500/40';
}

export const SCC_MODULE_LABELS: Record<SccSourceModule, { fa: string; en: string; cls: string }> = {
  visitor: { fa: 'تردد و مراجعان', en: 'Visitor & Access', cls: 'bg-sky-500/15 text-sky-400 border-sky-500/30' },
  incident: { fa: 'حوادث', en: 'Incident', cls: 'bg-orange-500/15 text-orange-400 border-orange-500/30' },
  parking: { fa: 'پارکینگ', en: 'Parking', cls: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30' },
  movement: { fa: 'جابجایی اقلام', en: 'Movement', cls: 'bg-violet-500/15 text-violet-400 border-violet-500/30' },
  patrol: { fa: 'گشت نگهبانی', en: 'Patrol', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' },
  keys: { fa: 'کلیدها', en: 'Keys', cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30' },
  emergency: { fa: 'بحران', en: 'Emergency', cls: 'bg-rose-500/15 text-rose-400 border-rose-500/30' },
  command_center: { fa: 'مرکز فرماندهی', en: 'Command Center', cls: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30' },
};

const SEV_MAP: Record<string, { fa: string; en: string; cls: string }> = {
  critical: { fa: 'بحرانی', en: 'Critical', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
  high: { fa: 'بالا', en: 'High', cls: 'bg-orange-500/20 text-orange-300 border-orange-500/40' },
  medium: { fa: 'متوسط', en: 'Medium', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
  low: { fa: 'کم', en: 'Low', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
  informational: { fa: 'اطلاع‌رسانی', en: 'Info', cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30' },
  urgent: { fa: 'فوری', en: 'Urgent', cls: 'bg-rose-500/25 text-rose-200 border-rose-500/50' },
  elevated: { fa: 'افزایش‌یافته', en: 'Elevated', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
  moderate: { fa: 'ملایم', en: 'Moderate', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
};

const STATUS_MAP: Record<string, { fa: string; en: string; cls: string }> = {
  new: { fa: 'جدید', en: 'New', cls: 'bg-rose-500/15 text-rose-400 border-rose-500/30' },
  acknowledged: { fa: 'تاییدشده', en: 'Acknowledged', cls: 'bg-sky-500/15 text-sky-400 border-sky-500/30' },
  assigned: { fa: 'ارجاع‌شده', en: 'Assigned', cls: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30' },
  in_progress: { fa: 'در حال بررسی', en: 'In Progress', cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30' },
  resolved: { fa: 'حل‌شده', en: 'Resolved', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' },
  closed: { fa: 'بسته‌شده', en: 'Closed', cls: 'bg-slate-500/15 text-slate-400 border-slate-500/30' },
  pending_review: { fa: 'در انتظار بررسی', en: 'Pending Review', cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30' },
  approved_for_followup: { fa: 'تایید برای پیگیری', en: 'Approved Follow-up', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' },
  dismissed: { fa: 'ردشده', en: 'Dismissed', cls: 'bg-slate-500/15 text-slate-400 border-slate-500/30' },
};

export const SccSeverityBadge: React.FC<{ value: string; isEn: boolean }> = ({ value, isEn }) => {
  const m = SEV_MAP[value] || { fa: value, en: value, cls: 'bg-slate-500/15 text-slate-300 border-slate-500/30' };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-semibold whitespace-nowrap ${m.cls}`}>
      {isEn ? m.en : m.fa}
    </span>
  );
};

export const SccStatusBadge: React.FC<{ value: string; isEn: boolean }> = ({ value, isEn }) => {
  const m = STATUS_MAP[value] || { fa: value, en: value, cls: 'bg-slate-500/15 text-slate-300 border-slate-500/30' };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-semibold whitespace-nowrap ${m.cls}`}>
      {isEn ? m.en : m.fa}
    </span>
  );
};

export const SccModuleBadge: React.FC<{ module: SccSourceModule; isEn: boolean }> = ({ module, isEn }) => {
  const m = SCC_MODULE_LABELS[module] || SCC_MODULE_LABELS.command_center;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-medium whitespace-nowrap ${m.cls}`}>
      {isEn ? m.en : m.fa}
    </span>
  );
};

export const SccDataKindBadge: React.FC<{ kind: SccDataKind; isEn: boolean }> = ({ kind, isEn }) => {
  if (kind === 'confirmed_event') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-[10px] font-medium">
        <CheckCircle2 className="w-3 h-3" />
        {isEn ? 'Recorded Event' : 'رویداد ثبت‌شده'}
      </span>
    );
  }
  if (kind === 'rule_warning') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-amber-500/30 bg-amber-500/10 text-amber-400 text-[10px] font-medium">
        <AlertTriangle className="w-3 h-3" />
        {isEn ? 'Rule Warning' : 'هشدار قاعده‌محور'}
      </span>
    );
  }
  if (kind === 'statistical_anomaly') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-violet-500/30 bg-violet-500/10 text-violet-400 text-[10px] font-medium">
        <Info className="w-3 h-3" />
        {isEn ? 'Statistical Trend' : 'روند آماری'}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-cyan-500/30 bg-cyan-500/10 text-cyan-400 text-[10px] font-medium">
      <Sparkles className="w-3 h-3" />
      {isEn ? 'AI Advisory' : 'پیشنهاد هوش مصنوعی'}
    </span>
  );
};

export const SccFreshnessBadge: React.FC<{ freshness: SccFreshnessState; lastUpdatedAt?: string | null; isEn: boolean }> = ({
  freshness,
  lastUpdatedAt,
  isEn,
}) => {
  const map: Record<SccFreshnessState, { fa: string; en: string; cls: string }> = {
    fresh: { fa: 'به‌روز', en: 'Recent', cls: 'text-emerald-400' },
    delayed: { fa: 'تاخیر جزئی', en: 'Delayed', cls: 'text-amber-400' },
    stale: { fa: 'قدیمی', en: 'Stale', cls: 'text-orange-400' },
    no_data: { fa: 'بدون داده', en: 'No data', cls: 'text-slate-400' },
    unavailable: { fa: 'غیرفعال', en: 'Unavailable', cls: 'text-rose-400' },
  };
  const m = map[freshness] || map.no_data;
  const timeStr = lastUpdatedAt
    ? new Date(lastUpdatedAt).toLocaleString(isEn ? 'en-US' : 'fa-IR', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';
  return (
    <span className={`inline-flex items-center gap-1 text-[10px] ${m.cls}`} title={lastUpdatedAt || ''}>
      <Clock className="w-3 h-3 shrink-0" />
      <span>{isEn ? m.en : m.fa}</span>
      {timeStr && <span className="opacity-75">· {timeStr}</span>}
    </span>
  );
};

export function formatSccTime(iso?: string | null, isEn = false): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(isEn ? 'en-US' : 'fa-IR', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const SccAdvisoryNotice: React.FC<{ isEn: boolean; isLightMode: boolean; textFa?: string; textEn?: string }> = ({
  isEn,
  isLightMode,
  textFa,
  textEn,
}) => (
  <div
    className={`flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl border text-[11px] leading-relaxed ${
      isLightMode
        ? 'bg-cyan-50 border-cyan-200 text-cyan-900'
        : 'bg-cyan-500/10 border-cyan-500/25 text-cyan-200'
    }`}
  >
    <Info className="w-4 h-4 mt-0.5 shrink-0 text-cyan-400" />
    <span>
      {isEn
        ? textEn ||
          'Command Center consolidates recorded data from active NEXORA modules. Missing exits are never treated as verified real-time occupancy.'
        : textFa ||
          'مرکز فرماندهی اطلاعات ثبت‌شده در ماژول‌های فعال NEXORA را تجمیع می‌کند. ثبت‌نشدن خروج به‌معنای اثبات حضور لحظه‌ای افراد نیست.'}
    </span>
  </div>
);
