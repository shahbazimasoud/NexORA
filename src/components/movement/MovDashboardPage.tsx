import React, { useEffect, useState, useCallback } from 'react';
import { PackageCheck, Truck, Clock, AlertTriangle, RotateCcw, CheckCircle2, FileWarning, RefreshCw, ArrowRight } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { fetchMovDashboard } from '../../services/movementApi';
import { MovDashboardSummary } from '../../types/movement';
import { movPanelClass } from './MovShared';

interface Props {
  isLightMode: boolean;
  onNavigate?: (tab: string) => void;
}

export const MovDashboardPage: React.FC<Props> = ({ isLightMode, onNavigate }) => {
  const { isEn } = useLanguage();
  const [summary, setSummary] = useState<MovDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchMovDashboard();
      setSummary(res.summary);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const cards = summary
    ? [
        { label: isEn ? 'Total Requests' : 'کل درخواست‌ها', value: summary.totalRequests, icon: PackageCheck, cls: 'text-violet-400', tab: 'mov-requests' },
        { label: isEn ? 'Pending Approvals' : 'در انتظار تایید', value: summary.pendingApprovals, icon: Clock, cls: 'text-amber-400', tab: 'mov-requests' },
        { label: isEn ? 'Ready for Dispatch' : 'آماده ارسال', value: summary.readyForDispatch, icon: CheckCircle2, cls: 'text-cyan-400', tab: 'mov-operations' },
        { label: isEn ? 'In Transit' : 'در مسیر انتقال', value: summary.inTransit, icon: Truck, cls: 'text-indigo-400', tab: 'mov-operations' },
        { label: isEn ? 'Awaiting Receipt' : 'در انتظار تحویل', value: summary.awaitingReceipt, icon: PackageCheck, cls: 'text-purple-400', tab: 'mov-operations' },
        { label: isEn ? 'Partially Received' : 'تحویل جزئی', value: summary.partiallyReceived, icon: AlertTriangle, cls: 'text-orange-400', tab: 'mov-operations' },
        { label: isEn ? 'Overdue Returns' : 'برگشت‌های معوق', value: summary.overdueReturns, icon: RotateCcw, cls: 'text-rose-400', tab: 'mov-returns' },
        { label: isEn ? 'Open Discrepancies' : 'مغایرت‌های باز', value: summary.openDiscrepancies, icon: FileWarning, cls: 'text-rose-400', tab: 'mov-discrepancies' },
      ]
    : [];

  return (
    <div className="space-y-4 animate-fadeIn">
      <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <Truck className="w-5 h-5 text-violet-400" />
            {isEn ? 'Material Movement Dashboard' : 'داشبورد جابجایی و خروج کالا'}
          </h2>
          <p className="text-xs opacity-70 mt-0.5">
            {isEn
              ? 'Controlled authorization, dispatch, immutable Chain of Custody, receipts, returns & discrepancies.'
              : 'کنترل مجوزها، خروج، زنجیره تحویل غیرقابل‌تغییر (Chain of Custody)، تحویل جزئی، برگشت و مغایرت‌ها.'}
          </p>
        </div>
        <button type="button" onClick={load} className="px-3 py-2 rounded-xl text-xs font-semibold bg-violet-500/15 text-violet-400 border border-violet-500/30 flex items-center gap-1.5 cursor-pointer">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {isEn ? 'Refresh' : 'بروزرسانی'}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <button key={c.label} type="button" onClick={() => onNavigate?.(c.tab)} className={`p-4 rounded-2xl ${movPanelClass(isLightMode)} text-start hover:border-violet-500/40 transition cursor-pointer group`}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-semibold opacity-75">{c.label}</span>
                <Icon className={`w-4 h-4 ${c.cls}`} />
              </div>
              <div className="text-2xl font-extrabold tabular-nums">{c.value}</div>
              <div className="text-[10px] opacity-55 mt-1 flex items-center justify-end">
                <ArrowRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition" />
              </div>
            </button>
          );
        })}
      </div>

      <div className={`p-4 rounded-2xl ${movPanelClass(isLightMode)}`}>
        <h3 className="text-xs font-bold text-violet-400 mb-2">{isEn ? 'Chain of Custody Lifecycle' : 'چرخه زنجیره تحویل و مسئولیت'}</h3>
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {(isEn
            ? ['Draft / Request', 'Multi-Stage Approval', 'Dispatch Auth', 'Security Release', 'Carrier Custody', 'Arrival Confirm', 'Full / Partial Receipt', 'Return / Close']
            : ['ثبت درخواست', 'تایید چندمرحله‌ای', 'مجوز ارسال', 'خروج حراست', 'تحویل به حامل', 'تایید ورود مقصد', 'تحویل کامل/جزئی', 'برگشت و بستن']
          ).map((step, i, arr) => (
            <React.Fragment key={step}>
              <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 font-semibold">{step}</span>
              {i < arr.length - 1 && <span className="opacity-40">→</span>}
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );
};
