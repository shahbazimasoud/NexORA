import React, { useEffect, useState } from 'react';
import {
  UserPlus,
  CalendarPlus,
  QrCode,
  ShieldAlert,
  Car,
  AlertTriangle,
  Printer,
  CheckCircle2,
  KeyRound,
} from 'lucide-react';
import { ModalHeader } from '../common/ModalHeader';
import {
  VamAccessPass,
  VamAccessRestriction,
  VamMetadata,
  VamPerson,
  VamVehicle,
} from '../../types/visitor';
import {
  createVamException,
  createVamPerson,
  createVamRequest,
  createVamRestriction,
  saveVamVehicle,
  searchDuplicatePersons,
  updateVamPerson,
} from '../../services/visitorApi';
import { PERSON_CATEGORIES, vamInputClass } from './VamShared';
import { LocalizedDateInput } from '../common/LocalizedDateInput';
import { formatPanelDateTime, getLocalIsoDate, getLocalTimeString } from '../../utils/dateLocale';

// ------------------------------------------------------------------------------
// Create / Edit Person Modal (with live duplicate search before create)
// ------------------------------------------------------------------------------
export const PersonFormModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  personToEdit?: VamPerson | null;
  onSaved: (person: VamPerson) => void;
  onSelectExisting?: (person: VamPerson) => void;
  isEn: boolean;
  isLightMode: boolean;
}> = ({ isOpen, onClose, personToEdit, onSaved, onSelectExisting, isEn, isLightMode }) => {
  const [fullName, setFullName] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [idType, setIdType] = useState<'national_id' | 'passport' | 'employee_card' | 'driver_license' | 'other'>('national_id');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [category, setCategory] = useState('visitor');
  const [notes, setNotes] = useState('');
  const [duplicates, setDuplicates] = useState<VamPerson[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setDuplicates([]);
    if (personToEdit) {
      setFullName(personToEdit.fullName || '');
      setNationalId(personToEdit.nationalIdMasked ? '' : personToEdit.nationalId || '');
      setIdType(personToEdit.idType || 'national_id');
      setPhone(personToEdit.phoneMasked ? '' : personToEdit.phone || '');
      setCompany(personToEdit.company || '');
      setCategory(personToEdit.category || 'visitor');
      setNotes(personToEdit.notes === '[Restricted]' ? '' : personToEdit.notes || '');
    } else {
      setFullName('');
      setNationalId('');
      setIdType('national_id');
      setPhone('');
      setCompany('');
      setCategory('visitor');
      setNotes('');
    }
  }, [isOpen, personToEdit]);

  useEffect(() => {
    if (!isOpen || personToEdit) return;
    if (fullName.trim().length < 3 && nationalId.trim().length < 5 && phone.trim().length < 6) {
      setDuplicates([]);
      return;
    }
    const timer = setTimeout(() => {
      searchDuplicatePersons({ fullName, nationalId, phone })
        .then((res) => setDuplicates(res.matches || []))
        .catch(() => {});
    }, 300);
    return () => clearTimeout(timer);
  }, [isOpen, personToEdit, fullName, nationalId, phone]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setError(isEn ? 'Full name is required.' : 'نام و نام خانوادگی الزامی است.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload: any = {
        fullName: fullName.trim(),
        idType,
        company: company.trim(),
        category,
      };
      if (nationalId.trim()) payload.nationalId = nationalId.trim();
      if (phone.trim()) payload.phone = phone.trim();
      if (notes.trim()) payload.notes = notes.trim();

      const res = personToEdit
        ? await updateVamPerson(personToEdit.id, payload)
        : await createVamPerson(payload);
      onSaved(res.person);
      onClose();
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Failed saving record.' : 'خطا در ذخیره اطلاعات شخص.'));
    } finally {
      setSaving(false);
    }
  };

  const inputCls = vamInputClass(isLightMode);

  return (
    <div className="fixed inset-0 z-[2100] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <form
        onSubmit={handleSubmit}
        className={`w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90dvh] ${
          isLightMode ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-white/15 text-slate-100'
        }`}
      >
        <ModalHeader
          title={personToEdit ? (isEn ? 'Edit Person Profile' : 'ویرایش مشخصات شخص') : (isEn ? 'Register New Person' : 'ثبت شخص / مراجع جدید')}
          subtitle={isEn ? 'Centralized registry — duplicate check runs automatically' : 'ثبت متمرکز اشخاص — بررسی تکراری بودن به صورت خودکار'}
          icon={<div className="p-2 rounded-xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/30"><UserPlus className="w-4 h-4" /></div>}
          onClose={onClose}
          isLightMode={isLightMode}
          isEn={isEn}
        />
        <div className="p-5 overflow-y-auto space-y-4">
          {error && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{error}</div>}

          {!personToEdit && duplicates.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-200 text-xs space-y-2">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{isEn ? 'Matching existing records found!' : 'رکوردهای مشابه قبلاً ثبت شده‌اند!'}</span>
              </div>
              {duplicates.slice(0, 3).map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-2 bg-black/20 rounded-lg px-2.5 py-1.5">
                  <span>{d.fullName} {d.company ? `(${d.company})` : ''}</span>
                  {onSelectExisting && (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectExisting(d);
                        onClose();
                      }}
                      className="px-2 py-0.5 rounded bg-cyan-600 text-white text-[10px] font-bold cursor-pointer"
                    >
                      {isEn ? 'Reuse' : 'استفاده مجدد'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Full Name *' : 'نام و نام خانوادگی *'}</label>
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputCls} required />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'ID Type' : 'نوع مدرک'}</label>
              <select value={idType} onChange={(e) => setIdType(e.target.value as any)} className={inputCls}>
                <option value="national_id">{isEn ? 'National ID' : 'کد ملی'}</option>
                <option value="passport">{isEn ? 'Passport' : 'گذرنامه'}</option>
                <option value="driver_license">{isEn ? 'Driver License' : 'گواهینامه'}</option>
                <option value="employee_card">{isEn ? 'Employee Card' : 'کارت پرسنلی'}</option>
                <option value="other">{isEn ? 'Other' : 'سایر'}</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'ID Number' : 'شماره شناسایی / کد ملی'}</label>
              <input value={nationalId} onChange={(e) => setNationalId(e.target.value)} className={inputCls} placeholder={personToEdit?.nationalIdMasked ? '•••••• (unchanged)' : ''} />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Contact Phone' : 'شماره تماس'}</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} placeholder={personToEdit?.phoneMasked ? '•••••• (unchanged)' : ''} />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Category' : 'دسته‌بندی'}</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
                {PERSON_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{isEn ? c.en : c.fa}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Company / Organization' : 'شرکت / سازمان'}</label>
              <input value={company} onChange={(e) => setCompany(e.target.value)} className={inputCls} />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Notes' : 'یادداشت'}</label>
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className={inputCls} />
            </div>
          </div>
        </div>
        <div className="px-5 py-3 border-t border-white/10 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold cursor-pointer">
            {isEn ? 'Cancel' : 'انصراف'}
          </button>
          <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
            {saving ? (isEn ? 'Saving...' : 'در حال ذخیره...') : (isEn ? 'Save Person' : 'ذخیره شخص')}
          </button>
        </div>
      </form>
    </div>
  );
};

