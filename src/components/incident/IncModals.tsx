import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  BookOpen,
  ArrowRightLeft,
  CheckCircle2,
  ClipboardList,
  Settings2,
  UserCheck,
} from 'lucide-react';
import { ModalHeader } from '../common/ModalHeader';
import {
  IncActionType,
  IncConfidentiality,
  IncImpact,
  IncIncident,
  IncLogbookEntry,
  IncMetadata,
  IncPriority,
  IncSeverity,
  IncShift,
  IncSource,
  IncStatus,
} from '../../types/incident';
import {
  assignIncidentApi,
  changeIncidentStatusApi,
  convertLogbookToIncidentApi,
  createIncActionApi,
  createIncidentApi,
  createLogbookEntryApi,
  createShiftHandoverApi,
  editLogbookEntryApi,
  saveIncCategory,
  saveIncLogbookCategory,
  updateIncidentApi,
} from '../../services/incidentApi';
import { incInputClass, SHIFT_LABELS, SOURCE_LABELS } from './IncShared';
import { LocalizedDateInput } from '../common/LocalizedDateInput';

function computeSuggestedPriority(meta: IncMetadata | null, severity: IncSeverity, impact: IncImpact): IncPriority {
  const rules = meta?.priorityRules || [];
  const exact = rules.find((r) => r.severity === severity && r.impact === impact);
  if (exact) return exact.suggestedPriority;
  const fallback = rules.find((r) => r.severity === severity && r.impact === 'any');
  if (fallback) return fallback.suggestedPriority;
  if (severity === 'critical') return 'urgent';
  if (severity === 'high') return 'high';
  if (severity === 'medium') return 'normal';
  return 'low';
}

