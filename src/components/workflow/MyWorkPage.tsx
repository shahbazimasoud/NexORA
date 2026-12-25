import React, { useEffect, useState, useCallback } from 'react';
import {
  Inbox,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Clock,
  Eye,
  Send,
  Search,
  RefreshCw,
  AlertTriangle,
  Plus,
  X,
  ExternalLink,
  MessageSquare,
  ListTodo,
  UserPlus,
  ArrowUpRight,
  GitPullRequest,
} from 'lucide-react';
import { workflowApi, WfMetadataResponse } from '../../services/workflowApi';
import {
  MyWorkViewKey,
  WfDecisionAction,
  WfMyWorkSummary,
  WfPriority,
  WfTask,
  WfWorkflowInstance,
} from '../../types/workflow';
import { formatPanelDateTime } from '../../utils/dateLocale';
import type { ActiveTab } from '../Sidebar';

interface MyWorkPageProps {
  activeView: MyWorkViewKey;
  onChangeView: (view: MyWorkViewKey) => void;
  onNavigateTab?: (tab: ActiveTab) => void;
  isEn?: boolean;
  isLightMode?: boolean;
}

const MODULE_TAB_MAP: Record<string, ActiveTab> = {
  visitor: 'vam-requests',
  material_movement: 'mov-requests',
  parking: 'prk-operations',
  access_restriction: 'vam-restrictions',
  keys: 'key-operations',
  incident: 'inc-all',
  patrol: 'pat-operations',
  emergency: 'emg-live',
};

const MODULE_LABELS: Record<string, { en: string; fa: string }> = {
  general: { en: 'General', fa: 'عمومی' },
  visitor: { en: 'Visitor', fa: 'مراجعان' },
  material_movement: { en: 'Material Movement', fa: 'ورود و خروج کالا' },
  parking: { en: 'Parking', fa: 'پارکینگ' },
  access_restriction: { en: 'Access Restriction', fa: 'محدودیت تردد' },
  keys: { en: 'Keys', fa: 'کلیدها' },
  incident: { en: 'Incident', fa: 'حوادث' },
  patrol: { en: 'Patrol', fa: 'گشت' },
  emergency: { en: 'Emergency', fa: 'بحران' },
};

const STATUS_META: Record<string, { en: string; fa: string; cls: string }> = {
  draft: { en: 'Draft', fa: 'پیش‌نویس', cls: 'text-slate-400' },
  pending: { en: 'Pending', fa: 'در انتظار', cls: 'text-amber-400' },
  in_review: { en: 'In Review', fa: 'در حال بررسی', cls: 'text-cyan-400' },
  returned: { en: 'Returned', fa: 'برگشت برای اصلاح', cls: 'text-orange-400' },
  approved: { en: 'Approved', fa: 'تایید شده', cls: 'text-emerald-400' },
  rejected: { en: 'Rejected', fa: 'رد شده', cls: 'text-rose-400' },
  cancelled: { en: 'Cancelled', fa: 'لغو شده', cls: 'text-slate-400' },
  withdrawn: { en: 'Withdrawn', fa: 'انصراف', cls: 'text-slate-400' },
  escalated: { en: 'Escalated', fa: 'ارجاع به سطح بالاتر', cls: 'text-purple-400' },
};

