import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertOctagon,
  Archive,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Edit3,
  FileSearch,
  History,
  Link2,
  Lock,
  Paperclip,
  Plus,
  RefreshCw,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import {
  IncAssignment,
  IncCorrectiveAction,
  IncEvidenceItem,
  IncIncident,
  IncInvestigationEntry,
  IncLogbookEntry,
  IncMetadata,
  IncStatus,
  IncStatusHistory,
  IncTimelineEvent,
} from '../../types/incident';
import {
  addEvidenceApi,
  addInvestigationApi,
  archiveEvidenceApi,
  fetchIncidentDetails,
  fetchIncMetadata,
  updateIncActionApi,
} from '../../services/incidentApi';
import {
  IncBadge,
  incInputClass,
  incPanelClass,
  INC_ACTION_STATUS_META,
  INC_PRIORITY_META,
  INC_SEVERITY_META,
  INC_STATUS_META,
  SOURCE_LABELS,
} from './IncShared';
import {
  CorrectiveActionModal,
  IncidentAssignModal,
  IncidentFormModal,
  IncidentStatusModal,
} from './IncModals';
import { formatPanelDate, formatPanelDateTime, formatPanelTimeString } from '../../utils/dateLocale';

type DetailTab = 'overview' | 'timeline' | 'investigation' | 'actions' | 'evidence' | 'related' | 'closure';