export const IncidentFormModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  metadata: IncMetadata | null;
  incidentToEdit?: IncIncident | null;
  onSaved: (inc: IncIncident) => void;
  isEn: boolean;
  isLightMode: boolean;
}> = ({ isOpen, onClose, metadata, incidentToEdit, onSaved, isEn, isLightMode }) => {
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [typeId, setTypeId] = useState('');
  const [description, setDescription] = useState('');
  const [buildingId, setBuildingId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [floorLocation, setFloorLocation] = useState('');
  const [incidentDate, setIncidentDate] = useState(new Date().toISOString().slice(0, 10));
  const [incidentTime, setIncidentTime] = useState(new Date().toISOString().slice(11, 16));
  const [severity, setSeverity] = useState<IncSeverity>('medium');
  const [impact, setImpact] = useState<IncImpact>('moderate');
  const [priority, setPriority] = useState<IncPriority>('normal');
  const [priorityOverrideReason, setPriorityOverrideReason] = useState('');
  const [confidentiality, setConfidentiality] = useState<IncConfidentiality>('internal');
  const [source, setSource] = useState<IncSource>('manual_security');
  const [affectedPerson, setAffectedPerson] = useState('');
  const [witnesses, setWitnesses] = useState('');
  const [suspectedIndividual, setSuspectedIndividual] = useState('');
  const [assignedToUserId, setAssignedToUserId] = useState('');
  const [expectedResolutionDate, setExpectedResolutionDate] = useState('');
  const [relatedAssetRef, setRelatedAssetRef] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const suggested = computeSuggestedPriority(metadata, severity, impact);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (incidentToEdit) {
      setTitle(incidentToEdit.title);
      setCategoryId(incidentToEdit.categoryId);
      setTypeId(incidentToEdit.typeId || '');
      setDescription(incidentToEdit.isRedacted ? '' : incidentToEdit.description);
      setBuildingId(incidentToEdit.buildingId);
      setDepartmentId(incidentToEdit.departmentId || '');
      setFloorLocation(incidentToEdit.floorLocation || '');
      setIncidentDate(incidentToEdit.incidentDate);
      setIncidentTime(incidentToEdit.incidentTime);
      setSeverity(incidentToEdit.severity);
      setImpact(incidentToEdit.impact);
      setPriority(incidentToEdit.priority);
      setPriorityOverrideReason(incidentToEdit.priorityOverrideReason || '');
      setConfidentiality(incidentToEdit.confidentiality);
      setSource(incidentToEdit.source);
      setAffectedPerson(incidentToEdit.affectedPerson || '');
      setWitnesses(incidentToEdit.witnesses || '');
      setSuspectedIndividual(incidentToEdit.suspectedIndividual || '');
      setAssignedToUserId(incidentToEdit.assignedToUserId || '');
      setExpectedResolutionDate(incidentToEdit.expectedResolutionDate || '');
      setRelatedAssetRef(incidentToEdit.relatedAssetRef || '');
      setNotes(incidentToEdit.notes || '');
    } else {
      setTitle('');
      setCategoryId(metadata?.categories?.[0]?.id || '');
      setTypeId('');
      setDescription('');
      setBuildingId(metadata?.buildings?.[0]?.id || '');
      setDepartmentId('');
      setFloorLocation('');
      setIncidentDate(new Date().toISOString().slice(0, 10));
      setIncidentTime(new Date().toISOString().slice(11, 16));
      setSeverity('medium');
      setImpact('moderate');
      setPriority('normal');
      setPriorityOverrideReason('');
      setConfidentiality('internal');
      setSource('manual_security');
      setAffectedPerson('');
      setWitnesses('');
      setSuspectedIndividual('');
      setAssignedToUserId('');
      setExpectedResolutionDate('');
      setRelatedAssetRef('');
      setNotes('');
    }
  }, [isOpen, incidentToEdit, metadata]);

  useEffect(() => {
    if (!incidentToEdit) {
      setPriority(suggested);
    }
  }, [suggested, incidentToEdit]);

  if (!isOpen) return null;

  const filteredTypes = (metadata?.types || []).filter((t) => t.categoryId === categoryId && t.isActive);
  const needsOverrideReason = priority !== suggested;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim() || !categoryId || !buildingId) {
      setError(isEn ? 'Please fill required fields.' : 'لطفاً فیلدهای الزامی را تکمیل کنید.');
      return;
    }
    if (needsOverrideReason && !priorityOverrideReason.trim()) {
      setError(isEn ? 'Reason is required when overriding suggested priority.' : 'در صورت تغییر اولویت پیشنهادی، ثبت علت الزامی است.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const assignedUser = metadata?.users?.find((u) => u.id === assignedToUserId);
      const res = incidentToEdit
        ? await updateIncidentApi(incidentToEdit.id, {
            title: title.trim(),
            description: description.trim(),
            floorLocation,
            severity,
            impact,
            priority,
            priorityOverrideReason: priorityOverrideReason.trim() || undefined,
            confidentiality,
            affectedPerson,
            witnesses,
            suspectedIndividual,
            relatedAssetRef,
            notes,
          })
        : await createIncidentApi({
            title: title.trim(),
            categoryId,
            typeId: typeId || undefined,
            description: description.trim(),
            buildingId,
            departmentId: departmentId || undefined,
            floorLocation,
            incidentDate,
            incidentTime,
            severity,
            impact,
            priority,
            priorityOverrideReason: priorityOverrideReason.trim() || undefined,
            confidentiality,
            source,
            affectedPerson: affectedPerson || undefined,
            witnesses: witnesses || undefined,
            suspectedIndividual: suspectedIndividual || undefined,
            assignedToUserId: assignedToUserId || undefined,
            assignedToName: assignedUser?.fullName || undefined,
            expectedResolutionDate: expectedResolutionDate || undefined,
            relatedAssetRef: relatedAssetRef || undefined,
            notes: notes || undefined,
          });
      onSaved(res.incident);
      onClose();
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Failed saving incident.' : 'خطا در ذخیره حادثه.'));
    } finally {
      setSaving(false);
    }
  };

  const inputCls = incInputClass(isLightMode);

  return (
    <div className="fixed inset-0 z-[2100] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <form
        onSubmit={handleSubmit}
        className={`w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] ${
          isLightMode ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-white/15 text-slate-100'
        }`}
      >
        <ModalHeader
          title={incidentToEdit ? (isEn ? 'Edit Incident' : 'ویرایش حادثه') : (isEn ? 'Register New Incident' : 'ثبت حادثه جدید')}
          subtitle={isEn ? 'Severity and priority are tracked separately with audit trail' : 'شدت و اولویت به‌صورت مجزا و با تاریخچه تغییر ثبت می‌شوند'}
          icon={<div className="p-2 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30"><AlertOctagon className="w-4 h-4" /></div>}
          onClose={onClose}
          isLightMode={isLightMode}
          isEn={isEn}
        />
        <div className="p-5 overflow-y-auto space-y-3">
          {error && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{error}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Incident Title *' : 'عنوان حادثه *'}</label>
              <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} required />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Category *' : 'دسته‌بندی *'}</label>
              <select value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setTypeId(''); }} className={inputCls} disabled={Boolean(incidentToEdit)} required>
                {(metadata?.categories || []).filter((c) => c.isActive).map((c) => (
                  <option key={c.id} value={c.id}>{isEn ? c.name : c.nameFa}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Incident Type' : 'نوع حادثه'}</label>
              <select value={typeId} onChange={(e) => setTypeId(e.target.value)} className={inputCls} disabled={Boolean(incidentToEdit)}>
                <option value="">{isEn ? 'Optional...' : 'اختیاری...'}</option>
                {filteredTypes.map((t) => <option key={t.id} value={t.id}>{isEn ? t.name : t.nameFa}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Building *' : 'ساختمان *'}</label>
              <select value={buildingId} onChange={(e) => setBuildingId(e.target.value)} className={inputCls} disabled={Boolean(incidentToEdit)} required>
                {(metadata?.buildings || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Floor / Exact Location' : 'طبقه / موقعیت دقیق'}</label>
              <input value={floorLocation} onChange={(e) => setFloorLocation(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Incident Date *' : 'تاریخ وقوع *'}</label>
              <LocalizedDateInput isEn={isEn} value={incidentDate} onChange={(v) => setIncidentDate(v)} className={inputCls} disabled={Boolean(incidentToEdit)} required />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Incident Time *' : 'ساعت وقوع *'}</label>
              <input type="time" value={incidentTime} onChange={(e) => setIncidentTime(e.target.value)} className={inputCls} disabled={Boolean(incidentToEdit)} required />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Severity (Impact Seriousness)' : 'شدت حادثه'}</label>
              <select value={severity} onChange={(e) => setSeverity(e.target.value as IncSeverity)} className={inputCls}>
                <option value="low">{isEn ? 'Low' : 'کم'}</option>
                <option value="medium">{isEn ? 'Medium' : 'متوسط'}</option>
                <option value="high">{isEn ? 'High' : 'بالا'}</option>
                <option value="critical">{isEn ? 'Critical' : 'بحرانی'}</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Impact' : 'میزان اثرگذاری'}</label>
              <select value={impact} onChange={(e) => setImpact(e.target.value as IncImpact)} className={inputCls}>
                <option value="minor">{isEn ? 'Minor' : 'جزئی'}</option>
                <option value="moderate">{isEn ? 'Moderate' : 'متوسط'}</option>
                <option value="major">{isEn ? 'Major' : 'عمده'}</option>
                <option value="severe">{isEn ? 'Severe' : 'شدید'}</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">
                {isEn ? `Priority (Suggested: ${suggested})` : `اولویت (پیشنهاد سیستم: ${suggested})`}
              </label>
              <select value={priority} onChange={(e) => setPriority(e.target.value as IncPriority)} className={inputCls}>
                <option value="low">{isEn ? 'Low' : 'کم'}</option>
                <option value="normal">{isEn ? 'Normal' : 'عادی'}</option>
                <option value="high">{isEn ? 'High' : 'بالا'}</option>
                <option value="urgent">{isEn ? 'Urgent' : 'فوری'}</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Confidentiality Level' : 'سطح محرمانگی'}</label>
              <select value={confidentiality} onChange={(e) => setConfidentiality(e.target.value as IncConfidentiality)} className={inputCls}>
                <option value="internal">{isEn ? 'Internal' : 'داخلی'}</option>
                <option value="restricted">{isEn ? 'Restricted' : 'محدود'}</option>
                <option value="confidential">{isEn ? 'Confidential' : 'محرمانه'}</option>
              </select>
            </div>
            {needsOverrideReason && (
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold mb-1 text-amber-400">
                  {isEn ? 'Priority Override Reason *' : 'علت تغییر اولویت پیشنهادی *'}
                </label>
                <input value={priorityOverrideReason} onChange={(e) => setPriorityOverrideReason(e.target.value)} className={inputCls} required />
              </div>
            )}
            {!incidentToEdit && (
              <>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Source' : 'منبع گزارش'}</label>
                  <select value={source} onChange={(e) => setSource(e.target.value as IncSource)} className={inputCls}>
                    {Object.entries(SOURCE_LABELS).map(([k, v]) => <option key={k} value={k}>{isEn ? v.en : v.fa}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Assign Owner (Optional)' : 'مسئول بررسی (اختیاری)'}</label>
                  <select value={assignedToUserId} onChange={(e) => setAssignedToUserId(e.target.value)} className={inputCls}>
                    <option value="">{isEn ? 'Unassigned' : 'ارجاع‌نشده'}</option>
                    {(metadata?.users || []).map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
                  </select>
                </div>
              </>
            )}
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Description *' : 'شرح کامل حادثه *'}</label>
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className={inputCls} required />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Affected Person' : 'فرد متاثر'}</label>
              <input value={affectedPerson} onChange={(e) => setAffectedPerson(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Witnesses' : 'شهود'}</label>
              <input value={witnesses} onChange={(e) => setWitnesses(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Related Asset / Equipment' : 'تجهیز / مال مرتبط'}</label>
              <input value={relatedAssetRef} onChange={(e) => setRelatedAssetRef(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Expected Resolution Date' : 'مهلت حل حادثه'}</label>
              <LocalizedDateInput isEn={isEn} value={expectedResolutionDate} onChange={(v) => setExpectedResolutionDate(v)} className={inputCls} />
            </div>
          </div>
        </div>
        <div className="px-5 py-3 border-t border-white/10 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3.5 py-2 rounded-xl bg-white/5 text-xs font-semibold cursor-pointer">{isEn ? 'Cancel' : 'انصراف'}</button>
          <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
            {saving ? (isEn ? 'Saving...' : 'در حال ثبت...') : (isEn ? 'Save Incident' : 'ثبت حادثه')}
          </button>
        </div>
      </form>
    </div>
  );
};

export const IncidentAssignModal: React.FC<{
  incident: IncIncident | null;
  metadata: IncMetadata | null;
  onClose: () => void;
  onDone: () => void;
  isEn: boolean;
  isLightMode: boolean;
}> = ({ incident, metadata, onClose, onDone, isEn, isLightMode }) => {
  const [assigneeId, setAssigneeId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!incident) return;
    setAssigneeId(incident.assignedToUserId || metadata?.users?.[0]?.id || '');
    setDepartmentId(incident.responsibleDepartmentId || '');
    setDueDate(incident.expectedResolutionDate || '');
    setReason('');
    setError(null);
  }, [incident, metadata]);

  if (!incident) return null;
  const isReassign = Boolean(incident.assignedToUserId);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = metadata?.users?.find((u) => u.id === assigneeId);
    if (!user) return;
    if (isReassign && !reason.trim()) {
      setError(isEn ? 'Reassignment reason is required.' : 'ثبت دلیل تغییر مسئول الزامی است.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await assignIncidentApi(incident.id, {
        assigneeUserId: user.id,
        assigneeName: user.fullName,
        departmentId: departmentId || undefined,
        expectedResolutionDate: dueDate || undefined,
        reason: reason.trim() || undefined,
        isReassign,
      });
      onDone();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed assigning incident');
    } finally {
      setSaving(false);
    }
  };

  const inputCls = incInputClass(isLightMode);

  return (
    <div className="fixed inset-0 z-[2100] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <form onSubmit={submit} className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${isLightMode ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-white/15 text-slate-100'}`}>
        <ModalHeader
          title={isReassign ? (isEn ? 'Reassign Incident' : 'تغییر مسئول حادثه') : (isEn ? 'Assign Incident' : 'ارجاع حادثه')}
          subtitle={incident.referenceCode}
          icon={<div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30"><UserCheck className="w-4 h-4" /></div>}
          onClose={onClose}
          isLightMode={isLightMode}
          isEn={isEn}
        />
        <div className="p-5 space-y-3">
          {error && <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{error}</div>}
          <div>
            <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Responsible User *' : 'کاربر مسئول *'}</label>
            <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} className={inputCls} required>
              {(metadata?.users || []).map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Department / Team' : 'واحد / تیم مسئول'}</label>
            <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className={inputCls}>
              <option value="">{isEn ? 'Default' : 'پیش‌فرض'}</option>
              {(metadata?.departments || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Expected Resolution Date' : 'مهلت حل حادثه'}</label>
            <LocalizedDateInput isEn={isEn} value={dueDate} onChange={(v) => setDueDate(v)} className={inputCls} />
          </div>
          <div>
            <label className="block text-[11px] font-semibold mb-1">
              {isReassign ? (isEn ? 'Reason for Reassignment *' : 'دلیل تغییر مسئول *') : (isEn ? 'Assignment Note' : 'یادداشت ارجاع')}
            </label>
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} className={inputCls} required={isReassign} />
          </div>
        </div>
        <div className="px-5 py-3 border-t border-white/10 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3.5 py-2 rounded-xl bg-white/5 text-xs font-semibold cursor-pointer">{isEn ? 'Cancel' : 'انصراف'}</button>
          <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
            {saving ? (isEn ? 'Saving...' : 'در حال ثبت...') : (isEn ? 'Confirm' : 'تایید')}
          </button>
        </div>
      </form>
    </div>
  );
};

export const IncidentStatusModal: React.FC<{
  incident: IncIncident | null;
  targetStatus: IncStatus | null;
  mandatoryOpenActionsCount?: number;
  onClose: () => void;
  onDone: () => void;
  isEn: boolean;
  isLightMode: boolean;
}> = ({ incident, targetStatus, mandatoryOpenActionsCount = 0, onClose, onDone, isEn, isLightMode }) => {
  const [reason, setReason] = useState('');
  const [exceptionReason, setExceptionReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setReason('');
    setExceptionReason('');
    setError(null);
  }, [incident, targetStatus]);

  if (!incident || !targetStatus) return null;
  const needsException = targetStatus === 'closed' && mandatoryOpenActionsCount > 0;
  const needsReason = ['rejected', 'resolved', 'reopened'].includes(targetStatus);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await changeIncidentStatusApi(incident.id, {
        status: targetStatus,
        reason: reason.trim() || undefined,
        resolutionSummary: targetStatus === 'resolved' ? reason.trim() : undefined,
        closureNotes: targetStatus === 'closed' ? reason.trim() : undefined,
        exceptionReason: exceptionReason.trim() || undefined,
      });
      onDone();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Status transition failed');
    } finally {
      setSaving(false);
    }
  };

  const inputCls = incInputClass(isLightMode);

  return (
    <div className="fixed inset-0 z-[2100] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <form onSubmit={submit} className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${isLightMode ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-white/15 text-slate-100'}`}>
        <ModalHeader
          title={isEn ? `Change Status → ${targetStatus}` : `تغییر وضعیت به ${targetStatus}`}
          subtitle={incident.referenceCode}
          icon={<div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"><CheckCircle2 className="w-4 h-4" /></div>}
          onClose={onClose}
          isLightMode={isLightMode}
          isEn={isEn}
        />
        <div className="p-5 space-y-3">
          {error && <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{error}</div>}
          {needsException && (
            <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-200 text-xs space-y-2">
              <div>{isEn ? `${mandatoryOpenActionsCount} mandatory corrective action(s) are still incomplete.` : `${mandatoryOpenActionsCount} اقدام اصلاحی الزامی هنوز تکمیل نشده است.`}</div>
              <input
                value={exceptionReason}
                onChange={(e) => setExceptionReason(e.target.value)}
                placeholder={isEn ? 'Explicit exception reason to close anyway *' : 'دلیل استثنا برای بستن حادثه *'}
                className={inputCls}
                required
              />
            </div>
          )}
          <div>
            <label className="block text-[11px] font-semibold mb-1">
              {targetStatus === 'resolved'
                ? (isEn ? 'Resolution Summary *' : 'خلاصه حل حادثه *')
                : targetStatus === 'closed'
                ? (isEn ? 'Closure Notes' : 'یادداشت بستن حادثه')
                : (isEn ? 'Reason / Notes' : 'دلیل / توضیحات')}
            </label>
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className={inputCls} required={needsReason} />
          </div>
        </div>
        <div className="px-5 py-3 border-t border-white/10 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3.5 py-2 rounded-xl bg-white/5 text-xs font-semibold cursor-pointer">{isEn ? 'Cancel' : 'انصراف'}</button>
          <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
            {saving ? (isEn ? 'Updating...' : 'در حال ثبت...') : (isEn ? 'Confirm' : 'تایید')}
          </button>
        </div>
      </form>
    </div>
  );
};

export const CorrectiveActionModal: React.FC<{
  isOpen: boolean;
  incidentId: string;
  metadata: IncMetadata | null;
  onClose: () => void;
  onSaved: () => void;
  isEn: boolean;
  isLightMode: boolean;
}> = ({ isOpen, incidentId, metadata, onClose, onSaved, isEn, isLightMode }) => {
  const [title, setTitle] = useState('');
  const [actionType, setActionType] = useState<IncActionType>('corrective');
  const [description, setDescription] = useState('');
  const [responsibleUserId, setResponsibleUserId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<IncPriority>('normal');
  const [isMandatory, setIsMandatory] = useState(true);
  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const user = metadata?.users?.find((u) => u.id === responsibleUserId);
      await createIncActionApi({
        incidentId,
        actionType,
        title: title.trim(),
        description: description.trim() || undefined,
        responsibleUserId: responsibleUserId || undefined,
        responsibleName: user?.fullName || undefined,
        dueDate: dueDate || undefined,
        priority,
        isMandatory,
      });
      setTitle('');
      setDescription('');
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const inputCls = incInputClass(isLightMode);

  return (
    <div className="fixed inset-0 z-[2100] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <form onSubmit={submit} className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden ${isLightMode ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-white/15 text-slate-100'}`}>
        <ModalHeader
          title={isEn ? 'Add Action' : 'افزودن اقدام'}
          icon={<div className="p-2 rounded-xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/30"><ClipboardList className="w-4 h-4" /></div>}
          onClose={onClose}
          isLightMode={isLightMode}
          isEn={isEn}
        />
        <div className="p-5 space-y-3">
          <div>
            <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Action Title *' : 'عنوان اقدام *'}</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Type' : 'نوع اقدام'}</label>
              <select value={actionType} onChange={(e) => setActionType(e.target.value as IncActionType)} className={inputCls}>
                <option value="immediate">{isEn ? 'Immediate Response' : 'واکنش فوری'}</option>
                <option value="corrective">{isEn ? 'Corrective Action' : 'اقدام اصلاحی'}</option>
                <option value="preventive">{isEn ? 'Preventive Action' : 'اقدام پیشگیرانه'}</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Priority' : 'اولویت'}</label>
              <select value={priority} onChange={(e) => setPriority(e.target.value as IncPriority)} className={inputCls}>
                <option value="low">{isEn ? 'Low' : 'کم'}</option>
                <option value="normal">{isEn ? 'Normal' : 'عادی'}</option>
                <option value="high">{isEn ? 'High' : 'بالا'}</option>
                <option value="urgent">{isEn ? 'Urgent' : 'فوری'}</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Responsible Person' : 'مسئول انجام'}</label>
              <select value={responsibleUserId} onChange={(e) => setResponsibleUserId(e.target.value)} className={inputCls}>
                <option value="">{isEn ? 'Unassigned' : 'تعیین‌نشده'}</option>
                {(metadata?.users || []).map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Due Date' : 'مهلت انجام'}</label>
              <LocalizedDateInput isEn={isEn} value={dueDate} onChange={(v) => setDueDate(v)} className={inputCls} />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Description' : 'توضیحات'}</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className={inputCls} />
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input type="checkbox" checked={isMandatory} onChange={(e) => setIsMandatory(e.target.checked)} className="accent-amber-500" />
            <span>{isEn ? 'Mandatory before incident closure' : 'تکمیل پیش از بستن رسمی حادثه الزامی است'}</span>
          </label>
        </div>
        <div className="px-5 py-3 border-t border-white/10 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3.5 py-2 rounded-xl bg-white/5 text-xs font-semibold cursor-pointer">{isEn ? 'Cancel' : 'انصراف'}</button>
          <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
            {saving ? (isEn ? 'Saving...' : 'در حال ثبت...') : (isEn ? 'Create Action' : 'ثبت اقدام')}
          </button>
        </div>
      </form>
    </div>
  );
};

export const LogbookEntryModal: React.FC<{
  isOpen: boolean;
  metadata: IncMetadata | null;
  entryToEdit?: IncLogbookEntry | null;
  onClose: () => void;
  onSaved: () => void;
  isEn: boolean;
  isLightMode: boolean;
}> = ({ isOpen, metadata, entryToEdit, onClose, onSaved, isEn, isLightMode }) => {
  const [buildingId, setBuildingId] = useState('');
  const [location, setLocation] = useState('');
  const [shift, setShift] = useState<IncShift>('morning');
  const [categoryId, setCategoryId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [relatedPeople, setRelatedPeople] = useState('');
  const [requiresFollowup, setRequiresFollowup] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (entryToEdit) {
      setBuildingId(entryToEdit.buildingId);
      setLocation(entryToEdit.location || '');
      setShift(entryToEdit.shift);
      setCategoryId(entryToEdit.categoryId);
      setTitle(entryToEdit.title);
      setDescription(entryToEdit.description);
      setRelatedPeople(entryToEdit.relatedPeople || '');
      setRequiresFollowup(entryToEdit.requiresFollowup);
    } else {
      setBuildingId(metadata?.buildings?.[0]?.id || '');
      setLocation('');
      setShift('morning');
      setCategoryId(metadata?.logbookCategories?.[0]?.id || '');
      setTitle('');
      setDescription('');
      setRelatedPeople('');
      setRequiresFollowup(false);
    }
  }, [isOpen, entryToEdit, metadata]);

  if (!isOpen) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (entryToEdit) {
        await editLogbookEntryApi(entryToEdit.id, { title, description, location, relatedPeople, requiresFollowup });
      } else {
        await createLogbookEntryApi({ buildingId, location, shift, categoryId, title, description, relatedPeople, requiresFollowup });
      }
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const inputCls = incInputClass(isLightMode);

  return (
    <div className="fixed inset-0 z-[2100] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <form onSubmit={submit} className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden ${isLightMode ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-white/15 text-slate-100'}`}>
        <ModalHeader
          title={entryToEdit ? (isEn ? 'Edit Logbook Entry (Preserves History)' : 'ویرایش واقعه (با حفظ نسخه قبلی)') : (isEn ? 'New Occurrence Log Entry' : 'ثبت واقعه جدید در دفتر وقایع')}
          icon={<div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30"><BookOpen className="w-4 h-4" /></div>}
          onClose={onClose}
          isLightMode={isLightMode}
          isEn={isEn}
        />
        <div className="p-5 space-y-3">
          <div>
            <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Title *' : 'عنوان *'}</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Building *' : 'ساختمان *'}</label>
              <select value={buildingId} onChange={(e) => setBuildingId(e.target.value)} className={inputCls} disabled={Boolean(entryToEdit)} required>
                {(metadata?.buildings || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Shift' : 'شیفت'}</label>
              <select value={shift} onChange={(e) => setShift(e.target.value as IncShift)} className={inputCls} disabled={Boolean(entryToEdit)}>
                {Object.entries(SHIFT_LABELS).map(([k, v]) => <option key={k} value={k}>{isEn ? v.en : v.fa}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Category' : 'دسته‌بندی'}</label>
              <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputCls} disabled={Boolean(entryToEdit)}>
                {(metadata?.logbookCategories || []).filter((c) => c.isActive).map((c) => <option key={c.id} value={c.id}>{isEn ? c.name : c.nameFa}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Location' : 'موقعیت'}</label>
              <input value={location} onChange={(e) => setLocation(e.target.value)} className={inputCls} />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Description *' : 'شرح واقعه *'}</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className={inputCls} required />
          </div>
          <div>
            <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Related People' : 'افراد مرتبط'}</label>
            <input value={relatedPeople} onChange={(e) => setRelatedPeople(e.target.value)} className={inputCls} />
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input type="checkbox" checked={requiresFollowup} onChange={(e) => setRequiresFollowup(e.target.checked)} className="accent-amber-500" />
            <span>{isEn ? 'Requires follow-up' : 'نیازمند پیگیری بعدی است'}</span>
          </label>
        </div>
        <div className="px-5 py-3 border-t border-white/10 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3.5 py-2 rounded-xl bg-white/5 text-xs font-semibold cursor-pointer">{isEn ? 'Cancel' : 'انصراف'}</button>
          <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
            {saving ? (isEn ? 'Saving...' : 'در حال ثبت...') : (isEn ? 'Save Entry' : 'ذخیره واقعه')}
          </button>
        </div>
      </form>
    </div>
  );
};

export const ConvertLogbookModal: React.FC<{
  entry: IncLogbookEntry | null;
  metadata: IncMetadata | null;
  onClose: () => void;
  onConverted: (incident: IncIncident) => void;
  isEn: boolean;
  isLightMode: boolean;
}> = ({ entry, metadata, onClose, onConverted, isEn, isLightMode }) => {
  const [categoryId, setCategoryId] = useState('');
  const [severity, setSeverity] = useState<IncSeverity>('medium');
  const [impact, setImpact] = useState<IncImpact>('moderate');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!entry) return;
    setCategoryId(metadata?.categories?.[0]?.id || '');
    setError(null);
  }, [entry, metadata]);

  if (!entry) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await convertLogbookToIncidentApi(entry.id, { categoryId, severity, impact });
      onConverted(res.incident);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Conversion failed');
    } finally {
      setSaving(false);
    }
  };

  const inputCls = incInputClass(isLightMode);

  return (
    <div className="fixed inset-0 z-[2100] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <form onSubmit={submit} className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${isLightMode ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-white/15 text-slate-100'}`}>
        <ModalHeader
          title={isEn ? 'Convert Logbook Entry to Incident' : 'تبدیل واقعه به حادثه رسمی'}
          subtitle={`${entry.referenceCode} — ${entry.title}`}
          icon={<div className="p-2 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30"><AlertOctagon className="w-4 h-4" /></div>}
          onClose={onClose}
          isLightMode={isLightMode}
          isEn={isEn}
        />
        <div className="p-5 space-y-3">
          {error && <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{error}</div>}
          <p className="text-xs text-slate-400">
            {isEn
              ? 'The original Occurrence Logbook entry will be preserved and permanently linked to the new formal incident.'
              : 'رکورد اصلی دفتر وقایع حفظ شده و به‌صورت دائم به حادثه رسمی جدید متصل می‌شود.'}
          </p>
          <div>
            <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Incident Category *' : 'دسته‌بندی حادثه *'}</label>
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputCls} required>
              {(metadata?.categories || []).filter((c) => c.isActive).map((c) => <option key={c.id} value={c.id}>{isEn ? c.name : c.nameFa}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Severity' : 'شدت'}</label>
              <select value={severity} onChange={(e) => setSeverity(e.target.value as IncSeverity)} className={inputCls}>
                <option value="low">{isEn ? 'Low' : 'کم'}</option>
                <option value="medium">{isEn ? 'Medium' : 'متوسط'}</option>
                <option value="high">{isEn ? 'High' : 'بالا'}</option>
                <option value="critical">{isEn ? 'Critical' : 'بحرانی'}</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Impact' : 'اثرگذاری'}</label>
              <select value={impact} onChange={(e) => setImpact(e.target.value as IncImpact)} className={inputCls}>
                <option value="minor">{isEn ? 'Minor' : 'جزئی'}</option>
                <option value="moderate">{isEn ? 'Moderate' : 'متوسط'}</option>
                <option value="major">{isEn ? 'Major' : 'عمده'}</option>
                <option value="severe">{isEn ? 'Severe' : 'شدید'}</option>
              </select>
            </div>
          </div>
        </div>
        <div className="px-5 py-3 border-t border-white/10 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3.5 py-2 rounded-xl bg-white/5 text-xs font-semibold cursor-pointer">{isEn ? 'Cancel' : 'انصراف'}</button>
          <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
            {saving ? (isEn ? 'Converting...' : 'در حال تبدیل...') : (isEn ? 'Convert to Incident' : 'تبدیل به حادثه')}
          </button>
        </div>
      </form>
    </div>
  );
};

export const ShiftHandoverModal: React.FC<{
  isOpen: boolean;
  metadata: IncMetadata | null;
  onClose: () => void;
  onSaved: () => void;
  isEn: boolean;
  isLightMode: boolean;
}> = ({ isOpen, metadata, onClose, onSaved, isEn, isLightMode }) => {
  const [buildingId, setBuildingId] = useState('');
  const [outgoingShift, setOutgoingShift] = useState<IncShift>('morning');
  const [incomingShift, setIncomingShift] = useState<IncShift>('afternoon');
  const [ongoingIssues, setOngoingIssues] = useState('');
  const [outstandingTasks, setOutstandingTasks] = useState('');
  const [facilityObservations, setFacilityObservations] = useState('');
  const [notesForNextShift, setNotesForNextShift] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setBuildingId(metadata?.buildings?.[0]?.id || '');
    setOngoingIssues('');
    setOutstandingTasks('');
    setFacilityObservations('');
    setNotesForNextShift('');
  }, [isOpen, metadata]);

  if (!isOpen) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await createShiftHandoverApi({
        buildingId,
        outgoingShift,
        incomingShift,
        ongoingIssues,
        outstandingTasks,
        facilityObservations,
        notesForNextShift,
      });
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const inputCls = incInputClass(isLightMode);

  return (
    <div className="fixed inset-0 z-[2100] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <form onSubmit={submit} className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden ${isLightMode ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-white/15 text-slate-100'}`}>
        <ModalHeader
          title={isEn ? 'Record Shift Handover' : 'ثبت تحویل شیفت'}
          subtitle={isEn ? 'Open incidents remain active and are auto-linked for continuity' : 'حوادث باز به‌صورت خودکار ضمیمه می‌شوند و بسته نمی‌شوند'}
          icon={<div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30"><ArrowRightLeft className="w-4 h-4" /></div>}
          onClose={onClose}
          isLightMode={isLightMode}
          isEn={isEn}
        />
        <div className="p-5 space-y-3">
          <div>
            <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Building *' : 'ساختمان *'}</label>
            <select value={buildingId} onChange={(e) => setBuildingId(e.target.value)} className={inputCls} required>
              {(metadata?.buildings || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Outgoing Shift' : 'شیفت تحویل‌دهنده'}</label>
              <select value={outgoingShift} onChange={(e) => setOutgoingShift(e.target.value as IncShift)} className={inputCls}>
                {Object.entries(SHIFT_LABELS).map(([k, v]) => <option key={k} value={k}>{isEn ? v.en : v.fa}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Incoming Shift' : 'شیفت تحویل‌گیرنده'}</label>
              <select value={incomingShift} onChange={(e) => setIncomingShift(e.target.value as IncShift)} className={inputCls}>
                {Object.entries(SHIFT_LABELS).map(([k, v]) => <option key={k} value={k}>{isEn ? v.en : v.fa}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Ongoing Issues' : 'موضوعات جاری'}</label>
            <textarea value={ongoingIssues} onChange={(e) => setOngoingIssues(e.target.value)} rows={2} className={inputCls} />
          </div>
          <div>
            <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Outstanding Tasks' : 'اقدامات باقی‌مانده'}</label>
            <textarea value={outstandingTasks} onChange={(e) => setOutstandingTasks(e.target.value)} rows={2} className={inputCls} />
          </div>
          <div>
            <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Facility / Equipment Notes' : 'مشاهدات تاسیساتی / تجهیزات'}</label>
            <input value={facilityObservations} onChange={(e) => setFacilityObservations(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Notes for Next Shift' : 'توصیه‌ها برای شیفت بعدی'}</label>
            <textarea value={notesForNextShift} onChange={(e) => setNotesForNextShift(e.target.value)} rows={2} className={inputCls} />
          </div>
        </div>
        <div className="px-5 py-3 border-t border-white/10 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3.5 py-2 rounded-xl bg-white/5 text-xs font-semibold cursor-pointer">{isEn ? 'Cancel' : 'انصراف'}</button>
          <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
            {saving ? (isEn ? 'Submitting...' : 'در حال ثبت...') : (isEn ? 'Record Handover' : 'ثبت تحویل شیفت')}
          </button>
        </div>
      </form>
    </div>
  );
};

export const CategoriesConfigModal: React.FC<{
  isOpen: boolean;
  mode: 'incident' | 'logbook';
  metadata: IncMetadata | null;
  onClose: () => void;
  onSaved: () => void;
  isEn: boolean;
  isLightMode: boolean;
}> = ({ isOpen, mode, metadata, onClose, onSaved, isEn, isLightMode }) => {
  const [name, setName] = useState('');
  const [nameFa, setNameFa] = useState('');
  const [code, setCode] = useState('');
  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;
  const list = mode === 'incident' ? metadata?.categories || [] : metadata?.logbookCategories || [];

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      if (mode === 'incident') {
        await saveIncCategory({ name: name.trim(), nameFa: nameFa.trim() || name.trim(), code: code.trim() || undefined });
      } else {
        await saveIncLogbookCategory({ name: name.trim(), nameFa: nameFa.trim() || name.trim(), code: code.trim() || undefined });
      }
      setName('');
      setNameFa('');
      setCode('');
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  const inputCls = incInputClass(isLightMode);

  return (
    <div className="fixed inset-0 z-[2100] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <div className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden ${isLightMode ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-white/15 text-slate-100'}`}>
        <ModalHeader
          title={mode === 'incident' ? (isEn ? 'Configure Incident Categories' : 'مدیریت دسته‌بندی حوادث') : (isEn ? 'Configure Logbook Categories' : 'مدیریت دسته‌بندی دفتر وقایع')}
          icon={<div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30"><Settings2 className="w-4 h-4" /></div>}
          onClose={onClose}
          isLightMode={isLightMode}
          isEn={isEn}
        />
        <div className="p-5 space-y-4">
          <div className="max-h-48 overflow-y-auto space-y-1.5">
            {list.map((c) => (
              <div key={c.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs">
                <span>{isEn ? c.name : c.nameFa}</span>
                <span className="font-mono text-[10px] text-slate-400">{c.code}</span>
              </div>
            ))}
          </div>
          <form onSubmit={handleAdd} className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={isEn ? 'English Name *' : 'نام انگلیسی *'} className={inputCls} required />
            <input value={nameFa} onChange={(e) => setNameFa(e.target.value)} placeholder={isEn ? 'Persian Name' : 'نام فارسی'} className={inputCls} />
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder={isEn ? 'Code' : 'کد'} className={inputCls} />
            <button type="submit" disabled={saving} className="col-span-3 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer">
              {saving ? '...' : (isEn ? 'Add Category' : 'افزودن دسته‌بندی')}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
