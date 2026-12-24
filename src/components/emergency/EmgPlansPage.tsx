import React, { useEffect, useState } from 'react';
import { BookOpen, GitBranch, MapPin, Plus, History, CheckCircle2 } from 'lucide-react';
import { emergencyApi, EmgMetadata } from '../../services/emergencyApi';
import { EmgAssemblyPoint, EmgEvacuationRoute, EmgPlan, EmgScenario } from '../../types/emergency';
import {
  EmgBadge,
  EMG_CATEGORY_LABELS,
  EMG_MODE_LABELS,
  emgInputClass,
  emgPanelClass,
  EmgSafetyNotice,
} from './EmgShared';
import { LocalizedDateInput } from '../common/LocalizedDateInput';
import { formatPanelDate } from '../../utils/dateLocale';
import { useTabRefresh } from '../../hooks/useTabRefresh';

interface Props {
  isEn: boolean;
  isLightMode: boolean;
}

export const EmgPlansPage: React.FC<Props> = ({ isEn, isLightMode }) => {
  const [subTab, setSubTab] = useState<'plans' | 'scenarios' | 'assembly'>('plans');
  const [meta, setMeta] = useState<EmgMetadata | null>(null);
  const [plans, setPlans] = useState<EmgPlan[]>([]);
  const [scenarios, setScenarios] = useState<EmgScenario[]>([]);
  const [assemblyPoints, setAssemblyPoints] = useState<EmgAssemblyPoint[]>([]);
  const [routes, setRoutes] = useState<EmgEvacuationRoute[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<EmgPlan | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Forms
  const [planForm, setPlanForm] = useState({
    id: '',
    title: '',
    category: 'fire_smoke',
    buildingId: '',
    floors: '',
    zones: '',
    effectiveDate: '',
    reviewDate: '',
    approvalAuthority: '',
    instructions: '',
    evacuationMapRef: '',
    changeSummary: '',
  });
  const [scenForm, setScenForm] = useState({
    id: '',
    name: '',
    category: 'fire_smoke',
    responseMode: 'evacuation',
    checklistText: '',
    alertTemplate: '',
    instructions: '',
    escalationConditions: '',
    closureRequirements: '',
    safetyReviewed: false,
  });
  const [apForm, setApForm] = useState({
    id: '',
    name: '',
    buildingId: '',
    locationDescription: '',
    capacity: '',
    accessibilityInfo: '',
    coordinatorName: '',
    mapReference: '',
    coordinates: '',
  });
  const [rtForm, setRtForm] = useState({
    name: '',
    buildingId: '',
    floor: '',
    zone: '',
    routeType: 'primary',
    emergencyExits: '',
    restrictedZones: '',
    assemblyPointId: '',
    notes: '',
  });

  const loadAll = async () => {
    try {
      const [m, p, s, a, r] = await Promise.all([
        emergencyApi.getMetadata(),
        emergencyApi.listPlans(),
        emergencyApi.listScenarios(),
        emergencyApi.listAssemblyPoints(),
        emergencyApi.listRoutes(),
      ]);
      setMeta(m);
      setPlans(p.plans);
      setScenarios(s.scenarios);
      setAssemblyPoints(a.assemblyPoints);
      setRoutes(r.routes);
      if (m.buildings[0]) {
        setPlanForm((f) => (f.buildingId ? f : { ...f, buildingId: m.buildings[0].id }));
        setApForm((f) => (f.buildingId ? f : { ...f, buildingId: m.buildings[0].id }));
        setRtForm((f) => (f.buildingId ? f : { ...f, buildingId: m.buildings[0].id }));
      }
    } catch (e: any) {
      setErr(e?.message || 'Load error');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useTabRefresh('emg-plans', loadAll);

  const canPlans = Boolean(meta?.permissions['emergency.manage_plans']);
  const canScen = Boolean(meta?.permissions['emergency.manage_scenarios']);
  const canAp = Boolean(meta?.permissions['emergency.manage_assembly_points']);
  const canEvac = Boolean(meta?.permissions['emergency.manage_evacuation']);

  const savePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      const orgId = meta?.organizations[0]?.id || 'default';
      await emergencyApi.savePlan({
        id: planForm.id || undefined,
        title: planForm.title,
        category: planForm.category,
        organizationId: orgId,
        buildingId: planForm.buildingId,
        floors: planForm.floors.split(',').map((s) => s.trim()).filter(Boolean),
        zones: planForm.zones.split(',').map((s) => s.trim()).filter(Boolean),
        effectiveDate: planForm.effectiveDate || undefined,
        reviewDate: planForm.reviewDate || undefined,
        approvalAuthority: planForm.approvalAuthority || undefined,
        instructions: planForm.instructions,
        evacuationMapRef: planForm.evacuationMapRef || undefined,
        changeSummary: planForm.changeSummary || undefined,
      });
      setMsg(isEn ? 'Plan saved (version history preserved).' : 'برنامه ذخیره شد (تاریخچه نسخه‌ها حفظ شد).');
      setPlanForm((f) => ({ ...f, id: '', title: '', instructions: '', changeSummary: '' }));
      await loadAll();
    } catch (e: any) {
      setErr(e?.message || 'Save failed');
    }
  };

  const saveScenario = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await emergencyApi.saveScenario({
        id: scenForm.id || undefined,
        name: scenForm.name,
        category: scenForm.category,
        responseMode: scenForm.responseMode,
        checklist: scenForm.checklistText.split('\n').map((s) => s.trim()).filter(Boolean),
        alertTemplate: scenForm.alertTemplate,
        instructions: scenForm.instructions,
        escalationConditions: scenForm.escalationConditions,
        closureRequirements: scenForm.closureRequirements,
        safetyReviewed: scenForm.safetyReviewed,
      });
      setMsg(isEn ? 'Scenario saved.' : 'سناریو ذخیره شد.');
      setScenForm((f) => ({ ...f, id: '', name: '', checklistText: '', alertTemplate: '', instructions: '' }));
      await loadAll();
    } catch (e: any) {
      setErr(e?.message || 'Save failed');
    }
  };

  const saveAp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      const orgId = meta?.organizations[0]?.id || 'default';
      await emergencyApi.saveAssemblyPoint({
        id: apForm.id || undefined,
        name: apForm.name,
        organizationId: orgId,
        buildingId: apForm.buildingId,
        locationDescription: apForm.locationDescription,
        capacity: apForm.capacity ? Number(apForm.capacity) : null,
        accessibilityInfo: apForm.accessibilityInfo || undefined,
        coordinatorName: apForm.coordinatorName || undefined,
        mapReference: apForm.mapReference || undefined,
        coordinates: apForm.coordinates || undefined,
      });
      setMsg(isEn ? 'Assembly point saved.' : 'نقطه تجمع ذخیره شد.');
      setApForm((f) => ({ ...f, id: '', name: '', locationDescription: '', capacity: '' }));
      await loadAll();
    } catch (e: any) {
      setErr(e?.message || 'Save failed');
    }
  };

  const saveRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await emergencyApi.saveRoute({
        ...rtForm,
        assemblyPointId: rtForm.assemblyPointId || undefined,
      });
      setMsg(isEn ? 'Route saved as unverified until confirmed.' : 'مسیر با وضعیت «تایید نشده» ثبت شد.');
      setRtForm((f) => ({ ...f, name: '', floor: '', zone: '', emergencyExits: '', notes: '' }));
      await loadAll();
    } catch (e: any) {
      setErr(e?.message || 'Save failed');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-sky-400" />
          {isEn ? 'Emergency Preparedness Plans' : 'برنامه‌های آمادگی، سناریوها و نقاط تجمع'}
        </h2>
        <div className="flex gap-1.5 bg-slate-500/10 p-1 rounded-xl">
          {[
            { id: 'plans', label: isEn ? 'Plans & Versions' : 'برنامه‌ها و نسخه‌ها', icon: BookOpen },
            { id: 'scenarios', label: isEn ? 'Scenarios' : 'سناریوها', icon: GitBranch },
            { id: 'assembly', label: isEn ? 'Assembly & Routes' : 'نقاط تجمع و مسیرها', icon: MapPin },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setSubTab(t.id as any)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  subTab === t.id ? 'bg-rose-600 text-white' : 'opacity-75 hover:opacity-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      <EmgSafetyNotice isEn={isEn} isLightMode={isLightMode} />
      {msg && <div className="p-2.5 rounded-xl text-xs bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">{msg}</div>}
      {err && <div className="p-2.5 rounded-xl text-xs bg-rose-500/15 border border-rose-500/30 text-rose-300">{err}</div>}

      {subTab === 'plans' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          {canPlans && (
            <form onSubmit={savePlan} className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-2.5`}>
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-rose-400" />
                {planForm.id ? (isEn ? 'Update Plan (new version if approved)' : 'ویرایش برنامه (ثبت نسخه جدید)') : (isEn ? 'Create Emergency Plan' : 'ایجاد برنامه اضطراری')}
              </h3>
              <input required className={emgInputClass(isLightMode)} placeholder={isEn ? 'Plan title' : 'عنوان برنامه'} value={planForm.title} onChange={(e) => setPlanForm({ ...planForm, title: e.target.value })} />
              <div className="grid grid-cols-2 gap-2">
                <select className={emgInputClass(isLightMode)} value={planForm.category} onChange={(e) => setPlanForm({ ...planForm, category: e.target.value })}>
                  {Object.entries(EMG_CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{isEn ? v.en : v.fa}</option>
                  ))}
                </select>
                <select className={emgInputClass(isLightMode)} value={planForm.buildingId} onChange={(e) => setPlanForm({ ...planForm, buildingId: e.target.value })}>
                  {meta?.buildings.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input className={emgInputClass(isLightMode)} placeholder={isEn ? 'Floors (comma-sep)' : 'طبقات (با ویرگول)'} value={planForm.floors} onChange={(e) => setPlanForm({ ...planForm, floors: e.target.value })} />
                <input className={emgInputClass(isLightMode)} placeholder={isEn ? 'Zones (comma-sep)' : 'زون‌ها (با ویرگول)'} value={planForm.zones} onChange={(e) => setPlanForm({ ...planForm, zones: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <LocalizedDateInput isEn={isEn} className={emgInputClass(isLightMode)} placeholder={isEn ? 'Effective date' : 'تاریخ اجرا (شمسی)'} value={planForm.effectiveDate} onChange={(v) => setPlanForm({ ...planForm, effectiveDate: v })} />
                <LocalizedDateInput isEn={isEn} className={emgInputClass(isLightMode)} placeholder={isEn ? 'Review date' : 'تاریخ بازنگری (شمسی)'} value={planForm.reviewDate} onChange={(v) => setPlanForm({ ...planForm, reviewDate: v })} />
              </div>
              <input className={emgInputClass(isLightMode)} placeholder={isEn ? 'Approval authority' : 'مرجع تایید'} value={planForm.approvalAuthority} onChange={(e) => setPlanForm({ ...planForm, approvalAuthority: e.target.value })} />
              <input className={emgInputClass(isLightMode)} placeholder={isEn ? 'Evacuation map reference' : 'مرجع نقشه تخلیه'} value={planForm.evacuationMapRef} onChange={(e) => setPlanForm({ ...planForm, evacuationMapRef: e.target.value })} />
              <textarea required rows={3} className={emgInputClass(isLightMode)} placeholder={isEn ? 'Reviewed instructions & procedures' : 'دستورالعمل‌ها و رویه‌های تاییدشده'} value={planForm.instructions} onChange={(e) => setPlanForm({ ...planForm, instructions: e.target.value })} />
              {planForm.id && (
                <input className={emgInputClass(isLightMode)} placeholder={isEn ? 'Version change summary' : 'خلاصه تغییرات نسخه'} value={planForm.changeSummary} onChange={(e) => setPlanForm({ ...planForm, changeSummary: e.target.value })} />
              )}
              <div className="flex gap-2">
                <button type="submit" className="flex-1 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold">
                  {isEn ? 'Save Plan' : 'ذخیره برنامه'}
                </button>
                {planForm.id && (
                  <button type="button" onClick={() => setPlanForm((f) => ({ ...f, id: '', title: '', instructions: '' }))} className="px-3 py-2 rounded-xl bg-slate-500/20 text-xs">
                    {isEn ? 'Cancel' : 'انصراف'}
                  </button>
                )}
              </div>
            </form>
          )}

          <div className={`${canPlans ? 'xl:col-span-2' : 'xl:col-span-3'} space-y-2.5`}>
            {plans.length === 0 && (
              <div className={`${emgPanelClass(isLightMode)} rounded-2xl p-6 text-center text-xs opacity-65`}>
                {isEn ? 'No emergency plans registered yet.' : 'هنوز برنامه آمادگی ثبت نشده است.'}
              </div>
            )}
            {plans.map((p) => (
              <div key={p.id} className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-2`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-mono opacity-65 me-2">{p.referenceCode} v{p.currentVersionNumber}</span>
                    <span className="font-bold text-sm">{p.title}</span>
                  </div>
                  <EmgBadge value={p.status} isEn={isEn} />
                </div>
                <div className="text-xs opacity-75">
                  {p.buildingName} • {isEn ? EMG_CATEGORY_LABELS[p.category]?.en : EMG_CATEGORY_LABELS[p.category]?.fa}
                  {p.reviewDate ? ` • ${isEn ? 'Review' : 'بازنگری'}: ${formatPanelDate(p.reviewDate, isEn)}` : ''}
                </div>
                <p className="text-xs whitespace-pre-wrap opacity-90">{p.instructions}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {canPlans && (
                    <>
                      <button onClick={() => setPlanForm({ id: p.id, title: p.title, category: p.category, buildingId: p.buildingId, floors: p.floors.join(', '), zones: p.zones.join(', '), effectiveDate: p.effectiveDate || '', reviewDate: p.reviewDate || '', approvalAuthority: p.approvalAuthority || '', instructions: p.instructions, evacuationMapRef: p.evacuationMapRef || '', changeSummary: '' })} className="px-2.5 py-1 rounded-lg text-[11px] bg-slate-500/20 hover:bg-slate-500/30">
                        {isEn ? 'Edit / New Ver' : 'ویرایش / نسخه جدید'}
                      </button>
                      {(['under_review', 'approved', 'active', 'archived'] as const).map((st) => (
                        p.status !== st && (
                          <button key={st} onClick={async () => { await emergencyApi.setPlanStatus(p.id, st); loadAll(); }} className="px-2.5 py-1 rounded-lg text-[11px] bg-sky-500/15 hover:bg-sky-500/25 text-sky-300">
                            → {st}
                          </button>
                        )
                      ))}
                    </>
                  )}
                  <button onClick={() => setSelectedPlan(selectedPlan?.id === p.id ? null : p)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] bg-indigo-500/15 text-indigo-300">
                    <History className="w-3 h-3" />
                    {isEn ? `History (${p.versions?.length || 1})` : `تاریخچه (${p.versions?.length || 1})`}
                  </button>
                </div>
                {selectedPlan?.id === p.id && p.versions && (
                  <div className="mt-2 p-2.5 rounded-xl bg-slate-500/10 space-y-1.5 text-[11px]">
                    {p.versions.map((v) => (
                      <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 pb-1">
                        <span><b>v{v.versionNumber}</b> — {v.changeSummary} ({v.createdBy})</span>
                        <EmgBadge value={v.status} isEn={isEn} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'scenarios' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          {canScen && (
            <form onSubmit={saveScenario} className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-2.5`}>
              <h3 className="text-sm font-bold">{isEn ? 'Define Scenario' : 'تعریف سناریوی اضطراری'}</h3>
              <input required className={emgInputClass(isLightMode)} placeholder={isEn ? 'Scenario name' : 'نام سناریو'} value={scenForm.name} onChange={(e) => setScenForm({ ...scenForm, name: e.target.value })} />
              <div className="grid grid-cols-2 gap-2">
                <select className={emgInputClass(isLightMode)} value={scenForm.category} onChange={(e) => setScenForm({ ...scenForm, category: e.target.value })}>
                  {Object.entries(EMG_CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{isEn ? v.en : v.fa}</option>)}
                </select>
                <select className={emgInputClass(isLightMode)} value={scenForm.responseMode} onChange={(e) => setScenForm({ ...scenForm, responseMode: e.target.value })}>
                  {Object.entries(EMG_MODE_LABELS).map(([k, v]) => <option key={k} value={k}>{isEn ? v.en : v.fa}</option>)}
                </select>
              </div>
              <textarea rows={3} className={emgInputClass(isLightMode)} placeholder={isEn ? 'Initial checklist (one per line)' : 'چک‌لیست اولیه (هر خط یک مورد)'} value={scenForm.checklistText} onChange={(e) => setScenForm({ ...scenForm, checklistText: e.target.value })} />
              <textarea rows={2} className={emgInputClass(isLightMode)} placeholder={isEn ? 'Alert message template' : 'الگوی پیام هشدار'} value={scenForm.alertTemplate} onChange={(e) => setScenForm({ ...scenForm, alertTemplate: e.target.value })} />
              <input className={emgInputClass(isLightMode)} placeholder={isEn ? 'Escalation conditions' : 'شرایط تشدید'} value={scenForm.escalationConditions} onChange={(e) => setScenForm({ ...scenForm, escalationConditions: e.target.value })} />
              <input className={emgInputClass(isLightMode)} placeholder={isEn ? 'Closure requirements' : 'الزامات بستن رویداد'} value={scenForm.closureRequirements} onChange={(e) => setScenForm({ ...scenForm, closureRequirements: e.target.value })} />
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={scenForm.safetyReviewed} onChange={(e) => setScenForm({ ...scenForm, safetyReviewed: e.target.checked })} />
                {isEn ? 'Reviewed by authorized safety personnel' : 'تاییدشده توسط کارشناس ایمنی مجاز'}
              </label>
              <button type="submit" className="w-full px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold">
                {isEn ? 'Save Scenario' : 'ذخیره سناریو'}
              </button>
            </form>
          )}
          <div className={`${canScen ? 'xl:col-span-2' : 'xl:col-span-3'} space-y-2.5`}>
            {scenarios.map((s) => (
              <div key={s.id} className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-2`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-sm">
                    <span className="font-mono text-[11px] opacity-65 me-2">{s.referenceCode}</span>{s.name}
                  </div>
                  <div className="flex gap-1.5">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                      {isEn ? EMG_MODE_LABELS[s.responseMode]?.en : EMG_MODE_LABELS[s.responseMode]?.fa}
                    </span>
                    {s.safetyReviewed && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300">
                        <CheckCircle2 className="w-3 h-3" /> {isEn ? 'Safety Reviewed' : 'تایید ایمنی'}
                      </span>
                    )}
                  </div>
                </div>
                {s.checklist.length > 0 && (
                  <ul className="text-xs list-disc list-inside opacity-85 space-y-0.5">
                    {s.checklist.map((item, idx) => <li key={idx}>{item}</li>)}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'assembly' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-3`}>
            <h3 className="text-sm font-bold">{isEn ? 'Assembly Points' : 'نقاط تجمع اضطراری'}</h3>
            {canAp && (
              <form onSubmit={saveAp} className="space-y-2 border-b border-white/10 pb-3">
                <div className="grid grid-cols-2 gap-2">
                  <input required className={emgInputClass(isLightMode)} placeholder={isEn ? 'Name' : 'نام نقطه تجمع'} value={apForm.name} onChange={(e) => setApForm({ ...apForm, name: e.target.value })} />
                  <select className={emgInputClass(isLightMode)} value={apForm.buildingId} onChange={(e) => setApForm({ ...apForm, buildingId: e.target.value })}>
                    {meta?.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </div>
                <input required className={emgInputClass(isLightMode)} placeholder={isEn ? 'Location description' : 'شرح موقعیت'} value={apForm.locationDescription} onChange={(e) => setApForm({ ...apForm, locationDescription: e.target.value })} />
                <div className="grid grid-cols-3 gap-2">
                  <input type="number" className={emgInputClass(isLightMode)} placeholder={isEn ? 'Capacity' : 'ظرفیت'} value={apForm.capacity} onChange={(e) => setApForm({ ...apForm, capacity: e.target.value })} />
                  <input className={emgInputClass(isLightMode)} placeholder={isEn ? 'Coordinator' : 'هماهنگ‌کننده'} value={apForm.coordinatorName} onChange={(e) => setApForm({ ...apForm, coordinatorName: e.target.value })} />
                  <input className={emgInputClass(isLightMode)} placeholder={isEn ? 'Map ref' : 'مرجع نقشه'} value={apForm.mapReference} onChange={(e) => setApForm({ ...apForm, mapReference: e.target.value })} />
                </div>
                <button type="submit" className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold">
                  {isEn ? 'Add Assembly Point' : 'ثبت نقطه تجمع'}
                </button>
              </form>
            )}
            <div className="space-y-2">
              {assemblyPoints.map((a) => (
                <div key={a.id} className="p-2.5 rounded-xl bg-slate-500/10 flex items-center justify-between text-xs gap-2">
                  <div>
                    <div className="font-bold">{a.name} <span className="font-mono text-[10px] opacity-60">{a.referenceCode}</span></div>
                    <div className="opacity-75">{a.buildingName} — {a.locationDescription}{a.capacity ? ` (${isEn ? 'Cap' : 'ظرفیت'}: ${a.capacity})` : ''}</div>
                  </div>
                  <EmgBadge value={a.status} isEn={isEn} />
                </div>
              ))}
            </div>
          </div>

          <div className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-3`}>
            <h3 className="text-sm font-bold">{isEn ? 'Evacuation Routes (Verify Before Use)' : 'مسیرهای تخلیه (نیازمند تایید وضعیت)'}</h3>
            {canAp && (
              <form onSubmit={saveRoute} className="space-y-2 border-b border-white/10 pb-3">
                <div className="grid grid-cols-2 gap-2">
                  <input required className={emgInputClass(isLightMode)} placeholder={isEn ? 'Route name' : 'نام مسیر'} value={rtForm.name} onChange={(e) => setRtForm({ ...rtForm, name: e.target.value })} />
                  <select className={emgInputClass(isLightMode)} value={rtForm.buildingId} onChange={(e) => setRtForm({ ...rtForm, buildingId: e.target.value })}>
                    {meta?.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input className={emgInputClass(isLightMode)} placeholder={isEn ? 'Floor' : 'طبقه'} value={rtForm.floor} onChange={(e) => setRtForm({ ...rtForm, floor: e.target.value })} />
                  <select className={emgInputClass(isLightMode)} value={rtForm.routeType} onChange={(e) => setRtForm({ ...rtForm, routeType: e.target.value })}>
                    <option value="primary">{isEn ? 'Primary' : 'اصلی'}</option>
                    <option value="alternative">{isEn ? 'Alternative' : 'جایگزین'}</option>
                    <option value="accessible">{isEn ? 'Accessible' : 'دسترس‌پذیر'}</option>
                  </select>
                  <select className={emgInputClass(isLightMode)} value={rtForm.assemblyPointId} onChange={(e) => setRtForm({ ...rtForm, assemblyPointId: e.target.value })}>
                    <option value="">{isEn ? 'Assembly pt...' : 'نقطه تجمع...'}</option>
                    {assemblyPoints.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </div>
                <button type="submit" className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold">
                  {isEn ? 'Add Route' : 'ثبت مسیر تخلیه'}
                </button>
              </form>
            )}
            <div className="space-y-2">
              {routes.map((r) => (
                <div key={r.id} className="p-2.5 rounded-xl bg-slate-500/10 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold">{r.name} ({r.routeType})</span>
                    <EmgBadge value={r.availabilityStatus} isEn={isEn} />
                  </div>
                  <div className="opacity-75">
                    {r.buildingName}{r.floor ? ` • ${r.floor}` : ''}{r.assemblyPointName ? ` → ${r.assemblyPointName}` : ''}
                    {r.verifiedBy ? ` • ${isEn ? 'Verified by' : 'تایید'}: ${r.verifiedBy}` : ''}
                  </div>
                  {canEvac && (
                    <div className="flex gap-1.5">
                      {(['confirmed_clear', 'blocked', 'restricted', 'unverified'] as const).map((st) => (
                        <button key={st} onClick={async () => { await emergencyApi.updateRouteAvailability(r.id, st); loadAll(); }} className="px-2 py-0.5 rounded bg-slate-500/20 hover:bg-slate-500/35 text-[10px]">
                          {st}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
