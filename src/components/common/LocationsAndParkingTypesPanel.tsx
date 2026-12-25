import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  ParkingSquare,
  Plus,
  Pencil,
  Trash2,
  RefreshCw,
  Check,
  X,
  Lock,
  Search,
  Power,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import {
  deleteVamBuilding,
  fetchVamMetadata,
  saveVamBuilding,
} from '../../services/visitorApi';
import {
  deletePrkParkingType,
  fetchPrkParkingTypes,
  savePrkParkingType,
} from '../../services/parkingApi';
import { VamBuilding, VamOrganization } from '../../types/visitor';
import { PrkParkingType } from '../../types/parking';
import { ModalHeader } from './ModalHeader';

export interface LocationsAndParkingTypesPanelProps {
  isEn: boolean;
  isLightMode: boolean;
  canManageBuildings: boolean;
  canManageParkingTypes: boolean;
  initialSection?: 'buildings' | 'parkingTypes';
  onChanged?: () => void;
  embedded?: boolean;
}

function panelClass(isLightMode: boolean): string {
  return isLightMode
    ? 'bg-white border border-slate-200 text-slate-900 shadow-sm'
    : 'bg-slate-900/60 border border-white/10 text-slate-100 backdrop-blur-xl';
}

function inputClass(isLightMode: boolean): string {
  return isLightMode
    ? 'w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500/40'
    : 'w-full px-3 py-2 rounded-xl border border-white/15 bg-slate-950/70 text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500/40';
}

