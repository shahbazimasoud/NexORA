import React, { useCallback, useEffect, useState } from 'react';
import {
  Users,
  UserPlus,
  Search,
  Edit3,
  Archive,
  ShieldAlert,
  Car,
  CalendarPlus,
  Eye,
  X,
  Upload,
  FileSpreadsheet,
  FileJson,
  Download,
} from 'lucide-react';
import { VamAccessPass, VamMetadata, VamPerson, VamVehicle, VamVisitRequest, VamAccessRestriction } from '../../types/visitor';
import {
  archiveVamPerson,
  exportVamPersonsFile,
  fetchVamMetadata,
  fetchVamPersonDetails,
  fetchVamPersons,
} from '../../services/visitorApi';
import { AccessPassModal, PersonFormModal, VisitRequestModal } from './VamModals';
import { downloadPersonsCsvTemplate, PersonImportModal } from './PersonImportModal';
import { ReportExportMenuButton } from '../common/ReportExportMenuButton';
import { PERSON_CATEGORIES, StatusBadge, RESTRICTION_STATUS_META, vamInputClass, vamPanelClass } from './VamShared';
import { formatPanelDate } from '../../utils/dateLocale';
import { useTabRefresh } from '../../hooks/useTabRefresh';
import { useAuth } from '../../context/AuthContext';

