import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Plus, ParkingSquare, Layers, Grid3X3, RefreshCw, X, Building2 } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { useAuth } from '../../context/AuthContext';
import { isUserSuperAdmin } from '../../utils/rbac';
import {
  fetchPrkAreas,
  fetchPrkMetadata,
  fetchPrkSpaces,
  savePrkArea,
  savePrkSpace,
} from '../../services/parkingApi';
import { PrkArea, PrkMetadata, PrkSpace, PrkSpaceCategory } from '../../types/parking';
import { LocationsAndParkingTypesPanel } from '../common/LocationsAndParkingTypesPanel';
import {
  PrkBadge,
  prkInputClass,
  prkPanelClass,
  PRK_OCCUPANCY_LABELS,
  PRK_SPACE_CATEGORY_LABELS,
} from './PrkShared';

interface Props {
  isLightMode: boolean;
}

const DEFAULT_PARKING_TYPE_OPTIONS = [
  { code: 'mixed', labelFa: 'ترکیبی', labelEn: 'Mixed', isActive: true },
  { code: 'dedicated', labelFa: 'اختصاصی', labelEn: 'Dedicated', isActive: true },
  { code: 'general', labelFa: 'عمومی', labelEn: 'General', isActive: true },
  { code: 'visitor', labelFa: 'مراجعان', labelEn: 'Visitor', isActive: true },
  { code: 'ev', labelFa: 'شارژ برقی', labelEn: 'EV Charging', isActive: true },
  { code: 'motorcycle', labelFa: 'موتورسیکلت', labelEn: 'Motorcycle', isActive: true },
];

