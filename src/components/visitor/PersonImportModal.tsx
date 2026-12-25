import React, { useEffect, useRef, useState } from 'react';
import {
  Upload,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertTriangle,
  X,
} from 'lucide-react';
import { ModalHeader } from '../common/ModalHeader';
import {
  importVamPersons,
  VamPersonImportResult,
  VamPersonImportRow,
} from '../../services/visitorApi';
import { PERSON_CATEGORIES } from './VamShared';

const HEADER_MAP: Record<string, keyof VamPersonImportRow> = {
  fullname: 'fullName',
  full_name: 'fullName',
  name: 'fullName',
  'نام': 'fullName',
  'نام کامل': 'fullName',
  'نام و نام خانوادگی': 'fullName',
  idtype: 'idType',
  id_type: 'idType',
  'نوع مدرک': 'idType',
  nationalid: 'nationalId',
  national_id: 'nationalId',
  idnumber: 'nationalId',
  id_number: 'nationalId',
  'کد ملی': 'nationalId',
  'کدملی': 'nationalId',
  'شماره شناسایی': 'nationalId',
  phone: 'phone',
  mobile: 'phone',
  tel: 'phone',
  'تلفن': 'phone',
  'شماره تماس': 'phone',
  'تماس': 'phone',
  'موبایل': 'phone',
  company: 'company',
  organization: 'company',
  org: 'company',
  'شرکت': 'company',
  'سازمان': 'company',
  'شرکت / سازمان': 'company',
  category: 'category',
  type: 'category',
  'دسته': 'category',
  'دسته‌بندی': 'category',
  notes: 'notes',
  note: 'notes',
  description: 'notes',
  'یادداشت': 'notes',
  'توضیحات': 'notes',
};

function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentCell.trim());
      if (currentRow.some((c) => c !== '')) rows.push(currentRow);
      currentRow = [];
      currentCell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentCell.trim());
      if (currentRow.some((c) => c !== '')) rows.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  currentRow.push(currentCell.trim());
  if (currentRow.some((c) => c !== '')) rows.push(currentRow);

  return rows;
}

function normalizeObjectRow(raw: Record<string, any>): VamPersonImportRow {
  const normalized: VamPersonImportRow = { fullName: '' };
  for (const [k, v] of Object.entries(raw || {})) {
    const key = HEADER_MAP[String(k).trim().toLowerCase()];
    if (!key) continue;
    normalized[key] = v === null || v === undefined ? '' : String(v).trim();
  }
  if (!normalized.fullName && typeof raw?.fullName === 'string') {
    normalized.fullName = raw.fullName.trim();
  }
  return normalized;
}

