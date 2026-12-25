import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  Clock,
  Layers,
  MapPin,
  RefreshCw,
  Search,
  Siren,
  Activity,
} from 'lucide-react';
import { commandCenterApi } from '../../services/commandCenterApi';
import {
  SccBuildingOverview,
  SccOperationsItem,
  SccTimelineEvent,
} from '../../types/commandCenter';
import {
  formatSccTime,
  SccAdvisoryNotice,
  SccFreshnessBadge,
  sccInputClass,
  SccModuleBadge,
  sccPanelClass,
  SccSeverityBadge,
} from './SccShared';

interface Props {
  isEn: boolean;
  isLightMode: boolean;
  initialView?: 'buildings' | 'timeline' | 'operations';
  onNavigate?: (tab: string) => void;
}

const ZONE_KIND_LABELS: Record<string, { fa: string; en: string; cls: string }> = {
  parking_area: { fa: 'پارکینگ', en: 'Parking Area', cls: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300' },
  patrol_checkpoint: { fa: 'نقطه گشت', en: 'Checkpoint', cls: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' },
  assembly_point: { fa: 'نقطه تجمع بحران', en: 'Assembly Point', cls: 'border-rose-500/30 bg-rose-500/10 text-rose-300' },
  key_storage: { fa: 'محل نگهداری کلید', en: 'Key Storage', cls: 'border-amber-500/30 bg-amber-500/10 text-amber-300' },
};

export const SccMonitoringPage: React.FC<Props> = ({
  isEn,
  isLightMode,
  initialView = 'buildings',
  onNavigate,
}) => {
  const [view, setView] = useState<'buildings' | 'timeline' | 'operations'>(initialView);
  const [buildings, setBuildings] = useState<SccBuildingOverview[]>([]);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string>('');
  const [timeline, setTimeline] = useState<SccTimelineEvent[]>([]);
  const [operations, setOperations] = useState<SccOperationsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Timeline filters
  const [tlModule, setTlModule] = useState('all');
  const [tlSeverity, setTlSeverity] = useState('all');
  const [tlBuilding, setTlBuilding] = useState('all');
  const [tlDays, setTlDays] = useState(30);
  const [tlSearch, setTlSearch] = useState('');

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [bRes, tRes, oRes] = await Promise.all([
        commandCenterApi.getBuildings(),
        commandCenterApi.getTimeline({
          module: tlModule,
          severity: tlSeverity,
          buildingId: tlBuilding,
          days: tlDays,
          search: tlSearch,
        }),
        commandCenterApi.getOperations(),
      ]);
      setBuildings(bRes.buildings);
      if (!selectedBuildingId && bRes.buildings.length > 0) {
        setSelectedBuildingId(bRes.buildings[0].buildingId);
      }
      setTimeline(tRes.events);
      setOperations(oRes.items);
    } catch (e: any) {
      setError(e?.message || 'Failed to load monitoring data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [tlModule, tlSeverity, tlBuilding, tlDays]);

  const selectedBuilding = buildings.find((b) => b.buildingId === selectedBuildingId) || buildings[0] || null;
  const panel = sccPanelClass(isLightMode);
  const inputCls = sccInputClass(isLightMode);

  return (
    <div className="space-y-4">
      <div className={`${panel} p-4 flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-2 flex-wrap">
          {[
            { id: 'buildings', icon: Building2, fa: 'ساختمان‌ها و نقشه موقعیت', en: 'Buildings & Location Intelligence' },
            { id: 'timeline', icon: Clock, fa: 'خط زمانی عملیاتی', en: 'Activity Timeline' },
            { id: 'operations', icon: Activity, fa: 'عملیات فعال', en: 'Active Operations' },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = view === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setView(tab.id as any)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border ${
                  active
                    ? 'bg-cyan-600 text-white border-cyan-500'
                    : isLightMode
                    ? 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {isEn ? tab.en : tab.fa}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={loadAll}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {isEn ? 'Refresh' : 'به‌روزرسانی'}
        </button>
      </div>

      <SccAdvisoryNotice isEn={isEn} isLightMode={isLightMode} />

      {error && (
        <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs">{error}</div>
      )}

      {/* Building Overview & Location Intelligence */}
      {view === 'buildings' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-3">
            {buildings.length === 0 ? (
              <div className={`${panel} p-8 text-center text-xs text-slate-400 md:col-span-2`}>
                {isEn
                  ? 'No buildings configured in your scope. Add buildings in Settings > Buildings & Parking Types.'
                  : 'ساختمانی در محدوده دسترسی شما تعریف نشده است. از بخش تنظیمات > ساختمان‌ها اقدام کنید.'}
              </div>
            ) : (
              buildings.map((b) => {
                const isSelected = selectedBuilding?.buildingId === b.buildingId;
                return (
                  <button
                    key={b.buildingId}
                    type="button"
                    onClick={() => setSelectedBuildingId(b.buildingId)}
                    className={`text-start rounded-xl border p-4 transition-all cursor-pointer ${
                      isSelected
                        ? 'border-cyan-500 ring-1 ring-cyan-500/40 bg-cyan-500/5'
                        : isLightMode
                        ? 'border-slate-200 bg-white hover:border-cyan-400'
                        : 'border-white/10 bg-slate-900/70 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <div className={`text-sm font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                          {b.buildingName}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400">{b.buildingCode}</div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${
                          b.emergencyStatus === 'active_emergency'
                            ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                            : b.emergencyStatus === 'elevated'
                            ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                            : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                        }`}
                      >
                        {b.emergencyStatus === 'active_emergency' && <Siren className="w-3 h-3" />}
                        {b.emergencyStatus === 'active_emergency'
                          ? isEn ? 'Emergency' : 'اضطراری'
                          : b.emergencyStatus === 'elevated'
                          ? isEn ? 'Elevated' : 'هشدار'
                          : isEn ? 'Normal' : 'عادی'}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-[11px] mb-3">
                      <div className={`p-2 rounded-lg ${isLightMode ? 'bg-slate-50' : 'bg-slate-950/50'}`}>
                        <div className="text-slate-400 text-[10px]">{isEn ? 'Incidents' : 'حوادث باز'}</div>
                        <div className="font-bold text-orange-400">{b.activeIncidents}</div>
                      </div>
                      <div className={`p-2 rounded-lg ${isLightMode ? 'bg-slate-50' : 'bg-slate-950/50'}`}>
                        <div className="text-slate-400 text-[10px]">{isEn ? 'Visitors*' : 'مراجعان*'}</div>
                        <div className="font-bold text-sky-400">{b.visitorsRecordedPresent}</div>
                      </div>
                      <div className={`p-2 rounded-lg ${isLightMode ? 'bg-slate-50' : 'bg-slate-950/50'}`}>
                        <div className="text-slate-400 text-[10px]">{isEn ? 'Alerts' : 'هشدارها'}</div>
                        <div className="font-bold text-rose-400">{b.outstandingAlerts}</div>
                      </div>
                      <div className={`p-2 rounded-lg ${isLightMode ? 'bg-slate-50' : 'bg-slate-950/50'}`}>
                        <div className="text-slate-400 text-[10px]">{isEn ? 'Patrols' : 'گشت فعال'}</div>
                        <div className="font-bold text-emerald-400">{b.activePatrols}</div>
                      </div>
                      <div className={`p-2 rounded-lg ${isLightMode ? 'bg-slate-50' : 'bg-slate-950/50'}`}>
                        <div className="text-slate-400 text-[10px]">{isEn ? 'Keys Due' : 'کلید معوق'}</div>
                        <div className="font-bold text-amber-400">{b.overdueKeys}</div>
                      </div>
                      <div className={`p-2 rounded-lg ${isLightMode ? 'bg-slate-50' : 'bg-slate-950/50'}`}>
                        <div className="text-slate-400 text-[10px]">{isEn ? 'Actions' : 'اقدامات'}</div>
                        <div className="font-bold text-indigo-400">{b.unresolvedCorrectiveActions}</div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <SccFreshnessBadge freshness={b.freshness} lastUpdatedAt={b.lastUpdatedAt} isEn={isEn} />
                      <span className="font-semibold text-amber-400">
                        {isEn ? 'Risk' : 'ریسک'}: {b.riskScore}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Location Intelligence Panel */}
          <div className={`${panel} p-4 space-y-3 h-fit`}>
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-cyan-400" />
              <h3 className={`text-xs font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                {selectedBuilding
                  ? `${isEn ? 'Location Intelligence' : 'هوش مکانی'}: ${selectedBuilding.buildingName}`
                  : isEn ? 'Select a building' : 'یک ساختمان انتخاب کنید'}
              </h3>
            </div>
            {selectedBuilding && (
              <>
                <p className="text-[10px] text-slate-400 leading-relaxed">
                  {isEn ? selectedBuilding.occupancyCaveatEn : selectedBuilding.occupancyCaveatFa}
                </p>
                {selectedBuilding.activeEvents.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-rose-400">
                      {isEn ? 'Active Events' : 'رویدادهای فعال'}
                    </div>
                    {selectedBuilding.activeEvents.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => onNavigate?.(ev.targetTab)}
                        className="w-full text-start p-2 rounded-lg border border-rose-500/30 bg-rose-500/10 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="text-xs truncate text-rose-200">{ev.title}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
                    <Layers className="w-3.5 h-3.5 text-cyan-400" />
                    {isEn ? `Registered Zones & Points (${selectedBuilding.zones.length})` : `زون‌ها و نقاط ثبت‌شده (${selectedBuilding.zones.length})`}
                  </div>
                  {selectedBuilding.zones.length === 0 ? (
                    <div className="text-[11px] text-slate-400 py-3">
                      {isEn
                        ? 'No parking areas, checkpoints, assembly points, or key cabinets linked yet.'
                        : 'هنوز پارکینگ، نقطه گشت، نقطه تجمع یا کمد کلیدی برای این ساختمان ثبت نشده است.'}
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-80 overflow-y-auto">
                      {selectedBuilding.zones.map((z) => {
                        const zm = ZONE_KIND_LABELS[z.kind] || ZONE_KIND_LABELS.parking_area;
                        return (
                          <button
                            key={z.id}
                            type="button"
                            onClick={() => onNavigate?.(z.targetTab)}
                            className={`w-full text-start p-2 rounded-lg border flex items-center justify-between gap-2 cursor-pointer hover:border-cyan-500/40 ${zm.cls}`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-medium truncate">{z.name}</div>
                              <div className="text-[10px] opacity-80 truncate">
                                {isEn ? zm.en : zm.fa} · {z.floorOrZone}
                              </div>
                            </div>
                            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                <div className="text-[10px] text-slate-500 pt-2 border-t border-white/10">
                  {isEn ? `Sources: ${selectedBuilding.sourceSummaryEn}` : `منابع: ${selectedBuilding.sourceSummaryFa}`}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Activity Timeline */}
      {view === 'timeline' && (
        <div className={`${panel} p-4 space-y-3`}>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute top-2.5 start-2.5" />
              <input
                value={tlSearch}
                onChange={(e) => setTlSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadAll()}
                placeholder={isEn ? 'Search events...' : 'جستجو در رویدادها...'}
                className={`${inputCls} w-full ps-8`}
              />
            </div>
            <select value={tlModule} onChange={(e) => setTlModule(e.target.value)} className={inputCls}>
              <option value="all">{isEn ? 'All Modules' : 'همه ماژول‌ها'}</option>
              <option value="visitor">{isEn ? 'Visitor & Access' : 'تردد و مراجعان'}</option>
              <option value="incident">{isEn ? 'Incidents' : 'حوادث'}</option>
              <option value="patrol">{isEn ? 'Patrol' : 'گشت نگهبانی'}</option>
              <option value="keys">{isEn ? 'Keys' : 'کلیدها'}</option>
              <option value="movement">{isEn ? 'Material Movement' : 'جابجایی اقلام'}</option>
              <option value="parking">{isEn ? 'Parking' : 'پارکینگ'}</option>
              <option value="emergency">{isEn ? 'Emergency' : 'بحران'}</option>
            </select>
            <select value={tlSeverity} onChange={(e) => setTlSeverity(e.target.value)} className={inputCls}>
              <option value="all">{isEn ? 'All Severities' : 'همه شدت‌ها'}</option>
              <option value="critical">{isEn ? 'Critical' : 'بحرانی'}</option>
              <option value="high">{isEn ? 'High' : 'بالا'}</option>
              <option value="medium">{isEn ? 'Medium' : 'متوسط'}</option>
              <option value="low">{isEn ? 'Low' : 'کم'}</option>
              <option value="informational">{isEn ? 'Info' : 'اطلاع‌رسانی'}</option>
            </select>
            <select value={tlBuilding} onChange={(e) => setTlBuilding(e.target.value)} className={inputCls}>
              <option value="all">{isEn ? 'All Buildings' : 'همه ساختمان‌ها'}</option>
              {buildings.map((b) => (
                <option key={b.buildingId} value={b.buildingId}>{b.buildingName}</option>
              ))}
            </select>
            <select value={tlDays} onChange={(e) => setTlDays(Number(e.target.value))} className={inputCls}>
              <option value={1}>{isEn ? 'Last 24h' : '۲۴ ساعت اخیر'}</option>
              <option value={7}>{isEn ? 'Last 7 days' : '۷ روز اخیر'}</option>
              <option value={30}>{isEn ? 'Last 30 days' : '۳۰ روز اخیر'}</option>
              <option value={90}>{isEn ? 'Last 90 days' : '۹۰ روز اخیر'}</option>
            </select>
          </div>

          <div className="divide-y divide-white/5">
            {timeline.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                {isEn ? 'No timeline events match these filters.' : 'رویدادی با فیلترهای انتخابی یافت نشد.'}
              </div>
            ) : (
              timeline.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onNavigate?.(ev.targetTab)}
                  className="w-full py-3 px-2 flex flex-wrap items-start justify-between gap-2 text-start hover:bg-white/5 rounded-lg cursor-pointer"
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <SccModuleBadge module={ev.sourceModule} isEn={isEn} />
                      <SccSeverityBadge value={ev.severity} isEn={isEn} />
                      {ev.sourceRefCode && <span className="font-mono text-[10px] text-slate-400">{ev.sourceRefCode}</span>}
                    </div>
                    <div className={`text-xs font-semibold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                      {isEn ? ev.titleEn : ev.title}
                    </div>
                    {ev.summary && <div className="text-[11px] text-slate-400 line-clamp-1">{isEn ? ev.summaryEn : ev.summary}</div>}
                  </div>
                  <div className="text-end text-[10px] text-slate-400 space-y-0.5 shrink-0">
                    <div>{formatSccTime(ev.timestamp, isEn)}</div>
                    {ev.buildingName && <div>{ev.buildingName}</div>}
                    {ev.responsibleName && <div className="text-slate-500">{ev.responsibleName}</div>}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Active Operations Command View */}
      {view === 'operations' && (
        <div className={`${panel} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className={isLightMode ? 'bg-slate-50 text-slate-600' : 'bg-slate-950/60 text-slate-400'}>
                <tr>
                  <th className="p-3 text-start">{isEn ? 'Ref' : 'کد'}</th>
                  <th className="p-3 text-start">{isEn ? 'Module' : 'ماژول'}</th>
                  <th className="p-3 text-start">{isEn ? 'Title' : 'عنوان'}</th>
                  <th className="p-3 text-start">{isEn ? 'Building' : 'ساختمان'}</th>
                  <th className="p-3 text-start">{isEn ? 'Severity' : 'شدت'}</th>
                  <th className="p-3 text-start">{isEn ? 'Responsible' : 'مسئول'}</th>
                  <th className="p-3 text-start">{isEn ? 'Open Source' : 'مشاهده در ماژول'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {operations.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">
                      {isEn ? 'No active operations pending across modules.' : 'عملیات فعال بازی در ماژول‌ها یافت نشد.'}
                    </td>
                  </tr>
                ) : (
                  operations.map((op) => (
                    <tr key={`${op.sourceModule}-${op.id}`} className="hover:bg-white/5">
                      <td className="p-3 font-mono text-[10px] text-slate-400">{op.refCode || '-'}</td>
                      <td className="p-3"><SccModuleBadge module={op.sourceModule} isEn={isEn} /></td>
                      <td className={`p-3 font-medium ${isLightMode ? 'text-slate-800' : 'text-slate-100'}`}>{op.title}</td>
                      <td className="p-3 text-slate-400">{op.buildingName || '-'}</td>
                      <td className="p-3"><SccSeverityBadge value={op.severity} isEn={isEn} /></td>
                      <td className="p-3 text-slate-400">{op.assignedTo || '-'}</td>
                      <td className="p-3">
                        <button
                          type="button"
                          onClick={() => onNavigate?.(op.targetTab)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 text-[11px] font-medium cursor-pointer hover:bg-cyan-500/25"
                        >
                          {isEn ? 'Open' : 'ورود'}
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
