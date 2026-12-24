import React, { useEffect, useState, useCallback } from 'react';
import { BarChart3, RefreshCw, Info } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { fetchPrkReports } from '../../services/parkingApi';
import { prkInputClass, prkPanelClass } from './PrkShared';
import { formatPanelDateTime } from '../../utils/dateLocale';

interface Props {
  isLightMode: boolean;
}

export const PrkReportsPage: React.FC<Props> = ({ isLightMode }) => {
  const { isEn } = useLanguage();
  const [reportType, setReportType] = useState('prk_activity');
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchPrkReports(reportType);
      setRows(res.rows || []);
    } finally {
      setLoading(false);
    }
  }, [reportType]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-4 animate-fadeIn">
      <div className={`p-4 rounded-2xl ${prkPanelClass(isLightMode)} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-teal-400" />
            {isEn ? 'Parking Reports' : 'گزارش‌های پارکینگ'}
          </h2>
          <p className="text-xs opacity-70 flex items-center gap-1.5 mt-0.5">
            <Info className="w-3.5 h-3.5 text-amber-400" />
            {isEn
              ? 'Recorded occupancy reports are distinguished from sensor-confirmed occupancy.'
              : 'گزارش‌های اشغال ثبت‌شده به‌صورت شفاف از سنسور لحظه‌ای تفکیک می‌شوند.'}
          </p>
        </div>
        <div className="flex gap-2">
          <select value={reportType} onChange={(e) => setReportType(e.target.value)} className={`${prkInputClass(isLightMode)} !w-auto`}>
            <option value="prk_activity">{isEn ? 'Daily Parking Activity' : 'فعالیت و تردد پارکینگ'}</option>
            <option value="prk_occupancy">{isEn ? 'Recorded Occupancy' : 'وضعیت اشغال ثبت‌شده'}</option>
            <option value="prk_expiring_permissions">{isEn ? 'Expiring Permissions (7d)' : 'مجوزهای نزدیک انقضا'}</option>
            <option value="prk_violations">{isEn ? 'Parking Violations' : 'گزارش تخلفات'}</option>
          </select>
          <button type="button" onClick={load} className="p-2 rounded-xl bg-white/5 border border-white/10 cursor-pointer">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className={`p-4 rounded-2xl ${prkPanelClass(isLightMode)} overflow-x-auto`}>
        <table className="w-full text-xs">
          <thead>
            <tr className="opacity-65 border-b border-white/10">
              <th className="p-2 text-start">{isEn ? 'Reference' : 'مرجع'}</th>
              <th className="p-2 text-start">{isEn ? 'Person / Vehicle' : 'شخص / خودرو'}</th>
              <th className="p-2 text-start">{isEn ? 'Area / Source' : 'محدوده / منبع'}</th>
              <th className="p-2 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
              <th className="p-2 text-start">{isEn ? 'Date / Time' : 'زمان'}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={5} className="p-6 text-center opacity-60">{isEn ? 'No data available.' : 'داده‌ای یافت نشد.'}</td></tr>}
            {rows.map((r, i) => (
              <tr key={i} className="border-b border-white/5">
                <td className="p-2 font-mono font-bold">{r.ref}</td>
                <td className="p-2">{r.person}</td>
                <td className="p-2">{r.scope}</td>
                <td className="p-2">{r.status}</td>
                <td className="p-2 font-mono text-[10px]">{formatPanelDateTime(r.timestamp, isEn)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
