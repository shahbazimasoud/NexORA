import React from 'react';

export function vamPanelClass(isLightMode: boolean): string {
  return isLightMode
    ? 'bg-white border border-slate-200 text-slate-900 shadow-sm'
    : 'bg-slate-900/60 border border-white/10 text-slate-100 backdrop-blur-xl';
}

export function vamInputClass(isLightMode: boolean): string {
  return isLightMode
    ? 'w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40'
    : 'w-full px-3 py-2 rounded-xl border border-white/15 bg-slate-950/70 text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-cyan-500/40';
}

export const VISIT_STATUS_META: Record<string, { fa: string; en: string; cls: string }> = {
  draft: { fa: 'پیش‌نویس', en: 'Draft', cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30' },
  pending_approval: { fa: 'در انتظار تایید', en: 'Pending Approval', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  approved: { fa: 'تایید شده', en: 'Approved', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30' },
  rejected: { fa: 'رد شده', en: 'Rejected', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
  cancelled: { fa: 'لغو شده', en: 'Cancelled', cls: 'bg-slate-500/20 text-slate-400 border-slate-500/30' },
  expired: { fa: 'منقضی شده', en: 'Expired', cls: 'bg-orange-500/20 text-orange-300 border-orange-500/30' },
  checked_in: { fa: 'حاضر در سازمان', en: 'Checked In', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  checked_out: { fa: 'خارج شده', en: 'Checked Out', cls: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30' },
};

export const RESTRICTION_STATUS_META: Record<string, { fa: string; en: string; cls: string }> = {
  pending_approval: { fa: 'در انتظار تایید', en: 'Pending', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  active: { fa: 'فعال', en: 'Active', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
  suspended: { fa: 'معلق', en: 'Suspended', cls: 'bg-orange-500/20 text-orange-300 border-orange-500/30' },
  cancelled: { fa: 'لغو شده', en: 'Cancelled', cls: 'bg-slate-500/20 text-slate-400 border-slate-500/30' },
  expired: { fa: 'منقضی شده', en: 'Expired', cls: 'bg-slate-500/20 text-slate-400 border-slate-500/30' },
};

export const PERSON_CATEGORIES: Array<{ id: string; fa: string; en: string }> = [
  { id: 'visitor', fa: 'مراجع عادی', en: 'Visitor' },
  { id: 'contractor', fa: 'پیمانکار', en: 'Contractor' },
  { id: 'vendor', fa: 'تامین‌کننده', en: 'Vendor' },
  { id: 'vip', fa: 'مهمان ویژه (VIP)', en: 'VIP Guest' },
  { id: 'auditor', fa: 'ممیز / بازرس', en: 'Auditor' },
  { id: 'former_employee', fa: 'کارمند سابق', en: 'Former Employee' },
  { id: 'delivery', fa: 'پیک / تحویل', en: 'Delivery' },
  { id: 'other', fa: 'سایر', en: 'Other' },
];

export const StatusBadge: React.FC<{ status: string; map?: typeof VISIT_STATUS_META; isEn: boolean }> = ({
  status,
  map = VISIT_STATUS_META,
  isEn,
}) => {
  const meta = map[status] || { fa: status, en: status, cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30' };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${meta.cls}`}>
      {isEn ? meta.en : meta.fa}
    </span>
  );
};
