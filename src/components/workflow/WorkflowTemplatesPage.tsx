import React, { useEffect, useState, useCallback } from 'react';
import {
  GitBranch,
  Plus,
  Trash2,
  Save,
  Clock,
  Layers,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  CalendarDays,
} from 'lucide-react';
import { workflowApi, WfMetadataResponse } from '../../services/workflowApi';
import {
  WfApproverRule,
  WfResubmissionPolicy,
  WfSlaConfig,
  WfStageConfig,
  WfStageMode,
} from '../../types/workflow';
import { formatPanelDateTime } from '../../utils/dateLocale';

interface WorkflowTemplatesPageProps {
  isEn?: boolean;
  isLightMode?: boolean;
}

const WEEKDAYS = [
  { v: 6, en: 'Sat', fa: 'شنبه' },
  { v: 0, en: 'Sun', fa: 'یکشنبه' },
  { v: 1, en: 'Mon', fa: 'دوشنبه' },
  { v: 2, en: 'Tue', fa: 'سه‌شنبه' },
  { v: 3, en: 'Wed', fa: 'چهارشنبه' },
  { v: 4, en: 'Thu', fa: 'پنج‌شنبه' },
  { v: 5, en: 'Fri', fa: 'جمعه' },
];

const MODULE_OPTIONS = [
  { id: 'general', en: 'General', fa: 'عمومی' },
  { id: 'visitor', en: 'Visitor Management', fa: 'مدیریت مراجعان' },
  { id: 'material_movement', en: 'Material Movement', fa: 'ورود و خروج کالا' },
  { id: 'parking', en: 'Parking Management', fa: 'مدیریت پارکینگ' },
  { id: 'access_restriction', en: 'Access Restriction', fa: 'محدودیت تردد' },
  { id: 'keys', en: 'Key Management', fa: 'مدیریت کلیدها' },
  { id: 'incident', en: 'Incident Management', fa: 'مدیریت حوادث' },
  { id: 'patrol', en: 'Patrol Management', fa: 'مدیریت گشت' },
  { id: 'emergency', en: 'Emergency Management', fa: 'مدیریت بحران' },
];

function createEmptyStage(order: number): WfStageConfig {
  return {
    id: `st-${Date.now()}-${order}`,
    order,
    nameFa: `مرحله ${order}`,
    nameEn: `Stage ${order}`,
    mode: 'sequential',
    approverRules: [{ type: 'department_head', label: 'Department Head' }],
    slaHours: 8,
    slaCalendarMode: 'business',
    reminderHoursBefore: 2,
    allowDelegation: true,
    allowReturn: true,
  };
}

