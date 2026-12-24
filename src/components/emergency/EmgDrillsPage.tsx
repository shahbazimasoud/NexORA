import React, { useEffect, useState } from 'react';
import { CalendarDays, Plus } from 'lucide-react';
import { emergencyApi, EmgMetadata } from '../../services/emergencyApi';
import { EmgDrill, EmgScenario } from '../../types/emergency';
import { EmgBadge, EMG_CATEGORY_LABELS, emgInputClass, emgPanelClass } from './EmgShared';
import { LocalizedDateInput } from '../common/LocalizedDateInput';
import { formatPanelDateTime } from '../../utils/dateLocale';

interface Props {
  isEn: boolean;
  isLightMode: boolean;
}

export const EmgDrillsPage: React.FC<Props> = ({ isEn, isLightMode }) => {
  const [meta, setMeta] = useState<EmgMetadata | null>(null);
  const [drills, setDrills] = useState<EmgDrill[]>([]);
  const [scenarios, setScenarios] = useState<EmgScenario[]>([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [obsForm, setObsForm] = useState({ drillId: '', findingType: 'delayed_evacuation', severity: 'medium', description: '', createCorrectiveAction: true, responsibleName: '' });
  const [form, setForm] = useState({
    title: '',
    scenarioId: '',
    category: 'fire_smoke',
    buildingId: '',
    plannedStartAt: '',
    expectedParticipantsCount: '20',
    objectives: '',
  });

  const load = async () => {
    try {
      const [m, d, s] = await Promise.all([
        emergencyApi.getMetadata(),
        emergencyApi.listDrills(),
        emergencyApi.listScenarios(),
      ]);
      setMeta(m);
      setDrills(d.drills);
      setScenarios(s.scenarios);
      if (m.buildings[0]) setForm((f) => (f.buildingId ? f : { ...f, buildingId: m.buildings[0].id }));
    } catch (e: any) {
      setErr(e?.message || 'Load failed');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const canManage = Boolean(meta?.permissions['emergency.manage_drills']);

  const schedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      const orgId = meta?.organizations[0]?.id || 'default';
      await emergencyApi.saveDrill({
        ...form,
        organizationId: orgId,
        expectedParticipantsCount: Number(form.expectedParticipantsCount || 0),
        scenarioId: form.scenarioId || undefined,
      });
      setMsg(isEn ? 'Drill scheduled separately from live emergencies.' : 'مانور به‌صورت مجزا از بحران‌های واقعی زمان‌بندی شد.');
      setForm((f) => ({ ...f, title: '', plannedStartAt: '', objectives: '' }));
      await load();
    } catch (e: any) {
      setErr(e?.message || 'Schedule failed');
    }
  };

  const addObs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!obsForm.drillId) return;
    try {
      await emergencyApi.addDrillObservation(obsForm.drillId, obsForm);
      setMsg(isEn ? 'Observation recorded (corrective action generated if checked).' : 'یافته مانور ثبت شد.');
      setObsForm((f) => ({ ...f, drillId: '', description: '' }));
      await load();
    } catch (e: any) {
      setErr(e?.message || 'Failed to add observation');
    }
  };

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-extrabold flex items-center gap-2">
        <CalendarDays className="w-5 h-5 text-indigo-400" />
        {isEn ? 'Emergency Drills & Exercises (Isolated from Live Events)' : 'مانورها و تمرین‌های اضطراری (مجزا از بحران‌های واقعی)'}
      </h2>

      {msg && <div className="p-2.5 rounded-xl text-xs bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">{msg}</div>}
      {err && <div className="p-2.5 rounded-xl text-xs bg-rose-500/15 border border-rose-500/30 text-rose-300">{err}</div>}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {canManage && (
          <form onSubmit={schedule} className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-2.5`}>
            <h3 className="text-sm font-bold flex items-center gap-1.5"><Plus className="w-4 h-4 text-indigo-400" /> {isEn ? 'Schedule Drill' : 'زمان‌بندی مانور'}</h3>
            <input required className={emgInputClass(isLightMode)} placeholder={isEn ? 'Drill title' : 'عنوان مانور'} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <select className={emgInputClass(isLightMode)} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {Object.entries(EMG_CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{isEn ? v.en : v.fa}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select className={emgInputClass(isLightMode)} value={form.buildingId} onChange={(e) => setForm({ ...form, buildingId: e.target.value })}>
                {meta?.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <select className={emgInputClass(isLightMode)} value={form.scenarioId} onChange={(e) => setForm({ ...form, scenarioId: e.target.value })}>
                <option value="">{isEn ? 'Scenario...' : 'سناریو...'}</option>
                {scenarios.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <LocalizedDateInput isEn={isEn} required type="datetime-local" className={emgInputClass(isLightMode)} value={form.plannedStartAt} onChange={(v) => setForm({ ...form, plannedStartAt: v })} />
            <input type="number" className={emgInputClass(isLightMode)} placeholder={isEn ? 'Expected participants' : 'تعداد شرکت‌کنندگان پیش‌بینی‌شده'} value={form.expectedParticipantsCount} onChange={(e) => setForm({ ...form, expectedParticipantsCount: e.target.value })} />
            <textarea rows={2} className={emgInputClass(isLightMode)} placeholder={isEn ? 'Objectives' : 'اهداف مانور'} value={form.objectives} onChange={(e) => setForm({ ...form, objectives: e.target.value })} />
            <button type="submit" className="w-full px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold">
              {isEn ? 'Schedule Drill' : 'ثبت زمان‌بندی مانور'}
            </button>
          </form>
        )}

        <div className={`${canManage ? 'xl:col-span-2' : 'xl:col-span-3'} space-y-2.5`}>
          {drills.length === 0 && <div className={`${emgPanelClass(isLightMode)} rounded-2xl p-6 text-center text-xs opacity-65`}>{isEn ? 'No drills scheduled yet.' : 'مانوری ثبت نشده است.'}</div>}
          {drills.map((d) => (
            <div key={d.id} className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-2`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px] font-bold me-1.5">DRILL</span>
                  <span className="font-mono text-[11px] opacity-65 me-2">{d.referenceCode}</span>
                  <span className="font-bold text-sm">{d.title}</span>
                </div>
                <EmgBadge value={d.status} isEn={isEn} />
              </div>
              <div className="text-xs opacity-75">
                {d.buildingName} • {formatPanelDateTime(d.plannedStartAt, isEn)} • {isEn ? 'Expected' : 'شرکت‌کنندگان'}: {d.expectedParticipantsCount}
              </div>
              {canManage && (
                <div className="flex flex-wrap gap-1.5">
                  {(['in_progress', 'completed', 'cancelled'] as const).map((st) => (
                    d.status !== st && (
                      <button key={st} onClick={async () => { await emergencyApi.saveDrill({ ...d, status: st }); load(); }} className="px-2 py-0.5 rounded bg-slate-500/20 hover:bg-slate-500/35 text-[10px]">
                        → {st}
                      </button>
                    )
                  ))}
                  <button onClick={() => setObsForm((f) => ({ ...f, drillId: d.id }))} className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px]">
                    + {isEn ? 'Finding / Corrective Action' : 'ثبت یافته / اقدام اصلاحی'}
                  </button>
                </div>
              )}
              {d.observations.length > 0 && (
                <div className="space-y-1 text-[11px] pt-1">
                  {d.observations.map((o) => (
                    <div key={o.id} className="p-2 rounded-lg bg-slate-500/10 flex justify-between gap-2">
                      <span><b>{o.findingType}</b>: {o.description}</span>
                      <EmgBadge value={o.severity} isEn={isEn} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}

          {obsForm.drillId && (
            <form onSubmit={addObs} className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-2 border-amber-500/30`}>
              <div className="text-xs font-bold">{isEn ? 'Record Drill Finding' : 'ثبت یافته مانور'}</div>
              <div className="grid grid-cols-2 gap-2">
                <select className={emgInputClass(isLightMode)} value={obsForm.findingType} onChange={(e) => setObsForm({ ...obsForm, findingType: e.target.value })}>
                  <option value="delayed_evacuation">Delayed Evacuation</option>
                  <option value="incomplete_accountability">Incomplete Accountability</option>
                  <option value="communication_failure">Communication Failure</option>
                  <option value="unclear_responsibilities">Unclear Responsibilities</option>
                  <option value="inaccessible_route">Inaccessible Route</option>
                  <option value="insufficient_team_coverage">Insufficient Team Coverage</option>
                  <option value="outdated_documentation">Outdated Documentation</option>
                </select>
                <select className={emgInputClass(isLightMode)} value={obsForm.severity} onChange={(e) => setObsForm({ ...obsForm, severity: e.target.value })}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
              <textarea required rows={2} className={emgInputClass(isLightMode)} placeholder={isEn ? 'Finding description' : 'شرح یافته'} value={obsForm.description} onChange={(e) => setObsForm({ ...obsForm, description: e.target.value })} />
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={obsForm.createCorrectiveAction} onChange={(e) => setObsForm({ ...obsForm, createCorrectiveAction: e.target.checked })} />
                {isEn ? 'Auto-create Corrective Action' : 'ایجاد خودکار اقدام اصلاحی'}
              </label>
              <div className="flex gap-2">
                <button type="submit" className="px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-bold">{isEn ? 'Save Finding' : 'ذخیره یافته'}</button>
                <button type="button" onClick={() => setObsForm((f) => ({ ...f, drillId: '' }))} className="px-3 py-1.5 rounded-xl bg-slate-500/20 text-xs">{isEn ? 'Cancel' : 'انصراف'}</button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
