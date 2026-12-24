import React from 'react';

export function prkPanelClass(isLightMode: boolean): string {
  return isLightMode
    ? 'bg-white border border-slate-200 text-slate-900 shadow-sm'
    : 'bg-slate-900/60 border border-white/10 text-slate-100 backdrop-blur-xl';
}

export function prkInputClass(isLightMode: boolean): string {
  return isLightMode
    ? 'w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500/40'
    : 'w-full px-3 py-2 rounded-xl border border-white/15 bg-slate-950/70 text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500/40';
}

export const PRK_SPACE_CATEGORY_LABELS: Record<string, { fa: string; en: string; cls: string }> = {
  dedicated: { fa: 'اختصاصی', en: 'Dedicated', cls: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30' },
  general: { fa: 'عمومی / اشتراکی', en: 'General', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/30' },
  visitor: { fa: 'مراجعان', en: 'Visitor', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  management: { fa: 'مدیریتی', en: 'Management', cls: 'bg-purple-500/20 text-purple-300 border-purple-500/30' },
  accessible: { fa: 'مناسب‌سازی‌شده', en: 'Accessible', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30' },
  motorcycle: { fa: 'موتورسیکلت', en: 'Motorcycle', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  ev_charging: { fa: 'شارژ خودرو برقی', en: 'EV Charging', cls: 'bg-lime-500/20 text-lime-300 border-lime-500/30' },
};

export const PRK_OCCUPANCY_LABELS: Record<string, { fa: string; en: string; cls: string }> = {
  available: { fa: 'آزاد (ثبت‌شده)', en: 'Available (Recorded)', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  occupied: { fa: 'اشغال‌شده (ثبت‌شده)', en: 'Occupied (Recorded)', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
  reserved: { fa: 'رزروشده', en: 'Reserved', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  unavailable: { fa: 'خارج از دسترس', en: 'Unavailable', cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30' },
};

export const PRK_STATUS_LABELS: Record<string, { fa: string; en: string; cls: string }> = {
  pending: { fa: 'در انتظار تایید', en: 'Pending', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  active: { fa: 'فعال', en: 'Active', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  approved: { fa: 'تاییدشده', en: 'Approved', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  rejected: { fa: 'ردشده', en: 'Rejected', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
  suspended: { fa: 'تعلیق‌شده', en: 'Suspended', cls: 'bg-orange-500/20 text-orange-300 border-orange-500/30' },
  revoked: { fa: 'لغوشده', en: 'Revoked', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
  released: { fa: 'آزادشده', en: 'Released', cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30' },
  cancelled: { fa: 'لغوشده', en: 'Cancelled', cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30' },
  expired: { fa: 'منقضی‌شده', en: 'Expired', cls: 'bg-slate-500/20 text-slate-400 border-slate-500/30' },
  completed: { fa: 'تکمیل‌شده', en: 'Completed', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30' },
  open: { fa: 'باز', en: 'Open', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
  under_review: { fa: 'در حال بررسی', en: 'Under Review', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  resolved: { fa: 'حل‌شده', en: 'Resolved', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  dismissed: { fa: 'بسته‌شده / بی‌اثر', en: 'Dismissed', cls: 'bg-slate-500/20 text-slate-400 border-slate-500/30' },
  maintenance: { fa: 'تعمیرات', en: 'Maintenance', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  closed: { fa: 'بسته', en: 'Closed', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
  blocked: { fa: 'مسدود', en: 'Blocked', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
  inactive: { fa: 'غیرفعال', en: 'Inactive', cls: 'bg-slate-500/20 text-slate-400 border-slate-500/30' },
};

export const PRK_PERMISSION_TYPE_LABELS: Record<string, { fa: string; en: string }> = {
  permanent: { fa: 'دائم', en: 'Permanent' },
  temporary: { fa: 'موقت', en: 'Temporary' },
  visitor: { fa: 'مراجعان', en: 'Visitor' },
  shared: { fa: 'اشتراکی / عمومی', en: 'Shared Parking' },
  special: { fa: 'مجوز ویژه', en: 'Special Authorization' },
};

export const PRK_VIOLATION_TYPE_LABELS: Record<string, { fa: string; en: string }> = {
  unauthorized_vehicle: { fa: 'خودروی غیرمجاز', en: 'Unauthorized Vehicle' },
  unauthorized_area: { fa: 'محدوده غیرمجاز', en: 'Unauthorized Parking Area' },
  wrong_space: { fa: 'توقف در فضای اشتباه', en: 'Wrong Parking Space' },
  expired_permission: { fa: 'مجوز منقضی‌شده', en: 'Expired Permission' },
  vehicle_mismatch: { fa: 'عدم تطابق پلاک/خودرو', en: 'Vehicle Not Matching Record' },
  outside_permitted_hours: { fa: 'توقف خارج از ساعت مجاز', en: 'Outside Permitted Hours' },
  blocking_access: { fa: 'سد معبر یا مسدودسازی', en: 'Blocking Vehicle/Access' },
  duration_exceeded: { fa: 'تجاوز از مدت مجاز', en: 'Exceeded Duration' },
  other: { fa: 'سایر تخلفات', en: 'Other' },
};

export const PrkBadge: React.FC<{
  value: string;
  map?: Record<string, { fa: string; en: string; cls: string }>;
  isEn: boolean;
}> = ({ value, map = PRK_STATUS_LABELS, isEn }) => {
  const m = map[value] || { fa: value, en: value, cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30' };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${m.cls}`}>
      {isEn ? m.en : m.fa}
    </span>
  );
};