export const VamVisitorsPage: React.FC<{ isEn: boolean; isLightMode: boolean }> = ({ isEn, isLightMode }) => {
  const { user } = useAuth();
  const [persons, setPersons] = useState<VamPerson[]>([]);
  const [metadata, setMetadata] = useState<VamMetadata | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [loading, setLoading] = useState(true);
  const [selectedDetails, setSelectedDetails] = useState<{
    person: VamPerson;
    visits: VamVisitRequest[];
    vehicles: VamVehicle[];
    restrictions: VamAccessRestriction[];
  } | null>(null);
  const [personModalOpen, setPersonModalOpen] = useState(false);
  const [editingPerson, setEditingPerson] = useState<VamPerson | null>(null);
  const [requestPersonId, setRequestPersonId] = useState<string | null>(null);
  const [issuedPass, setIssuedPass] = useState<{ pass: VamAccessPass; visitorName?: string; hostName?: string } | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [exportScope, setExportScope] = useState<'filtered' | 'all'>('filtered');
  const [exportBusy, setExportBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [meta, res] = await Promise.all([
        fetchVamMetadata(),
        fetchVamPersons({ search, category }),
      ]);
      setMetadata(meta);
      setPersons(res.persons || []);
    } catch {
      // keep state
    } finally {
      setLoading(false);
    }
  }, [search, category]);

  useEffect(() => {
    if (!search.trim()) {
      void load();
      return;
    }
    const t = setTimeout(() => void load(), 180);
    return () => clearTimeout(t);
  }, [load, search]);

  useTabRefresh('vam-visitors', load);

  const openProfile = async (id: string) => {
    try {
      const detail = await fetchVamPersonDetails(id);
      setSelectedDetails(detail);
    } catch {}
  };

  const canView = Boolean(metadata?.permissions['visitor.view']);
  const canCreate = Boolean(metadata?.permissions['visitor.create']);
  const canEdit = Boolean(metadata?.permissions['visitor.edit']);
  const canDelete = Boolean(metadata?.permissions['visitor.delete']);
  const canCreateReq = Boolean(metadata?.permissions['visit_request.create']);
  const canViewSensitive = Boolean(metadata?.permissions['visitor.view_sensitive_fields']);

  const handleExport = async (format: 'csv' | 'json') => {
    setExportBusy(true);
    try {
      const { blob, filename } = await exportVamPersonsFile({
        format,
        search: exportScope === 'filtered' ? search : undefined,
        category: exportScope === 'filtered' ? category : undefined,
        includeArchived: exportScope === 'all',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(
        'success',
        isEn ? `Exported ${filename} successfully.` : `فایل ${filename} با موفقیت دانلود شد.`
      );
    } catch (err: any) {
      showToast('error', err?.message || (isEn ? 'Export failed.' : 'خطا در تهیه خروجی.'));
    } finally {
      setExportBusy(false);
    }
  };

  const panelCls = vamPanelClass(isLightMode);
  const inputCls = vamInputClass(isLightMode);

  return (
    <div className="p-3 sm:p-5 md:p-6 space-y-5 max-w-[1600px] mx-auto animate-fadeIn">
      <div className={`p-5 rounded-2xl ${panelCls} flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
        <div>
          <h1 className="text-lg md:text-xl font-bold flex items-center gap-2">
            <Users className="w-5 h-5 text-cyan-400" />
            <span>{isEn ? 'Visitors & Centralized Person Registry' : 'مراجعان و پرونده متمرکز اشخاص'}</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {isEn
              ? 'One reusable profile per person. Duplicate detection runs automatically before registration.'
              : 'یک پروفایل قابل استفاده مجدد برای هر شخص با بررسی خودکار تکراری بودن.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {canView && (
            <ReportExportMenuButton
              label={isEn ? 'Export' : 'خروجی'}
              menuTitle={isEn ? 'Export Person Registry' : 'خروجی گرفتن از اشخاص'}
              isLightMode={isLightMode}
              isRtl={!isEn}
              busy={exportBusy}
              busyLabel={isEn ? 'Exporting...' : 'در حال تهیه...'}
              scopeLabel={isEn ? 'Scope' : 'محدوده'}
              activeScopeId={exportScope}
              onScopeChange={(id) => setExportScope(id === 'all' ? 'all' : 'filtered')}
              scopeOptions={[
                { id: 'filtered', label: isEn ? 'Filtered' : 'فیلترشده', count: persons.length },
                { id: 'all', label: isEn ? 'All (incl. archived)' : 'همه (+ بایگانی)' },
              ]}
              options={[
                {
                  id: 'csv',
                  label: isEn ? 'Export CSV (Excel)' : 'خروجی CSV (اکسل)',
                  description: isEn ? 'UTF-8 spreadsheet with BOM' : 'سازگار با حروف فارسی در اکسل',
                  icon: <FileSpreadsheet className="w-4 h-4" />,
                  tone: 'emerald',
                  onSelect: () => handleExport('csv'),
                },
                {
                  id: 'json',
                  label: isEn ? 'Export JSON' : 'خروجی JSON',
                  description: isEn ? 'Structured data for backup/import' : 'فرمت ساخت‌یافته جهت پشتیبان و وارد کردن',
                  icon: <FileJson className="w-4 h-4" />,
                  tone: 'sky',
                  onSelect: () => handleExport('json'),
                },
                {
                  id: 'template',
                  label: isEn ? 'CSV Import Template' : 'دانلود نمونه CSV',
                  description: isEn ? 'Sample headers for bulk import' : 'فایل الگوی استاندارد برای وارد کردن',
                  icon: <Download className="w-4 h-4" />,
                  tone: 'indigo',
                  onSelect: () => downloadPersonsCsvTemplate(isEn),
                },
              ]}
              footerNote={
                !canViewSensitive
                  ? isEn
                    ? 'Sensitive fields are masked per your role.'
                    : 'اطلاعات حساس مطابق سطح دسترسی شما ماسک می‌شوند.'
                  : undefined
              }
            />
          )}
          {canCreate && (
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                isLightMode
                  ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-700'
                  : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/30 text-emerald-300'
              }`}
            >
              <Upload className="w-4 h-4" />
              <span>{isEn ? 'Import' : 'وارد کردن'}</span>
            </button>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={() => { setEditingPerson(null); setPersonModalOpen(true); }}
              className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>{isEn ? 'New Person' : 'ثبت شخص جدید'}</span>
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            toast.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="text-[11px] opacity-75 hover:opacity-100 cursor-pointer">×</button>
        </div>
      )}

      {/* Search & Filter */}
      <div className={`p-4 rounded-2xl ${panelCls} flex flex-col sm:flex-row gap-3`}>
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute top-2.5 start-3" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isEn ? 'Search by name, ID, phone, company...' : 'جستجو بر اساس نام، کد ملی، تلفن، شرکت...'}
            className={`${inputCls} ps-9`}
          />
        </div>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${inputCls} sm:w-56`}>
          <option value="all">{isEn ? 'All Categories' : 'همه دسته‌ها'}</option>
          {PERSON_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{isEn ? c.en : c.fa}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Table */}
        <div className={`${selectedDetails ? 'lg:col-span-2' : 'lg:col-span-3'} rounded-2xl overflow-hidden ${panelCls}`}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-white/5 text-slate-400">
                <tr>
                  <th className="px-4 py-3 text-start">{isEn ? 'Full Name' : 'نام کامل'}</th>
                  <th className="px-4 py-3 text-start">{isEn ? 'ID Number' : 'شماره شناسایی'}</th>
                  <th className="px-4 py-3 text-start">{isEn ? 'Phone' : 'تماس'}</th>
                  <th className="px-4 py-3 text-start">{isEn ? 'Company' : 'شرکت'}</th>
                  <th className="px-4 py-3 text-start">{isEn ? 'Category' : 'دسته'}</th>
                  <th className="px-4 py-3 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
                  <th className="px-4 py-3 text-end">{isEn ? 'Actions' : 'عملیات'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {loading ? (
                  <tr><td colSpan={7} className="p-8 text-center text-slate-400">{isEn ? 'Loading...' : 'در حال بارگذاری...'}</td></tr>
                ) : persons.length === 0 ? (
                  <tr><td colSpan={7} className="p-8 text-center text-slate-400">{isEn ? 'No persons registered yet. Click "New Person" to start.' : 'هنوز شخصی ثبت نشده است.'}</td></tr>
                ) : persons.map((p) => (
                  <tr key={p.id} className="hover:bg-white/[0.03]">
                    <td className="px-4 py-3 font-bold">{p.fullName}</td>
                    <td className="px-4 py-3 font-mono text-[11px]">{p.nationalId || '-'}</td>
                    <td className="px-4 py-3 font-mono text-[11px]">{p.phone || '-'}</td>
                    <td className="px-4 py-3">{p.company || '-'}</td>
                    <td className="px-4 py-3">{PERSON_CATEGORIES.find((c) => c.id === p.category)?.[isEn ? 'en' : 'fa'] || p.category}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {p.hasActiveRestriction && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30 flex items-center gap-1">
                            <ShieldAlert className="w-3 h-3" /> {isEn ? 'Restricted' : 'محدود'}
                          </span>
                        )}
                        {p.currentlyInside && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                            {isEn ? 'Inside' : 'حاضر'}
                          </span>
                        )}
                        {!p.hasActiveRestriction && !p.currentlyInside && (
                          <span className="text-[11px] text-slate-400">{p.totalVisits || 0} {isEn ? 'visits' : 'مراجعه'}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => openProfile(p.id)} className="p-1.5 rounded-lg hover:bg-white/10 text-cyan-400 cursor-pointer" title={isEn ? 'View Profile' : 'مشاهده پروفایل'}><Eye className="w-3.5 h-3.5" /></button>
                        {canCreateReq && (
                          <button type="button" onClick={() => setRequestPersonId(p.id)} className="p-1.5 rounded-lg hover:bg-white/10 text-indigo-400 cursor-pointer" title={isEn ? 'New Visit Request' : 'درخواست ملاقات'}><CalendarPlus className="w-3.5 h-3.5" /></button>
                        )}
                        {canEdit && (
                          <button type="button" onClick={() => { setEditingPerson(p); setPersonModalOpen(true); }} className="p-1.5 rounded-lg hover:bg-white/10 text-amber-400 cursor-pointer" title={isEn ? 'Edit' : 'ویرایش'}><Edit3 className="w-3.5 h-3.5" /></button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={async () => {
                              await archiveVamPerson(p.id);
                              if (selectedDetails?.person.id === p.id) setSelectedDetails(null);
                              void load();
                            }}
                            className="p-1.5 rounded-lg hover:bg-white/10 text-rose-400 cursor-pointer"
                            title={isEn ? 'Archive' : 'بایگانی'}
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Profile Detail Panel */}
        {selectedDetails && (
          <div className={`rounded-2xl p-4 space-y-4 ${panelCls}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold">{selectedDetails.person.fullName}</h2>
                <p className="text-xs text-slate-400">{selectedDetails.person.company || '-'}</p>
              </div>
              <button type="button" onClick={() => setSelectedDetails(null)} className="p-1 rounded hover:bg-white/10 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-white/5">
                <div className="text-[10px] text-slate-400">{isEn ? 'ID Number' : 'شماره شناسایی'}</div>
                <div className="font-mono mt-0.5">{selectedDetails.person.nationalId || '-'}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-white/5">
                <div className="text-[10px] text-slate-400">{isEn ? 'Phone' : 'تلفن'}</div>
                <div className="font-mono mt-0.5">{selectedDetails.person.phone || '-'}</div>
              </div>
            </div>

            {selectedDetails.restrictions.length > 0 && (
              <div className="space-y-1.5">
                <h3 className="text-xs font-bold text-rose-400 flex items-center gap-1.5"><ShieldAlert className="w-3.5 h-3.5" /> {isEn ? 'Access Restrictions' : 'محدودیت‌های دسترسی'}</h3>
                {selectedDetails.restrictions.map((r) => (
                  <div key={r.id} className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold">{r.restrictionType} / {r.scope}</span>
                      <StatusBadge status={r.status} map={RESTRICTION_STATUS_META} isEn={isEn} />
                    </div>
                    <div className="text-[11px] text-rose-200">{r.operationalAction}</div>
                    {!r.reasonRedacted && r.confidentialReason && (
                      <div className="text-[11px] text-amber-300">{r.confidentialReason}</div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <h3 className="text-xs font-bold flex items-center gap-1.5"><Car className="w-3.5 h-3.5 text-sky-400" /> {isEn ? 'Linked Vehicles' : 'خودروهای مرتبط'}</h3>
              {selectedDetails.vehicles.length === 0 ? (
                <div className="text-[11px] text-slate-400">{isEn ? 'No vehicles linked.' : 'خودرویی ثبت نشده است.'}</div>
              ) : selectedDetails.vehicles.map((veh) => (
                <div key={veh.id} className="p-2 rounded-lg bg-white/5 text-xs flex justify-between">
                  <span className="font-mono font-bold">{veh.licensePlate}</span>
                  <span className="text-slate-400">{veh.makeModel || ''}</span>
                </div>
              ))}
            </div>

            <div className="space-y-1.5">
              <h3 className="text-xs font-bold">{isEn ? 'Visit History' : 'سابقه مراجعات'} ({selectedDetails.visits.length})</h3>
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {selectedDetails.visits.map((v) => (
                  <div key={v.id} className="p-2.5 rounded-xl bg-white/5 text-xs flex items-center justify-between gap-2">
                    <div>
                      <div className="font-mono text-[11px] text-cyan-400">{v.referenceCode} · {formatPanelDate(v.visitDate, isEn)}</div>
                      <div className="text-[11px] text-slate-300">{v.buildingName} — {v.hostName}</div>
                    </div>
                    <StatusBadge status={v.status} isEn={isEn} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <PersonFormModal
        isOpen={personModalOpen}
        onClose={() => setPersonModalOpen(false)}
        personToEdit={editingPerson}
        metadata={metadata}
        includeVisitRequestOption={true}
        currentUserId={user?.id}
        canEditPerson={canEdit}
        onSaved={(savedPerson) => {
          void load();
          if (selectedDetails?.person.id === savedPerson.id) {
            void openProfile(savedPerson.id);
          }
        }}
        onVisitCreated={({ pass, visitorName, hostName }) => {
          if (pass) setIssuedPass({ pass, visitorName, hostName });
        }}
        onSelectExisting={(p) => void openProfile(p.id)}
        isEn={isEn}
        isLightMode={isLightMode}
      />

      <VisitRequestModal
        isOpen={Boolean(requestPersonId)}
        onClose={() => setRequestPersonId(null)}
        persons={persons}
        metadata={metadata}
        defaultPersonId={requestPersonId || undefined}
        onCreated={({ pass }) => {
          if (pass) setIssuedPass({ pass });
          void load();
        }}
        isEn={isEn}
        isLightMode={isLightMode}
      />

      <AccessPassModal
        pass={issuedPass?.pass || null}
        visitorName={issuedPass?.visitorName}
        hostName={issuedPass?.hostName}
        onClose={() => setIssuedPass(null)}
        isEn={isEn}
        isLightMode={isLightMode}
      />

      <PersonImportModal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        canEdit={canEdit}
        canViewSensitive={canViewSensitive}
        onImported={() => void load()}
        isEn={isEn}
        isLightMode={isLightMode}
      />
    </div>
  );
};
