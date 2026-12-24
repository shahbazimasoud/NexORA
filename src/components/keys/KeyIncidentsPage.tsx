import React, { useCallback, useEffect, useState } from 'react';
import { ShieldAlert, Plus, RefreshCw, AlertOctagon, CheckCircle2 } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { convertKeyEventToIncident, createKeyEvent, fetchKeyEvents, fetchKeyItems } from '../../services/keyApi';
import { KeyEvent, KeyEventType, KeyItem } from '../../types/keys';
import { KEY_EVENT_TYPE_LABELS, KeyBadge, keyInputClass, keyPanelClass } from './KeyShared';

interface Props {
  isLightMode: boolean;
}

export const KeyIncidentsPage: React.FC<Props> = ({ isLightMode }) => {
  const { isEn } = useLanguage();
  const [keys, setKeys] = useState<KeyItem[]>([]);
  const [events, setEvents] = useState<KeyEvent[]>([]);
  const [keyId, setKeyId] = useState('');
  const [eventType, setEventType] = useState<KeyEventType>('lost');
  const [description, setDescription] = useState('');
  const [custodian, setCustodian] = useState('');
  const [lockChange, setLockChange] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [ks, ev] = await Promise.all([fetchKeyItems(), fetchKeyEvents()]);
      setKeys(ks.keys || []);
      setEvents(ev.events || []);
      if (!keyId && ks.keys?.[0]) setKeyId(ks.keys[0].id);
    } finally {
      setLoading(false);
    }
  }, [keyId]);

  useEffect(() => { load(); }, [load]);

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      await createKeyEvent({ keyId, eventType, description, lastKnownCustodian: custodian, lockChangeRequired: lockChange });
      setDescription(''); setCustodian(''); setLockChange(false);
      setMsg(isEn ? 'Key security event recorded.' : 'رویداد امنیتی کلید ثبت شد.');
      load();
    } catch (e: any) { setErr(e?.message || 'Error'); }
  };

  return (
    <div className="space-y-4 animate-fadeIn">
      <div className={`p-4 rounded-2xl ${keyPanelClass(isLightMode)} flex items-center justify-between`}>
        <div>
          <h2 className="text-lg font-extrabold flex items-center gap-2"><ShieldAlert className="w-5 h-5 text-rose-400" />{isEn ? 'Key Security Events & Incidents' : 'مفقودی، آسیب و رویدادهای امنیتی کلید'}</h2>
          <p className="text-xs opacity-70 mt-0.5">{isEn ? 'Marking a key Lost does NOT change physical locks; record lock replacement actions explicitly.' : 'ثبت مفقودی کلید قفل فیزیکی را تغییر نمی‌دهد؛ تعویض قفل را صریحاً ثبت کنید.'}</p>
        </div>
        <button type="button" onClick={load} className="p-2 rounded-xl bg-white/5 border border-white/10 cursor-pointer"><RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /></button>
      </div>

      {err && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{err}</div>}
      {msg && <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form onSubmit={handleReport} className={`p-4 rounded-2xl ${keyPanelClass(isLightMode)} space-y-3`}>
          <h3 className="text-sm font-bold flex items-center gap-1.5"><Plus className="w-4 h-4" />{isEn ? 'Report Key Event' : 'ثبت رویداد کلید'}</h3>
          <select value={keyId} onChange={(e) => setKeyId(e.target.value)} className={keyInputClass(isLightMode)} required>
            {keys.map((k) => <option key={k.id} value={k.id}>{k.referenceCode} — {k.name}</option>)}
          </select>
          <select value={eventType} onChange={(e) => setEventType(e.target.value as any)} className={keyInputClass(isLightMode)}>
            {Object.entries(KEY_EVENT_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{isEn ? v.en : v.fa}</option>)}
          </select>
          <input value={custodian} onChange={(e) => setCustodian(e.target.value)} placeholder={isEn ? 'Last known custodian' : 'آخرین تحویل‌گیرنده'} className={keyInputClass(isLightMode)} />
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder={isEn ? 'Description' : 'شرح حادثه'} className={keyInputClass(isLightMode)} required />
          <label className="flex items-center gap-2 text-xs cursor-pointer"><input type="checkbox" checked={lockChange} onChange={(e) => setLockChange(e.target.checked)} />{isEn ? 'Lock replacement required' : 'نیاز به تعویض قفل'}</label>
          <button type="submit" className="w-full py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">{isEn ? 'Report Event' : 'ثبت رویداد'}</button>
        </form>

        <div className={`lg:col-span-2 p-4 rounded-2xl ${keyPanelClass(isLightMode)} overflow-x-auto`}>
          <table className="w-full text-xs">
            <thead>
              <tr className="opacity-65 border-b border-white/10">
                <th className="p-2 text-start">{isEn ? 'Ref' : 'کد'}</th>
                <th className="p-2 text-start">{isEn ? 'Key / Type' : 'کلید / نوع'}</th>
                <th className="p-2 text-start">{isEn ? 'Description' : 'شرح'}</th>
                <th className="p-2 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
                <th className="p-2 text-end">{isEn ? 'Incident Link' : 'ارجاع به حادثه'}</th>
              </tr>
            </thead>
            <tbody>
              {events.length === 0 && <tr><td colSpan={5} className="p-6 text-center opacity-60">{isEn ? 'No key events.' : 'رویدادی ثبت نشده.'}</td></tr>}
              {events.map((ev) => (
                <tr key={ev.id} className="border-b border-white/5 align-top">
                  <td className="p-2 font-mono font-bold">{ev.referenceCode}</td>
                  <td className="p-2"><div className="font-semibold">{ev.keyRefCode} — {ev.keyName}</div><div className="text-[10px] opacity-65">{isEn ? KEY_EVENT_TYPE_LABELS[ev.eventType]?.en : KEY_EVENT_TYPE_LABELS[ev.eventType]?.fa}</div></td>
                  <td className="p-2">{ev.description}</td>
                  <td className="p-2"><KeyBadge value={ev.investigationStatus} isEn={isEn} /></td>
                  <td className="p-2 text-end">
                    {ev.linkedIncidentRef ? (
                      <span className="font-mono text-[10px] text-rose-300 font-bold">{ev.linkedIncidentRef}</span>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          setErr(''); setMsg('');
                          try {
                            const r = await convertKeyEventToIncident(ev.id);
                            setMsg(isEn ? `Linked incident ${r.incidentRef} created.` : `حادثه مرتبط ${r.incidentRef} ایجاد شد.`);
                            load();
                          } catch (e: any) { setErr(e?.message || 'Error'); }
                        }}
                        className="px-2 py-1 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[10px] font-bold cursor-pointer inline-flex items-center gap-1"
                      >
                        <AlertOctagon className="w-3 h-3" /> {isEn ? 'Convert' : 'تبدیل به حادثه'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
