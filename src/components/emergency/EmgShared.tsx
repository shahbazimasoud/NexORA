import React from 'react';
import { AlertTriangle, WifiOff, RefreshCw } from 'lucide-react';

export function emgPanelClass(isLightMode: boolean): string {
  return isLightMode
    ? 'bg-white border border-slate-200 text-slate-900 shadow-sm'
    : 'bg-slate-900/60 border border-white/10 text-slate-100 backdrop-blur-xl';
}

export function emgInputClass(isLightMode: boolean): string {
  return isLightMode
    ? 'w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500/40'
    : 'w-full px-3 py-2 rounded-xl border border-white/15 bg-slate-950/70 text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500/40';
}

export const EMG_CATEGORY_LABELS: Record<string, { fa: string; en: string }> = {
  fire_smoke: { fa: 'حریق و دود', en: 'Fire & Smoke' },
  earthquake: { fa: 'زلزله', en: 'Earthquake' },
  medical: { fa: 'اورژانس پزشکی', en: 'Medical Emergency' },
  power_outage: { fa: 'قطع برق', en: 'Power Outage' },
  flooding: { fa: 'سیل و نشت آب', en: 'Flooding & Leakage' },
  hazmat: { fa: 'مواد خطرناک', en: 'Hazardous Material' },
  security_threat: { fa: 'تهدید امنیتی / خشونت', en: 'Security Threat' },
  evacuation: { fa: 'تخلیه اضطراری', en: 'Evacuation' },
  lockdown: { fa: 'قرنطینه / قفل امنیتی (Lockdown)', en: 'Lockdown' },
  shelter_in_place: { fa: 'پناه‌گیری در محل', en: 'Shelter-in-Place' },
  infrastructure_outage: { fa: 'قطع ارتباط / زیرساخت حیاتی', en: 'Infrastructure Outage' },
};

export const EMG_MODE_LABELS: Record<string, { fa: string; en: string }> = {
  evacuation: { fa: 'تخلیه', en: 'Evacuation' },
  lockdown: { fa: 'قفل امنیتی', en: 'Lockdown' },
  shelter_in_place: { fa: 'پناه‌گیری در محل', en: 'Shelter-in-Place' },
  containment: { fa: 'مهار و ایزوله‌سازی', en: 'Containment' },
  infrastructure: { fa: 'مدیریت زیرساخت', en: 'Infrastructure' },
};

export const EMG_TEAM_TYPE_LABELS: Record<string, { fa: string; en: string }> = {
  incident_commander: { fa: 'فرمانده حادثه', en: 'Incident Commander' },
  security_response: { fa: 'تیم واکنش امنیتی', en: 'Security Response' },
  floor_warden: { fa: 'مسئول طبقه (Warden)', en: 'Floor Warden' },
  evacuation_coordinator: { fa: 'هماهنگ‌کننده تخلیه', en: 'Evacuation Coordinator' },
  first_aid: { fa: 'تیم کمک‌های اولیه', en: 'First Aid Team' },
  facilities: { fa: 'تاسیسات و نگهداری', en: 'Facilities & Maintenance' },
  communications: { fa: 'هماهنگ‌کننده ارتباطات', en: 'Communications Coordinator' },
  support: { fa: 'پشتیبانی اضطراری', en: 'Emergency Support' },
};

