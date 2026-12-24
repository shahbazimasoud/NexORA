import React, { useCallback, useEffect, useState } from 'react';
import { Eye, Plus, RefreshCw, AlertOctagon, CheckCircle2 } from 'lucide-react';
import { useLanguage } from '../../i18n';
import {
  convertPatObservationToIncident,
  createPatObservation,
  fetchPatMetadata,
  fetchPatObservations,
} from '../../services/patrolApi';
import { PatMetadata, PatObservation, PatObservationCategory } from '../../types/patrol';
import { PAT_OBS_CATEGORY_LABELS, patInputClass, patPanelClass } from './PatShared';

interface Props {
  isLightMode: boolean;
}

export const PatObservationsPage: React.FC<Props> = ({ isLightMode }) => {
  const { isEn } = useLanguage();
  const [meta, setMeta] = useState<PatMetadata | null>(null);
  const [observations, setObservations] = useState<PatObservation[]>([]);
  const [buildingId, setBuildingId] = useState('');
  const [category, setCategory] = useState<PatObservationCategory>('door_open');
  const [severity, setSeverity] = useState<'low' | 'medium' | 'high' | 'critical'>('low');
  const [description, setDescription] = useState('');
  const [followUpRequired, setFollowUpRequired] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [m, o] = await Promise.all([fetchPatMetadata(), fetchPatObservations()]);
      setMeta(m);
      setObservations(o.observations || []);
      if (!buildingId && m.buildings?.[0]) setBuildingId(m.buildings[0].id);
    } finally {
      setLoading(false);
    }
  }, [buildingId]);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      const b = meta?.buildings.find((x) => x.id === buildingId);
      await createPatObservation({
        organizationId: b?.organizationId || meta?.organizations?.[0]?.id || 'org-default',
        buildingId,
        category,
        severity,
        description,
        followUpRequired,
      });
      setDescription(''); setFollowUpRequired(false);
      setMsg(isEn ? 'Observation recorded.' : 'مشاهده گشت ثبت شد.');
      load();
    } catch (e: any) { setErr(e?.message || 'Error'); }
  };

  return (
    <div className="space-y-4 animate-fadeIn">
      <div className={`p-4 rounded-2xl ${patPanelClass(isLightMode)} flex items-center justify-between`}>
        <div>
          <h2 className="text-lg font-extrabold flex items-center gap-2"><Eye className="w-5 h-5 text-amber-400" />{isEn ? 'Patrol Observations' : 'مشاهدات گشت و ارجاع به حادثه'}</h2>
          <p className="text-xs opacity-70 mt-0.5">{isEn ? 'Routine observations remain here; escalate only formal cases to the existing Incident Management module.' : 'مشاهدات عادی اینجا ثبت می‌شوند؛ فقط موارد نیازمند رسیدگی رسمی به ماژول حوادث ارجاع می‌شوند.'}</p>
        </div>
        <button type="button" onClick={load} className="p-2 rounded-xl bg-white/5 border border-white/10 cursor-pointer"><RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /></button>
      </div>

      {err && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{err}</div>}
      {msg && <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form onSubmit={handleCreate} className={`p-4 rounded-2xl ${patPanelClass(isLightMode)} space-y-3`}>
          <h3 className="text-sm font-bold flex items-center gap-1.5"><Plus className="w-4 h-4" />{isEn ? 'Record Observation' : 'ثبت مشاهده جدید'}</h3>
          <select value={buildingId} onChange={(e) => setBuildingId(e.target.value)} className={patInputClass(isLightMode)} required>
            {(meta?.buildings || []).map((b) => <option key={b.id} value={b.id}>{b.nameFa || b.name}</option>)}
          </select>
          <select value={category} onChange={(e) => setCategory(e.target.value as any)} className={patInputClass(isLightMode)}>
            {Object.entries(PAT_OBS_CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{isEn ? v.en : v.fa}</option>)}
          </select>
          <select value={severity} onChange={(e) => setSeverity(e.target.value as any)} className={patInputClass(isLightMode)}>
            <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option>
          </select>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder={isEn ? 'Observation details' : 'شرح مشاهده'} className={patInputClass(isLightMode)} required />
          <label className="flex items-center gap-2 text-xs cursor-pointer"><input type="checkbox" checked={followUpRequired} onChange={(e) => setFollowUpRequired(e.target.checked)} />{isEn ? 'Requires follow-up' : 'نیاز به پیگیری دارد'}</label>
          <button type="submit" className="w-full py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer">{isEn ? 'Save Observation' : 'ثبت مشاهده'}</button>
        </form>

        <div className={`lg:col-span-2 p-4 rounded-2xl ${patPanelClass(isLightMode)} overflow-x-auto`}>
          <table className="w-full text-xs">
            <thead>
              <tr className="opacity-65 border-b border-white/10">
                <th className="p-2 text-start">{isEn ? 'Ref' : 'کد'}</th>
                <th className="p-2 text-start">{isEn ? 'Category / Description' : 'دسته / شرح'}</th>
                <th className="p-2 text-start">{isEn ? 'Severity' : 'شدت'}</th>
                <th className="p-2 text-start">{isEn ? 'Reporter' : 'ثبت‌کننده'}</th>
                <th className="p-2 text-end">{isEn ? 'Incident Link' : 'ارجاع به حادثه'}</th>
              </tr>
            </thead>
            <tbody>
              {observations.length === 0 && <tr><td colSpan={5} className="p-6 text-center opacity-60">{isEn ? 'No observations recorded.' : 'مشاهده‌ای ثبت نشده.'}</td></tr>}
              {observations.map((o) => (
                <tr key={o.id} className="border-b border-white/5 align-top">
                  <td className="p-2 font-mono font-bold">{o.referenceCode}</td>
                  <td className="p-2">
                    <div className="font-semibold">{isEn ? PAT_OBS_CATEGORY_LABELS[o.category]?.en : PAT_OBS_CATEGORY_LABELS[o.category]?.fa}</div>
                    <div className="opacity-75 mt-0.5">{o.description}</div>
                  </td>
                  <td className="p-2 uppercase text-[10px] font-bold">{o.severity}</td>
                  <td className="p-2">{o.reportedByName}</td>
                  <td className="p-2 text-end">
                    {o.linkedIncidentRef ? (
                      <span className="font-mono text-[10px] text-rose-300 font-bold">{o.linkedIncidentRef}</span>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          setErr(''); setMsg('');
                          try {
                            const r = await convertPatObservationToIncident(o.id);
                            setMsg(isEn ? `Linked incident ${r.incidentRef} created.` : `حادثه مرتبط ${r.incidentRef} ایجاد شد.`);
                            load();
                          } catch (e: any) { setErr(e?.message || 'Error'); }
                        }}
                        className="px-2 py-1 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[10px] font-bold cursor-pointer inline-flex items-center gap-1"
                      >
                        <AlertOctagon className="w-3 h-3" /> {isEn ? 'Convert to Incident' : 'تبدیل به حادثه'}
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
