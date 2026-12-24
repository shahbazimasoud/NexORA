import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertOctagon,
  Archive,
  ArrowRightLeft,
  BookOpen,
  CheckCircle2,
  Edit3,
  History,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  Search,
  Settings2,
} from 'lucide-react';
import { ModalHeader } from '../common/ModalHeader';
import {
  IncLogbookEntry,
  IncLogbookHistoryEntry,
  IncMetadata,
  IncShiftHandover,
} from '../../types/incident';
import {
  acknowledgeShiftHandoverApi,
  addLogbookFollowupApi,
  archiveLogbookEntryApi,
  fetchIncMetadata,
  fetchLogbookEntries,
  fetchLogbookHistory,
  fetchShiftHandovers,
} from '../../services/incidentApi';
import { incInputClass, incPanelClass, SHIFT_LABELS } from './IncShared';
import {
  CategoriesConfigModal,
  ConvertLogbookModal,
  LogbookEntryModal,
  ShiftHandoverModal,
} from './IncModals';
import { LocalizedDateInput } from '../common/LocalizedDateInput';
import { formatPanelDate, formatPanelDateTime, formatPanelTimeString } from '../../utils/dateLocale';
import { useTabRefresh } from '../../hooks/useTabRefresh';

export const IncLogbookPage: React.FC<{
  mode: 'daily' | 'all';
  isEn: boolean;
  isLightMode: boolean;
  onSelectIncident: (incidentId: string) => void;
}> = ({ mode, isEn, isLightMode, onSelectIncident }) => {
  const [subView, setSubView] = useState<'logbook' | 'handover'>('logbook');
  const [metadata, setMetadata] = useState<IncMetadata | null>(null);
  const [entries, setEntries] = useState<IncLogbookEntry[]>([]);
  const [handovers, setHandovers] = useState<IncShiftHandover[]>([]);
  const [dateFilter, setDateFilter] = useState(() => (mode === 'daily' ? new Date().toISOString().slice(0, 10) : ''));
  const [buildingId, setBuildingId] = useState('all');
  const [shift, setShift] = useState('all');
  const [categoryId, setCategoryId] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modals / panels
  const [showEntryModal, setShowEntryModal] = useState(false);
  const [editEntry, setEditEntry] = useState<IncLogbookEntry | null>(null);
  const [convertEntry, setConvertEntry] = useState<IncLogbookEntry | null>(null);
  const [showHandoverModal, setShowHandoverModal] = useState(false);
  const [showCategories, setShowCategories] = useState(false);
  const [historyEntry, setHistoryEntry] = useState<IncLogbookEntry | null>(null);
  const [historyItems, setHistoryItems] = useState<IncLogbookHistoryEntry[]>([]);
  const [followupEntryId, setFollowupEntryId] = useState<string | null>(null);
  const [followupNote, setFollowupNote] = useState('');
  const [followupComplete, setFollowupComplete] = useState(false);
  const [archiveConfirmId, setArchiveConfirmId] = useState<string | null>(null);
  const [ackHandoverId, setAckHandoverId] = useState<string | null>(null);
  const [ackNotes, setAckNotes] = useState('');

  useEffect(() => {
    setDateFilter(mode === 'daily' ? new Date().toISOString().slice(0, 10) : '');
  }, [mode]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [metaRes, lbRes, hoRes] = await Promise.all([
        fetchIncMetadata(),
        fetchLogbookEntries({
          date: dateFilter || undefined,
          buildingId,
          shift,
          categoryId,
          search: search.trim(),
        }),
        fetchShiftHandovers(),
      ]);
      setMetadata(metaRes);
      setEntries(lbRes.entries || []);
      setHandovers(hoRes.handovers || []);
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Failed loading logbook.' : 'خطا در دریافت اطلاعات دفتر وقایع.'));
    } finally {
      setLoading(false);
    }
  }, [dateFilter, buildingId, shift, categoryId, search, isEn]);

  useEffect(() => {
    void load();
  }, [load]);

  useTabRefresh(mode === 'daily' ? 'inc-logbook-daily' : 'inc-logbook-all', load);

  const openHistory = async (entry: IncLogbookEntry) => {
    setHistoryEntry(entry);
    try {
      const res = await fetchLogbookHistory(entry.id);
      setHistoryItems(res.history || []);
    } catch {
      setHistoryItems([]);
    }
  };

  const submitFollowup = async (id: string) => {
    if (!followupNote.trim()) return;
    try {
      await addLogbookFollowupApi(id, followupNote.trim(), followupComplete);
      setFollowupEntryId(null);
      setFollowupNote('');
      setFollowupComplete(false);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed adding follow-up');
    }
  };

  const handleArchive = async (id: string) => {
    try {
      await archiveLogbookEntryApi(id);
      setArchiveConfirmId(null);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed archiving entry');
    }
  };

  const handleAckHandover = async (id: string) => {
    try {
      await acknowledgeShiftHandoverApi(id, ackNotes.trim());
      setAckHandoverId(null);
      setAckNotes('');
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed acknowledging handover');
    }
  };

  const panelCls = incPanelClass(isLightMode);
  const inputCls = incInputClass(isLightMode);
  const perms = metadata?.permissions || ({} as Record<string, boolean>);

  return (
    <div className="p-3 sm:p-5 md:p-6 space-y-5 max-w-[1600px] mx-auto animate-fadeIn">
      <div className={`p-5 rounded-2xl ${panelCls} flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
        <div>
          <h1 className="text-lg md:text-xl font-bold flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-amber-400" />
            <span>
              {mode === 'daily'
                ? (isEn ? 'Daily Occurrence Logbook & Shift Handover' : 'دفتر وقایع روزانه و تحویل شیفت')
                : (isEn ? 'All Occurrence Logbook Records' : 'تمام سوابق دفتر وقایع')}
            </span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {isEn
              ? 'Chronological operational events kept separate from formal incidents, with edit history and one-click conversion.'
              : 'ثبت زمانی رویدادهای عملیاتی مجزا از حوادث رسمی، همراه با حفظ تاریخچه ویرایش و تبدیل کنترل‌شده به حادثه.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCategories(true)}
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5 text-amber-400" />
            <span>{isEn ? 'Categories' : 'دسته‌بندی‌ها'}</span>
          </button>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-amber-400' : ''}`} />
            <span>{isEn ? 'Refresh' : 'بروزرسانی'}</span>
          </button>
          {perms['shift_handover.create'] && (
            <button
              type="button"
              onClick={() => setShowHandoverModal(true)}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>{isEn ? 'Shift Handover' : 'ثبت تحویل شیفت'}</span>
            </button>
          )}
          {perms['logbook.create'] && (
            <button
              type="button"
              onClick={() => { setEditEntry(null); setShowEntryModal(true); }}
              className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isEn ? 'New Entry' : 'ثبت واقعه'}</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{error}</div>
      )}

      {/* Sub-view Switch */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setSubView('logbook')}
          className={`px-4 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${
            subView === 'logbook' ? 'bg-amber-600/25 border-amber-500/40 text-amber-200' : 'bg-white/5 border-white/10 text-slate-300'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>{isEn ? `Logbook Entries (${entries.length})` : `وقایع ثبت‌شده (${entries.length})`}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubView('handover')}
          className={`px-4 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${
            subView === 'handover' ? 'bg-indigo-600/25 border-indigo-500/40 text-indigo-200' : 'bg-white/5 border-white/10 text-slate-300'
          }`}
        >
          <ArrowRightLeft className="w-3.5 h-3.5" />
          <span>{isEn ? `Shift Handovers (${handovers.length})` : `تحویل شیفت (${handovers.length})`}</span>
        </button>
      </div>

      {subView === 'logbook' ? (
        <>
          <div className={`p-4 rounded-2xl ${panelCls} grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3`}>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={isEn ? 'Search logbook...' : 'جستجو در وقایع...'} className={`${inputCls} ps-9`} />
            </div>
            <LocalizedDateInput isEn={isEn} value={dateFilter} onChange={(v) => setDateFilter(v)} className={inputCls} />
            <select value={buildingId} onChange={(e) => setBuildingId(e.target.value)} className={inputCls}>
              <option value="all">{isEn ? 'All Buildings' : 'همه ساختمان‌ها'}</option>
              {(metadata?.buildings || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <select value={shift} onChange={(e) => setShift(e.target.value)} className={inputCls}>
              <option value="all">{isEn ? 'All Shifts' : 'همه شیفت‌ها'}</option>
              {Object.entries(SHIFT_LABELS).map(([k, v]) => <option key={k} value={k}>{isEn ? v.en : v.fa}</option>)}
            </select>
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputCls}>
              <option value="all">{isEn ? 'All Categories' : 'همه دسته‌ها'}</option>
              {(metadata?.logbookCategories || []).map((c) => <option key={c.id} value={c.id}>{isEn ? c.name : c.nameFa}</option>)}
            </select>
          </div>

          <div className="space-y-3">
            {entries.length === 0 ? (
              <div className={`p-8 rounded-2xl ${panelCls} text-center text-xs text-slate-400`}>
                {loading ? (isEn ? 'Loading...' : 'در حال بارگذاری...') : (isEn ? 'No occurrence entries found.' : 'واقعه‌ای با این فیلترها یافت نشد.')}
              </div>
            ) : entries.map((entry) => (
              <div key={entry.id} className={`p-4 rounded-2xl ${panelCls} text-xs space-y-2.5`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] text-amber-400 font-bold">{entry.referenceCode}</span>
                    <span className="font-bold text-sm">{entry.title}</span>
                    <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px]">
                      {SHIFT_LABELS[entry.shift] ? (isEn ? SHIFT_LABELS[entry.shift].en : SHIFT_LABELS[entry.shift].fa) : entry.shift}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 text-[10px]">
                      {isEn ? (entry.categoryName || '-') : (entry.categoryNameFa || entry.categoryName || '-')}
                    </span>
                    {entry.convertedIncidentId && (
                      <button
                        type="button"
                        onClick={() => onSelectIncident(entry.convertedIncidentId!)}
                        className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[10px] font-bold cursor-pointer"
                      >
                        {isEn ? `Converted → ${entry.convertedIncidentRef || 'Incident'}` : `تبدیل‌شده به ${entry.convertedIncidentRef || 'حادثه'}`}
                      </button>
                    )}
                    {entry.status === 'archived' && (
                      <span className="px-2 py-0.5 rounded-full bg-slate-500/20 text-slate-400 text-[10px]">
                        {isEn ? 'Archived' : 'بایگانی‌شده'}
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-[10px] text-slate-400 shrink-0">
                    {entry.buildingName} · {formatPanelDate(entry.entryDate, isEn)} {formatPanelTimeString(entry.entryTime, isEn)} · {entry.registeredByName}
                  </div>
                </div>

                <p className="text-slate-200 whitespace-pre-wrap">{entry.description}</p>

                {(entry.followupNotes || []).length > 0 && (
                  <div className="space-y-1 pt-1">
                    {entry.followupNotes!.map((fn, idx) => (
                      <div key={idx} className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px]">
                        <span className="font-bold text-emerald-300">{fn.actorName}: </span>
                        <span>{fn.text}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                  {perms['logbook.edit'] && entry.status !== 'archived' && (
                    <button
                      type="button"
                      onClick={() => { setEditEntry(entry); setShowEntryModal(true); }}
                      className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>{isEn ? 'Edit' : 'ویرایش'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openHistory(entry)}
                    className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center gap-1 cursor-pointer"
                  >
                    <History className="w-3 h-3" />
                    <span>{isEn ? 'History' : 'تاریخچه ویرایش'}</span>
                  </button>
                  {perms['logbook.followup'] && entry.status !== 'archived' && (
                    <button
                      type="button"
                      onClick={() => { setFollowupEntryId(entry.id); setFollowupNote(''); setFollowupComplete(false); }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1 cursor-pointer"
                    >
                      <MessageSquarePlus className="w-3 h-3" />
                      <span>{isEn ? 'Follow-up' : 'پیگیری'}</span>
                    </button>
                  )}
                  {perms['logbook.convert_to_incident'] && !entry.convertedIncidentId && entry.status !== 'archived' && (
                    <button
                      type="button"
                      onClick={() => setConvertEntry(entry)}
                      className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/30 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <AlertOctagon className="w-3 h-3" />
                      <span>{isEn ? 'Convert to Incident' : 'تبدیل به حادثه'}</span>
                    </button>
                  )}
                  {perms['logbook.delete'] && entry.status !== 'archived' && (
                    archiveConfirmId === entry.id ? (
                      <div className="flex items-center gap-1.5">
                        <button type="button" onClick={() => handleArchive(entry.id)} className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer">
                          {isEn ? 'Confirm Archive' : 'تایید بایگانی'}
                        </button>
                        <button type="button" onClick={() => setArchiveConfirmId(null)} className="px-2 py-1 rounded-lg bg-white/5 cursor-pointer">
                          {isEn ? 'Cancel' : 'لغو'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setArchiveConfirmId(entry.id)}
                        className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-rose-500/20 border border-white/10 flex items-center gap-1 cursor-pointer"
                      >
                        <Archive className="w-3 h-3" />
                        <span>{isEn ? 'Archive' : 'بایگانی'}</span>
                      </button>
                    )
                  )}
                </div>

                {followupEntryId === entry.id && (
                  <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
                    <textarea value={followupNote} onChange={(e) => setFollowupNote(e.target.value)} rows={2} placeholder={isEn ? 'Add follow-up note...' : 'متن یادداشت پیگیری...'} className={inputCls} />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={followupComplete} onChange={(e) => setFollowupComplete(e.target.checked)} className="accent-emerald-500" />
                        <span>{isEn ? 'Mark follow-up completed' : 'علامت‌گذاری پیگیری به‌عنوان تکمیل‌شده'}</span>
                      </label>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setFollowupEntryId(null)} className="px-3 py-1 rounded-lg bg-white/5 cursor-pointer">{isEn ? 'Cancel' : 'لغو'}</button>
                        <button type="button" onClick={() => submitFollowup(entry.id)} className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer">{isEn ? 'Save' : 'ثبت'}</button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="space-y-3">
          {handovers.length === 0 ? (
            <div className={`p-8 rounded-2xl ${panelCls} text-center text-xs text-slate-400`}>
              {isEn ? 'No shift handovers recorded yet.' : 'هنوز تحویل شیفتی ثبت نشده است.'}
            </div>
          ) : handovers.map((ho) => (
            <div key={ho.id} className={`p-4 rounded-2xl ${panelCls} text-xs space-y-2.5`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-indigo-400">{ho.referenceCode}</span>
                  <span className="font-bold">{ho.buildingName}</span>
                  <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px]">
                    {(SHIFT_LABELS[ho.outgoingShift]?.[isEn ? 'en' : 'fa'] || ho.outgoingShift)} → {(SHIFT_LABELS[ho.incomingShift]?.[isEn ? 'en' : 'fa'] || ho.incomingShift)}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${ho.status === 'acknowledged' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' : 'bg-amber-500/20 text-amber-300 border-amber-500/30'}`}>
                    {ho.status === 'acknowledged' ? (isEn ? 'Acknowledged' : 'تاییدشده') : (isEn ? 'Pending Ack' : 'در انتظار تایید')}
                  </span>
                </div>
                <span className="font-mono text-[10px] text-slate-400">{ho.outgoingUserName} · {formatPanelDateTime(ho.handoverAt, isEn)}</span>
              </div>

              {ho.ongoingIssues && <div><span className="text-slate-400 font-semibold">{isEn ? 'Ongoing: ' : 'موضوعات جاری: '}</span>{ho.ongoingIssues}</div>}
              {ho.outstandingTasks && <div><span className="text-slate-400 font-semibold">{isEn ? 'Tasks: ' : 'اقدامات باقی‌مانده: '}</span>{ho.outstandingTasks}</div>}
              {ho.notesForNextShift && <div><span className="text-slate-400 font-semibold">{isEn ? 'Next shift notes: ' : 'توصیه‌ها: '}</span>{ho.notesForNextShift}</div>}

              {(ho.openIncidentsSummary || []).length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className="text-slate-400 me-1">{isEn ? 'Linked Open Incidents:' : 'حوادث باز متصل:'}</span>
                  {ho.openIncidentsSummary!.map((inc) => (
                    <button
                      key={inc.id}
                      type="button"
                      onClick={() => onSelectIncident(inc.id)}
                      className="px-2 py-0.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-mono text-[10px] cursor-pointer"
                    >
                      {inc.referenceCode}
                    </button>
                  ))}
                </div>
              )}

              {ho.acks.length > 0 && (
                <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-200">
                  {ho.acks.map((ack) => (
                    <div key={ack.id}>{ack.acknowledgedByName} ({formatPanelDateTime(ack.acknowledgedAt, isEn)}){ack.notes ? ` — ${ack.notes}` : ''}</div>
                  ))}
                </div>
              )}

              {perms['shift_handover.acknowledge'] && ho.status !== 'acknowledged' && (
                ackHandoverId === ho.id ? (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                    <input value={ackNotes} onChange={(e) => setAckNotes(e.target.value)} placeholder={isEn ? 'Acknowledgement notes (optional)...' : 'توضیحات تایید تحویل (اختیاری)...'} className={`${inputCls} flex-1 min-w-[200px]`} />
                    <button type="button" onClick={() => handleAckHandover(ho.id)} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer">{isEn ? 'Confirm Acknowledge' : 'تایید تحویل'}</button>
                    <button type="button" onClick={() => setAckHandoverId(null)} className="px-3 py-1.5 rounded-lg bg-white/5 cursor-pointer">{isEn ? 'Cancel' : 'لغو'}</button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => { setAckHandoverId(ho.id); setAckNotes(''); }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Acknowledge Handover' : 'تایید دریافت شیفت'}</span>
                  </button>
                )
              )}
            </div>
          ))}
        </div>
      )}

      {/* History Modal */}
      {historyEntry && (
        <div className="fixed inset-0 z-[2100] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
          <div className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden ${isLightMode ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-white/15 text-slate-100'}`}>
            <ModalHeader
              title={isEn ? 'Logbook Edit History' : 'تاریخچه ویرایش واقعه'}
              subtitle={historyEntry.referenceCode}
              icon={<div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30"><History className="w-4 h-4" /></div>}
              onClose={() => setHistoryEntry(null)}
              isLightMode={isLightMode}
              isEn={isEn}
            />
            <div className="p-5 max-h-[65vh] overflow-y-auto space-y-2 text-xs">
              {historyItems.length === 0 ? (
                <div className="text-slate-400 text-center py-4">{isEn ? 'No history records.' : 'تاریخچه‌ای یافت نشد.'}</div>
              ) : historyItems.map((h) => (
                <div key={h.id} className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
                  <div className="flex justify-between gap-2">
                    <span className="font-bold text-amber-300">{h.changeType}</span>
                    <span className="font-mono text-[10px] text-slate-400">{h.actorName} · {formatPanelDateTime(h.createdAt, isEn)}</span>
                  </div>
                  {h.note && <div className="text-slate-300">{h.note}</div>}
                  {h.previousSnapshot && (
                    <div className="text-[11px] text-slate-400 bg-black/20 rounded-lg p-2 font-mono break-words">
                      {h.previousSnapshot.title ? `${h.previousSnapshot.title}: ` : ''}{h.previousSnapshot.description || ''}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <LogbookEntryModal
        isOpen={showEntryModal}
        metadata={metadata}
        entryToEdit={editEntry}
        onClose={() => setShowEntryModal(false)}
        onSaved={() => void load()}
        isEn={isEn}
        isLightMode={isLightMode}
      />

      <ConvertLogbookModal
        entry={convertEntry}
        metadata={metadata}
        onClose={() => setConvertEntry(null)}
        onConverted={(inc) => {
          void load();
          onSelectIncident(inc.id);
        }}
        isEn={isEn}
        isLightMode={isLightMode}
      />

      <ShiftHandoverModal
        isOpen={showHandoverModal}
        metadata={metadata}
        onClose={() => setShowHandoverModal(false)}
        onSaved={() => void load()}
        isEn={isEn}
        isLightMode={isLightMode}
      />

      <CategoriesConfigModal
        isOpen={showCategories}
        mode="logbook"
        metadata={metadata}
        onClose={() => setShowCategories(false)}
        onSaved={() => void load()}
        isEn={isEn}
        isLightMode={isLightMode}
      />
    </div>
  );
};
