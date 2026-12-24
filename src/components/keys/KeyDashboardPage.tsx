import React, { useCallback, useEffect, useState } from 'react';
import { KeyRound, RefreshCw, AlertTriangle, ShieldAlert, Info, Package, Clock, CheckCircle2 } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { fetchKeyDashboard } from '../../services/keyApi';
import { KeyDashboardSummary } from '../../types/keys';
import { keyPanelClass } from './KeyShared';

interface Props {
  isLightMode: boolean;
  onNavigate?: (tab: string) => void;
}

export const KeyDashboardPage: React.FC<Props> = ({ isLightMode, onNavigate }) => {
  const { isEn } = useLanguage();
  const [summary, setSummary] = useState<KeyDashboardSummary | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchKeyDashboard();
      setSummary(res.summary);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const cards = summary ? [
    { label: isEn ? 'Total Keys' : 'کل کلیدها', value: summary.totalKeys, cls: 'text-amber-400', icon: KeyRound },
    { label: isEn ? 'Available' : 'موجود', value: summary.availableKeys, cls: 'text-emerald-400', icon: CheckCircle2 },
    { label: isEn ? 'Currently Issued' : 'تحویل داده شده', value: summary.issuedKeys, cls: 'text-sky-400', icon: Package },
    { label: isEn ? 'Overdue Keys' : 'معوق', value: summary.overdueKeys, cls: 'text-rose-400', icon: Clock },
    { label: isEn ? 'Master Keys' : 'کلیدهای مادر', value: summary.masterKeys, cls: 'text-orange-400', icon: ShieldAlert },
    { label: isEn ? 'Pending Requests' : 'درخواست‌های در انتظار', value: summary.pendingRequests, cls: 'text-cyan-400', icon: Clock },
    { label: isEn ? 'Lost / Damaged' : 'مفقود / آسیب‌دیده', value: summary.lostOrDamagedKeys, cls: 'text-rose-400', icon: AlertTriangle },
    { label: isEn ? 'Emergency Access' : 'تحویل اضطراری', value: summary.emergencyCheckouts, cls: 'text-amber-400', icon: ShieldAlert },
  ] : [];

  return (
    <div className="space-y-4 animate-fadeIn">
      <div className={`p-4 rounded-2xl ${keyPanelClass(isLightMode)} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-amber-400" />
            {isEn ? 'Key Management Dashboard' : 'داشبورد مدیریت کلیدها'}
          </h2>
          <p className="text-xs opacity-70 flex items-center gap-1.5 mt-0.5">
            <Info className="w-3.5 h-3.5 text-amber-400" />
            {isEn
              ? 'Key cabinets are manually managed; no sensor-based electronic cabinet control is claimed.'
              : 'کابینت‌های کلید به‌صورت دستی مدیریت می‌شوند و اتصال به سنسور کابینت هوشمند وجود ندارد.'}
          </p>
        </div>
        <div className="flex gap-2">
          {onNavigate && (
            <>
              <button type="button" onClick={() => onNavigate('key-operations')} className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer">
                {isEn ? 'Checkout / Return' : 'تحویل / برگشت'}
              </button>
              <button type="button" onClick={() => onNavigate('key-registry')} className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs font-bold cursor-pointer">
                {isEn ? 'Registry' : 'ثبت کلیدها'}
              </button>
            </>
          )}
          <button type="button" onClick={load} className="p-2 rounded-xl bg-white/5 border border-white/10 cursor-pointer">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((c, idx) => {
          const Icon = c.icon;
          return (
            <div key={idx} className={`p-4 rounded-2xl ${keyPanelClass(isLightMode)} flex items-center justify-between`}>
              <div>
                <div className="text-[11px] opacity-65">{c.label}</div>
                <div className={`text-2xl font-black mt-1 ${c.cls}`}>{c.value}</div>
              </div>
              <Icon className={`w-6 h-6 opacity-70 ${c.cls}`} />
            </div>
          );
        })}
      </div>
    </div>
  );
};