export function downloadPersonsCsvTemplate(isEn: boolean) {
  const headers = ['fullName', 'idType', 'nationalId', 'phone', 'company', 'category', 'notes'];
  const sampleRow = isEn
    ? ['Ali Rezaei', 'national_id', '0012345678', '09120000000', 'Example Corp', 'visitor', 'Sample record']
    : ['علی رضایی', 'national_id', '0012345678', '09120000000', 'شرکت نمونه', 'visitor', 'رکورد نمونه'];
  const csv = '\uFEFF' + [headers.join(','), sampleRow.map((v) => `"${v}"`).join(',')].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'nexora-persons-template.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const PersonImportModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  canEdit: boolean;
  canViewSensitive: boolean;
  onImported: () => void;
  isEn: boolean;
  isLightMode: boolean;
}> = ({ isOpen, onClose, canEdit, canViewSensitive, onImported, isEn, isLightMode }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [parsedRows, setParsedRows] = useState<VamPersonImportRow[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [updateExisting, setUpdateExisting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<VamPersonImportResult | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFileName('');
    setParsedRows([]);
    setParseError(null);
    setUpdateExisting(false);
    setSubmitting(false);
    setResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [isOpen]);

  if (!isOpen) return null;

  const handleFileChange = async (file: File | undefined | null) => {
    setParseError(null);
    setResult(null);
    setParsedRows([]);
    if (!file) return;

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.csv') && !lower.endsWith('.json')) {
      setParseError(
        isEn ? 'Only CSV (.csv) and JSON (.json) files are supported.' : 'فقط فایل‌های CSV (.csv) و JSON (.json) پشتیبانی می‌شوند.'
      );
      return;
    }

    try {
      const text = await file.text();
      setFileName(file.name);

      if (lower.endsWith('.json')) {
        const json = JSON.parse(text.replace(/^\uFEFF/, ''));
        const arr = Array.isArray(json) ? json : Array.isArray(json?.persons) ? json.persons : null;
        if (!arr) {
          setParseError(
            isEn
              ? 'Invalid JSON format. Expected an array or { "persons": [...] }.'
              : 'فرمت فایل JSON نامعتبر است. باید آرایه‌ای از اشخاص یا کلید persons باشد.'
          );
          return;
        }
        const rows = arr
          .filter((item) => item && typeof item === 'object')
          .map((item) => normalizeObjectRow(item));
        if (rows.length === 0) {
          setParseError(isEn ? 'No person records found in file.' : 'هیچ رکوردی در فایل یافت نشد.');
          return;
        }
        setParsedRows(rows);
      } else {
        const matrix = parseCsvRows(text);
        if (matrix.length < 2) {
          setParseError(
            isEn ? 'CSV file must contain a header row and at least one data row.' : 'فایل CSV باید شامل سطر عنوان و حداقل یک سطر داده باشد.'
          );
          return;
        }
        const headers = matrix[0];
        const mappedHeaders = headers.map((h) => HEADER_MAP[h.trim().toLowerCase()] || null);
        if (!mappedHeaders.includes('fullName')) {
          setParseError(
            isEn
              ? 'Could not find a "fullName" column header in the CSV file.'
              : 'ستون نام کامل (fullName یا «نام کامل») در فایل CSV یافت نشد.'
          );
          return;
        }
        const rows: VamPersonImportRow[] = [];
        for (let r = 1; r < matrix.length; r++) {
          const line = matrix[r];
          const obj: VamPersonImportRow = { fullName: '' };
          for (let c = 0; c < mappedHeaders.length; c++) {
            const key = mappedHeaders[c];
            if (!key) continue;
            obj[key] = (line[c] || '').trim();
          }
          rows.push(obj);
        }
        setParsedRows(rows);
      }
    } catch (err: any) {
      setParseError(err?.message || (isEn ? 'Failed reading file.' : 'خطا در خواندن یا پردازش فایل.'));
    }
  };

  const validCount = parsedRows.filter((r) => r.fullName.trim().length > 0).length;
  const invalidCount = parsedRows.length - validCount;

  const handleImport = async () => {
    if (parsedRows.length === 0) return;
    setSubmitting(true);
    setParseError(null);
    try {
      const res = await importVamPersons({
        persons: parsedRows,
        updateExisting: Boolean(canEdit && updateExisting),
      });
      setResult(res.result);
      onImported();
    } catch (err: any) {
      setParseError(err?.message || (isEn ? 'Import failed.' : 'خطا در وارد کردن اطلاعات.'));
    } finally {
      setSubmitting(false);
    }
  };

  const previewRows = parsedRows.slice(0, 8);

  return (
    <div className="fixed inset-0 z-[2100] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <div
        className={`w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90dvh] ${
          isLightMode ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-white/15 text-slate-100'
        }`}
      >
        <ModalHeader
          title={isEn ? 'Import Persons Registry' : 'وارد کردن لیست اشخاص / مراجعان'}
          subtitle={isEn ? 'Upload CSV or JSON (max 1,000 rows per batch)' : 'بارگذاری فایل CSV یا JSON (حداکثر ۱۰۰۰ رکورد در هر بار)'}
          icon={
            <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              <Upload className="w-4 h-4" />
            </div>
          }
          onClose={onClose}
          isLightMode={isLightMode}
          isEn={isEn}
        />

        <div className="p-5 overflow-y-auto space-y-4">
          {parseError && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{parseError}</span>
            </div>
          )}

          {/* File Picker */}
          {!result && (
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void handleFileChange(e.dataTransfer.files?.[0]);
              }}
              className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition ${
                isLightMode
                  ? 'border-slate-300 hover:border-cyan-500 bg-slate-50'
                  : 'border-white/15 hover:border-cyan-400/60 bg-white/[0.02]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.json,text/csv,application/json"
                className="hidden"
                onChange={(e) => void handleFileChange(e.target.files?.[0])}
              />
              <FileSpreadsheet className="w-8 h-8 mx-auto text-cyan-400 mb-2" />
              <div className="text-xs font-bold">
                {fileName
                  ? fileName
                  : isEn
                  ? 'Click or drag a CSV / JSON file here'
                  : 'برای انتخاب فایل CSV یا JSON کلیک کنید یا فایل را اینجا رها کنید'}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                {isEn
                  ? 'Supported columns: fullName, idType, nationalId, phone, company, category, notes'
                  : 'ستون‌های پشتیبانی‌شده: نام کامل، نوع مدرک، کد ملی، شماره تماس، شرکت، دسته‌بندی، یادداشت'}
              </div>
            </div>
          )}

          {/* Template helper */}
          {!result && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => downloadPersonsCsvTemplate(isEn)}
                className={`px-3 py-1.5 rounded-xl border font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                  isLightMode
                    ? 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
                    : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-200'
                }`}
              >
                <Download className="w-3.5 h-3.5 text-cyan-400" />
                <span>{isEn ? 'Download CSV Template' : 'دانلود فایل نمونه CSV'}</span>
              </button>

              {parsedRows.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setFileName('');
                    setParsedRows([]);
                    setParseError(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="text-[11px] text-rose-400 hover:text-rose-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Clear file' : 'حذف فایل'}</span>
                </button>
              )}
            </div>
          )}

          {/* Duplicate & RBAC options */}
          {!result && parsedRows.length > 0 && (
            <div className="space-y-2">
              {canEdit && (
                <label className="flex items-start gap-2 text-xs p-3 rounded-xl bg-white/5 border border-white/10 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={updateExisting}
                    onChange={(e) => setUpdateExisting(e.target.checked)}
                    className="mt-0.5 accent-cyan-500"
                  />
                  <div>
                    <div className="font-bold">
                      {isEn ? 'Update existing matching records' : 'به‌روزرسانی اشخاص تکراری (در صورت تطابق کد ملی یا نام و تلفن)'}
                    </div>
                    {!canViewSensitive && (
                      <div className="text-[11px] text-amber-300 mt-0.5">
                        {isEn
                          ? 'Sensitive fields (ID number, phone, notes) will not be overwritten without sensitive-field permission.'
                          : 'به‌دلیل نداشتن مجوز مشاهده اطلاعات حساس، کد ملی، تلفن و یادداشت رکوردهای قبلی بازنویسی نخواهند شد.'}
                      </div>
                    )}
                  </div>
                </label>
              )}

              {parsedRows.length > 1000 && (
                <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[11px]">
                  {isEn
                    ? `File has ${parsedRows.length} rows. Only the first 1,000 rows will be processed in this batch.`
                    : `فایل دارای ${parsedRows.length} سطر است؛ فقط ۱۰۰۰ سطر اول در این مرحله پردازش می‌شوند.`}
                </div>
              )}

              <div className="flex flex-wrap gap-2 text-[11px]">
                <span className="px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-500/25 text-cyan-300 font-bold">
                  {isEn ? `Total: ${parsedRows.length}` : `کل رکوردها: ${parsedRows.length}`}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/25 text-emerald-300 font-bold">
                  {isEn ? `Valid: ${validCount}` : `معتبر: ${validCount}`}
                </span>
                {invalidCount > 0 && (
                  <span className="px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/25 text-rose-300 font-bold">
                    {isEn ? `Missing Name: ${invalidCount}` : `بدون نام: ${invalidCount}`}
                  </span>
                )}
              </div>

              <div className="rounded-xl border border-white/10 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px]">
                    <thead className={isLightMode ? 'bg-slate-100 text-slate-600' : 'bg-white/5 text-slate-400'}>
                      <tr>
                        <th className="px-3 py-2 text-start">#</th>
                        <th className="px-3 py-2 text-start">{isEn ? 'Full Name' : 'نام کامل'}</th>
                        <th className="px-3 py-2 text-start">{isEn ? 'ID Number' : 'کد ملی'}</th>
                        <th className="px-3 py-2 text-start">{isEn ? 'Phone' : 'تلفن'}</th>
                        <th className="px-3 py-2 text-start">{isEn ? 'Company' : 'شرکت'}</th>
                        <th className="px-3 py-2 text-start">{isEn ? 'Category' : 'دسته'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {previewRows.map((row, idx) => {
                        const catMeta = PERSON_CATEGORIES.find((c) => c.id === row.category);
                        return (
                          <tr key={idx} className={!row.fullName ? 'bg-rose-500/10' : ''}>
                            <td className="px-3 py-1.5 font-mono text-slate-400">{idx + 1}</td>
                            <td className="px-3 py-1.5 font-semibold">{row.fullName || '—'}</td>
                            <td className="px-3 py-1.5 font-mono">{row.nationalId || '—'}</td>
                            <td className="px-3 py-1.5 font-mono">{row.phone || '—'}</td>
                            <td className="px-3 py-1.5">{row.company || '—'}</td>
                            <td className="px-3 py-1.5">{catMeta ? (isEn ? catMeta.en : catMeta.fa) : row.category || '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {parsedRows.length > previewRows.length && (
                  <div className="px-3 py-1.5 text-[10px] text-slate-400 border-t border-white/10">
                    {isEn
                      ? `Showing first ${previewRows.length} of ${parsedRows.length} rows.`
                      : `نمایش ${previewRows.length} سطر اول از ${parsedRows.length} سطر.`}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Import Result */}
          {result && (
            <div className="space-y-3">
              <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-200 flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 shrink-0 text-emerald-400" />
                <div>
                  <div className="text-sm font-bold">{isEn ? 'Import completed' : 'عملیات وارد کردن تکمیل شد'}</div>
                  <div className="text-xs opacity-90 mt-0.5">
                    {isEn
                      ? `Processed ${result.total} record(s)`
                      : `${result.total} رکورد بررسی شد`}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                  <div className="text-lg font-extrabold text-emerald-400">{result.created}</div>
                  <div className="text-[11px] text-slate-400">{isEn ? 'Created' : 'ثبت جدید'}</div>
                </div>
                <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20">
                  <div className="text-lg font-extrabold text-cyan-400">{result.updated}</div>
                  <div className="text-[11px] text-slate-400">{isEn ? 'Updated' : 'به‌روزرسانی'}</div>
                </div>
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
                  <div className="text-lg font-extrabold text-amber-400">{result.skipped}</div>
                  <div className="text-[11px] text-slate-400">{isEn ? 'Skipped (Dup)' : 'ردشده (تکراری)'}</div>
                </div>
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20">
                  <div className="text-lg font-extrabold text-rose-400">{result.errors.length}</div>
                  <div className="text-[11px] text-slate-400">{isEn ? 'Errors' : 'خطا'}</div>
                </div>
              </div>

              {result.errors.length > 0 && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs space-y-1 max-h-36 overflow-y-auto">
                  {result.errors.map((e, idx) => (
                    <div key={idx} className="text-rose-300 font-mono text-[11px]">
                      {isEn ? `Row ${e.row}: ${e.reason}` : `سطر ${e.row}: ${e.reason}`}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-white/10 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold cursor-pointer"
          >
            {result ? (isEn ? 'Close' : 'بستن') : isEn ? 'Cancel' : 'انصراف'}
          </button>
          {!result && (
            <button
              type="button"
              disabled={submitting || validCount === 0}
              onClick={() => void handleImport()}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {submitting
                ? isEn
                  ? 'Importing...'
                  : 'در حال وارد کردن...'
                : isEn
                ? `Import ${validCount} Record(s)`
                : `وارد کردن ${validCount} رکورد`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
