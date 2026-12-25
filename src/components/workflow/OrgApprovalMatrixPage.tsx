import React, { useEffect, useState, useCallback } from 'react';
import {
  Building2,
  ShieldCheck,
  Users,
  Network,
  Plus,
  Trash2,
  Save,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Edit3,
  History,
  Lock,
} from 'lucide-react';
import { workflowApi, WfDirectoryUser, WfMetadataResponse } from '../../services/workflowApi';
import { WfAdAttributeMapping, WfApprovalPolicy } from '../../types/workflow';
import { formatPanelDateTime } from '../../utils/dateLocale';

interface OrgApprovalMatrixPageProps {
  isEn?: boolean;
  isLightMode?: boolean;
}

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

export const OrgApprovalMatrixPage: React.FC<OrgApprovalMatrixPageProps> = ({
  isEn = false,
  isLightMode = false,
}) => {
  const [tab, setTab] = useState<'policies' | 'org' | 'users' | 'ad'>('policies');
  const [meta, setMeta] = useState<WfMetadataResponse | null>(null);
  const [orgUsers, setOrgUsers] = useState<WfDirectoryUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

  // Policy form
  const [editingPolicyId, setEditingPolicyId] = useState<string | null>(null);
  const [polDraft, setPolDraft] = useState<Partial<WfApprovalPolicy>>({
    nameFa: '',
    nameEn: '',
    sourceModule: 'visitor',
    requestType: 'visit_request',
    departmentId: null,
    buildingId: null,
    priority: null,
    positionTitle: '',
    workflowDefinitionId: '',
    priorityOrder: 50,
    allowSelfApproval: false,
    isActive: true,
  });

  // Org Unit extension form
  const [newUnitType, setNewUnitType] = useState<'company' | 'business_unit' | 'sub_department' | 'position'>('business_unit');
  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitCode, setNewUnitCode] = useState('');

  // User org assignment modal
  const [selectedUser, setSelectedUser] = useState<WfDirectoryUser | null>(null);
  const [userDraft, setUserDraft] = useState<any>({});
  const [userSearch, setUserSearch] = useState('');

  // AD Mapping draft
  const [adDraft, setAdDraft] = useState<WfAdAttributeMapping | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [m, u] = await Promise.all([workflowApi.getMetadata(), workflowApi.getOrgUsers()]);
      setMeta(m);
      setOrgUsers(u.users || []);
      setAdDraft(m.adMapping);
      if (!polDraft.workflowDefinitionId && m.definitions.length > 0) {
        setPolDraft((p) => ({ ...p, workflowDefinitionId: m.definitions[0].id }));
      }
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Failed to load matrix data' : 'خطا در دریافت اطلاعات ماتریس'));
    } finally {
      setLoading(false);
    }
  }, [isEn, polDraft.workflowDefinitionId]);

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

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!polDraft.nameEn?.trim() || !polDraft.workflowDefinitionId) {
      setError(isEn ? 'Policy name and workflow template are required.' : 'نام سیاست و قالب گردش کار الزامی است.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      if (editingPolicyId) {
        const res = await workflowApi.updatePolicy(editingPolicyId, polDraft);
        setNotice(
          isEn
            ? `Policy updated to v${res.policy.version}. Pending instances retain their original snapshot.`
            : `سیاست به نسخه v${res.policy.version} ارتقاء یافت. درخواست‌های باز با اسنپ‌شات قبلی حفظ شدند.`
        );
      } else {
        await workflowApi.createPolicy(polDraft);
        setNotice(isEn ? 'Approval policy created.' : 'سیاست جدید ماتریس تایید ثبت شد.');
      }
      setEditingPolicyId(null);
      setPolDraft({
        nameFa: '',
        nameEn: '',
        sourceModule: 'visitor',
        requestType: 'visit_request',
        departmentId: null,
        buildingId: null,
        priority: null,
        positionTitle: '',
        workflowDefinitionId: meta?.definitions[0]?.id || '',
        priorityOrder: 50,
        allowSelfApproval: false,
        isActive: true,
      });
      await loadData();
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Failed to save policy' : 'خطا در ذخیره سیاست'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePolicy = async (id: string) => {
    setError('');
    try {
      await workflowApi.deletePolicy(id);
      setNotice(isEn ? 'Policy removed.' : 'سیاست حذف شد.');
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed');
    }
  };

  const handleAddOrgUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUnitName.trim()) return;
    setSaving(true);
    setError('');
    try {
      await workflowApi.createOrgUnit({ unitType: newUnitType, name: newUnitName.trim(), code: newUnitCode.trim() || null });
      setNewUnitName('');
      setNewUnitCode('');
      setNotice(isEn ? 'Organizational unit added.' : 'واحد سازمانی جدید ثبت شد.');
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed');
    } finally {
      setSaving(false);
    }
  };

  const handleSetDeptHead = async (deptId: string, headUserId: string) => {
    setError('');
    setNotice('');
    try {
      await workflowApi.updateDepartmentHead(deptId, { headUserId: headUserId || null });
      setNotice(isEn ? 'Department head updated.' : 'مدیر دپارتمان بروزرسانی شد.');
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed');
    }
  };

  const openUserEditor = (u: WfDirectoryUser) => {
    setSelectedUser(u);
    setUserDraft({
      departmentId: u.departmentId || '',
      positionTitle: u.positionTitle || '',
      managerUserId: u.managerUserId || '',
      buildingIds: u.buildingIds || [],
      isDepartmentHead: Boolean(u.isDepartmentHead),
      allowMissingDepartmentException: Boolean(u.allowMissingDepartmentException),
      missingDepartmentReason: u.missingDepartmentReason || '',
      locallyManagedFields: u.locallyManagedFields || [],
      reason: '',
    });
  };

  const handleSaveUserOrg = async () => {
    if (!selectedUser) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await workflowApi.updateUserOrg(selectedUser.userId, {
        ...userDraft,
        departmentId: userDraft.departmentId || null,
        managerUserId: userDraft.managerUserId || null,
        username: selectedUser.username,
        displayName: selectedUser.displayName,
        userType: selectedUser.userType,
      });
      setNotice(
        isEn
          ? `Saved org assignment for ${selectedUser.username}. ${res.pendingAffectedCount} pending request(s) kept their original snapshot.`
          : `اطلاعات سازمانی ${selectedUser.username} ذخیره شد. ${res.pendingAffectedCount} درخواست باز با اسنپ‌شات قبلی حفظ شدند.`
      );
      setSelectedUser(null);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAdMapping = async () => {
    if (!adDraft) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await workflowApi.updateAdMapping(adDraft);
      setNotice(
        isEn
          ? 'AD attribute mapping saved. AD Manager remains strictly informational and never auto-grants approval authority.'
          : 'نگاشت ویژگی‌های AD ذخیره شد. فیلد Manager در AD به‌صورت خودکار مجوز تایید ایجاد نمی‌کند.'
      );
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed');
    } finally {
      setSaving(false);
    }
  };

  const filteredUsers = orgUsers.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.username.toLowerCase().includes(q) ||
      u.displayName.toLowerCase().includes(q) ||
      (u.departmentName || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-400" />
            <span>{isEn ? 'Organization & Approval Matrix' : 'ساختار سازمانی و ماتریس تایید'}</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {isEn
              ? 'Reuses existing organizations, buildings, and departments. Manages approval policies, Local+AD user assignments, and AD attribute mapping.'
              : 'استفاده مجدد از سازمان‌ها، ساختمان‌ها و دپارتمان‌های موجود؛ مدیریت سیاست‌های تایید، انتساب کاربران محلی و AD و نگاشت ویژگی‌های AD.'}
          </p>
        </div>
        <button onClick={loadData} className="p-2 rounded-lg border border-white/10 text-slate-300 hover:bg-white/5 cursor-pointer">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-2">
        {[
          { id: 'policies', icon: ShieldCheck, en: 'Approval Policies', fa: 'سیاست‌های ماتریس تایید' },
          { id: 'org', icon: Building2, en: 'Organization & Dept Heads', fa: 'ساختار سازمانی و مدیران واحد' },
          { id: 'users', icon: Users, en: 'User Assignments (Local + AD)', fa: 'انتساب کاربران (محلی + AD)' },
          { id: 'ad', icon: Network, en: 'AD Attribute Mapping', fa: 'نگاشت ویژگی‌های AD' },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 cursor-pointer transition ${
                active
                  ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                  : 'border-white/10 text-slate-400 hover:bg-white/5'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {isEn ? t.en : t.fa}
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

      {/* TAB 1: APPROVAL POLICIES */}
      {tab === 'policies' && (
        <div className="space-y-4">
          {meta?.canManageMatrix && (
            <form onSubmit={handleSavePolicy} className={`rounded-xl border p-4 space-y-3 ${cardCls}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">
                  {editingPolicyId
                    ? isEn ? 'Edit Approval Policy (creates new version)' : 'ویرایش سیاست تایید (ارتقاء نسخه)'
                    : isEn ? 'Add Approval Policy Rule' : 'افزودن قانون جدید ماتریس تایید'}
                </span>
                {editingPolicyId && (
                  <button type="button" onClick={() => setEditingPolicyId(null)} className="text-[11px] text-slate-400 hover:text-white cursor-pointer">
                    {isEn ? 'Cancel Edit' : 'انصراف'}
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <input value={polDraft.nameFa || ''} onChange={(e) => setPolDraft({ ...polDraft, nameFa: e.target.value })} placeholder="نام فارسی سیاست" className={`px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`} />
                <input value={polDraft.nameEn || ''} onChange={(e) => setPolDraft({ ...polDraft, nameEn: e.target.value })} placeholder="English Policy Name *" className={`px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`} />
                <select value={polDraft.sourceModule || 'visitor'} onChange={(e) => setPolDraft({ ...polDraft, sourceModule: e.target.value })} className={`px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`}>
                  {MODULE_OPTIONS.map((m) => (
                    <option key={m.id} value={m.id}>{isEn ? m.en : m.fa}</option>
                  ))}
                </select>
                <input value={polDraft.requestType || ''} onChange={(e) => setPolDraft({ ...polDraft, requestType: e.target.value })} placeholder="requestType (e.g. *)" className={`px-2.5 py-1.5 rounded-lg border text-xs font-mono ${inputCls}`} />
                <select value={polDraft.departmentId || ''} onChange={(e) => setPolDraft({ ...polDraft, departmentId: e.target.value || null })} className={`px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`}>
                  <option value="">{isEn ? 'Any Department' : 'همه دپارتمان‌ها'}</option>
                  {(meta?.departments || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
                <select value={polDraft.buildingId || ''} onChange={(e) => setPolDraft({ ...polDraft, buildingId: e.target.value || null })} className={`px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`}>
                  <option value="">{isEn ? 'Any Building' : 'همه ساختمان‌ها'}</option>
                  {(meta?.buildings || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
                <select value={polDraft.workflowDefinitionId || ''} onChange={(e) => setPolDraft({ ...polDraft, workflowDefinitionId: e.target.value })} className={`px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`}>
                  <option value="">{isEn ? '-- Select Workflow Template --' : '-- انتخاب قالب گردش کار --'}</option>
                  {(meta?.definitions || []).map((d) => (
                    <option key={d.id} value={d.id}>{isEn ? d.nameEn : d.nameFa} (v{d.activeVersionNumber})</option>
                  ))}
                </select>
                <div className="flex items-center gap-2">
                  <input type="number" value={polDraft.priorityOrder ?? 50} onChange={(e) => setPolDraft({ ...polDraft, priorityOrder: Number(e.target.value) || 50 })} className={`w-20 px-2 py-1.5 rounded-lg border text-xs ${inputCls}`} title={isEn ? 'Lower runs first' : 'عدد کمتر = اولویت بیشتر'} />
                  <button type="submit" disabled={saving} className="flex-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer">
                    <Save className="w-3.5 h-3.5" />
                    {editingPolicyId ? (isEn ? 'Update' : 'بروزرسانی') : (isEn ? 'Add Rule' : 'افزودن')}
                  </button>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                <input type="checkbox" checked={Boolean(polDraft.allowSelfApproval)} onChange={(e) => setPolDraft({ ...polDraft, allowSelfApproval: e.target.checked })} className="accent-amber-500" />
                <span>{isEn ? 'Allow self-approval (disabled by default for security)' : 'اجازه تایید درخواست خود (به‌صورت پیش‌فرض غیرمجاز)'}</span>
              </label>
            </form>
          )}

          <div className={`rounded-xl border overflow-hidden ${cardCls}`}>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className={isLightMode ? 'bg-slate-100 text-slate-600' : 'bg-slate-950/60 text-slate-400'}>
                  <tr>
                    <th className="p-3 text-start">{isEn ? 'Policy' : 'سیاست'}</th>
                    <th className="p-3 text-start">{isEn ? 'Module / Type' : 'ماژول / نوع'}</th>
                    <th className="p-3 text-start">{isEn ? 'Scope' : 'محدوده'}</th>
                    <th className="p-3 text-start">{isEn ? 'Workflow Template' : 'قالب گردش کار'}</th>
                    <th className="p-3 text-start">{isEn ? 'Order / Ver' : 'ترتیب / نسخه'}</th>
                    <th className="p-3 text-end">{isEn ? 'Actions' : 'عملیات'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {(meta?.policies || []).map((p) => {
                    const def = meta?.definitions.find((d) => d.id === p.workflowDefinitionId);
                    const dept = p.departmentId ? meta?.departments.find((d) => d.id === p.departmentId)?.name : null;
                    const bld = p.buildingId ? meta?.buildings.find((b) => b.id === p.buildingId)?.name : null;
                    return (
                      <tr key={p.id} className="hover:bg-white/5">
                        <td className="p-3 font-semibold">{isEn ? p.nameEn : p.nameFa}</td>
                        <td className="p-3 font-mono text-[11px]">{p.sourceModule} / {p.requestType}</td>
                        <td className="p-3 text-[11px] text-slate-400">
                          {dept || (isEn ? 'All Depts' : 'همه دپارتمان‌ها')} · {bld || (isEn ? 'All Bldgs' : 'همه ساختمان‌ها')}
                        </td>
                        <td className="p-3 text-[11px] text-indigo-300">{def ? (isEn ? def.nameEn : def.nameFa) : p.workflowDefinitionId}</td>
                        <td className="p-3 font-mono text-[11px]">#{p.priorityOrder} · v{p.version}</td>
                        <td className="p-3 text-end whitespace-nowrap space-x-1 space-x-reverse">
                          {meta?.canManageMatrix && (
                            <>
                              <button
                                type="button"
                                onClick={() => { setEditingPolicyId(p.id); setPolDraft({ ...p }); }}
                                className="p-1.5 rounded border border-white/10 text-cyan-400 hover:bg-white/5 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePolicy(p.id)}
                                className="p-1.5 rounded border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ORG STRUCTURE & DEPT HEADS */}
      {tab === 'org' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className={`rounded-xl border p-4 space-y-3 ${cardCls}`}>
            <h2 className="text-xs font-bold">{isEn ? 'Shared Departments & Head Assignments' : 'دپارتمان‌های موجود و تعیین مدیر واحد'}</h2>
            <p className="text-[11px] text-slate-400">
              {isEn ? 'Directly linked to existing organization/department tables (zero duplication).' : 'متصل مستقیم به جداول سازمان و دپارتمان موجود (بدون جدول تکراری).'}
            </p>
            <div className="space-y-2 max-h-[420px] overflow-y-auto">
              {(meta?.departments || []).map((dept) => {
                const headCfg = meta?.departmentHeads.find((h) => h.departmentId === dept.id);
                return (
                  <div key={dept.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg border border-white/10 bg-slate-950/30">
                    <div>
                      <div className="text-xs font-semibold">{dept.name}</div>
                      <div className="text-[10px] text-slate-500 font-mono">{dept.id}</div>
                    </div>
                    <select
                      disabled={!meta?.canManageOrg}
                      value={headCfg?.headUserId || ''}
                      onChange={(e) => handleSetDeptHead(dept.id, e.target.value)}
                      className={`px-2 py-1 rounded border text-[11px] ${inputCls}`}
                    >
                      <option value="">{isEn ? '-- Assign Head --' : '-- تعیین مدیر واحد --'}</option>
                      {(meta?.users || []).map((u) => (
                        <option key={u.userId} value={u.userId}>{u.displayName} ({u.username})</option>
                      ))}
                    </select>
                  </div>
                );
              })}
              {(meta?.departments || []).length === 0 && (
                <div className="text-xs text-slate-400 py-4 text-center">
                  {isEn ? 'No departments defined yet. Add them in Buildings & Locations settings.' : 'هنوز دپارتمانی تعریف نشده است.'}
                </div>
              )}
            </div>
          </div>

          <div className={`rounded-xl border p-4 space-y-3 ${cardCls}`}>
            <h2 className="text-xs font-bold">{isEn ? 'Extended Units (Companies, Business Units, Positions)' : 'واحدهای تکمیلی (شرکت، واحد کسب‌وکار، زیرواحد، سمت)'}</h2>
            {meta?.canManageOrg && (
              <form onSubmit={handleAddOrgUnit} className="flex flex-wrap gap-2">
                <select value={newUnitType} onChange={(e) => setNewUnitType(e.target.value as any)} className={`px-2 py-1.5 rounded border text-xs ${inputCls}`}>
                  <option value="company">{isEn ? 'Company' : 'شرکت'}</option>
                  <option value="business_unit">{isEn ? 'Business Unit' : 'واحد کسب‌وکار'}</option>
                  <option value="sub_department">{isEn ? 'Sub-Department' : 'زیرواحد'}</option>
                  <option value="position">{isEn ? 'Position' : 'سمت سازمانی'}</option>
                </select>
                <input value={newUnitName} onChange={(e) => setNewUnitName(e.target.value)} placeholder={isEn ? 'Name...' : 'نام...'} className={`flex-1 min-w-[140px] px-2 py-1.5 rounded border text-xs ${inputCls}`} />
                <input value={newUnitCode} onChange={(e) => setNewUnitCode(e.target.value)} placeholder={isEn ? 'Code' : 'کد'} className={`w-24 px-2 py-1.5 rounded border text-xs font-mono ${inputCls}`} />
                <button type="submit" disabled={saving} className="px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer">
                  <Plus className="w-3.5 h-3.5" />
                  {isEn ? 'Add' : 'افزودن'}
                </button>
              </form>
            )}
            <div className="space-y-1.5 max-h-[340px] overflow-y-auto">
              {(meta?.orgUnits || []).map((ou) => (
                <div key={ou.id} className="flex items-center justify-between p-2 rounded-lg border border-white/10 bg-slate-950/30 text-xs">
                  <div>
                    <span className="font-mono text-[10px] text-amber-400 me-2">[{ou.unitType}]</span>
                    <span className="font-semibold">{ou.name}</span>
                    {ou.code && <span className="ms-2 text-[10px] text-slate-400 font-mono">{ou.code}</span>}
                  </div>
                  {meta?.canManageOrg && (
                    <button
                      type="button"
                      onClick={async () => { await workflowApi.deleteOrgUnit(ou.id); loadData(); }}
                      className="text-rose-400 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
              {(meta?.orgUnits || []).length === 0 && (
                <div className="text-xs text-slate-400 py-4 text-center">{isEn ? 'No extended units added yet.' : 'واحد تکمیلی ثبت نشده است.'}</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: UNIFIED USER ORG ASSIGNMENTS */}
      {tab === 'users' && (
        <div className={`rounded-xl border overflow-hidden ${cardCls}`}>
          <div className="p-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
            <input
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder={isEn ? 'Search Local & AD users...' : 'جستجوی کاربران محلی و اکتیو دایرکتوری...'}
              className={`w-full sm:w-72 px-3 py-1.5 rounded-lg border text-xs ${inputCls}`}
            />
            <span className="text-[11px] text-slate-400">
              {isEn ? `${filteredUsers.length} unified directory accounts` : `${filteredUsers.length} حساب یکپارچه (محلی + AD)`}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className={isLightMode ? 'bg-slate-100 text-slate-600' : 'bg-slate-950/60 text-slate-400'}>
                <tr>
                  <th className="p-3 text-start">{isEn ? 'User' : 'کاربر'}</th>
                  <th className="p-3 text-start">{isEn ? 'Source' : 'منبع'}</th>
                  <th className="p-3 text-start">{isEn ? 'Department' : 'دپارتمان'}</th>
                  <th className="p-3 text-start">{isEn ? 'Position' : 'سمت'}</th>
                  <th className="p-3 text-start">{isEn ? 'Manager' : 'مدیر'}</th>
                  <th className="p-3 text-start">{isEn ? 'Pending' : 'درخواست باز'}</th>
                  <th className="p-3 text-end">{isEn ? 'Action' : 'عملیات'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredUsers.map((u) => (
                  <tr key={`${u.userType}-${u.userId}`} className="hover:bg-white/5">
                    <td className="p-3">
                      <div className="font-semibold">{u.displayName}</div>
                      <div className="font-mono text-[10px] text-slate-400">{u.username}</div>
                    </td>
                    <td className="p-3 font-mono text-[10px]">{u.userType === 'ad' ? 'Active Directory' : 'Local'}</td>
                    <td className="p-3">
                      {u.departmentName || (
                        <span className="text-amber-400 text-[10px]">
                          {u.allowMissingDepartmentException ? (isEn ? 'Exception granted' : 'استثنای مدیریتی') : (isEn ? 'Unassigned' : 'تعیین‌نشده')}
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-slate-300">{u.positionTitle || '—'}</td>
                    <td className="p-3 text-slate-400 text-[11px]">{u.managerDisplayName || u.adManagerRaw || '—'}</td>
                    <td className="p-3 font-mono">{u.pendingCount || 0}</td>
                    <td className="p-3 text-end">
                      {meta?.canManageOrg && (
                        <button
                          type="button"
                          onClick={() => openUserEditor(u)}
                          className="px-2.5 py-1 rounded border border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/10 text-[11px] cursor-pointer"
                        >
                          {isEn ? 'Assign' : 'ویرایش'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: AD ATTRIBUTE MAPPING */}
      {tab === 'ad' && adDraft && (
        <div className={`rounded-xl border p-4 space-y-4 max-w-3xl ${cardCls}`}>
          <div className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-300 text-xs flex items-start gap-2">
            <Lock className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {isEn
                ? 'Security invariant: Active Directory manager attribute is informational only and NEVER automatically grants approval permissions.'
                : 'قانون امنیتی: فیلد Manager در اکتیو دایرکتوری صرفاً اطلاعاتی است و هرگز به‌صورت خودکار مجوز تایید ایجاد نمی‌کند.'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {[
              { key: 'displayName', attrKey: 'displayNameAttr', label: isEn ? 'Display Name' : 'نام نمایشی' },
              { key: 'email', attrKey: 'emailAttr', label: isEn ? 'Email' : 'ایمیل' },
              { key: 'department', attrKey: 'departmentAttr', label: isEn ? 'Department' : 'دپارتمان' },
              { key: 'title', attrKey: 'titleAttr', label: isEn ? 'Job Title' : 'سمت شغلی' },
              { key: 'manager', attrKey: 'managerAttr', label: isEn ? 'Manager' : 'مدیر مستقیم' },
              { key: 'organizationalUnit', attrKey: 'organizationalUnitAttr', label: isEn ? 'Organizational Unit (OU)' : 'واحد سازمانی (OU)' },
            ].map((row) => (
              <div key={row.key} className="p-2.5 rounded-lg border border-white/10 bg-slate-950/30 space-y-1.5">
                <div className="font-semibold">{row.label}</div>
                <input
                  value={(adDraft as any)[row.attrKey] || ''}
                  onChange={(e) => setAdDraft({ ...adDraft, [row.attrKey]: e.target.value })}
                  className={`w-full px-2 py-1 rounded border text-[11px] font-mono ${inputCls}`}
                />
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-slate-400">{isEn ? 'Authoritative source:' : 'منبع مرجع:'}</span>
                  <select
                    value={(adDraft.authoritativeSources as any)[row.key] || 'ad'}
                    onChange={(e) =>
                      setAdDraft({
                        ...adDraft,
                        authoritativeSources: {
                          ...adDraft.authoritativeSources,
                          [row.key]: e.target.value as 'ad' | 'local',
                        },
                      })
                    }
                    className={`px-2 py-0.5 rounded border text-[10px] ${inputCls}`}
                  >
                    <option value="ad">Active Directory</option>
                    <option value="local">{isEn ? 'Local Override' : 'بازنویسی محلی'}</option>
                  </select>
                </div>
              </div>
            ))}
          </div>
          {meta?.canManageAdMapping && (
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveAdMapping}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {isEn ? 'Save AD Mapping' : 'ذخیره نگاشت AD'}
            </button>
          )}
        </div>
      )}

      {/* User Org Edit Modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className={`w-full max-w-lg rounded-2xl border p-5 space-y-3 ${cardCls}`}>
            <h3 className="text-sm font-bold">
              {isEn ? 'Edit Organizational Assignment:' : 'ویرایش انتساب سازمانی:'} {selectedUser.displayName}
            </h3>
            <div className="p-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-300 text-[11px]">
              {isEn
                ? `Changing department does NOT silently reroute ${selectedUser.pendingCount || 0} pending request(s). Historical snapshots are preserved.`
                : `تغییر دپارتمان، ${selectedUser.pendingCount || 0} درخواست باز این کاربر را به‌صورت پنهان تغییر مسیر نمی‌دهد؛ اسنپ‌شات قبلی حفظ می‌شود.`}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">{isEn ? 'Department' : 'دپارتمان'}</label>
                <select value={userDraft.departmentId} onChange={(e) => setUserDraft({ ...userDraft, departmentId: e.target.value })} className={`w-full px-2.5 py-1.5 rounded border ${inputCls}`}>
                  <option value="">{isEn ? '-- None --' : '-- بدون دپارتمان --'}</option>
                  {(meta?.departments || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">{isEn ? 'Position Title' : 'سمت'}</label>
                <input value={userDraft.positionTitle} onChange={(e) => setUserDraft({ ...userDraft, positionTitle: e.target.value })} className={`w-full px-2.5 py-1.5 rounded border ${inputCls}`} />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">{isEn ? 'Direct Manager' : 'مدیر مستقیم'}</label>
                <select value={userDraft.managerUserId} onChange={(e) => setUserDraft({ ...userDraft, managerUserId: e.target.value })} className={`w-full px-2.5 py-1.5 rounded border ${inputCls}`}>
                  <option value="">{isEn ? '-- None --' : '-- هیچکدام --'}</option>
                  {(meta?.users || []).filter((u) => u.userId !== selectedUser.userId).map((u) => (
                    <option key={u.userId} value={u.userId}>{u.displayName} ({u.username})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">{isEn ? 'Change Reason' : 'علت تغییر'}</label>
                <input value={userDraft.reason} onChange={(e) => setUserDraft({ ...userDraft, reason: e.target.value })} placeholder={isEn ? 'Transfer note...' : 'توضیح جابجایی...'} className={`w-full px-2.5 py-1.5 rounded border ${inputCls}`} />
              </div>
            </div>
            {selectedUser.history && selectedUser.history.length > 0 && (
              <div className="pt-2 border-t border-white/10 max-h-24 overflow-y-auto space-y-1">
                <div className="text-[10px] font-semibold text-slate-400 flex items-center gap-1"><History className="w-3 h-3" /> {isEn ? 'Department Change History' : 'تاریخچه تغییر دپارتمان'}</div>
                {selectedUser.history.map((h: any, idx: number) => (
                  <div key={idx} className="text-[10px] text-slate-400">
                    {formatPanelDateTime(h.changedAt, isEn ? 'en' : 'fa')}: {h.previousDepartmentName || '—'} → {h.newDepartmentName || '—'} ({h.changedBy})
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setSelectedUser(null)} className="px-3 py-1.5 rounded-lg border border-white/15 text-xs cursor-pointer">
                {isEn ? 'Cancel' : 'انصراف'}
              </button>
              <button type="button" disabled={saving} onClick={handleSaveUserOrg} className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer">
                {isEn ? 'Save Assignment' : 'ذخیره'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