export const PrkAreasPage: React.FC<Props> = ({ isLightMode }) => {
  const { isEn } = useLanguage();
  const { user, effectivePolicy } = useAuth();
  const isSuper = isUserSuperAdmin(user, effectivePolicy);
  const [tab, setTab] = useState<'areas' | 'spaces' | 'capacity' | 'locations'>('areas');
  const [locationsInitialSection, setLocationsInitialSection] = useState<'buildings' | 'parkingTypes'>('buildings');
  const [meta, setMeta] = useState<PrkMetadata | null>(null);
  const [areas, setAreas] = useState<PrkArea[]>([]);
  const [spaces, setSpaces] = useState<PrkSpace[]>([]);
  const [filterAreaId, setFilterAreaId] = useState('all');
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [areaModal, setAreaModal] = useState(false);
  const [areaForm, setAreaForm] = useState<Partial<PrkArea>>({
    name: '',
    code: '',
    location: '',
    floorOrZone: '',
    totalCapacity: 20,
    parkingType: 'mixed',
    operationalStatus: 'active',
    accessRestrictions: '',
    description: '',
  });

  const [spaceModal, setSpaceModal] = useState(false);
  const [spaceForm, setSpaceForm] = useState<Partial<PrkSpace>>({
    spaceNumber: '',
    floorOrZone: '',
    rowLabel: '',
    category: 'general',
    operationalStatus: 'active',
    vehicleRestrictions: '',
    notes: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [m, a, s] = await Promise.all([
        fetchPrkMetadata(),
        fetchPrkAreas(),
        fetchPrkSpaces({ areaId: filterAreaId }),
      ]);
      setMeta(m);
      setAreas(a.areas);
      setSpaces(s.spaces);
      if (!areaForm.organizationId && m.organizations[0]) {
        setAreaForm((p) => ({
          ...p,
          organizationId: m.organizations[0]?.id,
          buildingId: m.buildings[0]?.id,
        }));
      }
      if (!spaceForm.areaId && a.areas[0]) {
        setSpaceForm((p) => ({ ...p, areaId: a.areas[0]?.id }));
      }
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Load failed' });
    } finally {
      setLoading(false);
    }
  }, [filterAreaId]);

  useEffect(() => { load(); }, [load]);

  const handleSaveArea = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await savePrkArea(areaForm);
      setAreaModal(false);
      setMsg({ type: 'ok', text: isEn ? 'Parking area saved.' : 'محدوده پارکینگ ذخیره شد.' });
      await load();
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Save failed' });
    }
  };

  const handleSaveSpace = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await savePrkSpace(spaceForm);
      setSpaceModal(false);
      setMsg({ type: 'ok', text: isEn ? 'Parking space saved.' : 'فضای پارک ذخیره شد.' });
      await load();
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Save failed' });
    }
  };

  const canManageAreas = Boolean(isSuper || meta?.permissions?.['parking.area.manage']);
  const canManageSpaces = Boolean(isSuper || meta?.permissions?.['parking.space.manage']);

  const allParkingTypes = useMemo(
    () => (meta?.parkingTypes && meta.parkingTypes.length > 0 ? meta.parkingTypes : DEFAULT_PARKING_TYPE_OPTIONS),
    [meta?.parkingTypes]
  );

  const parkingTypeLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    allParkingTypes.forEach((pt) => {
      map.set(pt.code, isEn ? pt.labelEn : pt.labelFa);
    });
    return map;
  }, [allParkingTypes, isEn]);

  const selectableParkingTypes = useMemo(
    () => allParkingTypes.filter((pt) => pt.isActive !== false || pt.code === areaForm.parkingType),
    [allParkingTypes, areaForm.parkingType]
  );

  const selectableBuildings = useMemo(
    () => (meta?.buildings || []).filter((b: any) => b.isActive !== false || b.id === areaForm.buildingId),
    [meta?.buildings, areaForm.buildingId]
  );

  return (
    <div className="space-y-4 animate-fadeIn">
      <div className={`p-4 rounded-2xl ${prkPanelClass(isLightMode)} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <Layers className="w-5 h-5 text-teal-400" />
            {isEn ? 'Parking Areas & Spaces' : 'محدوده‌ها، فضاها و ظرفیت پارکینگ'}
          </h2>
          <p className="text-xs opacity-70">
            {isEn ? 'Organization → Building → Parking Area → Floor/Zone → Row → Space' : 'سازمان ← ساختمان ← محدوده پارکینگ ← طبقه/زون ← ردیف ← جای پارک'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canManageAreas && (
            <button
              type="button"
              onClick={() => {
                const firstActiveBuilding = (meta?.buildings || []).find((b: any) => b.isActive !== false) || meta?.buildings[0];
                const firstActiveType = allParkingTypes.find((pt) => pt.isActive !== false) || allParkingTypes[0];
                setAreaForm({
                  organizationId: meta?.organizations[0]?.id || '',
                  buildingId: firstActiveBuilding?.id || '',
                  name: '',
                  code: '',
                  location: '',
                  floorOrZone: '',
                  totalCapacity: 20,
                  parkingType: (firstActiveType?.code || 'mixed') as any,
                  operationalStatus: 'active',
                  accessRestrictions: '',
                  description: '',
                });
                setAreaModal(true);
              }}
              className="px-3 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {isEn ? 'New Area' : 'محدوده جدید'}
            </button>
          )}
          {canManageSpaces && areas.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSpaceForm({
                  areaId: filterAreaId !== 'all' ? filterAreaId : areas[0]?.id,
                  spaceNumber: '',
                  floorOrZone: '',
                  rowLabel: '',
                  category: 'general',
                  operationalStatus: 'active',
                  vehicleRestrictions: '',
                  notes: '',
                });
                setSpaceModal(true);
              }}
              className="px-3 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {isEn ? 'New Space' : 'فضای جدید'}
            </button>
          )}
          <button type="button" onClick={load} className="p-2 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 cursor-pointer">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {msg && (
        <div className={`p-3 rounded-xl text-xs border ${msg.type === 'ok' ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-rose-500/15 border-rose-500/30 text-rose-300'}`}>
          {msg.text}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'areas', fa: 'محدوده‌های پارکینگ', en: 'Parking Locations', icon: ParkingSquare },
          { id: 'spaces', fa: 'فضاهای پارک', en: 'Parking Spaces', icon: Grid3X3 },
          { id: 'capacity', fa: 'نمای ظرفیت', en: 'Capacity Overview', icon: Layers },
          { id: 'locations', fa: 'ساختمان‌ها و انواع پارکینگ', en: 'Buildings & Types', icon: Building2 },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border cursor-pointer transition ${
                active ? 'bg-teal-500/20 border-teal-500/40 text-teal-300' : `${prkPanelClass(isLightMode)} opacity-75 hover:opacity-100`
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {isEn ? t.en : t.fa}
            </button>
          );
        })}
      </div>

      {tab === 'areas' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {areas.length === 0 && (
            <div className={`md:col-span-3 p-8 text-center rounded-2xl ${prkPanelClass(isLightMode)} text-xs opacity-60`}>
              {isEn ? 'No parking areas defined yet.' : 'هنوز محدوده پارکینگی تعریف نشده است.'}
            </div>
          )}
          {areas.map((a) => (
            <div key={a.id} className={`p-4 rounded-2xl ${prkPanelClass(isLightMode)} space-y-2.5`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm">{a.name}</h3>
                  <div className="text-[11px] opacity-65">{a.buildingName} · {a.code}</div>
                </div>
                <PrkBadge value={a.operationalStatus} isEn={isEn} />
              </div>
              <div className="grid grid-cols-3 gap-2 text-center pt-1">
                <div className="p-2 rounded-lg bg-white/5">
                  <div className="text-sm font-bold tabular-nums">{a.totalCapacity}</div>
                  <div className="text-[10px] opacity-60">{isEn ? 'Cap.' : 'ظرفیت'}</div>
                </div>
                <div className="p-2 rounded-lg bg-white/5">
                  <div className="text-sm font-bold tabular-nums text-indigo-400">{a.assignedCount ?? 0}</div>
                  <div className="text-[10px] opacity-60">{isEn ? 'Assigned' : 'تخصیص'}</div>
                </div>
                <div className="p-2 rounded-lg bg-white/5">
                  <div className="text-sm font-bold tabular-nums text-rose-400">{a.recordedOccupiedCount ?? 0}</div>
                  <div className="text-[10px] opacity-60">{isEn ? 'Rec. Occ' : 'اشغال'}</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-75">
                <span>{a.floorOrZone ? `${isEn ? 'Floor/Zone:' : 'طبقه/زون:'} ${a.floorOrZone}` : ''}</span>
                {a.parkingType && (
                  <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-[10px] font-semibold">
                    {parkingTypeLabelMap.get(a.parkingType) || a.parkingType}
                  </span>
                )}
              </div>
              {canManageAreas && (
                <button
                  type="button"
                  onClick={() => { setAreaForm(a); setAreaModal(true); }}
                  className="w-full py-1.5 rounded-lg text-[11px] font-semibold bg-white/5 hover:bg-white/10 border border-white/10 cursor-pointer"
                >
                  {isEn ? 'Edit Area' : 'ویرایش محدوده'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'spaces' && (
        <div className={`p-4 rounded-2xl ${prkPanelClass(isLightMode)} space-y-3`}>
          <div className="flex flex-wrap items-center gap-2">
            <select value={filterAreaId} onChange={(e) => setFilterAreaId(e.target.value)} className={`${prkInputClass(isLightMode)} !w-auto`}>
              <option value="all">{isEn ? 'All Areas' : 'همه محدوده‌ها'}</option>
              {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="opacity-65 border-b border-white/10">
                  <th className="p-2 text-start">{isEn ? 'Space #' : 'شماره فضا'}</th>
                  <th className="p-2 text-start">{isEn ? 'Area' : 'محدوده'}</th>
                  <th className="p-2 text-start">{isEn ? 'Category' : 'دسته‌بندی'}</th>
                  <th className="p-2 text-start">{isEn ? 'Assignment (B)' : 'تخصیص (ب)'}</th>
                  <th className="p-2 text-start">{isEn ? 'Recorded Occupancy (C)' : 'اشغال ثبت‌شده (ج)'}</th>
                  <th className="p-2 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
                </tr>
              </thead>
              <tbody>
                {spaces.length === 0 && (
                  <tr><td colSpan={6} className="p-6 text-center opacity-60">{isEn ? 'No spaces found.' : 'فضایی ثبت نشده است.'}</td></tr>
                )}
                {spaces.map((s) => (
                  <tr key={s.id} className="border-b border-white/5 hover:bg-white/[0.03]">
                    <td className="p-2 font-mono font-bold">{s.spaceNumber}</td>
                    <td className="p-2">{s.areaName} {s.floorOrZone ? `· ${s.floorOrZone}` : ''}</td>
                    <td className="p-2"><PrkBadge value={s.category} map={PRK_SPACE_CATEGORY_LABELS} isEn={isEn} /></td>
                    <td className="p-2 text-[11px]">
                      {s.activeAssignment ? (
                        <span className="text-indigo-300 font-semibold">{s.activeAssignment.personName} {s.activeAssignment.licensePlate ? `(${s.activeAssignment.licensePlate})` : ''}</span>
                      ) : (
                        <span className="opacity-50">{isEn ? 'Unassigned' : 'بدون تخصیص'}</span>
                      )}
                    </td>
                    <td className="p-2">
                      <PrkBadge value={s.recordedOccupancyStatus} map={PRK_OCCUPANCY_LABELS} isEn={isEn} />
                    </td>
                    <td className="p-2"><PrkBadge value={s.operationalStatus} isEn={isEn} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'capacity' && (
        <div className={`p-4 rounded-2xl ${prkPanelClass(isLightMode)} overflow-x-auto`}>
          <table className="w-full text-xs">
            <thead>
              <tr className="opacity-65 border-b border-white/10">
                <th className="p-2 text-start">{isEn ? 'Area' : 'محدوده'}</th>
                <th className="p-2 text-start">{isEn ? 'Building' : 'ساختمان'}</th>
                <th className="p-2 text-center">{isEn ? 'Total Cap' : 'ظرفیت کل'}</th>
                <th className="p-2 text-center">{isEn ? 'Dedicated' : 'اختصاصی'}</th>
                <th className="p-2 text-center">{isEn ? 'General' : 'عمومی'}</th>
                <th className="p-2 text-center">{isEn ? 'Visitor' : 'مراجعان'}</th>
                <th className="p-2 text-center">{isEn ? 'Assigned' : 'تخصیص‌یافته'}</th>
                <th className="p-2 text-center">{isEn ? 'Rec. Occupied' : 'اشغال ثبت‌شده'}</th>
                <th className="p-2 text-center">{isEn ? 'Rec. Available' : 'آزاد ثبت‌شده'}</th>
              </tr>
            </thead>
            <tbody>
              {areas.map((a) => (
                <tr key={a.id} className="border-b border-white/5">
                  <td className="p-2 font-bold">{a.name}</td>
                  <td className="p-2">{a.buildingName}</td>
                  <td className="p-2 text-center tabular-nums">{a.totalCapacity}</td>
                  <td className="p-2 text-center tabular-nums">{a.dedicatedCount ?? 0}</td>
                  <td className="p-2 text-center tabular-nums">{a.generalCount ?? 0}</td>
                  <td className="p-2 text-center tabular-nums">{a.visitorCount ?? 0}</td>
                  <td className="p-2 text-center tabular-nums text-indigo-400 font-bold">{a.assignedCount ?? 0}</td>
                  <td className="p-2 text-center tabular-nums text-rose-400 font-bold">{a.recordedOccupiedCount ?? 0}</td>
                  <td className="p-2 text-center tabular-nums text-emerald-400 font-bold">{a.recordedAvailableCount ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'locations' && (
        <LocationsAndParkingTypesPanel
          isEn={isEn}
          isLightMode={isLightMode}
          canManageBuildings={isSuper}
          canManageParkingTypes={canManageAreas}
          initialSection={locationsInitialSection}
          onChanged={() => void load()}
          embedded
        />
      )}

      {/* Area Modal */}
      {areaModal && (
        <div className="fixed inset-0 z-[200] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleSaveArea} className={`w-full max-w-lg rounded-2xl p-5 space-y-3 ${prkPanelClass(isLightMode)}`}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">{areaForm.id ? (isEn ? 'Edit Parking Area' : 'ویرایش محدوده پارکینگ') : (isEn ? 'New Parking Area' : 'ایجاد محدوده پارکینگ')}</h3>
              <button type="button" onClick={() => setAreaModal(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Organization' : 'سازمان'}</label>
                <select required value={areaForm.organizationId || ''} onChange={(e) => setAreaForm({ ...areaForm, organizationId: e.target.value })} className={prkInputClass(isLightMode)}>
                  {(meta?.organizations || []).map((o) => <option key={o.id} value={o.id}>{isEn ? o.name : o.nameFa || o.name}</option>)}
                </select>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold">{isEn ? 'Building' : 'ساختمان'}</label>
                  {isSuper && (
                    <button
                      type="button"
                      onClick={() => {
                        setAreaModal(false);
                        setLocationsInitialSection('buildings');
                        setTab('locations');
                      }}
                      className="text-[10px] text-teal-400 hover:text-teal-300 font-semibold cursor-pointer"
                    >
                      {isEn ? '+ Manage' : '+ مدیریت'}
                    </button>
                  )}
                </div>
                <select required value={areaForm.buildingId || ''} onChange={(e) => setAreaForm({ ...areaForm, buildingId: e.target.value })} className={prkInputClass(isLightMode)}>
                  {selectableBuildings.map((b: any) => (
                    <option key={b.id} value={b.id}>
                      {isEn ? b.name : b.nameFa || b.name}
                      {b.isActive === false ? (isEn ? ' (Inactive)' : ' (غیرفعال)') : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Area Name' : 'نام محدوده'}</label>
                <input required value={areaForm.name || ''} onChange={(e) => setAreaForm({ ...areaForm, name: e.target.value })} className={prkInputClass(isLightMode)} />
              </div>
              <div>
                <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Total Capacity' : 'ظرفیت کل'}</label>
                <input type="number" min={0} required value={areaForm.totalCapacity ?? 0} onChange={(e) => setAreaForm({ ...areaForm, totalCapacity: Number(e.target.value) })} className={prkInputClass(isLightMode)} />
              </div>
              <div>
                <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Floor / Zone' : 'طبقه / زون'}</label>
                <input value={areaForm.floorOrZone || ''} onChange={(e) => setAreaForm({ ...areaForm, floorOrZone: e.target.value })} className={prkInputClass(isLightMode)} />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold">{isEn ? 'Type' : 'نوع پارکینگ'}</label>
                  {canManageAreas && (
                    <button
                      type="button"
                      onClick={() => {
                        setAreaModal(false);
                        setLocationsInitialSection('parkingTypes');
                        setTab('locations');
                      }}
                      className="text-[10px] text-indigo-400 hover:text-indigo-300 font-semibold cursor-pointer"
                    >
                      {isEn ? '+ Manage' : '+ مدیریت'}
                    </button>
                  )}
                </div>
                <select value={areaForm.parkingType || 'mixed'} onChange={(e) => setAreaForm({ ...areaForm, parkingType: e.target.value as any })} className={prkInputClass(isLightMode)}>
                  {selectableParkingTypes.map((pt) => (
                    <option key={pt.code} value={pt.code}>
                      {isEn ? pt.labelEn : pt.labelFa}
                      {pt.isActive === false ? (isEn ? ' (Inactive)' : ' (غیرفعال)') : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setAreaModal(false)} className="px-3 py-2 rounded-xl text-xs bg-white/5 cursor-pointer">{isEn ? 'Cancel' : 'انصراف'}</button>
              <button type="submit" className="px-4 py-2 rounded-xl text-xs font-bold bg-teal-600 text-white cursor-pointer">{isEn ? 'Save' : 'ذخیره'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Space Modal */}
      {spaceModal && (
        <div className="fixed inset-0 z-[200] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleSaveSpace} className={`w-full max-w-md rounded-2xl p-5 space-y-3 ${prkPanelClass(isLightMode)}`}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">{isEn ? 'Create / Edit Parking Space' : 'تعریف فضای پارک'}</h3>
              <button type="button" onClick={() => setSpaceModal(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-2.5">
              <div>
                <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Parking Area' : 'محدوده پارکینگ'}</label>
                <select required value={spaceForm.areaId || ''} onChange={(e) => setSpaceForm({ ...spaceForm, areaId: e.target.value })} className={prkInputClass(isLightMode)}>
                  {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Space Number' : 'شماره فضا'}</label>
                  <input required placeholder="P-101" value={spaceForm.spaceNumber || ''} onChange={(e) => setSpaceForm({ ...spaceForm, spaceNumber: e.target.value })} className={prkInputClass(isLightMode)} />
                </div>
                <div>
                  <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Category' : 'دسته‌بندی'}</label>
                  <select value={spaceForm.category || 'general'} onChange={(e) => setSpaceForm({ ...spaceForm, category: e.target.value as PrkSpaceCategory })} className={prkInputClass(isLightMode)}>
                    {Object.entries(PRK_SPACE_CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{isEn ? v.en : v.fa}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Floor / Zone' : 'طبقه / زون'}</label>
                  <input value={spaceForm.floorOrZone || ''} onChange={(e) => setSpaceForm({ ...spaceForm, floorOrZone: e.target.value })} className={prkInputClass(isLightMode)} />
                </div>
                <div>
                  <label className="text-[11px] font-semibold block mb-1">{isEn ? 'Row' : 'ردیف'}</label>
                  <input value={spaceForm.rowLabel || ''} onChange={(e) => setSpaceForm({ ...spaceForm, rowLabel: e.target.value })} className={prkInputClass(isLightMode)} />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setSpaceModal(false)} className="px-3 py-2 rounded-xl text-xs bg-white/5 cursor-pointer">{isEn ? 'Cancel' : 'انصراف'}</button>
              <button type="submit" className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white cursor-pointer">{isEn ? 'Save' : 'ذخیره'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