export const LocationsAndParkingTypesPanel: React.FC<LocationsAndParkingTypesPanelProps> = ({
  isEn,
  isLightMode,
  canManageBuildings,
  canManageParkingTypes,
  initialSection = 'buildings',
  onChanged,
  embedded = false,
}) => {
  const [section, setSection] = useState<'buildings' | 'parkingTypes'>(initialSection);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [organizations, setOrganizations] = useState<VamOrganization[]>([]);
  const [buildings, setBuildings] = useState<VamBuilding[]>([]);
  const [parkingTypes, setParkingTypes] = useState<PrkParkingType[]>([]);
  const [parkingTypesForbidden, setParkingTypesForbidden] = useState(false);

  // Building modal state
  const [bldgModalOpen, setBldgModalOpen] = useState(false);
  const [bldgSaving, setBldgSaving] = useState(false);
  const [bldgForm, setBldgForm] = useState<Partial<VamBuilding>>({
    name: '',
    code: '',
    organizationId: '',
    address: '',
    isActive: true,
  });

  // Parking type modal state
  const [typeModalOpen, setTypeModalOpen] = useState(false);
  const [typeSaving, setTypeSaving] = useState(false);
  const [typeForm, setTypeForm] = useState<Partial<PrkParkingType>>({
    code: '',
    labelFa: '',
    labelEn: '',
    description: '',
    isActive: true,
    isSystem: false,
  });

  // Inline delete confirmations (never use window.confirm)
  const [confirmDeleteBldgId, setConfirmDeleteBldgId] = useState<string | null>(null);
  const [confirmDeleteTypeId, setConfirmDeleteTypeId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setParkingTypesForbidden(false);
    try {
      const [metaRes, typesRes] = await Promise.allSettled([
        fetchVamMetadata(),
        fetchPrkParkingTypes(),
      ]);

      if (metaRes.status === 'fulfilled') {
        setOrganizations(metaRes.value.organizations || []);
        setBuildings(metaRes.value.buildings || []);
      } else {
        setMsg({
          type: 'err',
          text:
            metaRes.reason?.message ||
            (isEn ? 'Failed loading buildings.' : 'خطا در دریافت فهرست ساختمان‌ها.'),
        });
      }

      if (typesRes.status === 'fulfilled') {
        setParkingTypes(typesRes.value.parkingTypes || []);
      } else if (typesRes.reason?.status === 403) {
        setParkingTypesForbidden(true);
        setParkingTypes([]);
      } else {
        setMsg({
          type: 'err',
          text:
            typesRes.reason?.message ||
            (isEn ? 'Failed loading parking types.' : 'خطا در دریافت انواع پارکینگ.'),
        });
      }
    } finally {
      setLoading(false);
    }
  }, [isEn]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const orgNameMap = useMemo(() => {
    const map = new Map<string, string>();
    organizations.forEach((o: any) => {
      map.set(o.id, isEn ? o.name : o.nameFa || o.name);
    });
    return map;
  }, [organizations, isEn]);

  const filteredBuildings = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return buildings;
    return buildings.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        (b.address || '').toLowerCase().includes(q)
    );
  }, [buildings, search]);

  const filteredTypes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return parkingTypes;
    return parkingTypes.filter(
      (t) =>
        t.code.toLowerCase().includes(q) ||
        t.labelFa.toLowerCase().includes(q) ||
        t.labelEn.toLowerCase().includes(q) ||
        (t.description || '').toLowerCase().includes(q)
    );
  }, [parkingTypes, search]);

  const openNewBuilding = () => {
    setMsg(null);
    setBldgForm({
      organizationId: organizations[0]?.id || '',
      name: '',
      code: '',
      address: '',
      isActive: true,
    });
    setBldgModalOpen(true);
  };

  const openEditBuilding = (b: VamBuilding) => {
    setMsg(null);
    setBldgForm({ ...b });
    setBldgModalOpen(true);
  };

  const handleSaveBuilding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageBuildings) return;
    setBldgSaving(true);
    setMsg(null);
    try {
      await saveVamBuilding({
        id: bldgForm.id,
        organizationId: bldgForm.organizationId || organizations[0]?.id,
        name: (bldgForm.name || '').trim(),
        code: (bldgForm.code || '').trim(),
        address: (bldgForm.address || '').trim(),
        isActive: bldgForm.isActive !== false,
      });
      setBldgModalOpen(false);
      setMsg({
        type: 'ok',
        text: bldgForm.id
          ? isEn ? 'Building updated successfully.' : 'اطلاعات ساختمان با موفقیت بروزرسانی شد.'
          : isEn ? 'Building created successfully.' : 'ساختمان جدید با موفقیت ثبت شد.',
      });
      await loadData();
      onChanged?.();
    } catch (err: any) {
      setMsg({
        type: 'err',
        text: err?.message || (isEn ? 'Failed saving building.' : 'ذخیره ساختمان انجام نشد.'),
      });
    } finally {
      setBldgSaving(false);
    }
  };

  const handleToggleBuilding = async (b: VamBuilding) => {
    if (!canManageBuildings) return;
    setBusyId(b.id);
    setMsg(null);
    try {
      await saveVamBuilding({ ...b, isActive: !b.isActive });
      setMsg({
        type: 'ok',
        text: !b.isActive
          ? isEn ? 'Building activated.' : 'ساختمان فعال شد.'
          : isEn ? 'Building deactivated.' : 'ساختمان غیرفعال شد.',
      });
      await loadData();
      onChanged?.();
    } catch (err: any) {
      setMsg({
        type: 'err',
        text: err?.message || (isEn ? 'Failed updating status.' : 'تغییر وضعیت انجام نشد.'),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteBuilding = async (id: string) => {
    if (!canManageBuildings) return;
    setBusyId(id);
    setMsg(null);
    try {
      await deleteVamBuilding(id);
      setConfirmDeleteBldgId(null);
      setMsg({
        type: 'ok',
        text: isEn ? 'Building deleted.' : 'ساختمان با موفقیت حذف شد.',
      });
      await loadData();
      onChanged?.();
    } catch (err: any) {
      setConfirmDeleteBldgId(null);
      setMsg({
        type: 'err',
        text:
          err?.message ||
          (isEn
            ? 'Cannot delete building (it may be referenced by visits or parking areas).'
            : 'حذف ساختمان ممکن نیست؛ ممکن است در مراجعات یا محدوده‌های پارکینگ استفاده شده باشد.'),
      });
    } finally {
      setBusyId(null);
    }
  };

  const openNewParkingType = () => {
    setMsg(null);
    setTypeForm({
      code: '',
      labelFa: '',
      labelEn: '',
      description: '',
      isActive: true,
      isSystem: false,
    });
    setTypeModalOpen(true);
  };

  const openEditParkingType = (t: PrkParkingType) => {
    setMsg(null);
    setTypeForm({ ...t });
    setTypeModalOpen(true);
  };

  const handleSaveParkingType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageParkingTypes) return;
    setTypeSaving(true);
    setMsg(null);
    try {
      await savePrkParkingType({
        id: typeForm.id,
        code: (typeForm.code || '').trim(),
        labelFa: (typeForm.labelFa || '').trim(),
        labelEn: (typeForm.labelEn || '').trim(),
        description: (typeForm.description || '').trim(),
        isActive: typeForm.isActive !== false,
      });
      setTypeModalOpen(false);
      setMsg({
        type: 'ok',
        text: typeForm.id
          ? isEn ? 'Parking type updated successfully.' : 'نوع پارکینگ با موفقیت بروزرسانی شد.'
          : isEn ? 'Parking type created successfully.' : 'نوع پارکینگ جدید با موفقیت ثبت شد.',
      });
      await loadData();
      onChanged?.();
    } catch (err: any) {
      setMsg({
        type: 'err',
        text: err?.message || (isEn ? 'Failed saving parking type.' : 'ذخیره نوع پارکینگ انجام نشد.'),
      });
    } finally {
      setTypeSaving(false);
    }
  };

  const handleToggleParkingType = async (t: PrkParkingType) => {
    if (!canManageParkingTypes) return;
    setBusyId(t.id);
    setMsg(null);
    try {
      await savePrkParkingType({ ...t, isActive: !t.isActive });
      setMsg({
        type: 'ok',
        text: !t.isActive
          ? isEn ? 'Parking type activated.' : 'نوع پارکینگ فعال شد.'
          : isEn ? 'Parking type deactivated.' : 'نوع پارکینگ غیرفعال شد.',
      });
      await loadData();
      onChanged?.();
    } catch (err: any) {
      setMsg({
        type: 'err',
        text: err?.message || (isEn ? 'Failed updating status.' : 'تغییر وضعیت انجام نشد.'),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteParkingType = async (id: string) => {
    if (!canManageParkingTypes) return;
    setBusyId(id);
    setMsg(null);
    try {
      await deletePrkParkingType(id);
      setConfirmDeleteTypeId(null);
      setMsg({
        type: 'ok',
        text: isEn ? 'Parking type deleted.' : 'نوع پارکینگ با موفقیت حذف شد.',
      });
      await loadData();
      onChanged?.();
    } catch (err: any) {
      setConfirmDeleteTypeId(null);
      setMsg({
        type: 'err',
        text:
          err?.message ||
          (isEn
            ? 'Cannot delete parking type (it may be a system type or used by parking areas).'
            : 'حذف این نوع پارکینگ ممکن نیست (ممکن است سیستمی یا در حال استفاده باشد).'),
      });
    } finally {
      setBusyId(null);
    }
  };

  const mutedText = isLightMode ? 'text-slate-500' : 'text-slate-400';
  const rowBorder = isLightMode ? 'border-slate-200 hover:bg-slate-50' : 'border-white/5 hover:bg-white/[0.03]';
  const headBorder = isLightMode ? 'border-slate-200 text-slate-500' : 'border-white/10 opacity-65';

  const content = (
    <div className="space-y-4 animate-fadeIn" dir={isEn ? 'ltr' : 'rtl'}>
      {/* Header */}
      <div className={`p-4 rounded-2xl ${panelClass(isLightMode)} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h2 className={`${embedded ? 'text-sm' : 'text-lg'} font-extrabold flex items-center gap-2`}>
            <Building2 className="w-5 h-5 text-teal-400 shrink-0" />
            {isEn ? 'Buildings & Parking Types' : 'مدیریت ساختمان‌ها و انواع پارکینگ'}
          </h2>
          <p className={`text-xs mt-0.5 ${mutedText}`}>
            {isEn
              ? 'Define buildings shared across all modules and customize available parking area types.'
              : 'تعریف و ویرایش ساختمان‌های مشترک در تمام فرم‌های سامانه و سفارشی‌سازی انواع پارکینگ.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {section === 'buildings' && canManageBuildings && (
            <button
              type="button"
              onClick={openNewBuilding}
              className="px-3 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white flex items-center gap-1.5 cursor-pointer transition"
            >
              <Plus className="w-3.5 h-3.5" />
              {isEn ? 'New Building' : 'ساختمان جدید'}
            </button>
          )}
          {section === 'parkingTypes' && canManageParkingTypes && !parkingTypesForbidden && (
            <button
              type="button"
              onClick={openNewParkingType}
              className="px-3 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-1.5 cursor-pointer transition"
            >
              <Plus className="w-3.5 h-3.5" />
              {isEn ? 'New Parking Type' : 'نوع پارکینگ جدید'}
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadData()}
            className={`p-2 rounded-xl border cursor-pointer transition ${
              isLightMode ? 'bg-slate-100 border-slate-200 hover:bg-slate-200' : 'bg-white/5 border-white/10 hover:bg-white/10'
            }`}
            title={isEn ? 'Refresh' : 'بروزرسانی'}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {msg && (
        <div
          className={`p-3 rounded-xl text-xs border flex items-center justify-between gap-2 ${
            msg.type === 'ok'
              ? isLightMode
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
              : isLightMode
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
          }`}
        >
          <span className="flex items-center gap-2">
            {msg.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            {msg.text}
          </span>
          <button type="button" onClick={() => setMsg(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sub-tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => { setSection('buildings'); setConfirmDeleteTypeId(null); }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border cursor-pointer transition ${
              section === 'buildings'
                ? 'bg-teal-500/20 border-teal-500/40 text-teal-400'
                : `${panelClass(isLightMode)} opacity-75 hover:opacity-100`
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            {isEn ? `Buildings (${buildings.length})` : `ساختمان‌ها (${buildings.length})`}
          </button>
          <button
            type="button"
            onClick={() => { setSection('parkingTypes'); setConfirmDeleteBldgId(null); }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border cursor-pointer transition ${
              section === 'parkingTypes'
                ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-400'
                : `${panelClass(isLightMode)} opacity-75 hover:opacity-100`
            }`}
          >
            <ParkingSquare className="w-3.5 h-3.5" />
            {isEn ? `Parking Types (${parkingTypes.length})` : `انواع پارکینگ (${parkingTypes.length})`}
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className={`w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 ${isEn ? 'left-3' : 'right-3'} ${mutedText}`} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isEn ? 'Search name or code...' : 'جستجو بر اساس نام یا کد...'}
            className={`${inputClass(isLightMode)} ${isEn ? 'pl-8' : 'pr-8'}`}
          />
        </div>
      </div>

      {/* Buildings Section */}
      {section === 'buildings' && (
        <div className={`p-4 rounded-2xl ${panelClass(isLightMode)} space-y-3`}>
          {!canManageBuildings && (
            <div
              className={`px-3 py-2 rounded-xl text-[11px] flex items-center gap-2 border ${
                isLightMode ? 'bg-amber-50 border-amber-200 text-amber-800' : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
              }`}
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              {isEn
                ? 'Read-only access. Only administrators can add, edit, or delete buildings.'
                : 'دسترسی فقط‌خواندنی؛ ایجاد، ویرایش و حذف ساختمان تنها برای مدیران سیستم مجاز است.'}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className={`border-b ${headBorder}`}>
                  <th className="p-2.5 text-start font-bold">{isEn ? 'Building Name' : 'نام ساختمان'}</th>
                  <th className="p-2.5 text-start font-bold">{isEn ? 'Code' : 'کد'}</th>
                  <th className="p-2.5 text-start font-bold">{isEn ? 'Organization' : 'سازمان'}</th>
                  <th className="p-2.5 text-start font-bold">{isEn ? 'Address' : 'آدرس / موقعیت'}</th>
                  <th className="p-2.5 text-center font-bold">{isEn ? 'Status' : 'وضعیت'}</th>
                  {canManageBuildings && <th className="p-2.5 text-end font-bold">{isEn ? 'Actions' : 'عملیات'}</th>}
                </tr>
              </thead>
              <tbody>
                {!loading && filteredBuildings.length === 0 && (
                  <tr>
                    <td colSpan={canManageBuildings ? 6 : 5} className={`p-8 text-center ${mutedText}`}>
                      {isEn ? 'No buildings found.' : 'ساختمانی یافت نشد.'}
                    </td>
                  </tr>
                )}
                {filteredBuildings.map((b) => (
                  <tr key={b.id} className={`border-b transition ${rowBorder}`}>
                    <td className="p-2.5 font-bold">{b.name}</td>
                    <td className="p-2.5 font-mono text-[11px]">{b.code}</td>
                    <td className={`p-2.5 ${mutedText}`}>{orgNameMap.get(b.organizationId) || b.organizationId || '-'}</td>
                    <td className={`p-2.5 max-w-[220px] truncate ${mutedText}`} title={b.address || ''}>{b.address || '-'}</td>
                    <td className="p-2.5 text-center">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${
                          b.isActive
                            ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                            : 'bg-slate-500/20 text-slate-400 border-slate-500/30'
                        }`}
                      >
                        {b.isActive ? (isEn ? 'Active' : 'فعال') : (isEn ? 'Inactive' : 'غیرفعال')}
                      </span>
                    </td>
                    {canManageBuildings && (
                      <td className="p-2.5">
                        <div className="flex items-center justify-end gap-1.5">
                          {confirmDeleteBldgId === b.id ? (
                            <>
                              <span className="text-[10px] text-rose-400 font-semibold mx-1">
                                {isEn ? 'Delete?' : 'حذف شود؟'}
                              </span>
                              <button
                                type="button"
                                disabled={busyId === b.id}
                                onClick={() => void handleDeleteBuilding(b.id)}
                                className="px-2 py-1 rounded-lg text-[10px] font-bold bg-rose-600 hover:bg-rose-500 text-white flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <Check className="w-3 h-3" />
                                {isEn ? 'Yes' : 'بله'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteBldgId(null)}
                                className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                                  isLightMode ? 'bg-slate-200 text-slate-700' : 'bg-white/10 text-slate-200'
                                }`}
                              >
                                {isEn ? 'No' : 'خیر'}
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditBuilding(b)}
                                className={`p-1.5 rounded-lg border cursor-pointer transition ${
                                  isLightMode ? 'border-slate-200 hover:bg-slate-100' : 'border-white/10 hover:bg-white/10'
                                }`}
                                title={isEn ? 'Edit' : 'ویرایش'}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={busyId === b.id}
                                onClick={() => void handleToggleBuilding(b)}
                                className={`p-1.5 rounded-lg border cursor-pointer transition disabled:opacity-50 ${
                                  b.isActive
                                    ? 'border-amber-500/30 text-amber-400 hover:bg-amber-500/10'
                                    : 'border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10'
                                }`}
                                title={b.isActive ? (isEn ? 'Deactivate' : 'غیرفعال کردن') : (isEn ? 'Activate' : 'فعال کردن')}
                              >
                                <Power className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteBldgId(b.id)}
                                className="p-1.5 rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 cursor-pointer transition"
                                title={isEn ? 'Delete' : 'حذف'}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Parking Types Section */}
      {section === 'parkingTypes' && (
        <div className={`p-4 rounded-2xl ${panelClass(isLightMode)} space-y-3`}>
          {parkingTypesForbidden ? (
            <div
              className={`p-6 rounded-xl text-center text-xs flex flex-col items-center gap-2 border ${
                isLightMode ? 'bg-rose-50 border-rose-200 text-rose-700' : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              }`}
            >
              <Lock className="w-5 h-5" />
              {isEn
                ? 'You do not have permission to view parking types.'
                : 'شما مجوز مشاهده انواع پارکینگ را ندارید.'}
            </div>
          ) : (
            <>
              {!canManageParkingTypes && (
                <div
                  className={`px-3 py-2 rounded-xl text-[11px] flex items-center gap-2 border ${
                    isLightMode ? 'bg-amber-50 border-amber-200 text-amber-800' : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  {isEn
                    ? 'Read-only access. Requires parking.area.manage permission to modify parking types.'
                    : 'دسترسی فقط‌خواندنی؛ برای ویرایش انواع پارکینگ مجوز مدیریت محدوده‌های پارکینگ لازم است.'}
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className={`border-b ${headBorder}`}>
                      <th className="p-2.5 text-start font-bold">{isEn ? 'Persian Label' : 'عنوان فارسی'}</th>
                      <th className="p-2.5 text-start font-bold">{isEn ? 'English Label' : 'عنوان انگلیسی'}</th>
                      <th className="p-2.5 text-start font-bold">{isEn ? 'Code' : 'کد سیستمی'}</th>
                      <th className="p-2.5 text-start font-bold">{isEn ? 'Description' : 'توضیحات'}</th>
                      <th className="p-2.5 text-center font-bold">{isEn ? 'Kind' : 'نوع'}</th>
                      <th className="p-2.5 text-center font-bold">{isEn ? 'Status' : 'وضعیت'}</th>
                      {canManageParkingTypes && <th className="p-2.5 text-end font-bold">{isEn ? 'Actions' : 'عملیات'}</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {!loading && filteredTypes.length === 0 && (
                      <tr>
                        <td colSpan={canManageParkingTypes ? 7 : 6} className={`p-8 text-center ${mutedText}`}>
                          {isEn ? 'No parking types found.' : 'نوع پارکینگی یافت نشد.'}
                        </td>
                      </tr>
                    )}
                    {filteredTypes.map((t) => (
                      <tr key={t.id} className={`border-b transition ${rowBorder}`}>
                        <td className="p-2.5 font-bold">{t.labelFa}</td>
                        <td className="p-2.5">{t.labelEn}</td>
                        <td className="p-2.5 font-mono text-[11px]">{t.code}</td>
                        <td className={`p-2.5 max-w-[200px] truncate ${mutedText}`} title={t.description || ''}>{t.description || '-'}</td>
                        <td className="p-2.5 text-center">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${
                              t.isSystem
                                ? 'bg-indigo-500/20 text-indigo-400 border-indigo-500/30'
                                : 'bg-teal-500/20 text-teal-400 border-teal-500/30'
                            }`}
                          >
                            {t.isSystem ? (isEn ? 'System' : 'پیش‌فرض') : (isEn ? 'Custom' : 'سفارشی')}
                          </span>
                        </td>
                        <td className="p-2.5 text-center">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${
                              t.isActive
                                ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                                : 'bg-slate-500/20 text-slate-400 border-slate-500/30'
                            }`}
                          >
                            {t.isActive ? (isEn ? 'Active' : 'فعال') : (isEn ? 'Inactive' : 'غیرفعال')}
                          </span>
                        </td>
                        {canManageParkingTypes && (
                          <td className="p-2.5">
                            <div className="flex items-center justify-end gap-1.5">
                              {confirmDeleteTypeId === t.id ? (
                                <>
                                  <span className="text-[10px] text-rose-400 font-semibold mx-1">
                                    {isEn ? 'Delete?' : 'حذف شود؟'}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={busyId === t.id}
                                    onClick={() => void handleDeleteParkingType(t.id)}
                                    className="px-2 py-1 rounded-lg text-[10px] font-bold bg-rose-600 hover:bg-rose-500 text-white flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  >
                                    <Check className="w-3 h-3" />
                                    {isEn ? 'Yes' : 'بله'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteTypeId(null)}
                                    className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                                      isLightMode ? 'bg-slate-200 text-slate-700' : 'bg-white/10 text-slate-200'
                                    }`}
                                  >
                                    {isEn ? 'No' : 'خیر'}
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditParkingType(t)}
                                    className={`p-1.5 rounded-lg border cursor-pointer transition ${
                                      isLightMode ? 'border-slate-200 hover:bg-slate-100' : 'border-white/10 hover:bg-white/10'
                                    }`}
                                    title={isEn ? 'Edit' : 'ویرایش'}
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyId === t.id}
                                    onClick={() => void handleToggleParkingType(t)}
                                    className={`p-1.5 rounded-lg border cursor-pointer transition disabled:opacity-50 ${
                                      t.isActive
                                        ? 'border-amber-500/30 text-amber-400 hover:bg-amber-500/10'
                                        : 'border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10'
                                    }`}
                                    title={t.isActive ? (isEn ? 'Deactivate' : 'غیرفعال کردن') : (isEn ? 'Activate' : 'فعال کردن')}
                                  >
                                    <Power className="w-3.5 h-3.5" />
                                  </button>
                                  {!t.isSystem && (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteTypeId(t.id)}
                                      className="p-1.5 rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 cursor-pointer transition"
                                      title={isEn ? 'Delete' : 'حذف'}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* Building Create/Edit Modal */}
      {bldgModalOpen && (
        <div className="fixed inset-0 z-[210] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveBuilding}
            className={`w-full max-w-lg rounded-2xl overflow-hidden border shadow-2xl ${
              isLightMode ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-white/10 text-slate-100'
            }`}
          >
            <ModalHeader
              title={bldgForm.id ? (isEn ? 'Edit Building' : 'ویرایش ساختمان') : (isEn ? 'New Building' : 'ثبت ساختمان جدید')}
              subtitle={isEn ? 'Shared across Visitor, Parking, Incident, Key & Emergency modules' : 'مشترک در فرم‌های مراجعات، پارکینگ، حوادث، کلیدها و اضطراری'}
              icon={<Building2 className="w-5 h-5 text-teal-400" />}
              onClose={() => setBldgModalOpen(false)}
              isLightMode={isLightMode}
              isEn={isEn}
            />
            <div className="p-5 space-y-3">
              <div>
                <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Building Name *' : 'نام ساختمان *'}</label>
                <input
                  required
                  value={bldgForm.name || ''}
                  onChange={(e) => setBldgForm({ ...bldgForm, name: e.target.value })}
                  placeholder={isEn ? 'e.g. Headquarters' : 'مثلاً ساختمان مرکزی'}
                  className={inputClass(isLightMode)}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Code' : 'کد ساختمان'}</label>
                  <input
                    value={bldgForm.code || ''}
                    onChange={(e) => setBldgForm({ ...bldgForm, code: e.target.value.toUpperCase() })}
                    placeholder="HQ-01"
                    className={`${inputClass(isLightMode)} font-mono`}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Organization' : 'سازمان'}</label>
                  <select
                    value={bldgForm.organizationId || ''}
                    onChange={(e) => setBldgForm({ ...bldgForm, organizationId: e.target.value })}
                    className={inputClass(isLightMode)}
                  >
                    {organizations.map((o: any) => (
                      <option key={o.id} value={o.id}>
                        {isEn ? o.name : o.nameFa || o.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Address / Location' : 'آدرس / موقعیت'}</label>
                <input
                  value={bldgForm.address || ''}
                  onChange={(e) => setBldgForm({ ...bldgForm, address: e.target.value })}
                  placeholder={isEn ? 'Optional address or campus location' : 'آدرس یا موقعیت (اختیاری)'}
                  className={inputClass(isLightMode)}
                />
              </div>
              <label className="flex items-center gap-2 text-xs cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={bldgForm.isActive !== false}
                  onChange={(e) => setBldgForm({ ...bldgForm, isActive: e.target.checked })}
                  className="rounded accent-teal-600"
                />
                <span>{isEn ? 'Active (available in forms)' : 'فعال (قابل انتخاب در فرم‌ها)'}</span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setBldgModalOpen(false)}
                  className={`px-3 py-2 rounded-xl text-xs cursor-pointer ${isLightMode ? 'bg-slate-100 hover:bg-slate-200' : 'bg-white/5 hover:bg-white/10'}`}
                >
                  {isEn ? 'Cancel' : 'انصراف'}
                </button>
                <button
                  type="submit"
                  disabled={bldgSaving}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white cursor-pointer disabled:opacity-50"
                >
                  {bldgSaving ? (isEn ? 'Saving...' : 'در حال ذخیره...') : (isEn ? 'Save' : 'ذخیره')}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Parking Type Create/Edit Modal */}
      {typeModalOpen && (
        <div className="fixed inset-0 z-[210] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveParkingType}
            className={`w-full max-w-lg rounded-2xl overflow-hidden border shadow-2xl ${
              isLightMode ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-white/10 text-slate-100'
            }`}
          >
            <ModalHeader
              title={typeForm.id ? (isEn ? 'Edit Parking Type' : 'ویرایش نوع پارکینگ') : (isEn ? 'New Parking Type' : 'ثبت نوع پارکینگ جدید')}
              subtitle={isEn ? 'Available when creating or editing parking areas' : 'قابل انتخاب هنگام تعریف یا ویرایش محدوده‌های پارکینگ'}
              icon={<ParkingSquare className="w-5 h-5 text-indigo-400" />}
              onClose={() => setTypeModalOpen(false)}
              isLightMode={isLightMode}
              isEn={isEn}
            />
            <div className="p-5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Persian Label *' : 'عنوان فارسی *'}</label>
                  <input
                    required
                    value={typeForm.labelFa || ''}
                    onChange={(e) => setTypeForm({ ...typeForm, labelFa: e.target.value })}
                    placeholder="مثلاً مسقف VIP"
                    className={inputClass(isLightMode)}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold block mb-1">{isEn ? 'English Label *' : 'عنوان انگلیسی *'}</label>
                  <input
                    required
                    value={typeForm.labelEn || ''}
                    onChange={(e) => setTypeForm({ ...typeForm, labelEn: e.target.value })}
                    placeholder="e.g. Covered VIP"
                    dir="ltr"
                    className={inputClass(isLightMode)}
                  />
                </div>
              </div>
              <div>
                <label className="text-[11px] font-semibold block mb-1">
                  {isEn ? 'Code' : 'کد یکتا (لاتین)'}
                  {typeForm.isSystem && (
                    <span className={`mx-1.5 text-[10px] ${mutedText}`}>
                      ({isEn ? 'locked for system types' : 'برای نوع پیش‌فرض قفل است'})
                    </span>
                  )}
                </label>
                <input
                  disabled={Boolean(typeForm.isSystem)}
                  value={typeForm.code || ''}
                  onChange={(e) => setTypeForm({ ...typeForm, code: e.target.value })}
                  placeholder="covered_vip"
                  dir="ltr"
                  className={`${inputClass(isLightMode)} font-mono disabled:opacity-60`}
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Description' : 'توضیحات'}</label>
                <input
                  value={typeForm.description || ''}
                  onChange={(e) => setTypeForm({ ...typeForm, description: e.target.value })}
                  placeholder={isEn ? 'Optional usage description' : 'توضیحات اختیاری'}
                  className={inputClass(isLightMode)}
                />
              </div>
              <label className="flex items-center gap-2 text-xs cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={typeForm.isActive !== false}
                  onChange={(e) => setTypeForm({ ...typeForm, isActive: e.target.checked })}
                  className="rounded accent-indigo-600"
                />
                <span>{isEn ? 'Active (available in parking area forms)' : 'فعال (قابل انتخاب در فرم محدوده‌های پارکینگ)'}</span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setTypeModalOpen(false)}
                  className={`px-3 py-2 rounded-xl text-xs cursor-pointer ${isLightMode ? 'bg-slate-100 hover:bg-slate-200' : 'bg-white/5 hover:bg-white/10'}`}
                >
                  {isEn ? 'Cancel' : 'انصراف'}
                </button>
                <button
                  type="submit"
                  disabled={typeSaving}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer disabled:opacity-50"
                >
                  {typeSaving ? (isEn ? 'Saving...' : 'در حال ذخیره...') : (isEn ? 'Save' : 'ذخیره')}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );

  if (embedded) return content;
  return <div className="max-w-7xl mx-auto px-2 sm:px-4 py-3">{content}</div>;
};