// ------------------------------------------------------------------------------
// Create Visit Request Modal
// ------------------------------------------------------------------------------
export const VisitRequestModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  persons: VamPerson[];
  metadata: VamMetadata | null;
  defaultPersonId?: string;
  isUnscheduled?: boolean;
  onCreated: (res: { pass?: VamAccessPass }) => void;
  isEn: boolean;
  isLightMode: boolean;
}> = ({ isOpen, onClose, persons, metadata, defaultPersonId, isUnscheduled = false, onCreated, isEn, isLightMode }) => {
  const [personId, setPersonId] = useState(defaultPersonId || '');
  const [hostName, setHostName] = useState('');
  const [departmentName, setDepartmentName] = useState('');
  const [buildingId, setBuildingId] = useState('');
  const [visitDate, setVisitDate] = useState(() => getLocalIsoDate());
  const [expectedArrival, setExpectedArrival] = useState(() => (isUnscheduled ? getLocalTimeString() : '09:00'));
  const [expectedDeparture, setExpectedDeparture] = useState('17:00');
  const [purpose, setPurpose] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const now = new Date();
    const localToday = getLocalIsoDate(now);
    const localNowTime = getLocalTimeString(now);
    const departureDate = new Date(now.getTime() + 60 * 60 * 1000);
    const defaultDeparture =
      isUnscheduled && localNowTime >= '17:00'
        ? departureDate.getDate() === now.getDate()
          ? getLocalTimeString(departureDate)
          : '23:59'
        : '17:00';
    setError(null);
    setPersonId(defaultPersonId || persons[0]?.id || '');
    setBuildingId(metadata?.buildings[0]?.id || '');
    setDepartmentName(isUnscheduled ? '' : metadata?.departments[0]?.name || '');
    setHostName(isUnscheduled ? '' : metadata?.hosts[0]?.fullName || '');
    setVisitDate(localToday);
    setExpectedArrival(isUnscheduled ? localNowTime : '09:00');
    setExpectedDeparture(defaultDeparture);
    setPurpose('');
    setVehiclePlate('');
    setNotes('');
  }, [isOpen, defaultPersonId, isUnscheduled, persons, metadata]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!personId || !buildingId || !hostName.trim() || !purpose.trim()) {
      setError(isEn ? 'Please fill all required fields.' : 'لطفاً فیلدهای الزامی را تکمیل کنید.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const trimmedDept = departmentName.trim();
      const matchedDept = (metadata?.departments || []).find(
        (d) => d.name.trim().toLowerCase() === trimmedDept.toLowerCase()
      );
      const res = await createVamRequest({
        personId,
        hostName: hostName.trim(),
        departmentId: matchedDept?.id || undefined,
        departmentName: trimmedDept || undefined,
        buildingId,
        visitDate,
        expectedArrival,
        expectedDeparture,
        purpose: purpose.trim(),
        vehiclePlate: vehiclePlate.trim() || undefined,
        notes: notes.trim() || undefined,
        isUnscheduled,
      });
      onCreated({ pass: res.pass });
      onClose();
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Failed creating request.' : 'خطا در ثبت درخواست.'));
    } finally {
      setSaving(false);
    }
  };

  const inputCls = vamInputClass(isLightMode);

  return (
    <div className="fixed inset-0 z-[2100] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <form
        onSubmit={handleSubmit}
        className={`w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90dvh] ${
          isLightMode ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-white/15 text-slate-100'
        }`}
      >
        <ModalHeader
          title={isUnscheduled ? (isEn ? 'Register Unscheduled Visitor' : 'ثبت مراجع بدون هماهنگی قبلی') : (isEn ? 'New Visit Request' : 'ثبت درخواست ملاقات جدید')}
          icon={<div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30"><CalendarPlus className="w-4 h-4" /></div>}
          onClose={onClose}
          isLightMode={isLightMode}
          isEn={isEn}
        />
        <div className="p-5 overflow-y-auto space-y-3">
          {error && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{error}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Visitor / Person *' : 'مراجع / شخص *'}</label>
              <select value={personId} onChange={(e) => setPersonId(e.target.value)} className={inputCls} required>
                <option value="">{isEn ? 'Select a person...' : 'انتخاب شخص...'}</option>
                {persons.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName}{p.company ? ` — ${p.company}` : ''}{p.hasActiveRestriction ? ' [RESTRICTED]' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Host Employee *' : 'میزبان *'}</label>
              <input
                list="vam-hosts-list"
                value={hostName}
                onChange={(e) => setHostName(e.target.value)}
                placeholder={isEn ? 'Type or select host...' : 'نام میزبان را وارد یا انتخاب کنید...'}
                className={inputCls}
                required
              />
              <datalist id="vam-hosts-list">
                {(metadata?.hosts || []).map((h) => <option key={h.id} value={h.fullName} />)}
              </datalist>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Department' : 'واحد / دپارتمان'}</label>
              <input
                list="vam-departments-list"
                value={departmentName}
                onChange={(e) => setDepartmentName(e.target.value)}
                placeholder={isEn ? 'Type or select department...' : 'نام دپارتمان را وارد یا انتخاب کنید...'}
                className={inputCls}
              />
              <datalist id="vam-departments-list">
                {(metadata?.departments || []).map((d) => <option key={d.id} value={d.name} />)}
              </datalist>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Destination Building *' : 'ساختمان مقصد *'}</label>
              <select value={buildingId} onChange={(e) => setBuildingId(e.target.value)} className={inputCls} required>
                {(metadata?.buildings || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Visit Date *' : 'تاریخ مراجعه *'}</label>
              <LocalizedDateInput isEn={isEn} value={visitDate} onChange={(v) => setVisitDate(v)} className={inputCls} required />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Expected Arrival' : 'ساعت ورود'}</label>
              <input type="time" value={expectedArrival} onChange={(e) => setExpectedArrival(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Expected Departure' : 'ساعت خروج'}</label>
              <input type="time" value={expectedDeparture} onChange={(e) => setExpectedDeparture(e.target.value)} className={inputCls} />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Visit Purpose *' : 'هدف مراجعه *'}</label>
              <input value={purpose} onChange={(e) => setPurpose(e.target.value)} className={inputCls} required />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Vehicle Plate (Optional)' : 'پلاک خودرو (اختیاری)'}</label>
              <input value={vehiclePlate} onChange={(e) => setVehiclePlate(e.target.value)} className={inputCls} placeholder="e.g. 12A345-67" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Notes' : 'توضیحات'}</label>
              <input value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} />
            </div>
          </div>
        </div>
        <div className="px-5 py-3 border-t border-white/10 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold cursor-pointer">
            {isEn ? 'Cancel' : 'انصراف'}
          </button>
          <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
            {saving ? (isEn ? 'Submitting...' : 'در حال ثبت...') : (isEn ? 'Submit Request' : 'ثبت درخواست')}
          </button>
        </div>
      </form>
    </div>
  );
};

// ------------------------------------------------------------------------------
// Visitor Access Pass & QR Code Modal
// ------------------------------------------------------------------------------
export const AccessPassModal: React.FC<{
  pass: VamAccessPass | null;
  visitorName?: string;
  hostName?: string;
  onClose: () => void;
  isEn: boolean;
  isLightMode: boolean;
}> = ({ pass, visitorName, hostName, onClose, isEn, isLightMode }) => {
  if (!pass) return null;
  return (
    <div className="fixed inset-0 z-[2200] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${isLightMode ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-white/15 text-slate-100'}`}>
        <ModalHeader
          title={isEn ? 'Visitor Access Pass' : 'کارت تردد مراجع'}
          subtitle={pass.referenceCode}
          icon={<div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"><QrCode className="w-4 h-4" /></div>}
          onClose={onClose}
          isLightMode={isLightMode}
          isEn={isEn}
        />
        <div className="p-6 text-center space-y-4">
          <div className="inline-block p-3 rounded-2xl bg-white shadow-lg">
            {pass.qrDataUrl ? (
              <img src={pass.qrDataUrl} alt="Access Pass QR" className="w-48 h-48 mx-auto" />
            ) : (
              <div className="w-48 h-48 flex items-center justify-center text-slate-600 text-xs">
                {isEn ? 'QR available on issuance' : 'کد QR هنگام صدور نمایش داده می‌شود'}
              </div>
            )}
          </div>
          <div className="space-y-1">
            <div className="font-mono text-sm font-bold text-cyan-400">{pass.referenceCode}</div>
            {visitorName && <div className="text-base font-bold">{visitorName}</div>}
            {hostName && <div className="text-xs text-slate-400">{isEn ? 'Host' : 'میزبان'}: {hostName}</div>}
            <div className="text-xs text-slate-400">{isEn ? 'Building' : 'ساختمان'}: {pass.authorizedBuildingName}</div>
            <div className="text-[11px] font-mono text-slate-500">
              {formatPanelDateTime(pass.validFrom, isEn)} → {formatPanelDateTime(pass.validUntil, isEn)}
            </div>
          </div>
          {pass.rawToken && (
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-300 font-mono break-all select-all">
              {pass.rawToken}
            </div>
          )}
          <div className="text-[10px] text-amber-400 flex items-center justify-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{isEn ? 'Server-verified single-use token (hash stored only)' : 'توکن یک‌بارمصرف با اعتبارسنجی سمت سرور'}</span>
          </div>
          <div className="flex justify-center gap-2 pt-2">
            <button type="button" onClick={() => window.print()} className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <Printer className="w-3.5 h-3.5" /> {isEn ? 'Print' : 'چاپ'}
            </button>
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer">
              {isEn ? 'Close' : 'بستن'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ------------------------------------------------------------------------------
// Create Access Restriction Modal
// ------------------------------------------------------------------------------
export const RestrictionFormModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  persons: VamPerson[];
  metadata: VamMetadata | null;
  canApprove: boolean;
  onSaved: () => void;
  isEn: boolean;
  isLightMode: boolean;
}> = ({ isOpen, onClose, persons, metadata, canApprove, onSaved, isEn, isLightMode }) => {
  const [personId, setPersonId] = useState('');
  const [restrictionType, setRestrictionType] = useState<'temporary' | 'permanent'>('temporary');
  const [scope, setScope] = useState<'building' | 'organization'>('organization');
  const [buildingIds, setBuildingIds] = useState<string[]>([]);
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState('');
  const [reasonCategory, setReasonCategory] = useState('security_policy');
  const [confidentialReason, setConfidentialReason] = useState('');
  const [operationalAction, setOperationalAction] = useState('Deny entry and contact Security Supervisor immediately.');
  const [autoApprove, setAutoApprove] = useState(canApprove);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setPersonId(persons[0]?.id || '');
    setBuildingIds(metadata?.buildings[0]?.id ? [metadata.buildings[0].id] : []);
  }, [isOpen, persons, metadata]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!personId) return;
    setSaving(true);
    setError(null);
    try {
      await createVamRestriction({
        personId,
        restrictionType,
        scope,
        buildingIds: scope === 'building' ? buildingIds : [],
        startDate,
        endDate: restrictionType === 'temporary' ? endDate : undefined,
        reasonCategory,
        confidentialReason,
        operationalAction,
        autoApprove,
      });
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed creating restriction');
    } finally {
      setSaving(false);
    }
  };

  const inputCls = vamInputClass(isLightMode);

  return (
    <div className="fixed inset-0 z-[2100] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <form onSubmit={handleSubmit} className={`w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90dvh] ${isLightMode ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-white/15 text-slate-100'}`}>
        <ModalHeader
          title={isEn ? 'Create Access Restriction' : 'ثبت محدودیت دسترسی'}
          subtitle={isEn ? 'Confidential reasons are never shown to security guards' : 'علت محرمانه هرگز به نگهبانان نمایش داده نمی‌شود'}
          icon={<div className="p-2 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30"><ShieldAlert className="w-4 h-4" /></div>}
          onClose={onClose}
          isLightMode={isLightMode}
          isEn={isEn}
        />
        <div className="p-5 overflow-y-auto space-y-3">
          {error && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{error}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Person *' : 'شخص *'}</label>
              <select value={personId} onChange={(e) => setPersonId(e.target.value)} className={inputCls} required>
                {persons.map((p) => <option key={p.id} value={p.id}>{p.fullName} {p.company ? `(${p.company})` : ''}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Type' : 'نوع محدودیت'}</label>
              <select value={restrictionType} onChange={(e) => setRestrictionType(e.target.value as any)} className={inputCls}>
                <option value="temporary">{isEn ? 'Temporary' : 'موقت'}</option>
                <option value="permanent">{isEn ? 'Permanent' : 'دائم'}</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Scope' : 'محدوده'}</label>
              <select value={scope} onChange={(e) => setScope(e.target.value as any)} className={inputCls}>
                <option value="organization">{isEn ? 'Organization-wide' : 'کل سازمان'}</option>
                <option value="building">{isEn ? 'Building-specific' : 'ساختمان مشخص'}</option>
              </select>
            </div>
            {scope === 'building' && (
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Restricted Buildings' : 'ساختمان‌های مشمول'}</label>
                <div className="flex flex-wrap gap-2">
                  {(metadata?.buildings || []).map((b) => (
                    <label key={b.id} className="flex items-center gap-1.5 text-xs bg-white/5 px-2.5 py-1 rounded-lg border border-white/10 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={buildingIds.includes(b.id)}
                        onChange={(e) =>
                          setBuildingIds((prev) =>
                            e.target.checked ? [...prev, b.id] : prev.filter((id) => id !== b.id)
                          )
                        }
                      />
                      <span>{b.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Start Date *' : 'تاریخ شروع *'}</label>
              <LocalizedDateInput isEn={isEn} value={startDate} onChange={(v) => setStartDate(v)} className={inputCls} required />
            </div>
            {restrictionType === 'temporary' && (
              <div>
                <label className="block text-[11px] font-semibold mb-1">{isEn ? 'End Date *' : 'تاریخ پایان *'}</label>
                <LocalizedDateInput isEn={isEn} value={endDate} onChange={(v) => setEndDate(v)} className={inputCls} required />
              </div>
            )}
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Guard Operational Action *' : 'اقدام عملیاتی برای نگهبان *'}</label>
              <input value={operationalAction} onChange={(e) => setOperationalAction(e.target.value)} className={inputCls} required />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold mb-1 text-amber-400">
                {isEn ? 'Confidential Reason (Restricted Roles Only)' : 'علت محرمانه (فقط مدیران مجاز)'}
              </label>
              <textarea value={confidentialReason} onChange={(e) => setConfidentialReason(e.target.value)} rows={2} className={inputCls} />
            </div>
            {canApprove && (
              <label className="sm:col-span-2 flex items-center gap-2 text-xs cursor-pointer">
                <input type="checkbox" checked={autoApprove} onChange={(e) => setAutoApprove(e.target.checked)} className="accent-rose-500" />
                <span>{isEn ? 'Approve and activate immediately' : 'تایید و فعال‌سازی فوری'}</span>
              </label>
            )}
          </div>
        </div>
        <div className="px-5 py-3 border-t border-white/10 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3.5 py-2 rounded-xl bg-white/5 text-xs font-semibold cursor-pointer">{isEn ? 'Cancel' : 'انصراف'}</button>
          <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
            {saving ? (isEn ? 'Saving...' : 'در حال ثبت...') : (isEn ? 'Save Restriction' : 'ثبت محدودیت')}
          </button>
        </div>
      </form>
    </div>
  );
};

// ------------------------------------------------------------------------------
// Exceptional Access Authorization Modal
// ------------------------------------------------------------------------------
export const ExceptionAuthModal: React.FC<{
  restriction: VamAccessRestriction | null;
  metadata: VamMetadata | null;
  onClose: () => void;
  onSaved: () => void;
  isEn: boolean;
  isLightMode: boolean;
}> = ({ restriction, metadata, onClose, onSaved, isEn, isLightMode }) => {
  const [buildingId, setBuildingId] = useState('');
  const [validFrom, setValidFrom] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [purpose, setPurpose] = useState('');
  const [conditions, setConditions] = useState('Escorted by Security or Host');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!restriction) return;
    const now = new Date();
    const later = new Date(now.getTime() + 2 * 3600 * 1000);
    setBuildingId(metadata?.buildings[0]?.id || '');
    setValidFrom(now.toISOString().slice(0, 16));
    setValidUntil(later.toISOString().slice(0, 16));
    setPurpose('');
    setError(null);
  }, [restriction, metadata]);

  if (!restriction) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await createVamException(restriction.id, { buildingId, validFrom, validUntil, purpose, conditions });
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed authorizing exception');
    } finally {
      setSaving(false);
    }
  };

  const inputCls = vamInputClass(isLightMode);

  return (
    <div className="fixed inset-0 z-[2100] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <form onSubmit={handleSubmit} className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden ${isLightMode ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-white/15 text-slate-100'}`}>
        <ModalHeader
          title={isEn ? 'Authorize Exceptional Access' : 'صدور مجوز ورود استثنایی'}
          subtitle={restriction.personName}
          icon={<div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30"><KeyRound className="w-4 h-4" /></div>}
          onClose={onClose}
          isLightMode={isLightMode}
          isEn={isEn}
        />
        <div className="p-5 space-y-3">
          {error && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{error}</div>}
          <div>
            <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Building *' : 'ساختمان *'}</label>
            <select value={buildingId} onChange={(e) => setBuildingId(e.target.value)} className={inputCls} required>
              {(metadata?.buildings || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Valid From *' : 'شروع اعتبار *'}</label>
              <LocalizedDateInput isEn={isEn} type="datetime-local" value={validFrom} onChange={(v) => setValidFrom(v)} className={inputCls} required />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Valid Until *' : 'پایان اعتبار *'}</label>
              <LocalizedDateInput isEn={isEn} type="datetime-local" value={validUntil} onChange={(v) => setValidUntil(v)} className={inputCls} required />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Purpose (e.g. Equipment Return) *' : 'دلیل ورود استثنایی (مثلاً تحویل تجهیزات) *'}</label>
            <input value={purpose} onChange={(e) => setPurpose(e.target.value)} className={inputCls} required />
          </div>
          <div>
            <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Conditions' : 'شرایط امنیتی'}</label>
            <input value={conditions} onChange={(e) => setConditions(e.target.value)} className={inputCls} />
          </div>
        </div>
        <div className="px-5 py-3 border-t border-white/10 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3.5 py-2 rounded-xl bg-white/5 text-xs font-semibold cursor-pointer">{isEn ? 'Cancel' : 'انصراف'}</button>
          <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
            {saving ? (isEn ? 'Saving...' : 'در حال صدور...') : (isEn ? 'Grant Exception' : 'صدور مجوز')}
          </button>
        </div>
      </form>
    </div>
  );
};

// ------------------------------------------------------------------------------
// Register / Edit Vehicle Modal
// ------------------------------------------------------------------------------
export const VehicleFormModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  vehicleToEdit?: VamVehicle | null;
  persons: VamPerson[];
  onSaved: () => void;
  isEn: boolean;
  isLightMode: boolean;
}> = ({ isOpen, onClose, vehicleToEdit, persons, onSaved, isEn, isLightMode }) => {
  const [licensePlate, setLicensePlate] = useState('');
  const [makeModel, setMakeModel] = useState('');
  const [color, setColor] = useState('');
  const [personId, setPersonId] = useState('');
  const [parkingAuthorized, setParkingAuthorized] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setLicensePlate(vehicleToEdit?.licensePlate || '');
    setMakeModel(vehicleToEdit?.makeModel || '');
    setColor(vehicleToEdit?.color || '');
    setPersonId(vehicleToEdit?.personId || '');
    setParkingAuthorized(Boolean(vehicleToEdit?.parkingAuthorized));
  }, [isOpen, vehicleToEdit]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await saveVamVehicle({
        id: vehicleToEdit?.id,
        licensePlate: licensePlate.trim(),
        makeModel: makeModel.trim(),
        color: color.trim(),
        personId: personId || null,
        parkingAuthorized,
      });
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed saving vehicle');
    } finally {
      setSaving(false);
    }
  };

  const inputCls = vamInputClass(isLightMode);

  return (
    <div className="fixed inset-0 z-[2100] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <form onSubmit={handleSubmit} className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${isLightMode ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-white/15 text-slate-100'}`}>
        <ModalHeader
          title={vehicleToEdit ? (isEn ? 'Edit Vehicle' : 'ویرایش خودرو') : (isEn ? 'Register Visitor Vehicle' : 'ثبت خودروی مراجع')}
          icon={<div className="p-2 rounded-xl bg-sky-500/20 text-sky-400 border border-sky-500/30"><Car className="w-4 h-4" /></div>}
          onClose={onClose}
          isLightMode={isLightMode}
          isEn={isEn}
        />
        <div className="p-5 space-y-3">
          {error && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{error}</div>}
          <div>
            <label className="block text-[11px] font-semibold mb-1">{isEn ? 'License Plate *' : 'شماره پلاک *'}</label>
            <input value={licensePlate} onChange={(e) => setLicensePlate(e.target.value)} className={inputCls} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Make / Model' : 'نوع و مدل'}</label>
              <input value={makeModel} onChange={(e) => setMakeModel(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Color' : 'رنگ'}</label>
              <input value={color} onChange={(e) => setColor(e.target.value)} className={inputCls} />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold mb-1">{isEn ? 'Associated Person' : 'شخص مرتبط'}</label>
            <select value={personId} onChange={(e) => setPersonId(e.target.value)} className={inputCls}>
              <option value="">{isEn ? 'None' : 'نامشخص'}</option>
              {persons.map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input type="checkbox" checked={parkingAuthorized} onChange={(e) => setParkingAuthorized(e.target.checked)} className="accent-sky-500" />
            <span>{isEn ? 'Parking Authorized' : 'مجوز پارکینگ دارد'}</span>
          </label>
        </div>
        <div className="px-5 py-3 border-t border-white/10 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3.5 py-2 rounded-xl bg-white/5 text-xs font-semibold cursor-pointer">{isEn ? 'Cancel' : 'انصراف'}</button>
          <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
            {saving ? (isEn ? 'Saving...' : 'در حال ذخیره...') : (isEn ? 'Save Vehicle' : 'ذخیره خودرو')}
          </button>
        </div>
      </form>
    </div>
  );
};