export const MyWorkPage: React.FC<MyWorkPageProps> = ({
  activeView,
  onChangeView,
  onNavigateTab,
  isEn = false,
  isLightMode = false,
}) => {
  const [items, setItems] = useState<WfWorkflowInstance[]>([]);
  const [tasks, setTasks] = useState<WfTask[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [summary, setSummary] = useState<WfMyWorkSummary>({
    inboxCount: 0,
    pendingApprovalsCount: 0,
    assignedTasksCount: 0,
    submittedCount: 0,
    completedCount: 0,
    watchingCount: 0,
    overdueCount: 0,
  });
  const [meta, setMeta] = useState<WfMetadataResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [sourceModule, setSourceModule] = useState('');
  const [priority, setPriority] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'submittedAt' | 'dueAt' | 'priority' | 'requestNumber'>('submittedAt');

  // Detail modal
  const [detailInst, setDetailInst] = useState<WfWorkflowInstance | null>(null);
  const [commentText, setCommentText] = useState('');
  const [opStatusInput, setOpStatusInput] = useState('');

  // Action modal
  const [actionModal, setActionModal] = useState<{
    instance: WfWorkflowInstance;
    action: WfDecisionAction;
  } | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [actionTargetUser, setActionTargetUser] = useState('');
  const [acting, setActing] = useState(false);

  // Submit new request modal
  const [submitOpen, setSubmitOpen] = useState(false);
  const [newReq, setNewReq] = useState({
    sourceModule: 'general',
    requestType: 'general_request',
    title: '',
    description: '',
    departmentId: '',
    buildingId: '',
    priority: 'medium' as WfPriority,
  });

  // New task modal
  const [taskOpen, setTaskOpen] = useState(false);
  const [newTask, setNewTask] = useState({ title: '', description: '', assigneeUserId: '', priority: 'medium' as WfPriority });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [res, m] = await Promise.all([
        workflowApi.queryMyWork({
          view: activeView,
          search: search.trim() || undefined,
          sourceModule: sourceModule || undefined,
          priority: priority || undefined,
          overdueOnly: overdueOnly || undefined,
          sortBy,
          sortDir: 'desc',
          page,
          pageSize: 20,
        }),
        meta ? Promise.resolve(meta) : workflowApi.getMetadata(),
      ]);
      setItems(res.items || []);
      setTasks(res.tasks || []);
      setTotal(res.total || 0);
      setSummary(res.summary);
      if (!meta) setMeta(m);
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Failed to load My Work' : 'خطا در بارگذاری صندوق کارهای من'));
    } finally {
      setLoading(false);
    }
  }, [activeView, search, sourceModule, priority, overdueOnly, sortBy, page, isEn, meta]);

  useEffect(() => {
    setPage(1);
  }, [activeView, search, sourceModule, priority, overdueOnly, sortBy]);

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeView, sourceModule, priority, overdueOnly, sortBy, page]);

  const cardCls = isLightMode
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-900/70 border-white/10 text-slate-100';
  const inputCls = isLightMode
    ? 'bg-slate-50 border-slate-300 text-slate-900'
    : 'bg-slate-950/70 border-white/15 text-white';

  const openDetail = async (inst: WfWorkflowInstance) => {
    setDetailInst(inst);
    setOpStatusInput(inst.operationalStatus || '');
    try {
      const res = await workflowApi.getInstance(inst.id);
      setDetailInst(res.instance);
      setOpStatusInput(res.instance.operationalStatus || '');
    } catch {}
  };

  const handleConfirmAction = async () => {
    if (!actionModal) return;
    if (['reject', 'return'].includes(actionModal.action) && !actionReason.trim()) {
      setError(isEn ? 'A reason is required for reject/return.' : 'ثبت دلیل برای رد یا برگشت درخواست الزامی است.');
      return;
    }
    if (['delegate', 'reassign'].includes(actionModal.action) && !actionTargetUser) {
      setError(isEn ? 'Please select a target user.' : 'لطفاً کاربر مقصد را انتخاب کنید.');
      return;
    }
    setActing(true);
    setError('');
    setNotice('');
    try {
      const idemKey = `${actionModal.instance.id}-${actionModal.action}-${Date.now()}`;
      const res = await workflowApi.performAction(actionModal.instance.id, {
        action: actionModal.action,
        reason: actionReason.trim(),
        comment: actionReason.trim(),
        expectedVersion: actionModal.instance.version,
        idempotencyKey: idemKey,
        targetUserId: actionTargetUser || undefined,
      });
      setNotice(
        isEn
          ? `Action "${actionModal.action}" applied to ${res.instance.requestNumber}.`
          : `عملیات «${actionModal.action}» روی درخواست ${res.instance.requestNumber} با موفقیت ثبت شد.`
      );
      setActionModal(null);
      setActionReason('');
      setActionTargetUser('');
      if (detailInst?.id === res.instance.id) setDetailInst(res.instance);
      await loadData();
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Action failed' : 'انجام عملیات با خطا مواجه شد'));
    } finally {
      setActing(false);
    }
  };

  const handleSubmitNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReq.title.trim()) return;
    setActing(true);
    setError('');
    setNotice('');
    try {
      const res = await workflowApi.initiateWorkflow({
        ...newReq,
        departmentId: newReq.departmentId || null,
        buildingId: newReq.buildingId || null,
      });
      setNotice(
        isEn
          ? `Submitted ${res.instance.requestNumber} into workflow (${res.instance.stages.length} stage(s)).`
          : `درخواست ${res.instance.requestNumber} با ${res.instance.stages.length} مرحله ثبت شد.`
      );
      setSubmitOpen(false);
      setNewReq({ sourceModule: 'general', requestType: 'general_request', title: '', description: '', departmentId: '', buildingId: '', priority: 'medium' });
      onChangeView('submitted');
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed to submit');
    } finally {
      setActing(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.title.trim() || !newTask.assigneeUserId) return;
    setActing(true);
    setError('');
    try {
      await workflowApi.createTask(newTask);
      setTaskOpen(false);
      setNewTask({ title: '', description: '', assigneeUserId: '', priority: 'medium' });
      setNotice(isEn ? 'Task created.' : 'وظیفه ثبت شد.');
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed');
    } finally {
      setActing(false);
    }
  };

  const handleAddComment = async () => {
    if (!detailInst || !commentText.trim()) return;
    try {
      const res = await workflowApi.performAction(detailInst.id, { action: 'comment', comment: commentText.trim() });
      setDetailInst(res.instance);
      setCommentText('');
    } catch (err: any) {
      setError(err?.message || 'Failed');
    }
  };

  const handleUpdateOpStatus = async () => {
    if (!detailInst || !opStatusInput.trim()) return;
    try {
      const res = await workflowApi.updateOperationalStatus(detailInst.id, opStatusInput.trim());
      setDetailInst(res.instance);
      setNotice(
        isEn
          ? `Operational status updated to "${res.instance.operationalStatus}" (workflow status remains "${res.instance.workflowStatus}").`
          : `وضعیت عملیاتی به «${res.instance.operationalStatus}» تغییر کرد (وضعیت گردش کار مستقل و برابر «${res.instance.workflowStatus}» باقی ماند).`
      );
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed');
    }
  };

  const viewTabs: Array<{ id: MyWorkViewKey; en: string; fa: string; count: number; icon: any }> = [
    { id: 'inbox', en: 'Inbox', fa: 'صندوق ورودی', count: summary.inboxCount, icon: Inbox },
    { id: 'pending', en: 'Pending Approvals', fa: 'در انتظار تایید من', count: summary.pendingApprovalsCount, icon: Clock },
    { id: 'tasks', en: 'My Tasks', fa: 'وظایف من', count: summary.assignedTasksCount, icon: ListTodo },
    { id: 'submitted', en: 'Submitted by Me', fa: 'درخواست‌های من', count: summary.submittedCount, icon: Send },
    { id: 'completed', en: 'Completed / History', fa: 'تکمیل‌شده / تاریخچه', count: summary.completedCount, icon: CheckCircle2 },
    { id: 'watching', en: 'Watching (Read-Only)', fa: 'مشاهده / در جریان', count: summary.watchingCount, icon: Eye },
  ];

  const totalPages = Math.max(1, Math.ceil(total / 20));

  return (
    <div className="space-y-4 p-4 sm:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold flex items-center gap-2">
            <Inbox className="w-5 h-5 text-cyan-400" />
            <span>{isEn ? 'My Work — Unified Inbox' : 'کارهای من — صندوق یکپارچه'}</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {isEn
              ? 'Centralized queue separating actionable approvals from read-only watching items.'
              : 'صندوق متمرکز با تفکیک دقیق موارد نیازمند اقدام از موارد فقط خواندنی (در جریان).'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTaskOpen(true)}
            className="px-3 py-1.5 rounded-lg border border-white/15 hover:bg-white/5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <ListTodo className="w-3.5 h-3.5 text-amber-400" />
            {isEn ? 'New Task' : 'وظیفه جدید'}
          </button>
          <button
            type="button"
            onClick={() => setSubmitOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {isEn ? 'Submit Request' : 'ثبت درخواست'}
          </button>
          <button
            type="button"
            onClick={loadData}
            className="p-2 rounded-lg border border-white/10 text-slate-300 hover:bg-white/5 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* View Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {viewTabs.map((vt) => {
          const Icon = vt.icon;
          const active = activeView === vt.id;
          return (
            <button
              key={vt.id}
              type="button"
              onClick={() => onChangeView(vt.id)}
              className={`p-2.5 rounded-xl border text-start transition cursor-pointer ${
                active
                  ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-200'
                  : cardCls + ' hover:bg-white/5'
              }`}
            >
              <div className="flex items-center justify-between">
                <Icon className={`w-4 h-4 ${active ? 'text-cyan-400' : 'text-slate-400'}`} />
                <span className="text-sm font-bold font-mono">{vt.count}</span>
              </div>
              <div className="text-[11px] font-semibold mt-1.5 truncate">{isEn ? vt.en : vt.fa}</div>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Filters */}
      {activeView !== 'tasks' && (
        <div className={`rounded-xl border p-3 flex flex-wrap items-center gap-2 ${cardCls}`}>
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') loadData(); }}
              placeholder={isEn ? 'Search request #, title, requester...' : 'جستجو شماره، عنوان یا درخواست‌کننده...'}
              className={`w-full ps-8 pe-3 py-1.5 rounded-lg border text-xs ${inputCls}`}
            />
          </div>
          <select value={sourceModule} onChange={(e) => setSourceModule(e.target.value)} className={`px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`}>
            <option value="">{isEn ? 'All Modules' : 'همه ماژول‌ها'}</option>
            {Object.entries(MODULE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{isEn ? v.en : v.fa}</option>
            ))}
          </select>
          <select value={priority} onChange={(e) => setPriority(e.target.value)} className={`px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`}>
            <option value="">{isEn ? 'All Priorities' : 'همه اولویت‌ها'}</option>
            <option value="low">{isEn ? 'Low' : 'کم'}</option>
            <option value="medium">{isEn ? 'Medium' : 'متوسط'}</option>
            <option value="high">{isEn ? 'High' : 'بالا'}</option>
            <option value="critical">{isEn ? 'Critical' : 'بحرانی'}</option>
          </select>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value as any)} className={`px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`}>
            <option value="submittedAt">{isEn ? 'Sort: Submitted' : 'مرتب‌سازی: تاریخ ثبت'}</option>
            <option value="dueAt">{isEn ? 'Sort: Due Date' : 'مرتب‌سازی: سررسید SLA'}</option>
            <option value="priority">{isEn ? 'Sort: Priority' : 'مرتب‌سازی: اولویت'}</option>
            <option value="requestNumber">{isEn ? 'Sort: Request #' : 'مرتب‌سازی: شماره'}</option>
          </select>
          <label className="flex items-center gap-1.5 text-xs cursor-pointer px-2">
            <input type="checkbox" checked={overdueOnly} onChange={(e) => setOverdueOnly(e.target.checked)} className="accent-rose-500" />
            <span className="text-rose-400">{isEn ? `Overdue (${summary.overdueCount})` : `تاخیردار (${summary.overdueCount})`}</span>
          </label>
        </div>
      )}

      {/* TASKS VIEW */}
      {activeView === 'tasks' ? (
        <div className={`rounded-xl border overflow-hidden ${cardCls}`}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className={isLightMode ? 'bg-slate-100 text-slate-600' : 'bg-slate-950/60 text-slate-400'}>
                <tr>
                  <th className="p-3 text-start">{isEn ? 'Task' : 'وظیفه'}</th>
                  <th className="p-3 text-start">{isEn ? 'Module' : 'ماژول'}</th>
                  <th className="p-3 text-start">{isEn ? 'Assignee' : 'مسئول'}</th>
                  <th className="p-3 text-start">{isEn ? 'Priority' : 'اولویت'}</th>
                  <th className="p-3 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
                  <th className="p-3 text-end">{isEn ? 'Action' : 'عملیات'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {tasks.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-400">
                      {isEn ? 'No tasks assigned.' : 'وظیفه‌ای ثبت نشده است.'}
                    </td>
                  </tr>
                ) : (
                  tasks.map((t) => (
                    <tr key={t.id} className="hover:bg-white/5">
                      <td className="p-3 font-semibold">{t.title}</td>
                      <td className="p-3 text-[11px]">{t.sourceModule}</td>
                      <td className="p-3 text-[11px]">{t.assigneeDisplayName}</td>
                      <td className="p-3 text-[11px] uppercase">{t.priority}</td>
                      <td className="p-3 text-[11px]">{t.status === 'completed' ? (isEn ? 'Completed' : 'تکمیل‌شده') : (isEn ? 'Open' : 'باز')}</td>
                      <td className="p-3 text-end">
                        {t.status !== 'completed' && (
                          <button
                            type="button"
                            onClick={async () => { await workflowApi.completeTask(t.id); loadData(); }}
                            className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] cursor-pointer"
                          >
                            {isEn ? 'Complete' : 'تکمیل'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* WORKFLOW ITEMS TABLE */
        <div className={`rounded-xl border overflow-hidden ${cardCls}`}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className={isLightMode ? 'bg-slate-100 text-slate-600' : 'bg-slate-950/60 text-slate-400'}>
                <tr>
                  <th className="p-3 text-start">{isEn ? 'Request #' : 'شماره'}</th>
                  <th className="p-3 text-start">{isEn ? 'Title / Module' : 'عنوان / ماژول'}</th>
                  <th className="p-3 text-start">{isEn ? 'Requester / Dept' : 'درخواست‌کننده / واحد'}</th>
                  <th className="p-3 text-start">{isEn ? 'Stage' : 'مرحله فعلی'}</th>
                  <th className="p-3 text-start">{isEn ? 'Workflow / Operational' : 'وضعیت تایید / عملیاتی'}</th>
                  <th className="p-3 text-start">{isEn ? 'SLA' : 'سررسید SLA'}</th>
                  <th className="p-3 text-end">{isEn ? 'Actions' : 'عملیات'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">
                      {isEn ? 'No workflow items in this view.' : 'موردی در این بخش یافت نشد.'}
                    </td>
                  </tr>
                ) : (
                  items.map((inst) => {
                    const st = STATUS_META[inst.workflowStatus] || { en: inst.workflowStatus, fa: inst.workflowStatus, cls: 'text-slate-300' };
                    const curStage = inst.stages.find((s) => s.order === inst.currentStageOrder);
                    const mod = MODULE_LABELS[inst.sourceModule];
                    return (
                      <tr key={inst.id} className="hover:bg-white/5">
                        <td className="p-3 font-mono text-[11px] font-semibold text-cyan-400 whitespace-nowrap">
                          {inst.requestNumber}
                          <div className="text-[10px] text-slate-500">{inst.priority}</div>
                        </td>
                        <td className="p-3 max-w-[260px]">
                          <button type="button" onClick={() => openDetail(inst)} className="font-semibold hover:text-cyan-300 text-start truncate block w-full cursor-pointer">
                            {inst.title}
                          </button>
                          <div className="text-[10px] text-slate-400">{mod ? (isEn ? mod.en : mod.fa) : inst.sourceModule} · {inst.requestType}</div>
                        </td>
                        <td className="p-3 text-[11px]">
                          <div>{inst.requesterDisplayName}</div>
                          <div className="text-[10px] text-slate-400">{inst.requesterDepartmentName || '—'}</div>
                        </td>
                        <td className="p-3 text-[11px]">
                          {curStage ? `${curStage.order}/${inst.stages.length} · ${isEn ? curStage.nameEn : curStage.nameFa}` : '—'}
                        </td>
                        <td className="p-3 text-[11px]">
                          <div className={`font-semibold ${st.cls}`}>{isEn ? st.en : st.fa}</div>
                          <div className="text-[10px] text-slate-400 font-mono">{inst.operationalStatus}</div>
                        </td>
                        <td className="p-3 text-[10px] whitespace-nowrap">
                          <span className={inst.slaStatus === 'overdue' ? 'text-rose-400 font-bold' : inst.slaStatus === 'at_risk' ? 'text-amber-400' : 'text-slate-400'}>
                            {inst.slaStatus === 'overdue' ? (isEn ? 'OVERDUE' : 'تاخیردار') : inst.slaStatus === 'at_risk' ? (isEn ? 'AT RISK' : 'نزدیک سررسید') : (isEn ? 'On Track' : 'مطابق برنامه')}
                          </span>
                          {inst.dueAt && <div className="text-slate-500">{formatPanelDateTime(inst.dueAt, isEn ? 'en' : 'fa')}</div>}
                        </td>
                        <td className="p-3 text-end whitespace-nowrap space-x-1 space-x-reverse">
                          <button type="button" onClick={() => openDetail(inst)} className="p-1.5 rounded border border-white/10 text-slate-300 hover:bg-white/5 cursor-pointer" title={isEn ? 'View Details' : 'جزئیات'}>
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {inst.canApprove && (
                            <>
                              <button
                                type="button"
                                onClick={() => { setActionModal({ instance: inst, action: 'approve' }); setActionReason(''); }}
                                className="px-2 py-1 rounded bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-[11px] font-semibold cursor-pointer"
                              >
                                {isEn ? 'Approve' : 'تایید'}
                              </button>
                              <button
                                type="button"
                                onClick={() => { setActionModal({ instance: inst, action: 'reject' }); setActionReason(''); }}
                                className="px-2 py-1 rounded bg-rose-600/20 border border-rose-500/40 text-rose-300 text-[11px] font-semibold cursor-pointer"
                              >
                                {isEn ? 'Reject' : 'رد'}
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div className="p-3 border-t border-white/10 flex items-center justify-between text-xs">
              <span className="text-slate-400">{isEn ? `Page ${page} of ${totalPages} (${total} total)` : `صفحه ${page} از ${totalPages} (مجموع ${total})`}</span>
              <div className="flex gap-1.5">
                <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-2.5 py-1 rounded border border-white/10 disabled:opacity-40 cursor-pointer">{isEn ? 'Prev' : 'قبلی'}</button>
                <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="px-2.5 py-1 rounded border border-white/10 disabled:opacity-40 cursor-pointer">{isEn ? 'Next' : 'بعدی'}</button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* UNIFIED DETAIL MODAL */}
      {detailInst && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6">
          <div className={`w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl border p-5 space-y-4 ${cardCls}`}>
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <div className="font-mono text-xs text-cyan-400 font-semibold">{detailInst.requestNumber} · v{detailInst.snapshot.policyVersion}/{detailInst.snapshot.workflowVersionNumber}</div>
                <h2 className="text-base font-bold mt-0.5">{detailInst.title}</h2>
                <div className="text-[11px] text-slate-400 mt-1">
                  {detailInst.requesterDisplayName} · {detailInst.requesterDepartmentName || '—'} · {formatPanelDateTime(detailInst.submittedAt, isEn ? 'en' : 'fa')}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {MODULE_TAB_MAP[detailInst.sourceModule] && onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateTab(MODULE_TAB_MAP[detailInst.sourceModule]);
                      setDetailInst(null);
                    }}
                    className="px-2.5 py-1 rounded-lg border border-cyan-500/30 text-cyan-300 text-[11px] flex items-center gap-1 cursor-pointer"
                  >
                    <ExternalLink className="w-3 h-3" />
                    {isEn ? 'Open Source Module' : 'باز کردن ماژول مبدأ'}
                  </button>
                )}
                <button type="button" onClick={() => setDetailInst(null)} className="p-1.5 rounded-lg border border-white/10 cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
            </div>

            {/* Dual Status Separation Banner */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl border border-indigo-500/30 bg-indigo-500/10">
                <div className="text-[10px] text-indigo-300">{isEn ? 'Approval Workflow Status' : 'وضعیت فرآیند تایید'}</div>
                <div className="text-sm font-bold mt-0.5">{STATUS_META[detailInst.workflowStatus]?.[isEn ? 'en' : 'fa'] || detailInst.workflowStatus}</div>
              </div>
              <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 space-y-1.5">
                <div className="text-[10px] text-amber-300">{isEn ? 'Operational / Execution Status (Independent)' : 'وضعیت عملیاتی / اجرایی (مستقل از تایید)'}</div>
                <div className="flex items-center gap-2">
                  <input value={opStatusInput} onChange={(e) => setOpStatusInput(e.target.value)} className={`flex-1 px-2 py-1 rounded border text-xs font-mono ${inputCls}`} />
                  <button type="button" onClick={handleUpdateOpStatus} className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white text-[11px] cursor-pointer">
                    {isEn ? 'Update' : 'ثبت'}
                  </button>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap gap-2">
              {detailInst.canApprove && (
                <>
                  <button onClick={() => { setActionModal({ instance: detailInst, action: 'approve' }); setActionReason(''); }} className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"><CheckCircle2 className="w-3.5 h-3.5" /> {isEn ? 'Approve' : 'تایید'}</button>
                  <button onClick={() => { setActionModal({ instance: detailInst, action: 'reject' }); setActionReason(''); }} className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"><XCircle className="w-3.5 h-3.5" /> {isEn ? 'Reject' : 'رد'}</button>
                  <button onClick={() => { setActionModal({ instance: detailInst, action: 'return' }); setActionReason(''); }} className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"><RotateCcw className="w-3.5 h-3.5" /> {isEn ? 'Return' : 'برگشت برای اصلاح'}</button>
                  <button onClick={() => { setActionModal({ instance: detailInst, action: 'delegate' }); setActionReason(''); }} className="px-3 py-1.5 rounded-lg border border-cyan-500/40 text-cyan-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"><UserPlus className="w-3.5 h-3.5" /> {isEn ? 'Delegate' : 'تفویض'}</button>
                </>
              )}
              {detailInst.canWithdraw && detailInst.workflowStatus === 'returned' && (
                <button onClick={() => { setActionModal({ instance: detailInst, action: 'resubmit' }); setActionReason(''); }} className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"><GitPullRequest className="w-3.5 h-3.5" /> {isEn ? 'Resubmit' : 'ارسال مجدد'}</button>
              )}
              {(detailInst.canReassign || detailInst.canEscalate) && ['pending', 'in_review'].includes(detailInst.workflowStatus) && (
                <>
                  {detailInst.canReassign && (
                    <button onClick={() => { setActionModal({ instance: detailInst, action: 'reassign' }); setActionReason(''); }} className="px-3 py-1.5 rounded-lg border border-purple-500/40 text-purple-300 text-xs font-semibold cursor-pointer">{isEn ? 'Reassign' : 'تغییر تاییدکننده'}</button>
                  )}
                  {detailInst.canEscalate && (
                    <button onClick={() => { setActionModal({ instance: detailInst, action: 'escalate' }); setActionReason(''); }} className="px-3 py-1.5 rounded-lg border border-amber-500/40 text-amber-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"><ArrowUpRight className="w-3.5 h-3.5" /> {isEn ? 'Escalate' : 'ارجاع به سطح بالاتر'}</button>
                  )}
                </>
              )}
            </div>

            {/* Stages Timeline */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-300">{isEn ? 'Approval Stages (Immutable Snapshot)' : 'مراحل تایید (اسنپ‌شات غیرقابل تغییر)'}</div>
              <div className="space-y-2">
                {detailInst.stages.map((st) => (
                  <div key={st.id} className={`p-3 rounded-xl border text-xs ${st.status === 'active' ? 'border-cyan-500/40 bg-cyan-500/10' : st.status === 'approved' ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-white/10 bg-slate-950/30'}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">{st.order}. {isEn ? st.nameEn : st.nameFa} <span className="text-[10px] font-mono text-slate-400">({st.mode} · {st.approvalsReceived}/{st.approvalsRequired})</span></span>
                      <span className="text-[10px] font-mono uppercase">{st.status}</span>
                    </div>
                    {st.assignments.length > 0 && (
                      <div className="flex flex-wrap gap-2 mt-1.5 text-[10px] text-slate-300">
                        {st.assignments.map((a) => (
                          <span key={a.id} className="px-2 py-0.5 rounded bg-black/25 border border-white/10">
                            {a.assigneeDisplayName} ({a.status})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Immutable Decision History & Comments */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-300">{isEn ? 'Decision & Audit Trail' : 'تاریخچه تصمیمات و رویدادها'}</div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {detailInst.decisions.map((d) => (
                  <div key={d.id} className="p-2 rounded-lg border border-white/5 bg-slate-950/40 text-[11px] flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-cyan-400 uppercase me-2">[{d.action}]</span>
                      <span className="font-semibold">{d.actorDisplayName}</span>
                      {(d.reason || d.comment) && <span className="ms-2 text-slate-300">— {d.reason || d.comment}</span>}
                    </div>
                    <span className="text-[10px] text-slate-500">{formatPanelDateTime(d.createdAt, isEn ? 'en' : 'fa')}</span>
                  </div>
                ))}
              </div>
              <div className="flex gap-2 pt-1">
                <input
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder={isEn ? 'Add a comment...' : 'افزودن یادداشت...'}
                  className={`flex-1 px-3 py-1.5 rounded-lg border text-xs ${inputCls}`}
                />
                <button type="button" onClick={handleAddComment} className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs flex items-center gap-1 cursor-pointer">
                  <MessageSquare className="w-3.5 h-3.5" />
                  {isEn ? 'Post' : 'ارسال'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ACTION MODAL */}
      {actionModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4">
          <div className={`w-full max-w-md rounded-2xl border p-5 space-y-3 ${cardCls}`}>
            <h3 className="text-sm font-bold uppercase">{actionModal.action} — {actionModal.instance.requestNumber}</h3>
            {['delegate', 'reassign'].includes(actionModal.action) && (
              <select value={actionTargetUser} onChange={(e) => setActionTargetUser(e.target.value)} className={`w-full px-3 py-2 rounded-lg border text-xs ${inputCls}`}>
                <option value="">{isEn ? '-- Select Target User --' : '-- انتخاب کاربر مقصد --'}</option>
                {(meta?.users || []).map((u) => (
                  <option key={u.userId} value={u.userId}>{u.displayName} ({u.username})</option>
                ))}
              </select>
            )}
            <textarea
              rows={3}
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              placeholder={['reject', 'return'].includes(actionModal.action) ? (isEn ? 'Reason (required)...' : 'دلیل (الزامی)...') : (isEn ? 'Comment (optional)...' : 'توضیحات (اختیاری)...')}
              className={`w-full px-3 py-2 rounded-lg border text-xs ${inputCls}`}
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setActionModal(null)} className="px-3 py-1.5 rounded-lg border border-white/15 text-xs cursor-pointer">{isEn ? 'Cancel' : 'انصراف'}</button>
              <button disabled={acting} onClick={handleConfirmAction} className="px-4 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer">
                {isEn ? 'Confirm' : 'تایید و ثبت'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUBMIT REQUEST MODAL */}
      {submitOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form onSubmit={handleSubmitNew} className={`w-full max-w-lg rounded-2xl border p-5 space-y-3 ${cardCls}`}>
            <h3 className="text-sm font-bold">{isEn ? 'Submit Workflow Request' : 'ثبت درخواست جدید در گردش کار'}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <select value={newReq.sourceModule} onChange={(e) => setNewReq({ ...newReq, sourceModule: e.target.value })} className={`px-2.5 py-1.5 rounded-lg border ${inputCls}`}>
                {Object.entries(MODULE_LABELS).map(([k, v]) => <option key={k} value={k}>{isEn ? v.en : v.fa}</option>)}
              </select>
              <input value={newReq.requestType} onChange={(e) => setNewReq({ ...newReq, requestType: e.target.value })} placeholder="requestType" className={`px-2.5 py-1.5 rounded-lg border font-mono ${inputCls}`} />
              <select value={newReq.departmentId} onChange={(e) => setNewReq({ ...newReq, departmentId: e.target.value })} className={`px-2.5 py-1.5 rounded-lg border ${inputCls}`}>
                <option value="">{isEn ? 'My Department' : 'دپارتمان من'}</option>
                {(meta?.departments || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <select value={newReq.priority} onChange={(e) => setNewReq({ ...newReq, priority: e.target.value as WfPriority })} className={`px-2.5 py-1.5 rounded-lg border ${inputCls}`}>
                <option value="low">{isEn ? 'Low' : 'کم'}</option>
                <option value="medium">{isEn ? 'Medium' : 'متوسط'}</option>
                <option value="high">{isEn ? 'High' : 'بالا'}</option>
                <option value="critical">{isEn ? 'Critical' : 'بحرانی'}</option>
              </select>
            </div>
            <input required value={newReq.title} onChange={(e) => setNewReq({ ...newReq, title: e.target.value })} placeholder={isEn ? 'Request Title *' : 'عنوان درخواست *'} className={`w-full px-3 py-2 rounded-lg border text-xs ${inputCls}`} />
            <textarea rows={3} value={newReq.description} onChange={(e) => setNewReq({ ...newReq, description: e.target.value })} placeholder={isEn ? 'Details...' : 'توضیحات...'} className={`w-full px-3 py-2 rounded-lg border text-xs ${inputCls}`} />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSubmitOpen(false)} className="px-3 py-1.5 rounded-lg border border-white/15 text-xs cursor-pointer">{isEn ? 'Cancel' : 'انصراف'}</button>
              <button type="submit" disabled={acting} className="px-4 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer">{isEn ? 'Submit' : 'ثبت درخواست'}</button>
            </div>
          </form>
        </div>
      )}

      {/* CREATE TASK MODAL */}
      {taskOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form onSubmit={handleCreateTask} className={`w-full max-w-md rounded-2xl border p-5 space-y-3 ${cardCls}`}>
            <h3 className="text-sm font-bold">{isEn ? 'Create Task' : 'ثبت وظیفه جدید'}</h3>
            <input required value={newTask.title} onChange={(e) => setNewTask({ ...newTask, title: e.target.value })} placeholder={isEn ? 'Task title *' : 'عنوان وظیفه *'} className={`w-full px-3 py-2 rounded-lg border text-xs ${inputCls}`} />
            <select required value={newTask.assigneeUserId} onChange={(e) => setNewTask({ ...newTask, assigneeUserId: e.target.value })} className={`w-full px-3 py-2 rounded-lg border text-xs ${inputCls}`}>
              <option value="">{isEn ? '-- Select Assignee --' : '-- انتخاب مسئول --'}</option>
              {(meta?.users || []).map((u) => <option key={u.userId} value={u.userId}>{u.displayName} ({u.username})</option>)}
            </select>
            <textarea rows={2} value={newTask.description} onChange={(e) => setNewTask({ ...newTask, description: e.target.value })} placeholder={isEn ? 'Description...' : 'توضیحات...'} className={`w-full px-3 py-2 rounded-lg border text-xs ${inputCls}`} />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setTaskOpen(false)} className="px-3 py-1.5 rounded-lg border border-white/15 text-xs cursor-pointer">{isEn ? 'Cancel' : 'انصراف'}</button>
              <button type="submit" disabled={acting} className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold cursor-pointer">{isEn ? 'Create' : 'ایجاد'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
