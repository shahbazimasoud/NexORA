import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertOctagon,
  Eye,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Settings2,
} from 'lucide-react';
import { IncIncident, IncMetadata } from '../../types/incident';
import { fetchIncidents, fetchIncMetadata } from '../../services/incidentApi';
import {
  IncBadge,
  incInputClass,
  incPanelClass,
  INC_PRIORITY_META,
  INC_SEVERITY_META,
  INC_STATUS_META,
} from './IncShared';
import { CategoriesConfigModal, IncidentFormModal } from './IncModals';
import { formatPanelDate } from '../../utils/dateLocale';
import { useTabRefresh } from '../../hooks/useTabRefresh';

const SCOPE_TITLES: Record<string, { en: string; fa: string; descEn: string; descFa: string }> = {
  all: {
    en: 'All Incidents',
    fa: 'همه حوادث',
    descEn: 'Complete register of security incidents within your authorized building scope.',
    descFa: 'فهرست کامل حوادث امنیتی در محدوده ساختمان‌های مجاز شما.',
  },
  mine: {
    en: 'My Assigned Incidents',
    fa: 'حوادث ارجاع‌شده به من',
    descEn: 'Incidents currently assigned to you for investigation or resolution.',
    descFa: 'حوادثی که مسئولیت بررسی یا حل آن‌ها به شما محول شده است.',
  },
  open: {
    en: 'Open Incidents',
    fa: 'حوادث باز',
    descEn: 'Active incidents requiring assessment, assignment, investigation, or action.',
    descFa: 'حوادث فعال نیازمند ارزیابی، ارجاع، بررسی یا اقدام اصلاحی.',
  },
  review: {
    en: 'Pending Review',
    fa: 'در انتظار بازبینی',
    descEn: 'Incidents awaiting supervisor review before resolution or closure.',
    descFa: 'حوادثی که منتظر بررسی و تایید نهایی پیش از بستن هستند.',
  },
  closed: {
    en: 'Closed Incidents',
    fa: 'حوادث بسته‌شده و حل‌شده',
    descEn: 'Resolved, closed, and rejected incidents retained with full history.',
    descFa: 'حوادث حل‌شده، بسته‌شده یا ردشده با حفظ کامل سوابق.',
  },
};

