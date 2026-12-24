import React from 'react';

export function incPanelClass(isLightMode: boolean): string {
  return isLightMode
    ? 'bg-white border border-slate-200 text-slate-900 shadow-sm'
    : 'bg-slate-900/60 border border-white/10 text-slate-100 backdrop-blur-xl';
}

export function incInputClass(isLightMode: boolean): string {
  return isLightMode
    ? 'w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/40'
    : 'w-full px-3 py-2 rounded-xl border border-white/15 bg-slate-950/70 text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/40';
}

export const INC_STATUS_META: Record<string, { fa: string; en: string; cls: string }> = {
  draft: { fa: 'پیش‌نویس', en: 'Draft', cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30' },
  reported: { fa: 'ثبت‌شده', en: 'Reported', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/30' },
  pending_assessment: { fa: 'در انتظار ارزیابی', en: 'Pending Assessment', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  accepted: { fa: 'پذیرفته‌شده', en: 'Accepted', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30' },
  assigned: { fa: 'ارجاع‌شده', en: 'Assigned', cls: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30' },
  under_investigation: { fa: 'در حال بررسی', en: 'Under Investigation', cls: 'bg-purple-500/20 text-purple-300 border-purple-500/30' },
  action_required: { fa: 'نیازمند اقدام', en: 'Action Required', cls: 'bg-orange-500/20 text-orange-300 border-orange-500/30' },
  pending_review: { fa: 'در انتظار بازبینی', en: 'Pending Review', cls: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30' },
  resolved: { fa: 'حل‌شده', en: 'Resolved', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  closed: { fa: 'بسته‌شده', en: 'Closed', cls: 'bg-slate-500/20 text-slate-400 border-slate-500/30' },
  rejected: { fa: 'ردشده', en: 'Rejected', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
  reopened: { fa: 'بازگشایی‌شده', en: 'Reopened', cls: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/30' },
};

export const INC_SEVERITY_META: Record<string, { fa: string; en: string; cls: string }> = {
  low: { fa: 'کم', en: 'Low', cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30' },
  medium: { fa: 'متوسط', en: 'Medium', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  high: { fa: 'بالا', en: 'High', cls: 'bg-orange-500/20 text-orange-300 border-orange-500/30' },
  critical: { fa: 'بحرانی', en: 'Critical', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/35' },
};

export const INC_PRIORITY_META: Record<string, { fa: string; en: string; cls: string }> = {
  low: { fa: 'کم', en: 'Low', cls: 'bg-slate-500/15 text-slate-300 border-slate-500/25' },
  normal: { fa: 'عادی', en: 'Normal', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/25' },
  high: { fa: 'بالا', en: 'High', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/25' },
  urgent: { fa: 'فوری', en: 'Urgent', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/35' },
};

export const INC_ACTION_STATUS_META: Record<string, { fa: string; en: string; cls: string }> = {
  pending: { fa: 'در انتظار', en: 'Pending', cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30' },
  assigned: { fa: 'ارجاع‌شده', en: 'Assigned', cls: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30' },
  in_progress: { fa: 'در حال انجام', en: 'In Progress', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30' },
  completed: { fa: 'تکمیل‌شده', en: 'Completed', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  rejected: { fa: 'ردشده', en: 'Rejected', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
  overdue: { fa: 'سررسیدگذشته', en: 'Overdue', cls: 'bg-orange-500/25 text-orange-300 border-orange-500/40' },
  cancelled: { fa: 'لغوشده', en: 'Cancelled', cls: 'bg-slate-500/20 text-slate-400 border-slate-500/30' },
};

export const SHIFT_LABELS: Record<string, { fa: string; en: string }> = {
  morning: { fa: 'شیفت صبح', en: 'Morning' },
  afternoon: { fa: 'شیفت عصر', en: 'Afternoon' },
  night: { fa: 'شیفت شب', en: 'Night' },
};

export const SOURCE_LABELS: Record<string, { fa: string; en: string }> = {
  manual_security: { fa: 'ثبت دستی حراست', en: 'Manual Security' },
  guard_report: { fa: 'گزارش نگهبان', en: 'Guard Report' },
  employee_report: { fa: 'گزارش کارمند', en: 'Employee Report' },
  manager_report: { fa: 'گزارش مدیر', en: 'Manager Report' },
  logbook_conversion: { fa: 'تبدیل از دفتر وقایع', en: 'Logbook Conversion' },
  visitor_management: { fa: 'مدیریت مراجعان', en: 'Visitor Management' },
  access_restriction: { fa: 'رویداد محدودیت دسترسی', en: 'Access Restriction Event' },
};

export const IncBadge: React.FC<{
  value: string;
  map?: typeof INC_STATUS_META;
  isEn: boolean;
}> = ({ value, map = INC_STATUS_META, isEn }) => {
  const m = map[value] || { fa: value, en: value, cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30' };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${m.cls}`}>
      {isEn ? m.en : m.fa}
    </span>
  );
};
