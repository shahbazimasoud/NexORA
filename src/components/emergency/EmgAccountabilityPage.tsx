import React, { useEffect, useState } from 'react';
import { ShieldAlert, Bell, Download, Plus, CheckCircle2 } from 'lucide-react';
import { emergencyApi, EmgMetadata, enqueueOfflineItem, getOfflineQueue } from '../../services/emergencyApi';
import { EmgAccountabilityRecord, EmgAccountabilityStatus, EmgAlert, EmgEvent } from '../../types/emergency';
import { EmgBadge, emgInputClass, EmgOfflineBar, emgPanelClass, EmgSafetyNotice } from './EmgShared';

interface Props {
  isEn: boolean;
  isLightMode: boolean;
  initialTab?: 'accountability' | 'alerts';
}

export const EmgAccountabilityPage: React.FC<Props> = ({ isEn, isLightMode, initialTab = 'accountability' }) => {
  const [subTab, setSubTab] = useState<'accountability' | 'alerts'>(initialTab);
  const [meta, setMeta] = useState<EmgMetadata | null>(null);
  const [events, setEvents] = useState<EmgEvent[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [records, setRecords] = useState<EmgAccountabilityRecord[]>([]);
  const [alerts, setAlerts] = useState<EmgAlert[]>([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [offlineCount, setOfflineCount] = useState(getOfflineQueue().length);
  const [syncing, setSyncing] = useState(false);

  const [manualForm, setManualForm] = useState({
    personSource: 'employee',
    personId: '',
    personName: '',
    status: 'confirmed_safe' as EmgAccountabilityStatus,
    notes: '',
  });
  const [alertForm, setAlertForm] = useState({
    title: '',
    severity: 'high',
    targetAudience: 'all_employees',
    message: '',
    instructions: '',
    escalationMinutes: '10',
    isDrill: false,
    channels: ['in_app'],
  });

  const loadBase = async () => {
    try {
      const [m, ev, al] = await Promise.all([
        emergencyApi.getMetadata(),
        emergencyApi.listEvents(),
        emergencyApi.listAlerts(),
      ]);
      setMeta(m);
      setEvents(ev.events);
      setAlerts(al.alerts);
      if (!selectedEventId && ev.events[0]) setSelectedEventId(ev.events[0].id);
    } catch (e: any) {
      setErr(e?.message || 'Load failed');
    }
  };

  const loadEventAcc = async (eventId: string) => {
    if (!eventId) return;
    try {
      const d = await emergencyApi.getEventDetail(eventId);
      setRecords(d.accountability);
    } catch (e: any) {
      setErr(e?.message || 'Failed to load accountability');
    }
  };

  useEffect(() => {
    loadBase();
  }, []);

  useEffect(() => {
    if (selectedEventId) loadEventAcc(selectedEventId);
  }, [selectedEventId]);

  const canAcc = Boolean(meta?.permissions['emergency.manage_accountability']);
  const canAlert = Boolean(meta?.permissions['emergency.send_alerts']);

  const saveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId) return;
    setErr('');
    setMsg('');
    const payload = {
      ...manualForm,
      personId: manualForm.personId || `manual-${Date.now()}`,
      confirmationSource: 'warden_manual',
    };
    try {
      await emergencyApi.saveAccountability(selectedEventId, payload);
      setMsg(isEn ? 'Physical accountability confirmed.' : 'وضعیت حضور و سلامت به‌صورت دستی ثبت و تایید شد.');
      setManualForm((f) => ({ ...f, personId: '', personName: '', notes: '' }));
      await loadEventAcc(selectedEventId);
    } catch {
      enqueueOfflineItem({ eventId: selectedEventId, kind: 'accountability', payload });
      setOfflineCount(getOfflineQueue().length);
      setMsg(isEn ? 'Offline — queued for sync.' : 'ارتباط قطع است — در صف آفلاین ذخیره شد.');
    }
  };

  const quickUpdate = async (r: EmgAccountabilityRecord, status: EmgAccountabilityStatus) => {
    if (!selectedEventId) return;
    const payload = {
      personSource: r.personSource,
      personId: r.personId,
      personName: r.personName,
      status,
      confirmationSource: 'physical_verification',
    };
    try {
      await emergencyApi.saveAccountability(selectedEventId, payload);
      await loadEventAcc(selectedEventId);
    } catch {
      enqueueOfflineItem({ eventId: selectedEventId, kind: 'accountability', payload });
      setOfflineCount(getOfflineQueue().length);
    }
  };

  const sendAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await emergencyApi.createAlert({
        ...alertForm,
        eventId: alertForm.isDrill ? undefined : selectedEventId || undefined,
        escalationMinutes: Number(alertForm.escalationMinutes) || undefined,
      });
      setMsg(isEn ? 'Alert recorded. Delivery status stays UNKNOWN until confirmed.' : 'هشدار ثبت شد. وضعیت تحویل واقعی تا زمان تایید کانال یا کاربر «نامشخص» نمایش داده می‌شود.');
      setAlertForm((f) => ({ ...f, title: '', message: '', instructions: '' }));
      await loadBase();
    } catch (e: any) {
      setErr(e?.message || 'Alert failed');
    }
  };

  const syncOffline = async () => {
    setSyncing(true);
    try {
      const r = await emergencyApi.syncOfflineQueue();
      setOfflineCount(r.remaining);
      setMsg(isEn ? `Synced ${r.synced} queued record(s).` : `${r.synced} رکورد آفلاین همگام‌سازی شد.`);
      if (selectedEventId) await loadEventAcc(selectedEventId);
    } finally {
      setSyncing(false);
    }
  };

  const expectedCount = records.filter((r) => r.status !== 'exempted').length;
  const confirmedCount = records.filter((r) => !r.isSystemEstimate && (r.status === 'confirmed_safe' || r.status === 'at_assembly_point')).length;
  const estOnlyCount = records.filter((r) => r.isSystemEstimate).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-cyan-400" />
          {isEn ? 'Evacuation, Accountability & Emergency Alerts' : 'تخلیه، تایید سلامت افراد و هشدارهای اضطراری'}
        </h2>
        <div className="flex gap-1.5 bg-slate-500/10 p-1 rounded-xl">
          <button onClick={() => setSubTab('accountability')} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${subTab === 'accountability' ? 'bg-rose-600 text-white' : 'opacity-75'}`}>
            {isEn ? 'Accountability' : 'آمار و تایید افراد'}
          </button>
          <button onClick={() => setSubTab('alerts')} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${subTab === 'alerts' ? 'bg-rose-600 text-white' : 'opacity-75'}`}>
            {isEn ? 'Emergency Alerts' : 'هشدارهای اضطراری'}
          </button>
        </div>
      </div>

      <EmgSafetyNotice isEn={isEn} isLightMode={isLightMode} />
      <EmgOfflineBar pendingCount={offlineCount} syncing={syncing} onSync={syncOffline} isEn={isEn} />
      {msg && <div className="p-2.5 rounded-xl text-xs bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">{msg}</div>}
      {err && <div className="p-2.5 rounded-xl text-xs bg-rose-500/15 border border-rose-500/30 text-rose-300">{err}</div>}

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="opacity-75 font-bold">{isEn ? 'Active/Live Event:' : 'رویداد اضطراری:'}</span>
        <select className={`${emgInputClass(isLightMode)} max-w-xs`} value={selectedEventId} onChange={(e) => setSelectedEventId(e.target.value)}>
          <option value="">{isEn ? 'Select event...' : 'انتخاب رویداد...'}</option>
          {events.map((ev) => (
            <option key={ev.id} value={ev.id}>{ev.referenceCode} — {ev.title}</option>
          ))}
        </select>
      </div>

      {subTab === 'accountability' && (
        <div className="space-y-4">
          <div className="rounded-xl p-3 text-xs border border-amber-500/30 bg-amber-500/10 text-amber-200">
            {isEn
              ? 'Important: Last recorded entry does NOT prove physical presence, and missing exit does NOT prove someone remains inside. Never rely on system estimates alone — perform physical verification.'
              : 'توجه مهم: آخرین تردد ثبت‌شده حضور فیزیکی را اثبات نمی‌کند و نبود ثبت خروج نیز به معنای ماندن شخص در ساختمان نیست. همواره تایید فیزیکی انجام دهید.'}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className={`${emgPanelClass(isLightMode)} rounded-2xl p-3`}><div className="opacity-70">{isEn ? 'Expected' : 'افراد مورد انتظار'}</div><div className="text-xl font-extrabold">{expectedCount}</div></div>
            <div className={`${emgPanelClass(isLightMode)} rounded-2xl p-3`}><div className="text-emerald-400">{isEn ? 'Physically Confirmed Safe/At AP' : 'تایید فیزیکی (ایمن / نقطه تجمع)'}</div><div className="text-xl font-extrabold text-emerald-400">{confirmedCount}</div></div>
            <div className={`${emgPanelClass(isLightMode)} rounded-2xl p-3`}><div className="text-amber-400">{isEn ? 'System Estimate Only (Unverified)' : 'صرفاً تخمین سیستم (تاییدنشده)'}</div><div className="text-xl font-extrabold text-amber-400">{estOnlyCount}</div></div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            {canAcc && (
              <div className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-3`}>
                <button
                  disabled={!selectedEventId}
                  onClick={async () => {
                    const r = await emergencyApi.importVamAccountability(selectedEventId);
                    setMsg(isEn ? `Imported ${r.added} system estimate(s) from VAM logs.` : `${r.added} تخمین اولیه از لاگ‌های تردد وارد شد (نیازمند تایید فیزیکی).`);
                    loadEventAcc(selectedEventId);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-sky-600/25 hover:bg-sky-600/35 border border-sky-500/30 text-sky-300 text-xs font-bold disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" />
                  {isEn ? 'Import VAM Access Estimates' : 'دریافت تخمین از تردد مراجعین'}
                </button>
                <form onSubmit={saveManual} className="space-y-2 border-t border-white/10 pt-3">
                  <div className="text-xs font-bold flex items-center gap-1"><Plus className="w-3.5 h-3.5 text-rose-400" /> {isEn ? 'Manual Verification' : 'ثبت دستی و تایید فیزیکی'}</div>
                  <select className={emgInputClass(isLightMode)} value={manualForm.personSource} onChange={(e) => setManualForm({ ...manualForm, personSource: e.target.value })}>
                    <option value="employee">{isEn ? 'Employee' : 'کارمند'}</option>
                    <option value="visitor">{isEn ? 'Visitor' : 'مراجع'}</option>
                    <option value="contractor">{isEn ? 'Contractor' : 'پیمانکار'}</option>
                    <option value="manual">{isEn ? 'Other / Manual' : 'سایر / دستی'}</option>
                  </select>
                  <input required className={emgInputClass(isLightMode)} placeholder={isEn ? 'Person full name' : 'نام و نام خانوادگی'} value={manualForm.personName} onChange={(e) => setManualForm({ ...manualForm, personName: e.target.value })} />
                  <select className={emgInputClass(isLightMode)} value={manualForm.status} onChange={(e) => setManualForm({ ...manualForm, status: e.target.value as EmgAccountabilityStatus })}>
                    <option value="confirmed_safe">{isEn ? 'Confirmed Safe' : 'تایید سلامت'}</option>
                    <option value="at_assembly_point">{isEn ? 'At Assembly Point' : 'در نقطه تجمع'}</option>
                    <option value="evacuating">{isEn ? 'Evacuating' : 'در حال تخلیه'}</option>
                    <option value="not_yet_accounted_for">{isEn ? 'Not Yet Accounted For' : 'هنوز تایید نشده'}</option>
                    <option value="location_unknown">{isEn ? 'Location Unknown' : 'موقعیت نامشخص'}</option>
                    <option value="exempted">{isEn ? 'Exempted' : 'معاف / غیرمرتبط'}</option>
                  </select>
                  <input className={emgInputClass(isLightMode)} placeholder={isEn ? 'Notes' : 'یادداشت'} value={manualForm.notes} onChange={(e) => setManualForm({ ...manualForm, notes: e.target.value })} />
                  <button type="submit" disabled={!selectedEventId} className="w-full px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-40">
                    {isEn ? 'Record Status' : 'ثبت وضعیت'}
                  </button>
                </form>
              </div>
            )}

            <div className={`${canAcc ? 'xl:col-span-2' : 'xl:col-span-3'} ${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-2`}>
              <h3 className="text-sm font-bold">{isEn ? 'Accountability Roster' : 'لیست افراد و وضعیت تایید سلامت'}</h3>
              {records.length === 0 && <div className="text-xs opacity-60 py-6 text-center">{isEn ? 'No records for this event yet.' : 'هنوز رکوردی برای این رویداد ثبت نشده است.'}</div>}
              {records.map((r) => (
                <div key={r.id} className="p-3 rounded-xl bg-slate-500/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold flex items-center gap-2">
                      <span>{r.personName}</span>
                      <span className="text-[10px] opacity-65">({r.personSource})</span>
                      {r.isSystemEstimate && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                          {isEn ? 'ESTIMATE ONLY' : 'صرفاً تخمین'}
                        </span>
                      )}
                    </div>
                    <div className="opacity-70 text-[11px]">
                      {isEn ? 'Source' : 'منبع'}: {r.confirmationSource}
                      {r.confirmedBy ? ` • ${r.confirmedBy}` : ''}
                      {r.lastRecordedLocation ? ` • ${isEn ? 'Last log' : 'آخرین لاگ'}: ${r.lastRecordedLocation}` : ''}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <EmgBadge value={r.status} isEn={isEn} />
                    {canAcc && (
                      <>
                        <button onClick={() => quickUpdate(r, 'at_assembly_point')} className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[10px]">{isEn ? 'At AP' : 'تجمع'}</button>
                        <button onClick={() => quickUpdate(r, 'confirmed_safe')} className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px]">{isEn ? 'Safe' : 'ایمن'}</button>
                        <button onClick={() => quickUpdate(r, 'location_unknown')} className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px]">{isEn ? 'Unknown' : 'نامشخص'}</button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {subTab === 'alerts' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          {canAlert && (
            <form onSubmit={sendAlert} className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-2.5`}>
              <h3 className="text-sm font-bold flex items-center gap-1.5"><Bell className="w-4 h-4 text-amber-400" /> {isEn ? 'Issue Emergency Alert' : 'صدور هشدار اضطراری'}</h3>
              <input required className={emgInputClass(isLightMode)} placeholder={isEn ? 'Alert title' : 'عنوان هشدار'} value={alertForm.title} onChange={(e) => setAlertForm({ ...alertForm, title: e.target.value })} />
              <div className="grid grid-cols-2 gap-2">
                <select className={emgInputClass(isLightMode)} value={alertForm.severity} onChange={(e) => setAlertForm({ ...alertForm, severity: e.target.value })}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
                <select className={emgInputClass(isLightMode)} value={alertForm.targetAudience} onChange={(e) => setAlertForm({ ...alertForm, targetAudience: e.target.value })}>
                  <option value="all_employees">{isEn ? 'All Employees' : 'همه کارکنان'}</option>
                  <option value="response_teams">{isEn ? 'Response Teams' : 'تیم‌های واکنش'}</option>
                  <option value="security">{isEn ? 'Security' : 'انتظامات / امنیت'}</option>
                  <option value="managers">{isEn ? 'Managers' : 'مدیران'}</option>
                </select>
              </div>
              <textarea required rows={3} className={emgInputClass(isLightMode)} placeholder={isEn ? 'Alert message' : 'متن هشدار'} value={alertForm.message} onChange={(e) => setAlertForm({ ...alertForm, message: e.target.value })} />
              <input className={emgInputClass(isLightMode)} placeholder={isEn ? 'Escalation deadline (minutes)' : 'مهلت تایید دریافت (دقیقه)'} type="number" value={alertForm.escalationMinutes} onChange={(e) => setAlertForm({ ...alertForm, escalationMinutes: e.target.value })} />
              <label className="flex items-center gap-2 text-xs text-sky-300">
                <input type="checkbox" checked={alertForm.isDrill} onChange={(e) => setAlertForm({ ...alertForm, isDrill: e.target.checked })} />
                {isEn ? 'Label explicitly as DRILL alert' : 'برچسب صریح به‌عنوان هشدار مانور (DRILL)'}
              </label>
              <div className="text-[11px] opacity-70">
                {meta?.supportedChannels.map((c) => `${c.channel}: ${c.enabled ? 'OK' : 'OFF'}`).join(' • ')}
              </div>
              <button type="submit" className="w-full px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold">
                {isEn ? 'Dispatch Alert' : 'ارسال هشدار'}
              </button>
            </form>
          )}
          <div className={`${canAlert ? 'xl:col-span-2' : 'xl:col-span-3'} space-y-2.5`}>
            {alerts.length === 0 && <div className={`${emgPanelClass(isLightMode)} rounded-2xl p-6 text-center text-xs opacity-65`}>{isEn ? 'No emergency alerts issued yet.' : 'هشداری صادر نشده است.'}</div>}
            {alerts.map((a) => (
              <div key={a.id} className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-2`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-sm">
                    {a.isDrill && <span className="me-1.5 px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px]">DRILL</span>}
                    {a.title}
                  </div>
                  <EmgBadge value={a.severity} isEn={isEn} />
                </div>
                <p className="text-xs opacity-85">{a.message}</p>
                <div className="text-[11px] opacity-70">{a.channelAvailabilityNote}</div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
                  <div className="flex flex-wrap gap-2">
                    <span className="text-emerald-400">{isEn ? 'Ack' : 'تاییدشده'}: {a.stats.acknowledged}/{a.stats.total}</span>
                    <span className="text-amber-400">{isEn ? 'Delivery Unknown' : 'تحویل نامشخص'}: {a.stats.deliveryUnknown}</span>
                    <span className="text-rose-400">{isEn ? 'Failed' : 'ناموفق'}: {a.stats.failed}</span>
                  </div>
                  <button
                    onClick={async () => { await emergencyApi.ackAlert(a.id); loadBase(); }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600/25 text-emerald-300 text-[11px] font-bold"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    {isEn ? 'Acknowledge' : 'تایید دریافت'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