export const IncListPage: React.FC<{
  scope: 'all' | 'mine' | 'open' | 'review' | 'closed';
  isEn: boolean;
  isLightMode: boolean;
  onSelectIncident: (incidentId: string) => void;
}> = ({ scope, isEn, isLightMode, onSelectIncident }) => {
  const [incidents, setIncidents] = useState<IncIncident[]>([]);
  const [metadata, setMetadata] = useState<IncMetadata | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [buildingId, setBuildingId] = useState('all');
  const [categoryId, setCategoryId] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [status, setStatus] = useState('all');
  const [showCreate, setShowCreate] = useState(false);
  const [showCategories, setShowCategories] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [metaRes, listRes] = await Promise.all([
        fetchIncMetadata(),
        fetchIncidents({ scope, search: search.trim(), buildingId, categoryId, severity, status }),
      ]);
      setMetadata(metaRes);
      setIncidents(listRes.incidents || []);
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Failed loading incidents.' : 'خطا در دریافت لیست حوادث.'));
    } finally {
      setLoading(false);
    }
  }, [scope, search, buildingId, categoryId, severity, status, isEn]);

  useEffect(() => {
    void load();
  }, [load]);

  useTabRefresh(`inc-${scope}`, load);

  const panelCls = incPanelClass(isLightMode);
  const inputCls = incInputClass(isLightMode);
  const meta = SCOPE_TITLES[scope] || SCOPE_TITLES.all;
  const canCreate = Boolean(metadata?.permissions?.['incident.create']);

  return (
    <div className="p-3 sm:p-5 md:p-6 space-y-5 max-w-[1600px] mx-auto animate-fadeIn">
      <div className={`p-5 rounded-2xl ${panelCls} flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
        <div>
          <h1 className="text-lg md:text-xl font-bold flex items-center gap-2">
            <AlertOctagon className="w-5 h-5 text-rose-400" />
            <span>{isEn ? meta.en : meta.fa}</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">{isEn ? meta.descEn : meta.descFa}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCategories(true)}
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5 text-amber-400" />
            <span>{isEn ? 'Categories' : 'دسته‌بندی‌ها'}</span>
          </button>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-amber-400' : ''}`} />
            <span>{isEn ? 'Refresh' : 'بروزرسانی'}</span>
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isEn ? 'New Incident' : 'ثبت حادثه جدید'}</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{error}</div>
      )}

      {/* Filters */}
      <div className={`p-4 rounded-2xl ${panelCls} grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3`}>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isEn ? 'Search code, title, location...' : 'جستجوی کد، عنوان، موقعیت...'}
            className={`${inputCls} ps-9`}
          />
        </div>
        <select value={buildingId} onChange={(e) => setBuildingId(e.target.value)} className={inputCls}>
          <option value="all">{isEn ? 'All Buildings' : 'همه ساختمان‌ها'}</option>
          {(metadata?.buildings || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputCls}>
          <option value="all">{isEn ? 'All Categories' : 'همه دسته‌بندی‌ها'}</option>
          {(metadata?.categories || []).map((c) => <option key={c.id} value={c.id}>{isEn ? c.name : c.nameFa}</option>)}
        </select>
        <select value={severity} onChange={(e) => setSeverity(e.target.value)} className={inputCls}>
          <option value="all">{isEn ? 'All Severities' : 'همه شدت‌ها'}</option>
          {Object.entries(INC_SEVERITY_META).map(([k, v]) => <option key={k} value={k}>{isEn ? v.en : v.fa}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
          <option value="all">{isEn ? 'All Statuses' : 'همه وضعیت‌ها'}</option>
          {Object.entries(INC_STATUS_META).map(([k, v]) => <option key={k} value={k}>{isEn ? v.en : v.fa}</option>)}
        </select>
      </div>

      {/* Table */}
      <div className={`rounded-2xl ${panelCls} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-white/5 text-slate-400">
              <tr>
                <th className="px-3 py-3 text-start">{isEn ? 'Ref' : 'کد مرجع'}</th>
                <th className="px-3 py-3 text-start">{isEn ? 'Title' : 'عنوان'}</th>
                <th className="px-3 py-3 text-start">{isEn ? 'Building' : 'ساختمان'}</th>
                <th className="px-3 py-3 text-start">{isEn ? 'Category' : 'دسته'}</th>
                <th className="px-3 py-3 text-start">{isEn ? 'Severity' : 'شدت'}</th>
                <th className="px-3 py-3 text-start">{isEn ? 'Priority' : 'اولویت'}</th>
                <th className="px-3 py-3 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
                <th className="px-3 py-3 text-start">{isEn ? 'Assignee' : 'مسئول'}</th>
                <th className="px-3 py-3 text-start">{isEn ? 'Date' : 'تاریخ'}</th>
                <th className="px-3 py-3 text-end">{isEn ? 'Action' : 'عملیات'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {incidents.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-slate-400">
                    {loading ? (isEn ? 'Loading...' : 'در حال بارگذاری...') : (isEn ? 'No incidents match these filters.' : 'حادثه‌ای با این فیلترها یافت نشد.')}
                  </td>
                </tr>
              ) : incidents.map((inc) => (
                <tr key={inc.id} className="hover:bg-white/[0.03] transition">
                  <td className="px-3 py-2.5 font-mono text-[11px] whitespace-nowrap">
                    <span className="flex items-center gap-1">
                      {inc.confidentiality === 'confidential' && <Lock className="w-3 h-3 text-amber-400" />}
                      {inc.referenceCode}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-semibold max-w-[260px] truncate">
                    {inc.isRedacted ? (isEn ? '[Restricted Incident]' : '[حادثه محرمانه]') : inc.title}
                    {inc.isOverdue && (
                      <span className="ms-1.5 px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-300 border border-orange-500/30 text-[9px] font-bold">
                        {isEn ? 'OVERDUE' : 'سررسیدگذشته'}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">{inc.buildingName || '-'}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">{isEn ? (inc.categoryName || '-') : (inc.categoryNameFa || inc.categoryName || '-')}</td>
                  <td className="px-3 py-2.5"><IncBadge value={inc.severity} map={INC_SEVERITY_META} isEn={isEn} /></td>
                  <td className="px-3 py-2.5"><IncBadge value={inc.priority} map={INC_PRIORITY_META} isEn={isEn} /></td>
                  <td className="px-3 py-2.5"><IncBadge value={inc.status} map={INC_STATUS_META} isEn={isEn} /></td>
                  <td className="px-3 py-2.5 whitespace-nowrap">{inc.assignedToName || (isEn ? 'Unassigned' : 'ارجاع‌نشده')}</td>
                  <td className="px-3 py-2.5 font-mono text-[11px] whitespace-nowrap">{formatPanelDate(inc.incidentDate, isEn)}</td>
                  <td className="px-3 py-2.5 text-end">
                    <button
                      type="button"
                      onClick={() => onSelectIncident(inc.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/30 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      <span>{isEn ? 'Open' : 'مشاهده'}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <IncidentFormModal
        isOpen={showCreate}
        onClose={() => setShowCreate(false)}
        metadata={metadata}
        onSaved={(inc) => {
          void load();
          onSelectIncident(inc.id);
        }}
        isEn={isEn}
        isLightMode={isLightMode}
      />

      <CategoriesConfigModal
        isOpen={showCategories}
        mode="incident"
        metadata={metadata}
        onClose={() => setShowCategories(false)}
        onSaved={() => void load()}
        isEn={isEn}
        isLightMode={isLightMode}
      />
    </div>
  );
};