export const EMG_STATUS_MAP: Record<string, { fa: string; en: string; cls: string }> = {
  draft: { fa: 'پیش‌نویس', en: 'Draft', cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30' },
  under_review: { fa: 'در حال بررسی', en: 'Under Review', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  approved: { fa: 'تایید شده', en: 'Approved', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/30' },
  active: { fa: 'فعال', en: 'Active', cls: 'bg-rose-500/25 text-rose-300 border-rose-500/40' },
  superseded: { fa: 'جایگزین شده', en: 'Superseded', cls: 'bg-slate-500/20 text-slate-400 border-slate-500/30' },
  archived: { fa: 'بایگانی', en: 'Archived', cls: 'bg-slate-500/20 text-slate-400 border-slate-500/30' },
  reported: { fa: 'گزارش شده', en: 'Reported', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  under_validation: { fa: 'در حال اعتبارسنجی', en: 'Under Validation', cls: 'bg-orange-500/20 text-orange-300 border-orange-500/30' },
  response_in_progress: { fa: 'در حال واکنش', en: 'Response in Progress', cls: 'bg-rose-500/25 text-rose-300 border-rose-500/40' },
  contained: { fa: 'مهار شده', en: 'Contained', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30' },
  all_clear: { fa: 'وضعیت عادی (All Clear)', en: 'All Clear', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  closed: { fa: 'بسته شده', en: 'Closed', cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30' },
  low: { fa: 'کم', en: 'Low', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/30' },
  medium: { fa: 'متوسط', en: 'Medium', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  high: { fa: 'بالا', en: 'High', cls: 'bg-orange-500/25 text-orange-300 border-orange-500/40' },
  critical: { fa: 'بحرانی', en: 'Critical', cls: 'bg-rose-600/30 text-rose-200 border-rose-500/50' },
  unverified: { fa: 'تایید نشده', en: 'Unverified', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  confirmed_clear: { fa: 'تایید و باز', en: 'Confirmed Clear', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  blocked: { fa: 'مسدود', en: 'Blocked', cls: 'bg-rose-500/25 text-rose-300 border-rose-500/40' },
  restricted: { fa: 'محدود', en: 'Restricted', cls: 'bg-orange-500/20 text-orange-300 border-orange-500/30' },
  unavailable: { fa: 'غیرقابل دسترس', en: 'Unavailable', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
  maintenance: { fa: 'تعمیر و نگهداری', en: 'Maintenance', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  expected: { fa: 'مورد انتظار (تخمین)', en: 'Expected', cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30' },
  evacuating: { fa: 'در حال تخلیه', en: 'Evacuating', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  at_assembly_point: { fa: 'در نقطه تجمع', en: 'At Assembly Point', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30' },
  confirmed_safe: { fa: 'تایید سلامت', en: 'Confirmed Safe', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  not_yet_accounted_for: { fa: 'هنوز ثبت‌تایید نشده', en: 'Not Accounted For', cls: 'bg-orange-500/25 text-orange-300 border-orange-500/40' },
  location_unknown: { fa: 'موقعیت نامشخص', en: 'Location Unknown', cls: 'bg-rose-500/25 text-rose-300 border-rose-500/40' },
  exempted: { fa: 'معاف / غیرمرتبط', en: 'Exempted', cls: 'bg-slate-500/20 text-slate-400 border-slate-500/30' },
  scheduled: { fa: 'زمان‌بندی شده', en: 'Scheduled', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/30' },
  in_progress: { fa: 'در حال اجرا', en: 'In Progress', cls: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30' },
  completed: { fa: 'تکمیل شده', en: 'Completed', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  cancelled: { fa: 'لغو شده', en: 'Cancelled', cls: 'bg-slate-500/20 text-slate-400 border-slate-500/30' },
  open: { fa: 'باز', en: 'Open', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  pending_verification: { fa: 'در انتظار تایید', en: 'Pending Verification', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30' },
  unknown: { fa: 'نامشخص (عدم تایید کانال)', en: 'Unknown', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  delivered: { fa: 'تحویل تاییدشده', en: 'Delivered', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  acknowledged: { fa: 'تایید دریافت', en: 'Acknowledged', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  not_acknowledged: { fa: 'بدون تایید دریافت', en: 'Not Acknowledged', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
  escalated: { fa: 'ارجاع / تشدید شده', en: 'Escalated', cls: 'bg-rose-600/30 text-rose-200 border-rose-500/40' },
  failed: { fa: 'ناموفق', en: 'Failed', cls: 'bg-rose-500/25 text-rose-300 border-rose-500/40' },
  assigned: { fa: 'تخصیص شده', en: 'Assigned', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/30' },
  en_route: { fa: 'در مسیر', en: 'En Route', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  on_scene: { fa: 'در محل', en: 'On Scene', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  released: { fa: 'ترخیص شده', en: 'Released', cls: 'bg-slate-500/20 text-slate-400 border-slate-500/30' },
  pending: { fa: 'در انتظار', en: 'Pending', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  not_required: { fa: 'غیرضروری', en: 'Not Required', cls: 'bg-slate-500/20 text-slate-400 border-slate-500/30' },
  halted: { fa: 'متوقف شده', en: 'Halted', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
  submitted: { fa: 'ارسال شده', en: 'Submitted', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/30' },
};

export const EmgBadge: React.FC<{ value: string; isEn: boolean }> = ({ value, isEn }) => {
  const m = EMG_STATUS_MAP[value] || {
    fa: value,
    en: value,
    cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${m.cls}`}>
      {isEn ? m.en : m.fa}
    </span>
  );
};

export const EmgSafetyNotice: React.FC<{ isEn: boolean; isLightMode: boolean }> = ({
  isEn,
  isLightMode,
}) => (
  <div
    className={`rounded-2xl px-4 py-2.5 flex items-center gap-2.5 text-xs border ${
      isLightMode
        ? 'bg-amber-50 border-amber-200 text-amber-900'
        : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
    }`}
  >
    <AlertTriangle className="w-4 h-4 shrink-0" />
    <span>
      {isEn
        ? 'Operational coordination tool only — NEXORA does not replace certified fire alarm systems, public address (PA) systems, or emergency dispatch services.'
        : 'این ماژول صرفاً جهت هماهنگی و ثبت عملیات است و جایگزین سیستم‌های اعلام حریق دارای گواهی، پیجینگ عمومی (PA) یا مراکز امداد نیست.'}
    </span>
  </div>
);

export const EmgOfflineBar: React.FC<{
  pendingCount: number;
  syncing: boolean;
  onSync: () => void;
  isEn: boolean;
}> = ({ pendingCount, syncing, onSync, isEn }) => {
  if (pendingCount === 0) return null;
  return (
    <div className="rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3 text-xs border bg-orange-500/15 border-orange-500/40 text-orange-200">
      <div className="flex items-center gap-2">
        <WifiOff className="w-4 h-4 shrink-0" />
        <span>
          {isEn
            ? `${pendingCount} manual record(s) queued offline pending synchronization.`
            : `${pendingCount} رکورد دستی در صف آفلاین ذخیره شده و در انتظار همگام‌سازی است.`}
        </span>
      </div>
      <button
        onClick={onSync}
        disabled={syncing}
        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-orange-500/30 hover:bg-orange-500/40 text-orange-100 font-bold disabled:opacity-50"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
        {isEn ? 'Sync Now' : 'همگام‌سازی'}
      </button>
    </div>
  );
};
