import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  BellRing,
  CheckCircle2,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  UserPlus,
  X,
  AlertTriangle,
} from 'lucide-react';
import { commandCenterApi } from '../../services/commandCenterApi';
import {
  SccAlert,
  SccAlertPriority,
  SccAlertSeverity,
  SccEscalationRule,
} from '../../types/commandCenter';
import {
  formatSccTime,
  sccInputClass,
  SccModuleBadge,
  sccPanelClass,
  SccSeverityBadge,
  SccStatusBadge,
} from './SccShared';

interface Props {
  isEn: boolean;
  isLightMode: boolean;
  initialView?: 'all' | 'critical' | 'mine';
  canManageAlerts?: boolean;
  canAssignAlerts?: boolean;
  canEscalateAlerts?: boolean;
  onNavigate?: (tab: string) => void;
}

export const SccAlertsPage: React.FC<Props> = ({
  isEn,
  isLightMode,
  initialView = 'all',
  canManageAlerts = true,
  canAssignAlerts = true,
  canEscalateAlerts = true,
  onNavigate,
}) => {
  const [view, setView] = useState<'all' | 'critical' | 'mine'>(initialView);
  const [alerts, setAlerts] = useState<SccAlert[]>([]);
  const [users, setUsers] = useState<Array<{ id: string; username: string; fullName: string; role: string }>>([]);
  const [buildings, setBuildings] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<SccAlert | null>(null);

  // Filters
  const [status, setStatus] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [moduleFilter, setModuleFilter] = useState('all');
  const [buildingId, setBuildingId] = useState('all');
  const [search, setSearch] = useState('');

  // Action modal
  const [actionNote, setActionNote] = useState('');
  const [assignUserId, setAssignUserId] = useState('');
  const [escalatePriority, setEscalatePriority] = useState<SccAlertPriority>('urgent');
  const [actionBusy, setActionBusy] = useState(false);

  // Escalation Rules modal
  const [showRules, setShowRules] = useState(false);
  const [rules, setRules] = useState<SccEscalationRule[]>([]);
  const [newRuleName, setNewRuleName] = useState('');
  const [newRuleMinutes, setNewRuleMinutes] = useState(30);
  const [newRuleSev, setNewRuleSev] = useState<SccAlertSeverity>('critical');

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  const loadMetaAndAlerts = async () => {
    setLoading(true);
    setError('');
    try {
      const [metaRes, alertsRes] = await Promise.all([
        commandCenterApi.getMetadata(),
        commandCenterApi.getAlerts({ view, status, severity, module: moduleFilter, buildingId, search }),
      ]);
      setUsers(metaRes.assignableUsers);
      setBuildings(metaRes.buildings);
      setAlerts(alertsRes.alerts);
      if (selected) {
        const refreshed = alertsRes.alerts.find((a) => a.id === selected.id) || null;
        setSelected(refreshed);
      }
    } catch (e: any) {
      setError(e?.message || 'Failed to load alerts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMetaAndAlerts();
  }, [view, status, severity, moduleFilter, buildingId]);

  const openRulesModal = async () => {
    setShowRules(true);
    try {
      const res = await commandCenterApi.getEscalationRules();
      setRules(res.rules);
    } catch (e: any) {
      setError(e?.message || 'Failed to load rules');
    }
  };

  const handleTransition = async (
    action: 'acknowledge' | 'assign' | 'in_progress' | 'escalate' | 'resolve' | 'close' | 'reopen' | 'note'
  ) => {
    if (!selected) return;
    setActionBusy(true);
    setError('');
    try {
      const userObj = users.find((u) => u.id === assignUserId);
      const res = await commandCenterApi.transitionAlert(selected.id, {
        action,
        note: actionNote.trim() || undefined,
        assignedUserId: action === 'assign' ? assignUserId : undefined,
        assignedUserName: action === 'assign' ? userObj?.fullName || userObj?.username : undefined,
        priority: action === 'escalate' ? escalatePriority : undefined,
      });
      setSelected(res.alert);
      setActionNote('');
      setAlerts((prev) => prev.map((a) => (a.id === res.alert.id ? res.alert : a)));
    } catch (e: any) {
      setError(e?.message || 'Action failed');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSync = async () => {
    setLoading(true);
    try {
      await commandCenterApi.syncAlerts();
      await loadMetaAndAlerts();
    } catch (e: any) {
      setError(e?.message || 'Sync failed');
      setLoading(false);
    }
  };

  const handleAddRule = async () => {
    if (!newRuleName.trim()) return;
    try {
      const res = await commandCenterApi.saveEscalationRule({
        name: newRuleName.trim(),
        nameEn: newRuleName.trim(),
        enabled: true,
        severities: [newRuleSev],
        categories: [],
        unacknowledgedAfterMinutes: Math.max(1, Number(newRuleMinutes || 30)),
        escalateToPriority: 'urgent',
        notifySuperAdmins: true,
      });
      setRules((prev) => [...prev, res.rule]);
      setNewRuleName('');
    } catch (e: any) {
      setError(e?.message || 'Failed to save rule');
    }
  };

  const handleDeleteRule = async (id: string) => {
    try {
      await commandCenterApi.deleteEscalationRule(id);
      setRules((prev) => prev.filter((r) => r.id !== id));
    } catch (e: any) {
      setError(e?.message || 'Failed to delete rule');
    }
  };

  const panel = sccPanelClass(isLightMode);
  const inputCls = sccInputClass(isLightMode);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className={`${panel} p-4 flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-2 flex-wrap">
          {[
            { id: 'all', fa: 'همه هشدارها', en: 'All Alerts' },
            { id: 'critical', fa: 'هشدارهای بحرانی و مهم', en: 'Critical & High' },
            { id: 'mine', fa: 'ارجاع‌شده به من', en: 'My Assigned Alerts' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setView(t.id as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                view === t.id
                  ? 'bg-rose-600 text-white border-rose-500'
                  : isLightMode
                  ? 'bg-slate-50 text-slate-700 border-slate-200'
                  : 'bg-white/5 text-slate-300 border-white/10'
              }`}
            >
              {isEn ? t.en : t.fa}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {canEscalateAlerts && (
            <button
              type="button"
              onClick={openRulesModal}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                isLightMode ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-white/5 border-white/10 text-slate-200'
              }`}
            >
              <BellRing className="w-3.5 h-3.5 text-amber-400" />
              {isEn ? 'Escalation Rules' : 'قوانین ارتقاء هشدار'}
            </button>
          )}
          <button
            type="button"
            onClick={handleSync}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {isEn ? 'Sync Alerts' : 'همگام‌سازی هشدارها'}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className={`${panel} p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2`}>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute top-2.5 start-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadMetaAndAlerts()}
            placeholder={isEn ? 'Search ref/title...' : 'جستجوی کد یا عنوان...'}
            className={`${inputCls} w-full ps-8`}
          />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
          <option value="all">{isEn ? 'All Statuses' : 'همه وضعیت‌ها'}</option>
          <option value="new">{isEn ? 'New' : 'جدید'}</option>
          <option value="acknowledged">{isEn ? 'Acknowledged' : 'تاییدشده'}</option>
          <option value="assigned">{isEn ? 'Assigned' : 'ارجاع‌شده'}</option>
          <option value="in_progress">{isEn ? 'In Progress' : 'در حال بررسی'}</option>
          <option value="resolved">{isEn ? 'Resolved' : 'حل‌شده'}</option>
          <option value="closed">{isEn ? 'Closed' : 'بسته‌شده'}</option>
        </select>
        <select value={severity} onChange={(e) => setSeverity(e.target.value)} className={inputCls}>
          <option value="all">{isEn ? 'All Severities' : 'همه شدت‌ها'}</option>
          <option value="critical">{isEn ? 'Critical' : 'بحرانی'}</option>
          <option value="high">{isEn ? 'High' : 'بالا'}</option>
          <option value="medium">{isEn ? 'Medium' : 'متوسط'}</option>
          <option value="low">{isEn ? 'Low' : 'کم'}</option>
        </select>
        <select value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)} className={inputCls}>
          <option value="all">{isEn ? 'All Modules' : 'همه ماژول‌ها'}</option>
          <option value="emergency">{isEn ? 'Emergency' : 'بحران'}</option>
          <option value="incident">{isEn ? 'Incident' : 'حوادث'}</option>
          <option value="visitor">{isEn ? 'Visitor & Access' : 'تردد'}</option>
          <option value="patrol">{isEn ? 'Patrol' : 'گشت'}</option>
          <option value="keys">{isEn ? 'Keys' : 'کلید'}</option>
          <option value="movement">{isEn ? 'Movement' : 'جابجایی'}</option>
          <option value="parking">{isEn ? 'Parking' : 'پارکینگ'}</option>
        </select>
        <select value={buildingId} onChange={(e) => setBuildingId(e.target.value)} className={inputCls}>
          <option value="all">{isEn ? 'All Buildings' : 'همه ساختمان‌ها'}</option>
          {buildings.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
      </div>

      {error && (
        <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs">{error}</div>
      )}

      {/* Alerts List + Lifecycle Drawer */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className={`${panel} lg:col-span-2 divide-y divide-white/5 overflow-hidden`}>
          {alerts.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400">
              <ShieldAlert className="w-8 h-8 mx-auto mb-2 opacity-40" />
              {isEn ? 'No alerts match the selected filter.' : 'هشداری مطابق فیلتر انتخابی یافت نشد.'}
            </div>
          ) : (
            alerts.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => {
                  setSelected(a);
                  setAssignUserId(a.assignedUserId || '');
                }}
                className={`w-full text-start p-3.5 transition-colors cursor-pointer ${
                  selected?.id === a.id
                    ? 'bg-cyan-500/10 border-s-2 border-cyan-500'
                    : 'hover:bg-white/5'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[10px] text-slate-400">{a.referenceCode}</span>
                    <SccModuleBadge module={a.sourceModule} isEn={isEn} />
                    <SccSeverityBadge value={a.severity} isEn={isEn} />
                    <SccSeverityBadge value={a.priority} isEn={isEn} />
                    {a.escalationLevel > 0 && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-bold">
                        <AlertTriangle className="w-3 h-3" /> L{a.escalationLevel}
                      </span>
                    )}
                  </div>
                  <SccStatusBadge value={a.status} isEn={isEn} />
                </div>
                <div className={`text-xs font-semibold mb-1 ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                  {isEn ? a.titleEn : a.title}
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-400">
                  {a.buildingName && <span>{a.buildingName}</span>}
                  {a.assignedUserName && <span>{isEn ? 'Assignee' : 'مسئول'}: {a.assignedUserName}</span>}
                  <span>{formatSccTime(a.updatedAt, isEn)}</span>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Alert Lifecycle Detail Panel */}
        <div className={`${panel} p-4 space-y-3 h-fit`}>
          {!selected ? (
            <div className="py-10 text-center text-xs text-slate-400">
              {isEn ? 'Select an alert to manage its lifecycle and review history.' : 'یک هشدار را برای مدیریت چرخه عمر و تاریخچه انتخاب کنید.'}
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-[10px] text-slate-400">{selected.referenceCode}</div>
                  <h3 className={`text-sm font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                    {isEn ? selected.titleEn : selected.title}
                  </h3>
                </div>
                <button type="button" onClick={() => setSelected(null)} className="text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                {isEn ? selected.descriptionEn : selected.description}
              </p>
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-white/5 border border-white/10 text-[11px]">
                <span className="text-slate-400">
                  {isEn ? 'Source status' : 'وضعیت رکورد مبدا'}: <strong className="text-slate-200">{selected.sourceStatus || '-'}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate?.(selected.sourceTab)}
                  className="inline-flex items-center gap-1 text-cyan-400 hover:underline cursor-pointer"
                >
                  {isEn ? 'Open Source' : 'رکورد مبدا'}
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>
              <div className="text-[10px] text-amber-400/90">
                {isEn
                  ? 'Note: Alerts never auto-close when upstream records change; explicit resolution is required.'
                  : 'توجه: تغییر وضعیت رکورد مبدا باعث بسته شدن خودکار هشدار نمی‌شود و بررسی صریح اپراتور لازم است.'}
              </div>

              <textarea
                value={actionNote}
                onChange={(e) => setActionNote(e.target.value)}
                rows={2}
                placeholder={isEn ? 'Investigation note or resolution summary...' : 'یادداشت بررسی یا خلاصه رفع مشکل...'}
                className={`${inputCls} w-full`}
              />

              {canManageAlerts && (
                <div className="flex flex-wrap gap-1.5">
                  {selected.status === 'new' && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleTransition('acknowledge')}
                      className="px-2.5 py-1 rounded-lg bg-sky-600 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      {isEn ? 'Acknowledge' : 'تایید دریافت'}
                    </button>
                  )}
                  {['new', 'acknowledged', 'assigned'].includes(selected.status) && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleTransition('in_progress')}
                      className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      {isEn ? 'In Progress' : 'در حال بررسی'}
                    </button>
                  )}
                  {selected.status !== 'resolved' && selected.status !== 'closed' && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleTransition('resolve')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      {isEn ? 'Resolve' : 'حل شد'}
                    </button>
                  )}
                  {selected.status === 'resolved' && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleTransition('close')}
                      className="px-2.5 py-1 rounded-lg bg-slate-600 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      {isEn ? 'Close' : 'بستن'}
                    </button>
                  )}
                  {['resolved', 'closed'].includes(selected.status) && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleTransition('reopen')}
                      className="px-2.5 py-1 rounded-lg bg-orange-600 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      {isEn ? 'Reopen' : 'بازگشایی'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={actionBusy || !actionNote.trim()}
                    onClick={() => handleTransition('note')}
                    className="px-2.5 py-1 rounded-lg bg-white/10 text-slate-200 text-[11px] font-medium cursor-pointer disabled:opacity-40"
                  >
                    {isEn ? 'Add Note' : 'ثبت یادداشت'}
                  </button>
                </div>
              )}

              {canAssignAlerts && (
                <div className="flex items-center gap-1.5 pt-2 border-t border-white/10">
                  <select value={assignUserId} onChange={(e) => setAssignUserId(e.target.value)} className={`${inputCls} flex-1`}>
                    <option value="">{isEn ? 'Select assignee...' : 'انتخاب مسئول...'}</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>{u.fullName} ({u.username})</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!assignUserId || actionBusy}
                    onClick={() => handleTransition('assign')}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-indigo-600 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-40"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    {isEn ? 'Assign' : 'ارجاع'}
                  </button>
                </div>
              )}

              {canEscalateAlerts && (
                <div className="flex items-center gap-1.5">
                  <select
                    value={escalatePriority}
                    onChange={(e) => setEscalatePriority(e.target.value as SccAlertPriority)}
                    className={`${inputCls} flex-1`}
                  >
                    <option value="urgent">{isEn ? 'Priority: Urgent' : 'اولویت: فوری'}</option>
                    <option value="high">{isEn ? 'Priority: High' : 'اولویت: بالا'}</option>
                  </select>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleTransition('escalate')}
                    className="px-2.5 py-2 rounded-lg bg-rose-600 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    {isEn ? 'Escalate' : 'ارتقاء سطح'}
                  </button>
                </div>
              )}

              {/* History */}
              <div className="pt-2 border-t border-white/10 space-y-2">
                <div className="text-[11px] font-semibold text-slate-300">
                  {isEn ? `Lifecycle History (${selected.history.length})` : `تاریخچه اقدامات (${selected.history.length})`}
                </div>
                <div className="max-h-48 overflow-y-auto space-y-1.5">
                  {[...selected.history].reverse().map((h) => (
                    <div key={h.id} className="p-2 rounded-lg bg-white/5 text-[10px] space-y-0.5">
                      <div className="flex justify-between gap-2 text-slate-300">
                        <span className="font-semibold">{h.action}</span>
                        <span className="text-slate-500">{formatSccTime(h.at, isEn)}</span>
                      </div>
                      <div className="text-slate-400">{h.actorName}</div>
                      {h.note && <div className="text-slate-300">{h.note}</div>}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Escalation Rules Modal */}
      {showRules && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className={`${panel} w-full max-w-xl max-h-[85vh] flex flex-col overflow-hidden`}>
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <h3 className={`text-sm font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                {isEn ? 'Alert Escalation Rules (Reuses Notification Center)' : 'قوانین ارتقاء خودکار هشدار (متصل به سیستم اعلان‌ها)'}
              </h3>
              <button type="button" onClick={() => setShowRules(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  value={newRuleName}
                  onChange={(e) => setNewRuleName(e.target.value)}
                  placeholder={isEn ? 'Rule name...' : 'نام قانون...'}
                  className={`${inputCls} sm:col-span-2`}
                />
                <select value={newRuleSev} onChange={(e) => setNewRuleSev(e.target.value as SccAlertSeverity)} className={inputCls}>
                  <option value="critical">{isEn ? 'Critical' : 'بحرانی'}</option>
                  <option value="high">{isEn ? 'High' : 'بالا'}</option>
                  <option value="medium">{isEn ? 'Medium' : 'متوسط'}</option>
                </select>
                <input
                  type="number"
                  min={1}
                  value={newRuleMinutes}
                  onChange={(e) => setNewRuleMinutes(Number(e.target.value))}
                  placeholder={isEn ? 'Minutes' : 'دقیقه تا ارتقاء'}
                  className={inputCls}
                />
                <button
                  type="button"
                  onClick={handleAddRule}
                  className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-cyan-600 text-white text-xs font-semibold cursor-pointer sm:col-span-2"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {isEn ? 'Add Rule' : 'افزودن قانون'}
                </button>
              </div>
              <div className="space-y-2">
                {rules.map((r) => (
                  <div key={r.id} className="p-3 rounded-lg border border-white/10 bg-white/5 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className={`font-semibold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                        {isEn ? r.nameEn : r.name}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {r.severities.join(', ')} · {r.unacknowledgedAfterMinutes}m → {r.escalateToPriority}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteRule(r.id)}
                      className="text-rose-400 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
