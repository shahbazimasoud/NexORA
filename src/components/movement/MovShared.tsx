import React from 'react';

export function movPanelClass(isLightMode: boolean): string {
  return isLightMode
    ? 'bg-white border border-slate-200 text-slate-900 shadow-sm'
    : 'bg-slate-900/60 border border-white/10 text-slate-100 backdrop-blur-xl';
}

export function movInputClass(isLightMode: boolean): string {
  return isLightMode
    ? 'w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-violet-500/40'
    : 'w-full px-3 py-2 rounded-xl border border-white/15 bg-slate-950/70 text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-violet-500/40';
}

export const MOV_TYPE_LABELS: Record<string, { fa: string; en: string }> = {
  internal_transfer: { fa: 'انتقال داخلی بین ساختمان‌ها', en: 'Internal Building Transfer' },
  department_transfer: { fa: 'انتقال بین دپارتمان‌ها', en: 'Department Transfer' },
  temporary_exit: { fa: 'خروج موقت (قابل برگشت)', en: 'Temporary Exit' },
  permanent_exit: { fa: 'خروج دائم', en: 'Permanent Exit' },
  contractor_handover: { fa: 'تحویل به پیمانکار', en: 'Contractor Handover' },
  return_to_org: { fa: 'برگشت به سازمان', en: 'Return to Organization' },
  other: { fa: 'سایر', en: 'Other' },
};

export const MOV_STATUS_LABELS: Record<string, { fa: string; en: string; cls: string }> = {
  draft: { fa: 'پیش‌نویس', en: 'Draft', cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30' },
  pending_approval: { fa: 'در انتظار تایید', en: 'Pending Approval', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  approved: { fa: 'تاییدشده', en: 'Approved', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  rejected: { fa: 'ردشده', en: 'Rejected', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
  ready_for_dispatch: { fa: 'آماده ارسال', en: 'Ready for Dispatch', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30' },
  released: { fa: 'خارج‌شده از مبدا', en: 'Released', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/30' },
  in_transit: { fa: 'در مسیر انتقال', en: 'In Transit', cls: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30' },
  arrived: { fa: 'رسیده به مقصد', en: 'Arrived', cls: 'bg-violet-500/20 text-violet-300 border-violet-500/30' },
  awaiting_receipt: { fa: 'در انتظار تحویل', en: 'Awaiting Receipt', cls: 'bg-purple-500/20 text-purple-300 border-purple-500/30' },
  received: { fa: 'تحویل‌شده (کامل)', en: 'Received', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  partially_received: { fa: 'تحویل جزئی', en: 'Partially Received', cls: 'bg-orange-500/20 text-orange-300 border-orange-500/30' },
  disputed: { fa: 'دارای اختلاف/مغایرت', en: 'Disputed', cls: 'bg-rose-500/25 text-rose-300 border-rose-500/40' },
  return_pending: { fa: 'در انتظار برگشت', en: 'Return Pending', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  returned: { fa: 'برگشت‌داده شده', en: 'Returned', cls: 'bg-teal-500/20 text-teal-300 border-teal-500/30' },
  closed: { fa: 'بسته‌شده', en: 'Closed', cls: 'bg-slate-500/20 text-slate-400 border-slate-500/30' },
  cancelled: { fa: 'لغوشده', en: 'Cancelled', cls: 'bg-slate-500/20 text-slate-400 border-slate-500/30' },
  open: { fa: 'باز', en: 'Open', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
  investigating: { fa: 'در حال بررسی', en: 'Investigating', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  resolved: { fa: 'حل‌شده', en: 'Resolved', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
};

export const MOV_DISCREPANCY_LABELS: Record<string, { fa: string; en: string }> = {
  missing_item: { fa: 'قلم مفقودی', en: 'Missing Item' },
  quantity_mismatch: { fa: 'مغایرت تعداد', en: 'Quantity Mismatch' },
  damaged_item: { fa: 'آسیب‌دیدگی کالا', en: 'Damaged Item' },
  wrong_item: { fa: 'کالای اشتباه', en: 'Wrong Item' },
  serial_mismatch: { fa: 'عدم تطابق سریال', en: 'Serial Number Mismatch' },
  delivery_not_confirmed: { fa: 'عدم تایید تحویل', en: 'Delivery Not Confirmed' },
  custody_dispute: { fa: 'اختلاف زنجیره مسئولیت', en: 'Custody Dispute' },
  other: { fa: 'سایر موارد', en: 'Other' },
};

export const MovBadge: React.FC<{ value: string; isEn: boolean }> = ({ value, isEn }) => {
  const m = MOV_STATUS_LABELS[value] || { fa: value, en: value, cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30' };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${m.cls}`}>
      {isEn ? m.en : m.fa}
    </span>
  );
};
