import React, { useCallback, useEffect, useState } from 'react';
import { MapPin, Route, FileText, Sliders, Plus, RefreshCw, QrCode, ArrowUp, ArrowDown, CheckCircle2 } from 'lucide-react';
import { useLanguage } from '../../i18n';
import {
  fetchPatCheckpoints,
  fetchPatMetadata,
  fetchPatRoutes,
  fetchPatTemplates,
  rotatePatCheckpointQr,
  savePatCheckpoint,
  savePatRoute,
  savePatTemplate,
  savePatTolerance,
} from '../../services/patrolApi';
import { PatCheckpoint, PatMetadata, PatRoute, PatTemplate } from '../../types/patrol';
import { PAT_ROUTE_TYPE_LABELS, PatBadge, patInputClass, patPanelClass } from './PatShared';

interface Props {
  isLightMode: boolean;
}

export const PatConfigPage: React.FC<Props> = ({ isLightMode }) => {
  const { isEn } = useLanguage();
  const [tab, setTab] = useState<'routes' | 'checkpoints' | 'templates' | 'tolerance'>('routes');
  const [meta, setMeta] = useState<PatMetadata | null>(null);
  const [checkpoints, setCheckpoints] = useState<PatCheckpoint[]>([]);
  const [routes, setRoutes] = useState<PatRoute[]>([]);
  const [templates, setTemplates] = useState<PatTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Checkpoint form
  const [cpName, setCpName] = useState('');
  const [cpBuilding, setCpBuilding] = useState('');
  const [cpFloor, setCpFloor] = useState('');
  const [cpDesc, setCpDesc] = useState('');
  const [cpMethod, setCpMethod] = useState<'qr' | 'gps' | 'manual'>('qr');
  const [cpInstructions, setCpInstructions] = useState('');

  // Route form
  const [rtName, setRtName] = useState('');
  const [rtBuilding, setRtBuilding] = useState('');
  const [rtType, setRtType] = useState('indoor');
  const [rtDuration, setRtDuration] = useState('30');
  const [rtStart, setRtStart] = useState('');
  const [rtEnd, setRtEnd] = useState('');
  const [rtSelectedCps, setRtSelectedCps] = useState<string[]>([]);

  // Template form
  const [tplName, setTplName] = useState('');
  const [tplRouteId, setTplRouteId] = useState('');
  const [tplPriority, setTplPriority] = useState('normal');
  const [tplObs, setTplObs] = useState('');

  // Tolerance form
  const [tolStart, setTolStart] = useState('15');
  const [tolCp, setTolCp] = useState('10');
  const [tolMax, setTolMax] = useState('120');
  const [tolEsc, setTolEsc] = useState('30');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [m, cp, rt, tp] = await Promise.all([
        fetchPatMetadata(),
        fetchPatCheckpoints(),
        fetchPatRoutes(),
        fetchPatTemplates(),
      ]);
      setMeta(m);
      setCheckpoints(cp.checkpoints || []);
      setRoutes(rt.routes || []);
      setTemplates(tp.templates || []);
      if (!cpBuilding && m.buildings?.[0]) setCpBuilding(m.buildings[0].id);
      if (!rtBuilding && m.buildings?.[0]) setRtBuilding(m.buildings[0].id);
      if (!tplRouteId && rt.routes?.[0]) setTplRouteId(rt.routes[0].id);
      if (m.tolerance) {
        setTolStart(String(m.tolerance.allowedStartDelayMinutes));
        setTolCp(String(m.tolerance.allowedCheckpointDelayMinutes));
        setTolMax(String(m.tolerance.maxPatrolDurationMinutes));
        setTolEsc(String(m.tolerance.escalateMissedAfterMinutes));
      }
    } catch (e: any) {
      setErr(e?.message || 'Load failed');
    } finally {
      setLoading(false);
    }
  }, [cpBuilding, rtBuilding, tplRouteId]);

  useEffect(() => { load(); }, [load]);

  const handleAddCheckpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      const b = meta?.buildings.find((x) => x.id === cpBuilding);
      await savePatCheckpoint({
        name: cpName,
        organizationId: b?.organizationId || meta?.organizations?.[0]?.id || 'org-default',
        buildingId: cpBuilding,
        floorZone: cpFloor,
        locationDescription: cpDesc,
        verificationMethod: cpMethod,
        guardInstructions: cpInstructions,
        gpsEnabled: cpMethod === 'gps',
      });
      setCpName(''); setCpFloor(''); setCpDesc(''); setCpInstructions('');
      setMsg(isEn ? 'Checkpoint created with secure QR token.' : 'نقطه کنترل با توکن امن QR ایجاد شد.');
      load();
    } catch (e: any) {
      setErr(e?.message || 'Error');
    }
  };

  const handleAddRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      const b = meta?.buildings.find((x) => x.id === rtBuilding);
      await savePatRoute({
        name: rtName,
        organizationId: b?.organizationId || meta?.organizations?.[0]?.id || 'org-default',
        buildingId: rtBuilding,
        routeType: rtType as any,
        estimatedDurationMinutes: Number(rtDuration),
        startPoint: rtStart,
        endPoint: rtEnd,
        checkpointIds: rtSelectedCps,
      });
      setRtName(''); setRtStart(''); setRtEnd(''); setRtSelectedCps([]);
      setMsg(isEn ? 'Patrol route created.' : 'مسیر گشت ایجاد شد.');
      load();
    } catch (e: any) {
      setErr(e?.message || 'Error');
    }
  };

  const handleAddTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      await savePatTemplate({
        name: tplName,
        routeId: tplRouteId,
        priority: tplPriority as any,
        requiredObservations: tplObs,
      });
      setTplName(''); setTplObs('');
      setMsg(isEn ? 'Template saved.' : 'الگوی گشت ذخیره شد.');
      load();
    } catch (e: any) {
      setErr(e?.message || 'Error');
    }
  };

  const handleSaveTolerance = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      await savePatTolerance({
        allowedStartDelayMinutes: Number(tolStart),
        allowedCheckpointDelayMinutes: Number(tolCp),
        maxPatrolDurationMinutes: Number(tolMax),
        escalateMissedAfterMinutes: Number(tolEsc),
      });
      setMsg(isEn ? 'Tolerance rules updated.' : 'آستانه‌های زمانی گشت بروزرسانی شدند.');
      load();
    } catch (e: any) {
      setErr(e?.message || 'Error');
    }
  };

  const toggleCpInRoute = (id: string) => {
    setRtSelectedCps((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const moveCp = (idx: number, dir: -1 | 1) => {
    setRtSelectedCps((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  return (
    <div className="space-y-4 animate-fadeIn">
      <div className={`p-4 rounded-2xl ${patPanelClass(isLightMode)} flex flex-wrap items-center justify-between gap-3`}>
        <h2 className="text-lg font-extrabold flex items-center gap-2">
          <Route className="w-5 h-5 text-sky-400" />
          {isEn ? 'Patrol Configuration' : 'پیکربندی گشت (مسیرها، نقاط کنترل، الگوها)'}
        </h2>
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'routes', label: isEn ? 'Routes' : 'مسیرها', icon: Route },
            { id: 'checkpoints', label: isEn ? 'Checkpoints' : 'نقاط کنترل', icon: MapPin },
            { id: 'templates', label: isEn ? 'Templates' : 'الگوها', icon: FileText },
            { id: 'tolerance', label: isEn ? 'Tolerance Rules' : 'آستانه‌های زمانی', icon: Sliders },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as any)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
                  tab === t.id ? 'bg-sky-600 text-white border-sky-500' : 'bg-white/5 border-white/10 opacity-75 hover:opacity-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
          <button type="button" onClick={load} className="p-2 rounded-xl bg-white/5 border border-white/10 cursor-pointer">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {err && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{err}</div>}
      {msg && <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />{msg}</div>}

      {tab === 'checkpoints' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form onSubmit={handleAddCheckpoint} className={`p-4 rounded-2xl ${patPanelClass(isLightMode)} space-y-3`}>
            <h3 className="text-sm font-bold flex items-center gap-1.5"><Plus className="w-4 h-4" />{isEn ? 'New Checkpoint' : 'نقطه کنترل جدید'}</h3>
            <input value={cpName} onChange={(e) => setCpName(e.target.value)} placeholder={isEn ? 'Checkpoint name' : 'نام نقطه کنترل'} className={patInputClass(isLightMode)} required />
            <select value={cpBuilding} onChange={(e) => setCpBuilding(e.target.value)} className={patInputClass(isLightMode)} required>
              {(meta?.buildings || []).map((b) => <option key={b.id} value={b.id}>{b.nameFa || b.name}</option>)}
            </select>
            <input value={cpFloor} onChange={(e) => setCpFloor(e.target.value)} placeholder={isEn ? 'Floor / Zone' : 'طبقه / زون'} className={patInputClass(isLightMode)} />
            <input value={cpDesc} onChange={(e) => setCpDesc(e.target.value)} placeholder={isEn ? 'Exact location description' : 'توضیح دقیق موقعیت'} className={patInputClass(isLightMode)} />
            <select value={cpMethod} onChange={(e) => setCpMethod(e.target.value as any)} className={patInputClass(isLightMode)}>
              <option value="qr">{isEn ? 'QR Code (Non-predictable token)' : 'کد QR (توکن غیرقابل حدس)'}</option>
              <option value="gps">{isEn ? 'GPS / Geofence (Outdoor only)' : 'GPS (فقط فضای باز)'}</option>
              <option value="manual">{isEn ? 'Manual with justification' : 'ثبت دستی با دلیل موجه'}</option>
            </select>
            <textarea value={cpInstructions} onChange={(e) => setCpInstructions(e.target.value)} rows={2} placeholder={isEn ? 'Instructions for guard' : 'دستورالعمل برای نگهبان'} className={patInputClass(isLightMode)} />
            <p className="text-[10px] opacity-65">{isEn ? 'NFC hardware is not enabled in this deployment.' : 'سخت‌افزار NFC در این محیط فعال نیست.'}</p>
            <button type="submit" className="w-full py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer">{isEn ? 'Create Checkpoint' : 'ثبت نقطه کنترل'}</button>
          </form>

          <div className={`lg:col-span-2 p-4 rounded-2xl ${patPanelClass(isLightMode)} overflow-x-auto`}>
            <table className="w-full text-xs">
              <thead>
                <tr className="opacity-65 border-b border-white/10">
                  <th className="p-2 text-start">{isEn ? 'Ref' : 'کد'}</th>
                  <th className="p-2 text-start">{isEn ? 'Name / Location' : 'نام / موقعیت'}</th>
                  <th className="p-2 text-start">{isEn ? 'Method' : 'روش تایید'}</th>
                  <th className="p-2 text-start">{isEn ? 'QR Token' : 'توکن QR'}</th>
                  <th className="p-2 text-end">{isEn ? 'Action' : 'عملیات'}</th>
                </tr>
              </thead>
              <tbody>
                {checkpoints.length === 0 && <tr><td colSpan={5} className="p-6 text-center opacity-60">{isEn ? 'No checkpoints defined.' : 'نقطه کنترلی تعریف نشده.'}</td></tr>}
                {checkpoints.map((c) => (
                  <tr key={c.id} className="border-b border-white/5">
                    <td className="p-2 font-mono font-bold">{c.referenceCode}</td>
                    <td className="p-2"><div className="font-semibold">{c.name}</div><div className="text-[10px] opacity-65">{c.buildingName} {c.floorZone}</div></td>
                    <td className="p-2 uppercase text-[10px] font-bold">{c.verificationMethod}</td>
                    <td className="p-2 font-mono text-[10px] text-sky-400">{c.qrIssuedToken || '••••••'}</td>
                    <td className="p-2 text-end">
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await rotatePatCheckpointQr(c.id);
                          setMsg(`${c.referenceCode}: ${r.qrIssuedToken}`);
                          load();
                        }}
                        className="px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-[10px] inline-flex items-center gap-1 cursor-pointer hover:bg-white/10"
                      >
                        <QrCode className="w-3 h-3" /> {isEn ? 'Rotate QR' : 'چرخاندن QR'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'routes' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form onSubmit={handleAddRoute} className={`p-4 rounded-2xl ${patPanelClass(isLightMode)} space-y-3`}>
            <h3 className="text-sm font-bold flex items-center gap-1.5"><Plus className="w-4 h-4" />{isEn ? 'New Patrol Route' : 'مسیر گشت جدید'}</h3>
            <input value={rtName} onChange={(e) => setRtName(e.target.value)} placeholder={isEn ? 'Route name' : 'نام مسیر'} className={patInputClass(isLightMode)} required />
            <select value={rtBuilding} onChange={(e) => setRtBuilding(e.target.value)} className={patInputClass(isLightMode)} required>
              {(meta?.buildings || []).map((b) => <option key={b.id} value={b.id}>{b.nameFa || b.name}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select value={rtType} onChange={(e) => setRtType(e.target.value)} className={patInputClass(isLightMode)}>
                {Object.entries(PAT_ROUTE_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{isEn ? v.en : v.fa}</option>)}
              </select>
              <input type="number" min="5" value={rtDuration} onChange={(e) => setRtDuration(e.target.value)} placeholder={isEn ? 'Min' : 'دقیقه'} className={patInputClass(isLightMode)} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input value={rtStart} onChange={(e) => setRtStart(e.target.value)} placeholder={isEn ? 'Start point' : 'نقطه شروع'} className={patInputClass(isLightMode)} />
              <input value={rtEnd} onChange={(e) => setRtEnd(e.target.value)} placeholder={isEn ? 'End point' : 'نقطه پایان'} className={patInputClass(isLightMode)} />
            </div>
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold opacity-75">{isEn ? 'Ordered Checkpoints' : 'ترتیب نقاط کنترل'}</div>
              <div className="max-h-32 overflow-y-auto space-y-1">
                {checkpoints.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 text-[11px] cursor-pointer">
                    <input type="checkbox" checked={rtSelectedCps.includes(c.id)} onChange={() => toggleCpInRoute(c.id)} />
                    <span>{c.referenceCode} — {c.name}</span>
                  </label>
                ))}
              </div>
              {rtSelectedCps.length > 0 && (
                <div className="space-y-1 pt-1 border-t border-white/10">
                  {rtSelectedCps.map((cid, idx) => {
                    const cp = checkpoints.find((x) => x.id === cid);
                    return (
                      <div key={cid} className="flex items-center justify-between text-[10px] bg-white/5 px-2 py-1 rounded">
                        <span>{idx + 1}. {cp?.name || cid}</span>
                        <span className="flex gap-1">
                          <button type="button" onClick={() => moveCp(idx, -1)} className="cursor-pointer"><ArrowUp className="w-3 h-3" /></button>
                          <button type="button" onClick={() => moveCp(idx, 1)} className="cursor-pointer"><ArrowDown className="w-3 h-3" /></button>
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <button type="submit" className="w-full py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer">{isEn ? 'Save Route' : 'ذخیره مسیر'}</button>
          </form>

          <div className={`lg:col-span-2 p-4 rounded-2xl ${patPanelClass(isLightMode)} overflow-x-auto`}>
            <table className="w-full text-xs">
              <thead>
                <tr className="opacity-65 border-b border-white/10">
                  <th className="p-2 text-start">{isEn ? 'Ref' : 'کد'}</th>
                  <th className="p-2 text-start">{isEn ? 'Route' : 'مسیر'}</th>
                  <th className="p-2 text-start">{isEn ? 'Type' : 'نوع'}</th>
                  <th className="p-2 text-start">{isEn ? 'Checkpoints' : 'نقاط کنترل'}</th>
                  <th className="p-2 text-start">{isEn ? 'Duration' : 'زمان'}</th>
                  <th className="p-2 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
                </tr>
              </thead>
              <tbody>
                {routes.length === 0 && <tr><td colSpan={6} className="p-6 text-center opacity-60">{isEn ? 'No routes defined.' : 'مسیری تعریف نشده.'}</td></tr>}
                {routes.map((r) => (
                  <tr key={r.id} className="border-b border-white/5">
                    <td className="p-2 font-mono font-bold">{r.referenceCode}</td>
                    <td className="p-2"><div className="font-semibold">{r.name}</div><div className="text-[10px] opacity-65">{r.buildingName}</div></td>
                    <td className="p-2">{isEn ? PAT_ROUTE_TYPE_LABELS[r.routeType]?.en : PAT_ROUTE_TYPE_LABELS[r.routeType]?.fa}</td>
                    <td className="p-2 font-mono font-bold">{r.checkpointIds.length}</td>
                    <td className="p-2 font-mono">{r.estimatedDurationMinutes}m</td>
                    <td className="p-2"><PatBadge value={r.operationalStatus} isEn={isEn} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'templates' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form onSubmit={handleAddTemplate} className={`p-4 rounded-2xl ${patPanelClass(isLightMode)} space-y-3`}>
            <h3 className="text-sm font-bold">{isEn ? 'New Patrol Template' : 'الگوی گشت جدید'}</h3>
            <input value={tplName} onChange={(e) => setTplName(e.target.value)} placeholder={isEn ? 'Template name' : 'نام الگو'} className={patInputClass(isLightMode)} required />
            <select value={tplRouteId} onChange={(e) => setTplRouteId(e.target.value)} className={patInputClass(isLightMode)} required>
              {routes.map((r) => <option key={r.id} value={r.id}>{r.referenceCode} — {r.name}</option>)}
            </select>
            <select value={tplPriority} onChange={(e) => setTplPriority(e.target.value)} className={patInputClass(isLightMode)}>
              <option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="critical">Critical</option>
            </select>
            <textarea value={tplObs} onChange={(e) => setTplObs(e.target.value)} rows={2} placeholder={isEn ? 'Required observations' : 'مشاهدات الزامی'} className={patInputClass(isLightMode)} />
            <button type="submit" className="w-full py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer">{isEn ? 'Save Template' : 'ذخیره الگو'}</button>
          </form>
          <div className={`lg:col-span-2 p-4 rounded-2xl ${patPanelClass(isLightMode)} overflow-x-auto`}>
            <table className="w-full text-xs">
              <thead><tr className="opacity-65 border-b border-white/10"><th className="p-2 text-start">{isEn ? 'Name' : 'نام'}</th><th className="p-2 text-start">{isEn ? 'Route' : 'مسیر'}</th><th className="p-2 text-start">{isEn ? 'Priority' : 'اولویت'}</th><th className="p-2 text-start">{isEn ? 'Duration' : 'مدت'}</th></tr></thead>
              <tbody>
                {templates.length === 0 && <tr><td colSpan={4} className="p-6 text-center opacity-60">{isEn ? 'No templates yet.' : 'الگویی ثبت نشده.'}</td></tr>}
                {templates.map((t) => (
                  <tr key={t.id} className="border-b border-white/5">
                    <td className="p-2 font-semibold">{t.name}</td>
                    <td className="p-2">{t.routeName}</td>
                    <td className="p-2 uppercase text-[10px] font-bold">{t.priority}</td>
                    <td className="p-2 font-mono">{t.expectedDurationMinutes}m</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'tolerance' && (
        <form onSubmit={handleSaveTolerance} className={`p-5 rounded-2xl ${patPanelClass(isLightMode)} max-w-lg space-y-3`}>
          <h3 className="text-sm font-bold">{isEn ? 'Configurable Tolerance Thresholds' : 'آستانه‌های زمانی قابل تنظیم گشت'}</h3>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-[11px] opacity-75 block mb-1">{isEn ? 'Allowed Start Delay (min)' : 'مجاز تاخیر شروع (دقیقه)'}</label><input type="number" min="0" value={tolStart} onChange={(e) => setTolStart(e.target.value)} className={patInputClass(isLightMode)} /></div>
            <div><label className="text-[11px] opacity-75 block mb-1">{isEn ? 'Allowed Checkpoint Delay (min)' : 'مجاز تاخیر نقطه (دقیقه)'}</label><input type="number" min="0" value={tolCp} onChange={(e) => setTolCp(e.target.value)} className={patInputClass(isLightMode)} /></div>
            <div><label className="text-[11px] opacity-75 block mb-1">{isEn ? 'Max Patrol Duration (min)' : 'حداکثر مدت گشت (دقیقه)'}</label><input type="number" min="5" value={tolMax} onChange={(e) => setTolMax(e.target.value)} className={patInputClass(isLightMode)} /></div>
            <div><label className="text-[11px] opacity-75 block mb-1">{isEn ? 'Escalate Missed After (min)' : 'ارجاع گشت ازدست‌رفته (دقیقه)'}</label><input type="number" min="0" value={tolEsc} onChange={(e) => setTolEsc(e.target.value)} className={patInputClass(isLightMode)} /></div>
          </div>
          <button type="submit" className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer">{isEn ? 'Save Thresholds' : 'ذخیره تنظیمات'}</button>
        </form>
      )}
    </div>
  );
};