export const IncDetailPage: React.FC<{
  incidentId: string;
  isEn: boolean;
  isLightMode: boolean;
  onBack: () => void;
}> = ({ incidentId, isEn, isLightMode, onBack }) => {
  const [metadata, setMetadata] = useState<IncMetadata | null>(null);
  const [incident, setIncident] = useState<IncIncident | null>(null);
  const [assignments, setAssignments] = useState<IncAssignment[]>([]);
  const [statusHistory, setStatusHistory] = useState<IncStatusHistory[]>([]);
  const [timeline, setTimeline] = useState<IncTimelineEvent[]>([]);
  const [investigations, setInvestigations] = useState<IncInvestigationEntry[]>([]);
  const [evidence, setEvidence] = useState<IncEvidenceItem[]>([]);
  const [actions, setActions] = useState<IncCorrectiveAction[]>([]);
  const [linkedLogbook, setLinkedLogbook] = useState<IncLogbookEntry[]>([]);
  const [allowedTransitions, setAllowedTransitions] = useState<IncStatus[]>([]);
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modals
  const [showEdit, setShowEdit] = useState(false);
  const [showAssign, setShowAssign] = useState(false);
  const [targetStatus, setTargetStatus] = useState<IncStatus | null>(null);
  const [showAddAction, setShowAddAction] = useState(false);

  // Investigation form
  const [invType, setInvType] = useState<'note' | 'witness_statement' | 'finding' | 'suspected_cause'>('note');
  const [invTitle, setInvTitle] = useState('');
  const [invContent, setInvContent] = useState('');
  const [invConf, setInvConf] = useState(false);
  const [invSaving, setInvSaving] = useState(false);

  // Evidence form
  const [evTitle, setEvTitle] = useState('');
  const [evType, setEvType] = useState<'document' | 'image' | 'video_ref' | 'other'>('document');
  const [evFileName, setEvFileName] = useState('');
  const [evFileRef, setEvFileRef] = useState('');
  const [evDesc, setEvDesc] = useState('');
  const [evConf, setEvConf] = useState(false);
  const [evSaving, setEvSaving] = useState(false);
  const [archiveConfirmId, setArchiveConfirmId] = useState<string | null>(null);

  // Action completion inline state
  const [completingActionId, setCompletingActionId] = useState<string | null>(null);
  const [completionNote, setCompletionNote] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [metaRes, detRes] = await Promise.all([
        fetchIncMetadata(),
        fetchIncidentDetails(incidentId),
      ]);
      setMetadata(metaRes);
      setIncident(detRes.incident);
      setAssignments(detRes.assignments || []);
      setStatusHistory(detRes.statusHistory || []);
      setTimeline(detRes.timeline || []);
      setInvestigations(detRes.investigations || []);
      setEvidence(detRes.evidence || []);
      setActions(detRes.actions || []);
      setLinkedLogbook(detRes.linkedLogbookEntries || []);
      setAllowedTransitions(detRes.allowedTransitions || []);
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Failed loading incident details.' : 'خطا در دریافت جزئیات حادثه.'));
    } finally {
      setLoading(false);
    }
  }, [incidentId, isEn]);

  useEffect(() => {
    void load();
  }, [load]);

  const panelCls = incPanelClass(isLightMode);
  const inputCls = incInputClass(isLightMode);
  const perms = metadata?.permissions || ({} as Record<string, boolean>);

  const handleAddInvestigation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invContent.trim()) return;
    setInvSaving(true);
    setError(null);
    try {
      await addInvestigationApi(incidentId, {
        entryType: invType,
        title: invTitle.trim() || undefined,
        content: invContent.trim(),
        isConfidential: invConf,
      });
      setInvTitle('');
      setInvContent('');
      setInvConf(false);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed adding investigation entry');
    } finally {
      setInvSaving(false);
    }
  };

  const handleAddEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    setEvSaving(true);
    setError(null);
    try {
      await addEvidenceApi(incidentId, {
        title: evTitle.trim(),
        evidenceType: evType,
        fileName: evFileName.trim() || undefined,
        fileRef: evFileRef.trim() || undefined,
        description: evDesc.trim() || undefined,
        isConfidential: evConf,
      });
      setEvTitle('');
      setEvFileName('');
      setEvFileRef('');
      setEvDesc('');
      setEvConf(false);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed adding evidence');
    } finally {
      setEvSaving(false);
    }
  };

  const handleArchiveEvidence = async (id: string) => {
    setError(null);
    try {
      await archiveEvidenceApi(id);
      setArchiveConfirmId(null);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed archiving evidence');
    }
  };

  const handleCompleteAction = async (actionId: string) => {
    try {
      await updateIncActionApi(actionId, {
        status: 'completed',
        completionEvidence: completionNote.trim() || undefined,
      });
      setCompletingActionId(null);
      setCompletionNote('');
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed updating action');
    }
  };

  const handleVerifyAction = async (actionId: string) => {
    try {
      await updateIncActionApi(actionId, { reviewResult: isEn ? 'Verified by reviewer' : 'تاییدشده توسط ناظر' });
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed reviewing action');
    }
  };

  const mandatoryOpenActionsCount = actions.filter(
    (a) => a.isMandatory && !['completed', 'cancelled'].includes(a.status)
  ).length;

  const tabs: Array<{ id: DetailTab; en: string; fa: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', en: 'Overview', fa: 'نمای کلی', icon: AlertOctagon },
    { id: 'timeline', en: 'Timeline', fa: 'خط زمانی', icon: History },
    { id: 'investigation', en: 'Investigation', fa: 'بررسی و تحقیقات', icon: FileSearch },
    { id: 'actions', en: `Actions (${actions.length})`, fa: `اقدامات (${actions.length})`, icon: ClipboardList },
    { id: 'evidence', en: `Evidence (${evidence.length})`, fa: `شواهد و ضمائم (${evidence.length})`, icon: Paperclip },
    { id: 'related', en: 'Related Records', fa: 'سوابق مرتبط', icon: Link2 },
    { id: 'closure', en: 'Closure Info', fa: 'اطلاعات بستن حادثه', icon: CheckCircle2 },
  ];

  const kindColor: Record<string, string> = {
    operational: 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300',
    status_change: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
    administrative: 'border-indigo-500/40 bg-indigo-500/10 text-indigo-300',
    system: 'border-slate-500/40 bg-slate-500/10 text-slate-300',
  };

  if (loading && !incident) {
    return (
      <div className="p-8 text-center text-xs text-slate-400">
        {isEn ? 'Loading incident details...' : 'در حال بارگذاری جزئیات حادثه...'}
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-5 md:p-6 space-y-4 max-w-[1600px] mx-auto animate-fadeIn">
      {/* Header */}
      <div className={`p-5 rounded-2xl ${panelCls} space-y-4`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 cursor-pointer shrink-0"
              aria-label={isEn ? 'Back' : 'بازگشت'}
            >
              {isEn ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-amber-400 font-bold">{incident?.referenceCode}</span>
                {incident && <IncBadge value={incident.status} map={INC_STATUS_META} isEn={isEn} />}
                {incident && <IncBadge value={incident.severity} map={INC_SEVERITY_META} isEn={isEn} />}
                {incident && <IncBadge value={incident.priority} map={INC_PRIORITY_META} isEn={isEn} />}
                {incident?.confidentiality === 'confidential' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold">
                    <Lock className="w-3 h-3" />
                    {isEn ? 'Confidential' : 'محرمانه'}
                  </span>
                )}
              </div>
              <h1 className="text-lg font-bold mt-1 truncate">
                {incident?.isRedacted ? (isEn ? '[Restricted Incident]' : '[حادثه محرمانه]') : incident?.title}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={load}
              className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{isEn ? 'Refresh' : 'بروزرسانی'}</span>
            </button>
            {perms['incident.edit'] && incident && !incident.isRedacted && (
              <button
                type="button"
                onClick={() => setShowEdit(true)}
                className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 text-cyan-400" />
                <span>{isEn ? 'Edit' : 'ویرایش'}</span>
              </button>
            )}
            {(perms['incident.assign'] || perms['incident.reassign']) && incident && !incident.isRedacted && (
              <button
                type="button"
                onClick={() => setShowAssign(true)}
                className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>{incident.assignedToUserId ? (isEn ? 'Reassign' : 'تغییر مسئول') : (isEn ? 'Assign' : 'ارجاع')}</span>
              </button>
            )}
            {perms['incident.action.create'] && incident && (
              <button
                type="button"
                onClick={() => setShowAddAction(true)}
                className="px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isEn ? 'Add Action' : 'افزودن اقدام'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Controlled Status Transition Bar */}
        {allowedTransitions.length > 0 && !incident?.isRedacted && (
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/10">
            <span className="text-[11px] font-semibold text-slate-400 me-1">
              {isEn ? 'Transition Status:' : 'تغییر وضعیت به:'}
            </span>
            {allowedTransitions.map((st) => {
              const label = INC_STATUS_META[st];
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setTargetStatus(st)}
                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-emerald-500/20 border border-white/10 hover:border-emerald-500/40 text-[11px] font-semibold transition cursor-pointer"
                >
                  {label ? (isEn ? label.en : label.fa) : st}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{error}</div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition cursor-pointer ${
                active
                  ? 'bg-indigo-600/25 border-indigo-500/40 text-white'
                  : isLightMode
                  ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  : 'bg-slate-900/60 border-white/10 text-slate-300 hover:bg-white/5'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{isEn ? tab.en : tab.fa}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className={`p-5 rounded-2xl ${panelCls}`}>
        {activeTab === 'overview' && incident && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 space-y-4">
              <div>
                <h3 className="text-xs font-bold text-slate-400 mb-1">{isEn ? 'Description' : 'شرح حادثه'}</h3>
                <p className="text-sm whitespace-pre-wrap leading-relaxed">
                  {incident.isRedacted
                    ? (isEn ? 'You do not have permission to view confidential details of this incident.' : 'شما دسترسی مشاهده جزئیات محرمانه این حادثه را ندارید.')
                    : incident.description}
                </p>
              </div>
              {incident.priorityOverrideReason && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs">
                  <span className="font-bold text-amber-300">{isEn ? 'Priority Override Reason: ' : 'علت تغییر اولویت: '}</span>
                  <span>{incident.priorityOverrideReason}</span>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                  <div className="text-slate-400">{isEn ? 'Affected Person' : 'فرد متاثر'}</div>
                  <div className="font-semibold mt-0.5">{incident.affectedPerson || '-'}</div>
                </div>
                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                  <div className="text-slate-400">{isEn ? 'Witnesses' : 'شهود'}</div>
                  <div className="font-semibold mt-0.5">{incident.witnesses || '-'}</div>
                </div>
                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                  <div className="text-slate-400">{isEn ? 'Suspected Individual' : 'فرد مظنون'}</div>
                  <div className="font-semibold mt-0.5">{incident.isRedacted ? '***' : (incident.suspectedIndividual || '-')}</div>
                </div>
                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                  <div className="text-slate-400">{isEn ? 'Notes' : 'یادداشت‌ها'}</div>
                  <div className="font-semibold mt-0.5">{incident.notes || '-'}</div>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              {[
                { k: isEn ? 'Building' : 'ساختمان', v: incident.buildingName || '-' },
                { k: isEn ? 'Floor / Location' : 'طبقه / موقعیت', v: incident.floorLocation || '-' },
                { k: isEn ? 'Category' : 'دسته‌بندی', v: isEn ? (incident.categoryName || '-') : (incident.categoryNameFa || incident.categoryName || '-') },
                { k: isEn ? 'Incident Date / Time' : 'زمان وقوع', v: `${formatPanelDate(incident.incidentDate, isEn)} ${incident.incidentTime}` },
                { k: isEn ? 'Impact' : 'میزان اثر', v: incident.impact },
                { k: isEn ? 'Source' : 'منبع گزارش', v: SOURCE_LABELS[incident.source] ? (isEn ? SOURCE_LABELS[incident.source].en : SOURCE_LABELS[incident.source].fa) : incident.source },
                { k: isEn ? 'Reporter' : 'گزارش‌دهنده', v: incident.reporterName || incident.createdByName || '-' },
                { k: isEn ? 'Assigned To' : 'مسئول بررسی', v: incident.assignedToName || (isEn ? 'Unassigned' : 'ارجاع‌نشده') },
                { k: isEn ? 'Expected Resolution' : 'مهلت حل', v: incident.expectedResolutionDate ? formatPanelDate(incident.expectedResolutionDate, isEn) : '-' },
                { k: isEn ? 'Reopened Count' : 'تعداد بازگشایی', v: String(incident.reopenedCount || 0) },
              ].map((row) => (
                <div key={row.k} className="flex justify-between gap-2 p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                  <span className="text-slate-400">{row.k}</span>
                  <span className="font-semibold text-end">{row.v}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'timeline' && (
          <div className="space-y-3">
            {timeline.length === 0 ? (
              <div className="text-xs text-slate-400 py-6 text-center">{isEn ? 'No timeline events yet.' : 'رویدادی ثبت نشده است.'}</div>
            ) : timeline.map((ev) => (
              <div key={ev.id} className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 p-3 rounded-xl bg-white/[0.03] border border-white/10 text-xs">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${kindColor[ev.eventKind] || kindColor.system}`}>
                      {ev.eventKind}
                    </span>
                    <span className="font-bold">{ev.summary}</span>
                  </div>
                  {ev.details && <div className="text-slate-400">{ev.details}</div>}
                </div>
                <div className="text-[11px] text-slate-400 font-mono shrink-0 text-end">
                  <div>{ev.actorName}</div>
                  <div>{formatPanelDateTime(ev.createdAt, isEn)}</div>
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'investigation' && (
          <div className="space-y-4">
            {perms['incident.investigation.manage'] && !incident?.isRedacted && (
              <form onSubmit={handleAddInvestigation} className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <select value={invType} onChange={(e) => setInvType(e.target.value as any)} className={inputCls}>
                    <option value="note">{isEn ? 'Investigation Note' : 'یادداشت بررسی'}</option>
                    <option value="witness_statement">{isEn ? 'Witness Statement' : 'اظهارات شاهد'}</option>
                    <option value="finding">{isEn ? 'Finding' : 'یافته بررسی'}</option>
                    <option value="suspected_cause">{isEn ? 'Suspected Cause' : 'علت احتمالی'}</option>
                  </select>
                  <input value={invTitle} onChange={(e) => setInvTitle(e.target.value)} placeholder={isEn ? 'Title (optional)' : 'عنوان (اختیاری)'} className={`${inputCls} sm:col-span-2`} />
                </div>
                <textarea value={invContent} onChange={(e) => setInvContent(e.target.value)} rows={3} placeholder={isEn ? 'Record findings, statements, or notes...' : 'شرح یافته‌ها، اظهارات یا یادداشت‌ها...'} className={inputCls} required />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input type="checkbox" checked={invConf} onChange={(e) => setInvConf(e.target.checked)} className="accent-amber-500" />
                    <span>{isEn ? 'Mark as confidential' : 'علامت‌گذاری به‌عنوان محرمانه'}</span>
                  </label>
                  <button type="submit" disabled={invSaving} className="px-4 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
                    {invSaving ? '...' : (isEn ? 'Add Entry' : 'ثبت مورد بررسی')}
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2.5">
              {investigations.length === 0 ? (
                <div className="text-xs text-slate-400 py-6 text-center">{isEn ? 'No investigation entries yet.' : 'موردی در بخش بررسی ثبت نشده است.'}</div>
              ) : investigations.map((entry) => (
                <div key={entry.id} className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30 text-[10px] font-bold">
                        {entry.entryType}
                      </span>
                      {entry.title && <span className="font-bold">{entry.title}</span>}
                      {entry.isConfidential && <Lock className="w-3.5 h-3.5 text-amber-400" />}
                    </div>
                    <span className="font-mono text-[10px] text-slate-400">{entry.authorName} · {formatPanelDateTime(entry.createdAt, isEn)}</span>
                  </div>
                  <p className="whitespace-pre-wrap text-slate-200">
                    {entry.isRedacted ? (isEn ? '[Confidential investigation entry]' : '[گزارش بررسی محرمانه]') : entry.content}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'actions' && (
          <div className="space-y-3">
            {actions.length === 0 ? (
              <div className="text-xs text-slate-400 py-6 text-center">{isEn ? 'No corrective or preventive actions yet.' : 'اقدام اصلاحی یا پیشگیرانه‌ای ثبت نشده است.'}</div>
            ) : actions.map((act) => (
              <div key={act.id} className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">{act.title}</span>
                    <IncBadge value={act.status} map={INC_ACTION_STATUS_META} isEn={isEn} />
                    <IncBadge value={act.priority} map={INC_PRIORITY_META} isEn={isEn} />
                    {act.isMandatory && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[10px] font-bold">
                        {isEn ? 'Mandatory' : 'الزامی'}
                      </span>
                    )}
                    {act.isOverdue && (
                      <span className="px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-300 border border-orange-500/30 text-[10px] font-bold">
                        {isEn ? 'Overdue' : 'سررسیدگذشته'}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    {act.responsibleName || '-'} · {isEn ? 'Due:' : 'مهلت:'} {act.dueDate ? formatPanelDate(act.dueDate, isEn) : '-'}
                  </div>
                </div>
                {act.description && <p className="text-slate-300">{act.description}</p>}
                {act.completionEvidence && (
                  <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-200">
                    {isEn ? 'Evidence: ' : 'مستند تکمیل: '}{act.completionEvidence}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {perms['incident.action.complete'] && !['completed', 'cancelled'].includes(act.status) && (
                    completingActionId === act.id ? (
                      <div className="flex flex-wrap items-center gap-2 w-full">
                        <input
                          value={completionNote}
                          onChange={(e) => setCompletionNote(e.target.value)}
                          placeholder={isEn ? 'Completion evidence / note...' : 'شرح یا مستند انجام اقدام...'}
                          className={`${inputCls} flex-1 min-w-[200px]`}
                        />
                        <button type="button" onClick={() => handleCompleteAction(act.id)} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer">
                          {isEn ? 'Confirm Complete' : 'تایید تکمیل'}
                        </button>
                        <button type="button" onClick={() => setCompletingActionId(null)} className="px-3 py-1.5 rounded-lg bg-white/5 cursor-pointer">
                          {isEn ? 'Cancel' : 'انصراف'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => { setCompletingActionId(act.id); setCompletionNote(''); }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold cursor-pointer"
                      >
                        {isEn ? 'Mark Complete' : 'ثبت تکمیل'}
                      </button>
                    )
                  )}
                  {perms['incident.action.review'] && act.status === 'completed' && !act.reviewedAt && (
                    <button
                      type="button"
                      onClick={() => handleVerifyAction(act.id)}
                      className="px-2.5 py-1 rounded-lg bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-semibold cursor-pointer"
                    >
                      {isEn ? 'Verify / Review' : 'تایید بازبینی'}
                    </button>
                  )}
                  {act.reviewedAt && (
                    <span className="text-[11px] text-emerald-400">
                      {isEn ? `Verified by ${act.reviewerName}` : `تاییدشده توسط ${act.reviewerName}`}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'evidence' && (
          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-200 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {isEn
                  ? 'Evidence records include SHA-256 metadata checksums and soft-archive history. This module tracks metadata references and does not provide WORM forensic vault storage.'
                  : 'رکوردهای شواهد شامل چک‌سام SHA-256 فراداده و تاریخچه بایگانی هستند. این بخش ارجاع‌های مستندات را نگهداری می‌کند و جایگزین مخزن قانونی تغییرناپذیر (WORM) نیست.'}
              </span>
            </div>

            {perms['incident.evidence.upload'] && !incident?.isRedacted && (
              <form onSubmit={handleAddEvidence} className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <input value={evTitle} onChange={(e) => setEvTitle(e.target.value)} placeholder={isEn ? 'Evidence Title *' : 'عنوان شاهد / مدرک *'} className={inputCls} required />
                  <select value={evType} onChange={(e) => setEvType(e.target.value as any)} className={inputCls}>
                    <option value="document">{isEn ? 'Document' : 'سند'}</option>
                    <option value="image">{isEn ? 'Image' : 'تصویر'}</option>
                    <option value="video_ref">{isEn ? 'CCTV / Video Reference' : 'مرجع ویدیو / دوربین'}</option>
                    <option value="other">{isEn ? 'Other' : 'سایر'}</option>
                  </select>
                  <input value={evFileName} onChange={(e) => setEvFileName(e.target.value)} placeholder={isEn ? 'File name (optional)' : 'نام فایل (اختیاری)'} className={inputCls} />
                  <input value={evFileRef} onChange={(e) => setEvFileRef(e.target.value)} placeholder={isEn ? 'Reference / Storage path' : 'مسیر / کد مرجع'} className={inputCls} />
                </div>
                <input value={evDesc} onChange={(e) => setEvDesc(e.target.value)} placeholder={isEn ? 'Description' : 'توضیحات'} className={inputCls} />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input type="checkbox" checked={evConf} onChange={(e) => setEvConf(e.target.checked)} className="accent-amber-500" />
                    <span>{isEn ? 'Confidential evidence' : 'مدرک محرمانه'}</span>
                  </label>
                  <button type="submit" disabled={evSaving} className="px-4 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
                    {evSaving ? '...' : (isEn ? 'Register Evidence' : 'ثبت مدرک')}
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2.5">
              {evidence.length === 0 ? (
                <div className="text-xs text-slate-400 py-6 text-center">{isEn ? 'No evidence registered.' : 'مدرک یا شاهدی ثبت نشده است.'}</div>
              ) : evidence.map((ev) => (
                <div key={ev.id} className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold">{ev.title}</span>
                      <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px]">{ev.evidenceType}</span>
                      {ev.isConfidential && <Lock className="w-3 h-3 text-amber-400" />}
                      {ev.isArchived && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-500/20 text-slate-400 text-[10px]">
                          {isEn ? 'Archived' : 'بایگانی‌شده'}
                        </span>
                      )}
                    </div>
                    {ev.fileName && <div className="font-mono text-[11px] text-slate-400">{ev.fileName} {ev.fileRef ? `· ${ev.fileRef}` : ''}</div>}
                    {ev.checksumSha256 && <div className="font-mono text-[10px] text-slate-500 truncate">SHA-256: {ev.checksumSha256}</div>}
                  </div>
                  {perms['incident.evidence.manage'] && !ev.isArchived && (
                    archiveConfirmId === ev.id ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button type="button" onClick={() => handleArchiveEvidence(ev.id)} className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer">
                          {isEn ? 'Confirm' : 'تایید'}
                        </button>
                        <button type="button" onClick={() => setArchiveConfirmId(null)} className="px-2.5 py-1 rounded-lg bg-white/5 cursor-pointer">
                          {isEn ? 'Cancel' : 'لغو'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setArchiveConfirmId(ev.id)}
                        className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-rose-500/20 border border-white/10 text-[11px] flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Archive className="w-3 h-3" />
                        <span>{isEn ? 'Archive' : 'بایگانی'}</span>
                      </button>
                    )
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'related' && incident && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                <div className="text-slate-400">{isEn ? 'Related Visit Request' : 'درخواست ملاقات مرتبط'}</div>
                <div className="font-mono font-semibold mt-1">{incident.relatedVisitRef || incident.relatedVisitRequestId || '-'}</div>
              </div>
              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                <div className="text-slate-400">{isEn ? 'Related Vehicle' : 'خودرو مرتبط'}</div>
                <div className="font-mono font-semibold mt-1">{incident.relatedVehiclePlate || incident.relatedVehicleId || '-'}</div>
              </div>
              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                <div className="text-slate-400">{isEn ? 'Related Asset' : 'تجهیز / مال مرتبط'}</div>
                <div className="font-semibold mt-1">{incident.relatedAssetRef || '-'}</div>
              </div>
            </div>

            <div>
              <h3 className="font-bold mb-2">{isEn ? 'Linked Occurrence Logbook Entries' : 'رکوردهای متصل در دفتر وقایع'}</h3>
              {linkedLogbook.length === 0 ? (
                <div className="text-slate-400 py-4">{isEn ? 'No linked logbook entries.' : 'رکورد مرتبطی در دفتر وقایع وجود ندارد.'}</div>
              ) : linkedLogbook.map((lb) => (
                <div key={lb.id} className="p-3 rounded-xl bg-white/[0.03] border border-white/10 mb-2">
                  <div className="flex justify-between gap-2">
                    <span className="font-bold">{lb.referenceCode} — {lb.title}</span>
                    <span className="font-mono text-[10px] text-slate-400">{formatPanelDate(lb.entryDate, isEn)} {formatPanelTimeString(lb.entryTime, isEn)}</span>
                  </div>
                  <p className="text-slate-400 mt-1">{lb.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'closure' && incident && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10">
                <div className="text-slate-400 font-semibold">{isEn ? 'Resolution Summary' : 'خلاصه حل حادثه'}</div>
                <div className="mt-1 whitespace-pre-wrap">{incident.resolutionSummary || '-'}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10">
                <div className="text-slate-400 font-semibold">{isEn ? 'Closure Notes' : 'یادداشت بستن حادثه'}</div>
                <div className="mt-1 whitespace-pre-wrap">{incident.closureNotes || '-'}</div>
              </div>
              {incident.closureExceptionReason && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 md:col-span-2">
                  <div className="text-amber-300 font-bold">{isEn ? 'Closure Exception Reason (Incomplete Mandatory Actions)' : 'دلیل استثنای بستن حادثه (با اقدام الزامی باز)'}</div>
                  <div className="mt-1">{incident.closureExceptionReason}</div>
                </div>
              )}
              {incident.rejectionReason && (
                <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 md:col-span-2">
                  <div className="text-rose-300 font-bold">{isEn ? 'Rejection Reason' : 'علت رد حادثه'}</div>
                  <div className="mt-1">{incident.rejectionReason}</div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <h3 className="font-bold mb-2">{isEn ? 'Assignment History' : 'تاریخچه ارجاع‌ها'}</h3>
                <div className="space-y-2">
                  {assignments.length === 0 ? (
                    <div className="text-slate-400">{isEn ? 'No assignment history.' : 'تاریخچه ارجاعی ثبت نشده است.'}</div>
                  ) : assignments.map((a) => (
                    <div key={a.id} className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                      <div className="font-semibold">{a.previousAssigneeName || '-'} → {a.newAssigneeName || '-'}</div>
                      <div className="text-[11px] text-slate-400">{a.assignedByName} · {formatPanelDateTime(a.createdAt, isEn)}</div>
                      {a.reason && <div className="text-slate-300 mt-1">{a.reason}</div>}
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h3 className="font-bold mb-2">{isEn ? 'Status History' : 'تاریخچه تغییر وضعیت'}</h3>
                <div className="space-y-2">
                  {statusHistory.length === 0 ? (
                    <div className="text-slate-400">{isEn ? 'No status changes.' : 'تغییر وضعیتی ثبت نشده است.'}</div>
                  ) : statusHistory.map((h) => (
                    <div key={h.id} className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                      <div className="font-semibold">{h.previousStatus || '-'} → {h.newStatus}</div>
                      <div className="text-[11px] text-slate-400">{h.actorName} · {formatPanelDateTime(h.createdAt, isEn)}</div>
                      {h.reason && <div className="text-slate-300 mt-1">{h.reason}</div>}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <IncidentFormModal
        isOpen={showEdit}
        onClose={() => setShowEdit(false)}
        metadata={metadata}
        incidentToEdit={incident}
        onSaved={() => void load()}
        isEn={isEn}
        isLightMode={isLightMode}
      />

      <IncidentAssignModal
        incident={showAssign ? incident : null}
        metadata={metadata}
        onClose={() => setShowAssign(false)}
        onDone={() => void load()}
        isEn={isEn}
        isLightMode={isLightMode}
      />

      <IncidentStatusModal
        incident={targetStatus ? incident : null}
        targetStatus={targetStatus}
        mandatoryOpenActionsCount={mandatoryOpenActionsCount}
        onClose={() => setTargetStatus(null)}
        onDone={() => void load()}
        isEn={isEn}
        isLightMode={isLightMode}
      />

      <CorrectiveActionModal
        isOpen={showAddAction}
        incidentId={incidentId}
        metadata={metadata}
        onClose={() => setShowAddAction(false)}
        onSaved={() => void load()}
        isEn={isEn}
        isLightMode={isLightMode}
      />
    </div>
  );
};
