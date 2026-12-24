import React from 'react';

export function patPanelClass(isLightMode: boolean): string {
  return isLightMode
    ? 'bg-white border border-slate-200 text-slate-900 shadow-sm'
    : 'bg-slate-900/60 border border-white/10 text-slate-100 backdrop-blur-xl';
}

export function patInputClass(isLightMode: boolean): string {
  return isLightMode
    ? 'w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/40'
    : 'w-full px-3 py-2 rounded-xl border border-white/15 bg-slate-950/70 text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/40';
}

export const PAT_STATUS_MAP: Record<string, { fa: string; en: string; cls: string }> = {
  scheduled: { fa: 'زمان‌بندی شده', en: 'Scheduled', cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30' },
  assigned: { fa: 'تخصیص داده شده', en: 'Assigned', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/30' },
  acknowledged: { fa: 'تایید شده توسط نگهبان', en: 'Acknowledged', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30' },
  in_progress: { fa: 'در حال اجرا', en: 'In Progress', cls: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30' },
  completed: { fa: 'تکمیل شده', en: 'Completed', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  incomplete: { fa: 'ناقص', en: 'Incomplete', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  missed: { fa: 'از دست رفته', en: 'Missed', cls: 'bg-rose-500/25 text-rose-300 border-rose-500/40' },
  cancelled: { fa: 'لغو شده', en: 'Cancelled', cls: 'bg-slate-500/20 text-slate-400 border-slate-500/30' },
  verified: { fa: 'تایید موفق', en: 'Verified', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  verified_late: { fa: 'تایید با تاخیر', en: 'Verified Late', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  not_visited: { fa: 'ثبت نشده', en: 'Not Visited', cls: 'bg-slate-500/20 text-slate-400 border-slate-500/30' },
  failed: { fa: 'ناموفق', en: 'Failed', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
  manual_exception: { fa: 'استثناء دستی', en: 'Manual Exception', cls: 'bg-orange-500/20 text-orange-300 border-orange-500/30' },
  active: { fa: 'فعال', en: 'Active', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  inactive: { fa: 'غیرفعال', en: 'Inactive', cls: 'bg-slate-500/20 text-slate-400 border-slate-500/30' },
  maintenance: { fa: 'تعمیر/نگهداری', en: 'Maintenance', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
};

export const PAT_ROUTE_TYPE_LABELS: Record<string, { fa: string; en: string }> = {
  indoor: { fa: 'داخلی', en: 'Indoor' },
  outdoor: { fa: 'محوطه باز', en: 'Outdoor' },
  perimeter: { fa: 'پیرامونی', en: 'Perimeter' },
  parking: { fa: 'پارکینگ', en: 'Parking Area' },
  building_specific: { fa: 'ساختمان خاص', en: 'Building-Specific' },
  custom: { fa: 'سفارشی', en: 'Custom' },
};

export const PAT_OBS_CATEGORY_LABELS: Record<string, { fa: string; en: string }> = {
  door_open: { fa: 'درب باز', en: 'Door Left Open' },
  damaged_equipment: { fa: 'خسارت به تجهیز', en: 'Damaged Equipment' },
  suspicious_activity: { fa: 'فعالیت مشکوک', en: 'Suspicious Activity' },
  lighting_failure: { fa: 'نقص روشنایی', en: 'Lighting Failure' },
  water_leakage: { fa: 'نشت آب', en: 'Water Leakage' },
  unauthorized_presence: { fa: 'حضور غیرمجاز', en: 'Unauthorized Presence' },
  fire_safety: { fa: 'ایمنی حریق', en: 'Fire Safety Issue' },
  unusual_noise: { fa: 'صدای غیرعادی', en: 'Unusual Noise' },
  equipment_malfunction: { fa: 'نقص تجهیزات امنیتی', en: 'Security Equipment Malfunction' },
  other: { fa: 'سایر', en: 'Other' },
};

export const PatBadge: React.FC<{ value: string; isEn: boolean }> = ({ value, isEn }) => {
  const m = PAT_STATUS_MAP[value] || { fa: value, en: value, cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30' };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${m.cls}`}>
      {isEn ? m.en : m.fa}
    </span>
  );
};