export const WorkflowTemplatesPage: React.FC<WorkflowTemplatesPageProps> = ({
  isEn = false,
  isLightMode = false,
}) => {
  const [subTab, setSubTab] = useState<'templates' | 'sla'>('templates');
  const [meta, setMeta] = useState<WfMetadataResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [selectedDefId, setSelectedDefId] = useState<string | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);

  // Template draft
  const [code, setCode] = useState('');
  const [nameFa, setNameFa] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [sourceModule, setSourceModule] = useState('general');
  const [requestType, setRequestType] = useState('general_request');
  const [description, setDescription] = useState('');
  const [defaultSlaHours, setDefaultSlaHours] = useState(24);
  const [slaCalendarMode, setSlaCalendarMode] = useState<'business' | 'calendar'>('business');
  const [reminderHoursBefore, setReminderHoursBefore] = useState(4);
  const [resubmissionPolicy, setResubmissionPolicy] = useState<WfResubmissionPolicy>('resume_returned_stage');
  const [allowSelfApproval, setAllowSelfApproval] = useState(false);
  const [changeNote, setChangeNote] = useState('');
  const [stages, setStages] = useState<WfStageConfig[]>([createEmptyStage(1)]);
  const [saving, setSaving] = useState(false);

  // SLA Config draft
  const [slaDraft, setSlaDraft] = useState<WfSlaConfig | null>(null);
  const [newHoliday, setNewHoliday] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await workflowApi.getMetadata();
      setMeta(res);
      setSlaDraft(res.slaConfig);
      if (!selectedDefId && !isCreatingNew && res.definitions.length > 0) {
        const first = res.definitions[0];
        setSelectedDefId(first.id);
        hydrateDraft(first, res);
      } else if (selectedDefId && !isCreatingNew) {
        const found = res.definitions.find((d) => d.id === selectedDefId);
        if (found) hydrateDraft(found, res);
      }
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Failed to load templates' : 'خطا در دریافت قالب‌ها'));
    } finally {
      setLoading(false);
    }
  }, [isEn, isCreatingNew, selectedDefId]);

  const hydrateDraft = (def: WfMetadataResponse['definitions'][0], data: WfMetadataResponse) => {
    const activeVer = data.versions.find((v) => v.id === def.activeVersionId) || data.versions.find((v) => v.definitionId === def.id);
    setCode(def.code);
    setNameFa(def.nameFa);
    setNameEn(def.nameEn);
    setSourceModule(def.sourceModule);
    setRequestType(def.requestType);
    setDescription(def.description || '');
    setDefaultSlaHours(activeVer?.defaultSlaHours ?? 24);
    setSlaCalendarMode(activeVer?.slaCalendarMode ?? 'business');
    setReminderHoursBefore(activeVer?.reminderHoursBefore ?? 4);
    setResubmissionPolicy(activeVer?.resubmissionPolicy ?? 'resume_returned_stage');
    setAllowSelfApproval(Boolean(activeVer?.allowSelfApproval));
    setStages(activeVer?.stages ? JSON.parse(JSON.stringify(activeVer.stages)) : [createEmptyStage(1)]);
    setChangeNote('');
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cardCls = isLightMode
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-900/70 border-white/10 text-slate-100';
  const inputCls = isLightMode
    ? 'bg-slate-50 border-slate-300 text-slate-900'
    : 'bg-slate-950/70 border-white/15 text-white';

  const handleStartNew = () => {
    setIsCreatingNew(true);
    setSelectedDefId(null);
    setCode('WF-CUSTOM-');
    setNameFa('');
    setNameEn('');
    setSourceModule('general');
    setRequestType('custom_request');
    setDescription('');
    setDefaultSlaHours(24);
    setSlaCalendarMode('business');
    setReminderHoursBefore(4);
    setResubmissionPolicy('resume_returned_stage');
    setAllowSelfApproval(false);
    setChangeNote('Initial version');
    setStages([createEmptyStage(1), createEmptyStage(2)]);
    setNotice('');
    setError('');
  };

  const handleSaveTemplate = async () => {
    if (!code.trim() || !nameEn.trim() || stages.length === 0) {
      setError(isEn ? 'Code, English name, and at least 1 stage are required.' : 'کد، نام و حداقل یک مرحله الزامی است.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const normalizedStages = stages.map((s, idx) => ({ ...s, order: idx + 1 }));
      if (isCreatingNew || !selectedDefId) {
        const res = await workflowApi.createDefinition({
          code,
          nameFa: nameFa || nameEn,
          nameEn,
          description,
          sourceModule,
          requestType,
          defaultSlaHours,
          slaCalendarMode,
          reminderHoursBefore,
          resubmissionPolicy,
          allowSelfApproval,
          stages: normalizedStages,
        });
        setIsCreatingNew(false);
        setSelectedDefId(res.definition.id);
        setNotice(isEn ? `Template ${res.definition.code} created (v1).` : `قالب ${res.definition.code} با نسخه ۱ ایجاد شد.`);
      } else {
        const res = await workflowApi.publishDefinitionVersion(selectedDefId, {
          stages: normalizedStages,
          defaultSlaHours,
          slaCalendarMode,
          reminderHoursBefore,
          resubmissionPolicy,
          allowSelfApproval,
          changeNote: changeNote || (isEn ? 'Updated workflow stages' : 'بروزرسانی مراحل گردش کار'),
        });
        setNotice(
          isEn
            ? `Published version v${res.version.versionNumber}. Active requests retain previous snapshots.`
            : `نسخه v${res.version.versionNumber} منتشر شد. درخواست‌های باز با اسنپ‌شات قبلی باقی می‌مانند.`
        );
      }
      await loadData();
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Failed to save template' : 'خطا در ذخیره قالب'));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSla = async () => {
    if (!slaDraft) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await workflowApi.updateSlaConfig(slaDraft);
      setNotice(isEn ? 'SLA business hours and holidays saved.' : 'تنظیمات ساعات کاری و تعطیلات SLA ذخیره شد.');
      await loadData();
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Failed to save SLA settings' : 'خطا در ذخیره SLA'));
    } finally {
      setSaving(false);
    }
  };

  const updateStage = (idx: number, patch: Partial<WfStageConfig>) => {
    setStages((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const moveStage = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= stages.length) return;
    setStages((prev) => {
      const next = [...prev];
      const tmp = next[idx];
      next[idx] = next[target];
      next[target] = tmp;
      return next.map((s, i) => ({ ...s, order: i + 1 }));
    });
  };

  const updateRule = (stageIdx: number, ruleIdx: number, patch: Partial<WfApproverRule>) => {
    setStages((prev) =>
      prev.map((s, i) => {
        if (i !== stageIdx) return s;
        const nextRules = s.approverRules.map((r, ri) => (ri === ruleIdx ? { ...r, ...patch } : r));
        return { ...s, approverRules: nextRules };
      })
    );
  };

  const activeDef = meta?.definitions.find((d) => d.id === selectedDefId);
  const defVersions = meta?.versions.filter((v) => v.definitionId === selectedDefId).sort((a, b) => b.versionNumber - a.versionNumber) || [];

  return (
    <div className="space-y-4 p-4 sm:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold flex items-center gap-2">
            <GitBranch className="w-5 h-5 text-indigo-400" />
            <span>{isEn ? 'Workflow Templates & SLA Calendar' : 'قالب‌های گردش کار و تقویم SLA'}</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {isEn
              ? 'Configure dynamic unlimited approval stages, modes (sequential, parallel, quorum, conditional, direct), versions, and business hours.'
              : 'تعریف مراحل پویا و نامحدود تایید (ترتیبی، موازی، حد نصاب، شرطی، مستقیم)، نسخه‌بندی و ساعات کاری/تعطیلات SLA.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('templates')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
              subTab === 'templates'
                ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-300'
                : 'border-white/10 text-slate-400'
            }`}
          >
            <Layers className="w-3.5 h-3.5 inline me-1" />
            {isEn ? 'Templates' : 'قالب‌ها'}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('sla')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
              subTab === 'sla'
                ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-300'
                : 'border-white/10 text-slate-400'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5 inline me-1" />
            {isEn ? 'SLA Hours & Holidays' : 'ساعات کاری و تعطیلات SLA'}
          </button>
          <button
            type="button"
            onClick={loadData}
            className="p-2 rounded-lg border border-white/10 text-slate-300 hover:bg-white/5 cursor-pointer"
            title={isEn ? 'Refresh' : 'بروزرسانی'}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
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

      {subTab === 'templates' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Templates List */}
          <div className={`lg:col-span-4 rounded-xl border p-3 space-y-2 ${cardCls}`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">{isEn ? 'Workflow Definitions' : 'لیست قالب‌ها'}</span>
              {meta?.canManageTemplates && (
                <button
                  type="button"
                  onClick={handleStartNew}
                  className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {isEn ? 'New' : 'جدید'}
                </button>
              )}
            </div>
            <div className="space-y-1.5 max-h-[600px] overflow-y-auto">
              {(meta?.definitions || []).map((d) => {
                const ver = meta?.versions.find((v) => v.id === d.activeVersionId);
                const selected = !isCreatingNew && selectedDefId === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setIsCreatingNew(false);
                      setSelectedDefId(d.id);
                      if (meta) hydrateDraft(d, meta);
                    }}
                    className={`w-full text-start p-2.5 rounded-lg border transition cursor-pointer ${
                      selected
                        ? 'bg-indigo-500/15 border-indigo-500/40'
                        : isLightMode
                        ? 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                        : 'bg-slate-950/40 border-white/10 hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] text-indigo-400 font-semibold">{d.code}</span>
                      <span className="text-[10px] text-slate-400">
                        v{d.activeVersionNumber} · {ver?.stages.length || 0} {isEn ? 'stages' : 'مرحله'}
                      </span>
                    </div>
                    <div className="text-xs font-semibold mt-0.5 truncate">{isEn ? d.nameEn : d.nameFa}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{d.sourceModule} / {d.requestType}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stage Builder */}
          <div className={`lg:col-span-8 rounded-xl border p-4 space-y-4 ${cardCls}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <h2 className="text-sm font-bold">
                  {isCreatingNew
                    ? isEn ? 'Create New Workflow Template' : 'ایجاد قالب گردش کار جدید'
                    : activeDef
                    ? `${isEn ? activeDef.nameEn : activeDef.nameFa} (v${activeDef.activeVersionNumber})`
                    : isEn ? 'Select a template' : 'یک قالب انتخاب کنید'}
                </h2>
                {!isCreatingNew && activeDef && (
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {isEn
                      ? 'Saving publishes a new immutable version; pending workflows retain their original snapshot.'
                      : 'ذخیره باعث انتشار نسخه جدید می‌شود؛ درخواست‌های باز اسنپ‌شات قبلی را حفظ می‌کنند.'}
                  </p>
                )}
              </div>
              {meta?.canManageTemplates && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveTemplate}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {isCreatingNew
                    ? isEn ? 'Create Template' : 'ایجاد قالب'
                    : isEn ? 'Publish New Version' : 'انتشار نسخه جدید'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-semibold text-slate-400 mb-1">{isEn ? 'Code' : 'کد قالب'}</label>
                <input
                  value={code}
                  disabled={!isCreatingNew}
                  onChange={(e) => setCode(e.target.value)}
                  className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono ${inputCls} disabled:opacity-60`}
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-400 mb-1">{isEn ? 'Title (FA)' : 'عنوان فارسی'}</label>
                <input value={nameFa} onChange={(e) => setNameFa(e.target.value)} className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`} />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-400 mb-1">{isEn ? 'Title (EN)' : 'عنوان انگلیسی'}</label>
                <input value={nameEn} onChange={(e) => setNameEn(e.target.value)} className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`} />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-400 mb-1">{isEn ? 'Source Module' : 'ماژول مبدأ'}</label>
                <select value={sourceModule} onChange={(e) => setSourceModule(e.target.value)} className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`}>
                  {MODULE_OPTIONS.map((m) => (
                    <option key={m.id} value={m.id}>{isEn ? m.en : m.fa}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-400 mb-1">{isEn ? 'Request Type' : 'نوع درخواست'}</label>
                <input value={requestType} onChange={(e) => setRequestType(e.target.value)} className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono ${inputCls}`} />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-400 mb-1">{isEn ? 'Default SLA (hours)' : 'SLA پیش‌فرض (ساعت)'}</label>
                <input type="number" min={1} value={defaultSlaHours} onChange={(e) => setDefaultSlaHours(Number(e.target.value) || 1)} className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`} />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-400 mb-1">{isEn ? 'Calendar Mode' : 'نوع تقویم SLA'}</label>
                <select value={slaCalendarMode} onChange={(e) => setSlaCalendarMode(e.target.value as any)} className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`}>
                  <option value="business">{isEn ? 'Business Hours' : 'ساعات کاری'}</option>
                  <option value="calendar">{isEn ? 'Calendar Time (24/7)' : 'زمان تقویمی (۲۴ ساعته)'}</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-400 mb-1">{isEn ? 'On Resubmit' : 'رفتار پس از اصلاح و ارسال مجدد'}</label>
                <select value={resubmissionPolicy} onChange={(e) => setResubmissionPolicy(e.target.value as any)} className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`}>
                  <option value="resume_returned_stage">{isEn ? 'Resume returned stage' : 'ادامه از مرحله برگشت‌خورده'}</option>
                  <option value="restart_all">{isEn ? 'Restart from stage 1' : 'شروع مجدد از مرحله ۱'}</option>
                </select>
              </div>
              <div className="flex items-end pb-1">
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input type="checkbox" checked={allowSelfApproval} onChange={(e) => setAllowSelfApproval(e.target.checked)} className="accent-indigo-500" />
                  <span>{isEn ? 'Allow self-approval' : 'اجازه تایید درخواست خود'}</span>
                </label>
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-semibold text-slate-400 mb-1">{isEn ? 'Version Change Note' : 'توضیح تغییرات این نسخه'}</label>
              <input value={changeNote} onChange={(e) => setChangeNote(e.target.value)} placeholder={isEn ? 'Why this version is published...' : 'دلیل انتشار این نسخه...'} className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`} />
            </div>

            {/* Dynamic Stages */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-cyan-400" />
                  {isEn ? `Stages (${stages.length} — unlimited)` : `مراحل تایید (${stages.length} مرحله — نامحدود)`}
                </span>
                {meta?.canManageTemplates && (
                  <button
                    type="button"
                    onClick={() => setStages((prev) => [...prev, createEmptyStage(prev.length + 1)])}
                    className="px-2.5 py-1 rounded-lg bg-cyan-600/20 border border-cyan-500/40 text-cyan-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {isEn ? 'Add Stage' : 'افزودن مرحله'}
                  </button>
                )}
              </div>

              {stages.map((st, idx) => (
                <div key={st.id} className="p-3 rounded-lg border border-white/10 bg-slate-950/30 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-indigo-300">
                      {isEn ? `Stage ${idx + 1}` : `مرحله ${idx + 1}`}
                    </span>
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => moveStage(idx, -1)} className="p-1 rounded border border-white/10 text-slate-400 hover:text-white cursor-pointer"><ArrowUp className="w-3 h-3" /></button>
                      <button type="button" onClick={() => moveStage(idx, 1)} className="p-1 rounded border border-white/10 text-slate-400 hover:text-white cursor-pointer"><ArrowDown className="w-3 h-3" /></button>
                      {stages.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setStages((prev) => prev.filter((_, i) => i !== idx).map((s, i) => ({ ...s, order: i + 1 })))}
                          className="p-1 rounded border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    <input value={st.nameFa} onChange={(e) => updateStage(idx, { nameFa: e.target.value })} placeholder="نام فارسی" className={`px-2 py-1.5 rounded border text-xs ${inputCls}`} />
                    <input value={st.nameEn} onChange={(e) => updateStage(idx, { nameEn: e.target.value })} placeholder="English Name" className={`px-2 py-1.5 rounded border text-xs ${inputCls}`} />
                    <select value={st.mode} onChange={(e) => updateStage(idx, { mode: e.target.value as WfStageMode })} className={`px-2 py-1.5 rounded border text-xs ${inputCls}`}>
                      <option value="sequential">{isEn ? 'Sequential' : 'ترتیبی (Sequential)'}</option>
                      <option value="parallel">{isEn ? 'Parallel (All)' : 'موازی - همه (Parallel)'}</option>
                      <option value="quorum">{isEn ? 'Quorum (N of M)' : 'حد نصاب (Quorum)'}</option>
                      <option value="conditional">{isEn ? 'Conditional' : 'شرطی (Conditional)'}</option>
                      <option value="direct">{isEn ? 'Direct / Single' : 'مستقیم (Direct)'}</option>
                    </select>
                    <div className="flex items-center gap-1.5">
                      <input type="number" min={1} value={st.slaHours ?? 8} onChange={(e) => updateStage(idx, { slaHours: Number(e.target.value) || 1 })} className={`w-20 px-2 py-1.5 rounded border text-xs ${inputCls}`} title="SLA Hours" />
                      <span className="text-[10px] text-slate-400">h</span>
                      {st.mode === 'quorum' && (
                        <>
                          <input type="number" min={1} value={st.quorumCount ?? 2} onChange={(e) => updateStage(idx, { quorumCount: Number(e.target.value) || 1 })} className={`w-16 px-2 py-1.5 rounded border text-xs ${inputCls}`} title="Quorum count" />
                          <span className="text-[10px] text-slate-400">Q</span>
                        </>
                      )}
                    </div>
                  </div>
                  {/* Approver Rules */}
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-slate-400">{isEn ? 'Approver Rules' : 'قوانین تعیین تاییدکنندگان'}</span>
                      <button
                        type="button"
                        onClick={() => updateStage(idx, { approverRules: [...st.approverRules, { type: 'specific_users', userIds: [] }] })}
                        className="text-[10px] text-indigo-400 hover:underline cursor-pointer"
                      >
                        + {isEn ? 'Add Rule' : 'افزودن قانون'}
                      </button>
                    </div>
                    {st.approverRules.map((rule, rIdx) => (
                      <div key={rIdx} className="flex flex-wrap items-center gap-2">
                        <select
                          value={rule.type}
                          onChange={(e) => updateRule(idx, rIdx, { type: e.target.value as any })}
                          className={`px-2 py-1 rounded border text-[11px] ${inputCls}`}
                        >
                          <option value="department_head">{isEn ? 'Department Head' : 'مدیر واحد'}</option>
                          <option value="requester_manager">{isEn ? 'Direct Manager' : 'مدیر مستقیم'}</option>
                          <option value="specific_users">{isEn ? 'Specific User' : 'کاربر مشخص'}</option>
                          <option value="role_policy">{isEn ? 'Role / Policy Title' : 'نقش / سیاست'}</option>
                          <option value="local_group">{isEn ? 'Local Group' : 'گروه کاربری محلی'}</option>
                          <option value="ad_group">{isEn ? 'AD Group' : 'گروه اکتیو دایرکتوری'}</option>
                        </select>
                        {rule.type === 'specific_users' && (
                          <select
                            value={rule.userIds?.[0] || ''}
                            onChange={(e) => {
                              const u = meta?.users.find((x) => x.userId === e.target.value);
                              updateRule(idx, rIdx, { userIds: u ? [u.userId] : [], label: u?.displayName });
                            }}
                            className={`px-2 py-1 rounded border text-[11px] ${inputCls}`}
                          >
                            <option value="">{isEn ? '-- Select User --' : '-- انتخاب کاربر --'}</option>
                            {(meta?.users || []).map((u) => (
                              <option key={u.userId} value={u.userId}>{u.displayName} ({u.username})</option>
                            ))}
                          </select>
                        )}
                        {rule.type === 'role_policy' && (
                          <input
                            value={rule.roleName || ''}
                            onChange={(e) => updateRule(idx, rIdx, { roleName: e.target.value, label: e.target.value })}
                            placeholder={isEn ? 'e.g. Security or admin' : 'مثلاً: Security یا admin'}
                            className={`px-2 py-1 rounded border text-[11px] ${inputCls}`}
                          />
                        )}
                        {(rule.type === 'local_group' || rule.type === 'ad_group') && (
                          <select
                            value={rule.groupIds?.[0] || ''}
                            onChange={(e) => updateRule(idx, rIdx, { groupIds: e.target.value ? [e.target.value] : [] })}
                            className={`px-2 py-1 rounded border text-[11px] ${inputCls}`}
                          >
                            <option value="">{isEn ? '-- Select Group --' : '-- انتخاب گروه --'}</option>
                            {(meta?.groups || []).map((g) => (
                              <option key={g.id} value={g.id}>{g.name}</option>
                            ))}
                          </select>
                        )}
                        {st.approverRules.length > 1 && (
                          <button
                            type="button"
                            onClick={() => updateStage(idx, { approverRules: st.approverRules.filter((_, i) => i !== rIdx) })}
                            className="text-rose-400 text-[10px] cursor-pointer"
                          >
                            {isEn ? 'Remove' : 'حذف'}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Version History */}
            {!isCreatingNew && defVersions.length > 0 && (
              <div className="pt-3 border-t border-white/10 space-y-1.5">
                <div className="text-[11px] font-bold text-slate-400">{isEn ? 'Version History' : 'تاریخچه نسخه‌ها'}</div>
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {defVersions.map((v) => (
                    <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded bg-slate-950/30 border border-white/5">
                      <div>
                        <span className="font-mono font-semibold text-indigo-400">v{v.versionNumber}</span>
                        {v.isActive && <span className="ms-1.5 text-[10px] text-emerald-400">({isEn ? 'Active' : 'فعال'})</span>}
                        <span className="ms-2 text-slate-300">{v.changeNote || '—'}</span>
                      </div>
                      <span className="text-[10px] text-slate-500">
                        {v.stages.length} {isEn ? 'stages' : 'مرحله'} · {v.createdBy} · {formatPanelDateTime(v.createdAt, isEn ? 'en' : 'fa')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* SLA Settings Panel */
        <div className={`rounded-xl border p-4 space-y-4 max-w-3xl ${cardCls}`}>
          <h2 className="text-sm font-bold">{isEn ? 'Configurable SLA Business Hours & Holidays' : 'تنظیمات ساعات کاری و تعطیلات رسمی SLA'}</h2>
          {slaDraft && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">{isEn ? 'Timezone' : 'منطقه زمانی'}</label>
                  <input value={slaDraft.timezone} onChange={(e) => setSlaDraft({ ...slaDraft, timezone: e.target.value })} className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono ${inputCls}`} />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">{isEn ? 'Start Hour' : 'ساعت شروع کار'}</label>
                  <input type="number" min={0} max={23} value={slaDraft.workStartHour} onChange={(e) => setSlaDraft({ ...slaDraft, workStartHour: Number(e.target.value) })} className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`} />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">{isEn ? 'End Hour' : 'ساعت پایان کار'}</label>
                  <input type="number" min={1} max={24} value={slaDraft.workEndHour} onChange={(e) => setSlaDraft({ ...slaDraft, workEndHour: Number(e.target.value) })} className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`} />
                </div>
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1.5">{isEn ? 'Working Days' : 'روزهای کاری هفته'}</label>
                <div className="flex flex-wrap gap-2">
                  {WEEKDAYS.map((wd) => {
                    const active = slaDraft.workDays.includes(wd.v);
                    return (
                      <button
                        key={wd.v}
                        type="button"
                        onClick={() =>
                          setSlaDraft({
                            ...slaDraft,
                            workDays: active ? slaDraft.workDays.filter((x) => x !== wd.v) : [...slaDraft.workDays, wd.v],
                          })
                        }
                        className={`px-3 py-1 rounded-lg border text-xs cursor-pointer ${
                          active ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-300' : 'border-white/10 text-slate-400'
                        }`}
                      >
                        {isEn ? wd.en : wd.fa}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="space-y-2">
                <label className="block text-[10px] text-slate-400">{isEn ? 'Holidays (YYYY-MM-DD)' : 'روزهای تعطیل (YYYY-MM-DD)'}</label>
                <div className="flex gap-2">
                  <input value={newHoliday} onChange={(e) => setNewHoliday(e.target.value)} placeholder="2026-03-21" className={`px-2.5 py-1.5 rounded-lg border text-xs font-mono ${inputCls}`} />
                  <button
                    type="button"
                    onClick={() => {
                      const v = newHoliday.trim();
                      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
                      if (!slaDraft.holidays.includes(v)) {
                        setSlaDraft({ ...slaDraft, holidays: [...slaDraft.holidays, v].sort() });
                      }
                      setNewHoliday('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-cyan-600/20 border border-cyan-500/40 text-cyan-300 text-xs font-semibold cursor-pointer"
                  >
                    {isEn ? 'Add' : 'افزودن'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {slaDraft.holidays.map((h) => (
                    <span key={h} className="px-2 py-0.5 rounded border border-white/10 bg-slate-950/40 text-[11px] font-mono flex items-center gap-1.5">
                      {h}
                      <button type="button" onClick={() => setSlaDraft({ ...slaDraft, holidays: slaDraft.holidays.filter((x) => x !== h) })} className="text-rose-400 cursor-pointer">×</button>
                    </span>
                  ))}
                </div>
              </div>
              {meta?.canManageSla && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveSla}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {isEn ? 'Save SLA Calendar' : 'ذخیره تقویم SLA'}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
