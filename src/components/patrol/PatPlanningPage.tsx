import React, { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Plus, RefreshCw, CheckCircle2, UserCheck, Play } from 'lucide-react';
import { useLanguage } from '../../i18n';
import {
  createPatSchedule,
  fetchPatAssignments,
  fetchPatMetadata,
  fetchPatRoutes,
  fetchPatSchedules,
  managePatAssignment,
  startPatExecution,
} from '../../services/patrolApi';
import { PatAssignment, PatMetadata, PatRoute, PatSchedule } from '../../types/patrol';
import { PatBadge, patInputClass, patPanelClass } from './PatShared';
import { LocalizedDateInput } from '../common/LocalizedDateInput';
import { formatPanelDate, formatPanelTimeString } from '../../utils/dateLocale';
import { useTabRefresh } from '../../hooks/useTabRefresh';

interface Props {
  isLightMode: boolean;
  onStartedPatrol?: () => void;
}

export const PatPlanningPage: React.FC<Props> = ({ isLightMode, onStartedPatrol }) => {
  const { isEn } = useLanguage();
  const [meta, setMeta] = useState<PatMetadata | null>(null);
  const [routes, setRoutes] = useState<PatRoute[]>([]);
  const [schedules, setSchedules] = useState<PatSchedule[]>([]);
  const [assignments, setAssignments] = useState<PatAssignment[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const [routeId, setRouteId] = useState('');
  const [assignedUserId, setAssignedUserId] = useState('');
  const [assignedTeam, setAssignedTeam] = useState('');
  const [scheduledDate, setScheduledDate] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('08:00');
  const [expectedCompletionTime, setExpectedCompletionTime] = useState('09:00');
  const [recurrenceRule, setRecurrenceRule] = useState<'once' | 'daily' | 'weekly' | 'custom'>('once');
  const [priority, setPriority] = useState<'low' | 'normal' | 'high' | 'critical'>('normal');
  const [overrideReason, setOverrideReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [m, rt, sc, asg] = await Promise.all([
        fetchPatMetadata(),
        fetchPatRoutes(),
        fetchPatSchedules(),
        fetchPatAssignments(),
      ]);
      setMeta(m);
      setRoutes(rt.routes || []);
      setSchedules(sc.schedules || []);
      setAssignments(asg.assignments || []);
      if (!routeId && rt.routes?.[0]) setRouteId(rt.routes[0].id);
    } catch (e: any) {
      setErr(e?.message || 'Error');
    } finally {
      setLoading(false);
    }
  }, [routeId]);

  useEffect(() => { load(); }, [load]);

  useTabRefresh('pat-planning', load);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      const usr = meta?.users.find((u) => u.id === assignedUserId);
      await createPatSchedule({
        routeId,
        assignedUserId: assignedUserId || undefined,
        assignedUserName: usr?.fullName || '',
        assignedTeam,
        scheduledDate,
        startTime,
        expectedCompletionTime,
        recurrenceRule,
        priority,
        overrideConflictReason: overrideReason,
      });
      setOverrideReason('');
      setMsg(isEn ? 'Patrol scheduled.' : 'زمان‌بندی گشت ثبت شد.');
      load();
    } catch (e: any) {
      setErr(e?.message || 'Error');
    }
  };

  return (
    <div className="space-y-4 animate-fadeIn">
      <div className={`p-4 rounded-2xl ${patPanelClass(isLightMode)} flex items-center justify-between`}>
        <h2 className="text-lg font-extrabold flex items-center gap-2">
          <CalendarDays className="w-5 h-5 text-sky-400" />
          {isEn ? 'Patrol Planning & Assignments' : 'برنامه‌ریزی و تخصیص گشت‌ها'}
        </h2>
        <button type="button" onClick={load} className="p-2 rounded-xl bg-white/5 border border-white/10 cursor-pointer">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {err && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{err}</div>}
      {msg && <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form onSubmit={handleCreate} className={`p-4 rounded-2xl ${patPanelClass(isLightMode)} space-y-3`}>
          <h3 className="text-sm font-bold flex items-center gap-1.5"><Plus className="w-4 h-4" />{isEn ? 'Schedule Patrol' : 'ایجاد زمان‌بندی گشت'}</h3>
          <select value={routeId} onChange={(e) => setRouteId(e.target.value)} className={patInputClass(isLightMode)} required>
            {routes.map((r) => <option key={r.id} value={r.id}>{r.referenceCode} — {r.name}</option>)}
          </select>
          <select value={assignedUserId} onChange={(e) => setAssignedUserId(e.target.value)} className={patInputClass(isLightMode)}>
            <option value="">{isEn ? 'Assign guard (optional)' : 'انتخاب نگهبان (اختیاری)'}</option>
            {(meta?.users || []).map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
          </select>
          <input value={assignedTeam} onChange={(e) => setAssignedTeam(e.target.value)} placeholder={isEn ? 'Or team / shift name' : 'یا نام تیم / شیفت'} className={patInputClass(isLightMode)} />
          <LocalizedDateInput isEn={isEn} value={scheduledDate} onChange={(v) => setScheduledDate(v)} className={patInputClass(isLightMode)} required />
          <div className="grid grid-cols-2 gap-2">
            <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className={patInputClass(isLightMode)} required />
            <input type="time" value={expectedCompletionTime} onChange={(e) => setExpectedCompletionTime(e.target.value)} className={patInputClass(isLightMode)} required />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select value={recurrenceRule} onChange={(e) => setRecurrenceRule(e.target.value as any)} className={patInputClass(isLightMode)}>
              <option value="once">{isEn ? 'One-time' : 'یک‌بار'}</option>
              <option value="daily">{isEn ? 'Daily' : 'روزانه'}</option>
              <option value="weekly">{isEn ? 'Weekly' : 'هفتگی'}</option>
              <option value="custom">{isEn ? 'Custom' : 'سفارشی'}</option>
            </select>
            <select value={priority} onChange={(e) => setPriority(e.target.value as any)} className={patInputClass(isLightMode)}>
              <option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="critical">Critical</option>
            </select>
          </div>
          <input value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} placeholder={isEn ? 'Conflict override reason (if overlapping)' : 'دلیل رفع تداخل (در صورت همپوشانی)'} className={patInputClass(isLightMode)} />
          <button type="submit" className="w-full py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer">{isEn ? 'Create Schedule' : 'ثبت زمان‌بندی'}</button>
        </form>

        <div className={`lg:col-span-2 p-4 rounded-2xl ${patPanelClass(isLightMode)} overflow-x-auto space-y-4`}>
          <h3 className="text-sm font-bold">{isEn ? 'Scheduled Patrols' : 'گشت‌های زمان‌بندی شده'}</h3>
          <table className="w-full text-xs">
            <thead>
              <tr className="opacity-65 border-b border-white/10">
                <th className="p-2 text-start">{isEn ? 'Ref' : 'کد'}</th>
                <th className="p-2 text-start">{isEn ? 'Route' : 'مسیر'}</th>
                <th className="p-2 text-start">{isEn ? 'Guard / Team' : 'نگهبان / تیم'}</th>
                <th className="p-2 text-start">{isEn ? 'Date / Window' : 'تاریخ / بازه'}</th>
                <th className="p-2 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
                <th className="p-2 text-end">{isEn ? 'Actions' : 'عملیات'}</th>
              </tr>
            </thead>
            <tbody>
              {schedules.length === 0 && <tr><td colSpan={6} className="p-6 text-center opacity-60">{isEn ? 'No schedules yet.' : 'زمان‌بندی ثبت نشده.'}</td></tr>}
              {schedules.map((s) => (
                <tr key={s.id} className="border-b border-white/5">
                  <td className="p-2 font-mono font-bold">{s.referenceCode}</td>
                  <td className="p-2">{s.routeName}</td>
                  <td className="p-2">{s.assignedUserName || s.assignedTeam || '-'}</td>
                  <td className="p-2 font-mono text-[11px]">{formatPanelDate(s.scheduledDate, isEn)} {formatPanelTimeString(s.startTime, isEn)}–{formatPanelTimeString(s.expectedCompletionTime, isEn)}</td>
                  <td className="p-2"><PatBadge value={s.status} isEn={isEn} /></td>
                  <td className="p-2 text-end space-x-1 whitespace-nowrap">
                    {(s.status === 'assigned' || s.status === 'scheduled') && (
                      <button
                        type="button"
                        onClick={async () => { await managePatAssignment(s.id, { action: 'acknowledge' }); load(); }}
                        className="px-2 py-1 rounded bg-cyan-500/20 text-cyan-300 text-[10px] font-bold cursor-pointer"
                      >
                        <UserCheck className="w-3 h-3 inline me-0.5" />{isEn ? 'Ack' : 'تایید'}
                      </button>
                    )}
                    {!['cancelled', 'completed', 'in_progress', 'missed'].includes(s.status) && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await startPatExecution({ scheduleId: s.id, routeId: s.routeId, deviceInfo: navigator.userAgent.slice(0, 80) });
                            setMsg(isEn ? 'Patrol started.' : 'گشت شروع شد.');
                            onStartedPatrol?.();
                            load();
                          } catch (e: any) { setErr(e?.message || 'Error'); }
                        }}
                        className="px-2 py-1 rounded bg-sky-600 text-white text-[10px] font-bold cursor-pointer"
                      >
                        <Play className="w-3 h-3 inline me-0.5" />{isEn ? 'Start' : 'شروع'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {assignments.length > 0 && (
            <div className="pt-3 border-t border-white/10">
              <h4 className="text-xs font-bold mb-2 opacity-80">{isEn ? 'Assignment History' : 'تاریخچه تخصیص‌ها'}</h4>
              <div className="space-y-1 max-h-40 overflow-y-auto text-[11px]">
                {assignments.slice(0, 20).map((a) => (
                  <div key={a.id} className="flex justify-between border-b border-white/5 pb-1">
                    <span className="font-mono">{a.scheduleRefCode}</span>
                    <span>{a.assignedUserName || a.assignedTeam}</span>
                    <PatBadge value={a.status} isEn={isEn} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
