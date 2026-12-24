import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, RefreshCw } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { fetchPatReports } from '../../services/patrolApi';
import { patInputClass, patPanelClass } from './PatShared';
import { formatPanelDateTime } from '../../utils/dateLocale';

interface Props {
  isLightMode: boolean;
}

export const PatReportsPage: React.FC<Props> = ({ isLightMode }) => {
  const { isEn } = useLanguage();
  const [type, setType] = useState('pat_executions');
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchPatReports(type);
      setRows(res.rows || []);
    } finally {
      setLoading(false);
    }
  }, [type]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-4 animate-fadeIn">
      <div className={`p-4 rounded-2xl ${patPanelClass(isLightMode)} flex flex-wrap items-center justify-between gap-3`}>
        <h2 className="text-lg font-extrabold flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-sky-400" />
          {isEn ? 'Patrol Reports' : 'گزارش‌های مدیریت گشت'}
        </h2>
        <div className="flex gap-2">
          <select value={type} onChange={(e) => setType(e.target.value)} className={`${patInputClass(isLightMode)} !w-auto`}>
            <option value="pat_executions">{isEn ? 'Patrol Completion & Activity' : 'تکمیل و فعالیت گشت‌ها'}</option>
            <option value="pat_missed">{isEn ? 'Missed & Incomplete Patrols' : 'گشت‌های ازدست‌رفته و ناقص'}</option>
            <option value="pat_observations">{isEn ? 'Patrol Observations' : 'مشاهدات گشت'}</option>
          </select>
          <button type="button" onClick={load} className="p-2 rounded-xl bg-white/5 border border-white/10 cursor-pointer"><RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /></button>
        </div>
      </div>

      <div className={`p-4 rounded-2xl ${patPanelClass(isLightMode)} overflow-x-auto`}>
        <table className="w-full text-xs">
          <thead>
            <tr className="opacity-65 border-b border-white/10">
              <th className="p-2 text-start">{isEn ? 'Ref' : 'مرجع'}</th>
              <th className="p-2 text-start">{isEn ? 'Guard / Reporter' : 'نگهبان / گزارشگر'}</th>
              <th className="p-2 text-start">{isEn ? 'Route / Category' : 'مسیر / دسته'}</th>
              <th className="p-2 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
              <th className="p-2 text-start">{isEn ? 'Timestamp' : 'زمان'}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={5} className="p-6 text-center opacity-60">{isEn ? 'No data available.' : 'داده‌ای یافت نشد.'}</td></tr>}
            {rows.map((r, i) => (
              <tr key={i} className="border-b border-white/5">
                <td className="p-2 font-mono font-bold">{r.ref}</td>
                <td className="p-2">{r.person}</td>
                <td className="p-2">{r.scope}</td>
                <td className="p-2 font-mono">{r.status}</td>
                <td className="p-2 font-mono text-[10px]">{formatPanelDateTime(r.timestamp, isEn)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
