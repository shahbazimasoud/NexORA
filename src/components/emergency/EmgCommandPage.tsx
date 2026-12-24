import React, { useEffect, useState } from 'react';
import { Siren, Plus, Link2, Send, ShieldCheck } from 'lucide-react';
import { emergencyApi, EmgMetadata, enqueueOfflineItem, getOfflineQueue } from '../../services/emergencyApi';
import { EmgEvent, EmgEventStatus, EmgResponseTeam, EmgScenario } from '../../types/emergency';
import {
  EmgBadge,
  EMG_CATEGORY_LABELS,
  EMG_MODE_LABELS,
  emgInputClass,
  EmgOfflineBar,
  emgPanelClass,
  EmgSafetyNotice,
} from './EmgShared';
import { formatPanelDateTime } from '../../utils/dateLocale';
import { useTabRefresh } from '../../hooks/useTabRefresh';

interface Props {
  isEn: boolean;
  isLightMode: boolean;
}

const FLOW_STATUSES: EmgEventStatus[] = [
  'reported',
  'under_validation',
  'active',
  'response_in_progress',
  'contained',
  'all_clear',
  'closed',
];

export const EmgCommandPage: React.FC<Props> = ({ isEn, isLightMode }) => {
  const [meta, setMeta] = useState<EmgMetadata | null>(null);
  const [events, setEvents] = useState<EmgEvent[]>([]);
  const [scenarios, setScenarios] = useState<EmgScenario[]>([]);
  const [teams, setTeams] = useState<EmgResponseTeam[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [detail, setDetail] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [assignTeamId, setAssignTeamId] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [offlineCount, setOfflineCount] = useState(getOfflineQueue().length);
  const [syncing, setSyncing] = useState(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'fire_smoke',
    severity: 'high',
    buildingId: '',
    affectedFloors: '',
    affectedZones: '',
    scenarioId: '',
    declareImmediately: false,
    isOverrideActivation: false,
    overrideReason: '',
  });

  const loadList = async () => {
    try {
      const [m, ev, sc, tm] = await Promise.all([
        emergencyApi.getMetadata(),
        emergencyApi.listEvents(),
        emergencyApi.listScenarios(),
        emergencyApi.listTeams(),
      ]);
      setMeta(m);
      setEvents(ev.events);
      setScenarios(sc.scenarios);
      setTeams(tm.teams);
      if (m.buildings[0]) setForm((f) => (f.buildingId ? f : { ...f, buildingId: m.buildings[0].id }));
      if (!selectedId && ev.events[0]) setSelectedId(ev.events[0].id);
    } catch (e: any) {
      setErr(e?.message || 'Load failed');
    }
  };

  const loadDetail = async (id: string) => {
    if (!id) return;
    try {
      const d = await emergencyApi.getEventDetail(id);
      setDetail(d);
    } catch (e: any) {
      setErr(e?.message || 'Failed to load event');
    }
  };

  useEffect(() => {
    loadList();
  }, []);

  useTabRefresh('emg-command', loadList);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
  }, [selectedId]);

  const submitEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      const orgId = meta?.organizations[0]?.id || 'default';
      const res = await emergencyApi.createEvent({
        ...form,
        organizationId: orgId,
        affectedFloors: form.affectedFloors.split(',').map((s) => s.trim()).filter(Boolean),
        affectedZones: form.affectedZones.split(',').map((s) => s.trim()).filter(Boolean),
        scenarioId: form.scenarioId || undefined,
      });
      setMsg(isEn ? `Emergency ${res.event.referenceCode} recorded.` : `رویداد اضطراری ${res.event.referenceCode} ثبت شد.`);
      setForm((f) => ({ ...f, title: '', description: '', overrideReason: '', isOverrideActivation: false }));
      await loadList();
      setSelectedId(res.event.id);
    } catch (e: any) {
      setErr(e?.message || 'Submit failed');
    }
  };

  const transition = async (st: EmgEventStatus) => {
    if (!detail?.event) return;
    setErr('');
    try {
      await emergencyApi.transitionEvent(detail.event.id, {
        status: st,
        note: note || undefined,
        overrideReason: overrideReason || undefined,
        isOverride: Boolean(overrideReason),
      });
      setNote('');
      setOverrideReason('');
      await Promise.all([loadList(), loadDetail(detail.event.id)]);
    } catch (e: any) {
      setErr(e?.message || 'Transition failed');
    }
  };

  const addNote = async () => {
    if (!detail?.event || !note.trim()) return;
    setErr('');
    try {
      await emergencyApi.addTimelineNote(detail.event.id, { message: note.trim(), entryType: 'note' });
      setNote('');
      await loadDetail(detail.event.id);
    } catch {
      enqueueOfflineItem({ eventId: detail.event.id, kind: 'note', payload: { message: note.trim(), entryType: 'note' } });
      setOfflineCount(getOfflineQueue().length);
      setNote('');
      setMsg(isEn ? 'Network unavailable — note queued offline.' : 'ارتباط قطع است — یادداشت در صف آفلاین ذخیره شد.');
    }
  };

  const syncOffline = async () => {
    setSyncing(true);
    try {
      const r = await emergencyApi.syncOfflineQueue();
      setOfflineCount(r.remaining);
      setMsg(isEn ? `Synced ${r.synced} record(s).` : `${r.synced} رکورد همگام‌سازی شد.`);
      if (selectedId) await loadDetail(selectedId);
    } finally {
      setSyncing(false);
    }
  };

  const canReport = Boolean(meta?.permissions['emergency.report']);
  const canDeclare = Boolean(meta?.permissions['emergency.declare']);
  const canManage = Boolean(meta?.permissions['emergency.manage_active_events']);
  const canAllClear = Boolean(meta?.permissions['emergency.declare_all_clear']);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold flex items-center gap-2">
          <Siren className="w-5 h-5 text-rose-400" />
          {isEn ? 'Active Emergency Command View' : 'مرکز فرماندهی و مدیریت بحران‌های فعال'}
        </h2>
      </div>

      <EmgSafetyNotice isEn={isEn} isLightMode={isLightMode} />
      <EmgOfflineBar pendingCount={offlineCount} syncing={syncing} onSync={syncOffline} isEn={isEn} />
      {msg && <div className="p-2.5 rounded-xl text-xs bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">{msg}</div>}
      {err && <div className="p-2.5 rounded-xl text-xs bg-rose-500/15 border border-rose-500/30 text-rose-300">{err}</div>}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Left: Report/Declare + Live Events List */}
        <div className="space-y-3">
          {canReport && (
            <form onSubmit={submitEvent} className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-2.5`}>
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-rose-400" />
                {isEn ? 'Report / Declare Emergency' : 'گزارش / اعلام وضعیت اضطراری'}
              </h3>
              <input required className={emgInputClass(isLightMode)} placeholder={isEn ? 'Event title' : 'عنوان رویداد'} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              <textarea required rows={2} className={emgInputClass(isLightMode)} placeholder={isEn ? 'Brief description' : 'شرح مختصر'} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              <div className="grid grid-cols-2 gap-2">
                <select className={emgInputClass(isLightMode)} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {Object.entries(EMG_CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{isEn ? v.en : v.fa}</option>)}
                </select>
                <select className={emgInputClass(isLightMode)} value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
                  <option value="low">{isEn ? 'Low' : 'کم'}</option>
                  <option value="medium">{isEn ? 'Medium' : 'متوسط'}</option>
                  <option value="high">{isEn ? 'High' : 'بالا'}</option>
                  <option value="critical">{isEn ? 'Critical' : 'بحرانی'}</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select className={emgInputClass(isLightMode)} value={form.buildingId} onChange={(e) => setForm({ ...form, buildingId: e.target.value })}>
                  {meta?.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
                <select className={emgInputClass(isLightMode)} value={form.scenarioId} onChange={(e) => setForm({ ...form, scenarioId: e.target.value })}>
                  <option value="">{isEn ? 'Scenario (optional)' : 'سناریو (اختیاری)'}</option>
                  {scenarios.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              {canDeclare && (
                <div className="space-y-1.5 text-xs">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={form.declareImmediately} onChange={(e) => setForm({ ...form, declareImmediately: e.target.checked })} />
                    {isEn ? 'Declare ACTIVE immediately' : 'اعلام فعال‌سازی فوری'}
                  </label>
                  <label className="flex items-center gap-2 text-amber-300">
                    <input type="checkbox" checked={form.isOverrideActivation} onChange={(e) => setForm({ ...form, isOverrideActivation: e.target.checked })} />
                    {isEn ? 'Emergency Override (audited)' : 'فعال‌سازی اضطراری Override (ممیزی‌دار)'}
                  </label>
                  {form.isOverrideActivation && (
                    <input required className={emgInputClass(isLightMode)} placeholder={isEn ? 'Mandatory override justification' : 'دلیل الزامی Override'} value={form.overrideReason} onChange={(e) => setForm({ ...form, overrideReason: e.target.value })} />
                  )}
                </div>
              )}
              <button type="submit" className="w-full px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold">
                {form.declareImmediately ? (isEn ? 'Declare Emergency' : 'اعلام رسمی بحران') : (isEn ? 'Submit Report' : 'ثبت گزارش')}
              </button>
            </form>
          )}

          <div className={`${emgPanelClass(isLightMode)} rounded-2xl p-3 space-y-2 max-h-[480px] overflow-y-auto`}>
            <h3 className="text-xs font-bold opacity-75 px-1">{isEn ? 'Live Events (Drills excluded)' : 'رویدادهای واقعی (مانورها مجزا هستند)'}</h3>
            {events.length === 0 && <div className="text-xs opacity-60 p-3 text-center">{isEn ? 'No live events.' : 'رویداد فعالی ثبت نشده است.'}</div>}
            {events.map((ev) => (
              <button
                key={ev.id}
                onClick={() => setSelectedId(ev.id)}
                className={`w-full text-start p-3 rounded-xl border text-xs transition ${
                  selectedId === ev.id ? 'border-rose-500 bg-rose-500/15' : 'border-white/10 hover:bg-slate-500/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[10px] opacity-75">{ev.referenceCode}</span>
                  <EmgBadge value={ev.severity} isEn={isEn} />
                </div>
                <div className="font-bold mt-1">{ev.title}</div>
                <div className="flex items-center justify-between mt-1 opacity-75">
                  <span>{ev.buildingName}</span>
                  <EmgBadge value={ev.status} isEn={isEn} />
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Right: Focused Command Center */}
        <div className="xl:col-span-2 space-y-3">
          {!detail?.event ? (
            <div className={`${emgPanelClass(isLightMode)} rounded-2xl p-10 text-center text-xs opacity-65`}>
              {isEn ? 'Select or report an emergency event to open Command View.' : 'یک رویداد اضطراری را انتخاب یا ثبت کنید.'}
            </div>
          ) : (
            <>
              <div className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-3 border-rose-500/30`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono opacity-70">{detail.event.referenceCode} • {isEn ? EMG_MODE_LABELS[detail.event.responseMode]?.en : EMG_MODE_LABELS[detail.event.responseMode]?.fa}</div>
                    <h3 className="text-base font-extrabold">{detail.event.title}</h3>
                    <p className="text-xs opacity-80 mt-0.5">{detail.event.description}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <EmgBadge value={detail.event.severity} isEn={isEn} />
                    <EmgBadge value={detail.event.status} isEn={isEn} />
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="p-2 rounded-xl bg-slate-500/10"><div className="opacity-65">{isEn ? 'Building' : 'ساختمان'}</div><div className="font-bold">{detail.event.buildingName}</div></div>
                  <div className="p-2 rounded-xl bg-slate-500/10"><div className="opacity-65">{isEn ? 'Commander' : 'فرمانده'}</div><div className="font-bold">{detail.event.commanderName || '—'}</div></div>
                  <div className="p-2 rounded-xl bg-slate-500/10"><div className="opacity-65">{isEn ? 'Evacuation' : 'وضعیت تخلیه'}</div><EmgBadge value={detail.event.evacuationStatus} isEn={isEn} /></div>
                  <div className="p-2 rounded-xl bg-slate-500/10"><div className="opacity-65">{isEn ? 'Incident Link' : 'پرونده حادثه'}</div><div className="font-bold font-mono">{detail.event.linkedIncidentCode || '—'}</div></div>
                </div>

                {/* Lifecycle Actions */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {FLOW_STATUSES.map((st) => {
                    const allowed =
                      st === 'active'
                        ? canDeclare
                        : st === 'all_clear' || st === 'closed'
                          ? canAllClear
                          : canManage;
                    if (!allowed || st === detail.event.status) return null;
                    return (
                      <button
                        key={st}
                        onClick={() => transition(st)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                          st === 'all_clear'
                            ? 'bg-emerald-600/25 text-emerald-300'
                            : st === 'active'
                              ? 'bg-rose-600/25 text-rose-300'
                              : 'bg-slate-500/20 hover:bg-slate-500/35'
                        }`}
                      >
                        → {st}
                      </button>
                    );
                  })}
                  {(canManage || meta?.permissions['emergency.review_events']) && !detail.event.linkedIncidentId && (
                    <button
                      onClick={async () => {
                        const r = await emergencyApi.linkIncident(detail.event.id);
                        setMsg(isEn ? `Linked Incident ${r.event.linkedIncidentCode}` : `پرونده حادثه ${r.event.linkedIncidentCode} متصل شد.`);
                        loadDetail(detail.event.id);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-500/20 text-indigo-300"
                    >
                      <Link2 className="w-3 h-3" />
                      {isEn ? 'Convert to Incident' : 'تبدیل به پرونده حادثه'}
                    </button>
                  )}
                </div>

                {detail.scenario?.checklist?.length > 0 && (
                  <div className="p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-xs">
                    <div className="font-bold mb-1 flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5" /> {isEn ? 'Scenario Checklist' : 'چک‌لیست سناریو'}: {detail.scenario.name}</div>
                    <ul className="list-disc list-inside opacity-90 space-y-0.5">
                      {detail.scenario.checklist.map((c: string, i: number) => <li key={i}>{c}</li>)}
                    </ul>
                  </div>
                )}
              </div>

              {/* Team Assignment + Notes */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-2`}>
                  <h4 className="text-xs font-bold">{isEn ? 'Assigned Response Teams' : 'تیم‌های تخصیص‌یافته'}</h4>
                  {canManage && (
                    <div className="flex gap-2">
                      <select className={emgInputClass(isLightMode)} value={assignTeamId} onChange={(e) => setAssignTeamId(e.target.value)}>
                        <option value="">{isEn ? 'Select team...' : 'انتخاب تیم...'}</option>
                        {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                      </select>
                      <button
                        onClick={async () => {
                          if (!assignTeamId) return;
                          await emergencyApi.assignTeam(detail.event.id, { teamId: assignTeamId });
                          setAssignTeamId('');
                          loadDetail(detail.event.id);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-sky-600 text-white text-xs font-bold shrink-0"
                      >
                        {isEn ? 'Assign' : 'تخصیص'}
                      </button>
                    </div>
                  )}
                  <div className="space-y-1.5 text-xs">
                    {detail.assignments.map((a: any) => (
                      <div key={a.id} className="p-2 rounded-xl bg-slate-500/10 flex items-center justify-between gap-2">
                        <span className="font-semibold">{a.teamName}</span>
                        <EmgBadge value={a.status} isEn={isEn} />
                      </div>
                    ))}
                    {detail.assignments.length === 0 && <div className="opacity-60">{isEn ? 'No teams assigned.' : 'تیمی تخصیص نیافته است.'}</div>}
                  </div>
                </div>

                <div className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-2`}>
                  <h4 className="text-xs font-bold">{isEn ? 'Operational Timeline (Offline-Safe)' : 'خط زمانی عملیات (پشتیبانی آفلاین)'}</h4>
                  <div className="flex gap-2">
                    <input className={emgInputClass(isLightMode)} placeholder={isEn ? 'Add update or handover note...' : 'افزودن گزارش وضعیت یا تحویل شیفت...'} value={note} onChange={(e) => setNote(e.target.value)} />
                    <button onClick={addNote} className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold shrink-0">
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-56 overflow-y-auto text-[11px]">
                    {detail.timeline.map((t: any) => (
                      <div key={t.id} className="p-2 rounded-xl bg-slate-500/10">
                        <div className="flex justify-between opacity-65">
                          <span>{t.actorName} ({t.source})</span>
                          <span>{formatPanelDateTime(t.createdAt, isEn)}</span>
                        </div>
                        <div className="mt-0.5">{t.message}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
