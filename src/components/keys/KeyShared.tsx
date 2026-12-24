import React from 'react';

export function keyPanelClass(isLightMode: boolean): string {
  return isLightMode
    ? 'bg-white border border-slate-200 text-slate-900 shadow-sm'
    : 'bg-slate-900/60 border border-white/10 text-slate-100 backdrop-blur-xl';
}

export function keyInputClass(isLightMode: boolean): string {
  return isLightMode
    ? 'w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/40'
    : 'w-full px-3 py-2 rounded-xl border border-white/15 bg-slate-950/70 text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/40';
}

export const KEY_STATUS_MAP: Record<string, { fa: string; en: string; cls: string }> = {
  available: { fa: 'موجود', en: 'Available', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  checked_out: { fa: 'تحویل داده شده', en: 'Checked Out', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/30' },
  under_investigation: { fa: 'در حال بررسی', en: 'Under Investigation', cls: 'bg-orange-500/20 text-orange-300 border-orange-500/30' },
  restricted: { fa: 'محدود شده', en: 'Restricted', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  lost: { fa: 'مفقود شده', en: 'Lost', cls: 'bg-rose-500/25 text-rose-300 border-rose-500/40' },
  damaged: { fa: 'آسیب دیده', en: 'Damaged', cls: 'bg-orange-500/20 text-orange-300 border-orange-500/30' },
  decommissioned: { fa: 'خارج از رده', en: 'Decommissioned', cls: 'bg-slate-500/20 text-slate-400 border-slate-500/30' },
  pending_approval: { fa: 'در انتظار تایید', en: 'Pending Approval', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  approved: { fa: 'تایید شده', en: 'Approved', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  rejected: { fa: 'رد شده', en: 'Rejected', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
  issued: { fa: 'تحویل شده', en: 'Issued', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/30' },
  active: { fa: 'در اختیار', en: 'Active', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/30' },
  returned: { fa: 'برگشت داده شده', en: 'Returned', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  partially_returned: { fa: 'برگشت جزئی', en: 'Partially Returned', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  not_returned: { fa: 'برنگشته', en: 'Not Returned', cls: 'bg-rose-500/25 text-rose-300 border-rose-500/40' },
  open: { fa: 'باز', en: 'Open', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
};

export const KEY_EVENT_TYPE_LABELS: Record<string, { fa: string; en: string }> = {
  lost: { fa: 'مفقودی کلید', en: 'Lost Key' },
  damaged: { fa: 'آسیب‌دیدگی کلید', en: 'Damaged Key' },
  unauthorized_use: { fa: 'استفاده غیرمجاز', en: 'Unauthorized Use' },
  unauthorized_return: { fa: 'برگشت توسط فرد غیرمجاز', en: 'Unauthorized Return' },
  missing_from_storage: { fa: 'نبودن در کابینت', en: 'Missing from Storage' },
  suspicious_activity: { fa: 'فعالیت مشکوک', en: 'Suspicious Activity' },
  emergency_access: { fa: 'دسترسی اضطراری', en: 'Emergency Access' },
  lock_replaced: { fa: 'تعویض قفل', en: 'Lock Replaced' },
};

export const KeyBadge: React.FC<{ value: string; isEn: boolean }> = ({ value, isEn }) => {
  const m = KEY_STATUS_MAP[value] || { fa: value, en: value, cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30' };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${m.cls}`}>
      {isEn ? m.en : m.fa}
    </span>
  );
};
