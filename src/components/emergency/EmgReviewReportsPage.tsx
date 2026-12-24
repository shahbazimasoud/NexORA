import React, { useEffect, useState } from 'react';
import { ClipboardCheck, FileText, BarChart3, Download } from 'lucide-react';
import { emergencyApi, EmgMetadata } from '../../services/emergencyApi';
import { EmgCorrectiveAction, EmgEvent, EmgReview } from '../../types/emergency';
import { EmgBadge, emgInputClass, emgPanelClass } from './EmgShared';
import { LocalizedDateInput } from '../common/LocalizedDateInput';
import { formatPanelDate, formatPanelDateTime } from '../../utils/dateLocale';

interface Props {
  isEn: boolean;
  isLightMode: boolean;
  initialTab?: 'reviews' | 'actions' | 'reports';
}

export const EmgReviewReportsPage: React.FC<Props> = ({ isEn, isLightMode, initialTab = 'reviews' }) => {
  const [subTab, setSubTab] = useState<'reviews' | 'actions' | 'reports'>(initialTab);
  const [meta, setMeta] = useState<EmgMetadata | null>(null);
  const [events, setEvents] = useState<EmgEvent[]>([]);
  const [reviews, setReviews] = useState<EmgReview[]>([]);
  const [actions, setActions] = useState<EmgCorrectiveAction[]>([]);
  const [reportType, setReportType] = useState('emg_events');
  const [reportRows, setReportRows] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const [revForm, setRevForm] = useState({ eventId: '', summary: '', lessonsLearned: '', operationalFailures: '', status: 'draft' });
  const [caForm, setCaForm] = useState({ sourceType: 'event_review', sourceId: '', title: '', description: '', priority: 'medium', responsibleName: '', dueDate: '' });

  const load = async () => {
    try {
      const [m, ev, rv, ca] = await Promise.all([
        emergencyApi.getMetadata(),
        emergencyApi.listEvents(),
        emergencyApi.listReviews(),
        emergencyApi.listCorrectiveActions(),
      ]);
      setMeta(m);
      setEvents(ev.events);
      setReviews(rv.reviews);
      setActions(ca.correctiveActions);
      if (ev.events[0]) {
        setRevForm((f) => (f.eventId ? f : { ...f, eventId: ev.events[0].id }));
        setCaForm((f) => (f.sourceId ? f : { ...f, sourceId: ev.events[0].id }));
      }
    } catch (e: any) {
      setErr(e?.message || 'Load failed');
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (subTab === 'reports') {
      emergencyApi.getReportRows(reportType).then((r) => setReportRows(r.rows)).catch(() => setReportRows([]));
    }
  }, [subTab, reportType]);

  const canReview = Boolean(meta?.permissions['emergency.review_events']);
  const canCa = Boolean(meta?.permissions['emergency.manage_corrective_actions']);
  const canExport = Boolean(meta?.permissions['emergency.export_reports']);

  const exportCsv = () => {
    const header = 'Ref,Responsible,Scope,Status,Timestamp\n';
    const body = reportRows.map((r) => `"${r.ref}","${r.person}","${String(r.scope).replace(/"/g, '""')}","${r.status}","${r.timestamp}"`).join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${reportType}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold flex items-center gap-2">
          <ClipboardCheck className="w-5 h-5 text-emerald-400" />
          {isEn ? 'Post-Emergency Review, Actions & Reports' : 'مرور پس از بحران، اقدامات اصلاحی و گزارش‌ها'}
        </h2>
        <div className="flex gap-1.5 bg-slate-500/10 p-1 rounded-xl">
          {[
            { id: 'reviews', label: isEn ? 'Event Reviews' : 'مرور رویدادها', icon: FileText },
            { id: 'actions', label: isEn ? 'Corrective Actions' : 'اقدامات اصلاحی', icon: ClipboardCheck },
            { id: 'reports', label: isEn ? 'Reports' : 'گزارش‌ها', icon: BarChart3 },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button key={t.id} onClick={() => setSubTab(t.id as any)} className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold ${subTab === t.id ? 'bg-rose-600 text-white' : 'opacity-75'}`}>
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {msg && <div className="p-2.5 rounded-xl text-xs bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">{msg}</div>}
      {err && <div className="p-2.5 rounded-xl text-xs bg-rose-500/15 border border-rose-500/30 text-rose-300">{err}</div>}

      {subTab === 'reviews' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          {canReview && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await emergencyApi.saveReview(revForm);
                setMsg(isEn ? 'Post-emergency review saved.' : 'گزارش مرور پس از بحران ثبت شد.');
                setRevForm((f) => ({ ...f, summary: '', lessonsLearned: '', operationalFailures: '' }));
                load();
              }}
              className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-2.5`}
            >
              <h3 className="text-sm font-bold">{isEn ? 'Create / Update Review' : 'ثبت مرور پس از بحران'}</h3>
              <select required className={emgInputClass(isLightMode)} value={revForm.eventId} onChange={(e) => setRevForm({ ...revForm, eventId: e.target.value })}>
                <option value="">{isEn ? 'Select event...' : 'انتخاب رویداد...'}</option>
                {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.referenceCode} — {ev.title}</option>)}
              </select>
              <textarea required rows={3} className={emgInputClass(isLightMode)} placeholder={isEn ? 'Executive summary' : 'خلاصه اجرایی'} value={revForm.summary} onChange={(e) => setRevForm({ ...revForm, summary: e.target.value })} />
              <textarea rows={2} className={emgInputClass(isLightMode)} placeholder={isEn ? 'Operational failures' : 'نارسایی‌های عملیاتی'} value={revForm.operationalFailures} onChange={(e) => setRevForm({ ...revForm, operationalFailures: e.target.value })} />
              <textarea rows={2} className={emgInputClass(isLightMode)} placeholder={isEn ? 'Lessons learned' : 'درس‌آموخته‌ها'} value={revForm.lessonsLearned} onChange={(e) => setRevForm({ ...revForm, lessonsLearned: e.target.value })} />
              <select className={emgInputClass(isLightMode)} value={revForm.status} onChange={(e) => setRevForm({ ...revForm, status: e.target.value })}>
                <option value="draft">Draft</option>
                <option value="submitted">Submitted</option>
                <option value="approved">Approved</option>
              </select>
              <button type="submit" className="w-full px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold">{isEn ? 'Save Review' : 'ذخیره مرور'}</button>
            </form>
          )}
          <div className={`${canReview ? 'xl:col-span-2' : 'xl:col-span-3'} space-y-2.5`}>
            {reviews.length === 0 && <div className={`${emgPanelClass(isLightMode)} rounded-2xl p-6 text-center text-xs opacity-65`}>{isEn ? 'No post-emergency reviews yet.' : 'گزارش مروری ثبت نشده است.'}</div>}
            {reviews.map((r) => (
              <div key={r.id} className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-1.5 text-xs`}>
                <div className="flex justify-between items-center">
                  <span className="font-bold text-sm">{r.eventCode} — {r.eventTitle}</span>
                  <EmgBadge value={r.status} isEn={isEn} />
                </div>
                <p>{r.summary}</p>
                {r.lessonsLearned && <p className="opacity-80"><b>{isEn ? 'Lessons:' : 'درس‌آموخته:'}</b> {r.lessonsLearned}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'actions' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          {canCa && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await emergencyApi.saveCorrectiveAction(caForm);
                setMsg(isEn ? 'Corrective action created.' : 'اقدام اصلاحی ثبت شد.');
                setCaForm((f) => ({ ...f, title: '', description: '' }));
                load();
              }}
              className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-2.5`}
            >
              <h3 className="text-sm font-bold">{isEn ? 'New Corrective Action' : 'ثبت اقدام اصلاحی'}</h3>
              <input required className={emgInputClass(isLightMode)} placeholder={isEn ? 'Title' : 'عنوان'} value={caForm.title} onChange={(e) => setCaForm({ ...caForm, title: e.target.value })} />
              <textarea required rows={2} className={emgInputClass(isLightMode)} placeholder={isEn ? 'Description' : 'شرح'} value={caForm.description} onChange={(e) => setCaForm({ ...caForm, description: e.target.value })} />
              <div className="grid grid-cols-2 gap-2">
                <select className={emgInputClass(isLightMode)} value={caForm.priority} onChange={(e) => setCaForm({ ...caForm, priority: e.target.value })}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
                <LocalizedDateInput isEn={isEn} className={emgInputClass(isLightMode)} value={caForm.dueDate} onChange={(v) => setCaForm({ ...caForm, dueDate: v })} />
              </div>
              <input required className={emgInputClass(isLightMode)} placeholder={isEn ? 'Responsible person' : 'مسئول پیگیری'} value={caForm.responsibleName} onChange={(e) => setCaForm({ ...caForm, responsibleName: e.target.value })} />
              <button type="submit" className="w-full px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold">{isEn ? 'Create Action' : 'ثبت اقدام'}</button>
            </form>
          )}
          <div className={`${canCa ? 'xl:col-span-2' : 'xl:col-span-3'} space-y-2.5`}>
            {actions.length === 0 && <div className={`${emgPanelClass(isLightMode)} rounded-2xl p-6 text-center text-xs opacity-65`}>{isEn ? 'No corrective actions.' : 'اقدام اصلاحی ثبت نشده است.'}</div>}
            {actions.map((c) => (
              <div key={c.id} className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-1.5 text-xs`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-sm"><span className="font-mono text-[10px] opacity-65 me-2">{c.referenceCode}</span>{c.title}</span>
                  <div className="flex gap-1.5"><EmgBadge value={c.priority} isEn={isEn} /><EmgBadge value={c.status} isEn={isEn} /></div>
                </div>
                <p className="opacity-85">{c.description}</p>
                <div className="opacity-70">{c.responsibleName}{c.dueDate ? ` • ${isEn ? 'Due' : 'مهلت'}: ${formatPanelDate(c.dueDate, isEn)}` : ''} • {c.sourceType}</div>
                {canCa && c.status !== 'closed' && (
                  <div className="flex gap-1.5 pt-1">
                    {(['in_progress', 'pending_verification', 'closed'] as const).map((st) => (
                      c.status !== st && (
                        <button key={st} onClick={async () => { await emergencyApi.saveCorrectiveAction({ ...c, status: st }); load(); }} className="px-2 py-0.5 rounded bg-slate-500/20 hover:bg-slate-500/35 text-[10px]">
                          → {st}
                        </button>
                      )
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'reports' && (
        <div className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select className={`${emgInputClass(isLightMode)} max-w-xs`} value={reportType} onChange={(e) => setReportType(e.target.value)}>
              <option value="emg_events">{isEn ? 'Emergency Event History' : 'تاریخچه رویدادهای بحران'}</option>
              <option value="emg_drills">{isEn ? 'Drill Performance History' : 'سوابق مانورها (مجزا)'}</option>
              <option value="emg_corrective_actions">{isEn ? 'Corrective Actions' : 'وضعیت اقدامات اصلاحی'}</option>
              <option value="emg_plans">{isEn ? 'Plan Review Status' : 'وضعیت بازنگری برنامه‌ها'}</option>
            </select>
            {canExport && (
              <button onClick={exportCsv} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600/25 text-emerald-300 text-xs font-bold">
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead>
                <tr className="border-b border-white/10 opacity-70">
                  <th className="p-2 text-start">Ref</th>
                  <th className="p-2 text-start">{isEn ? 'Responsible' : 'مسئول'}</th>
                  <th className="p-2 text-start">{isEn ? 'Scope' : 'شرح'}</th>
                  <th className="p-2 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
                  <th className="p-2 text-start">{isEn ? 'Time' : 'زمان'}</th>
                </tr>
              </thead>
              <tbody>
                {reportRows.map((r, i) => (
                  <tr key={i} className="border-b border-white/5">
                    <td className="p-2 font-mono">{r.ref}</td>
                    <td className="p-2">{r.person}</td>
                    <td className="p-2">{r.scope}</td>
                    <td className="p-2"><EmgBadge value={r.status} isEn={isEn} /></td>
                    <td className="p-2 opacity-75">{r.timestamp ? formatPanelDateTime(r.timestamp, isEn) : '—'}</td>
                  </tr>
                ))}
                {reportRows.length === 0 && (
                  <tr><td colSpan={5} className="p-6 text-center opacity-60">{isEn ? 'No data available.' : 'داده‌ای موجود نیست.'}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
