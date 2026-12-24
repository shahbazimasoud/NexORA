import React, { useCallback, useEffect, useState } from 'react';
import { KeyRound, Archive, ShieldCheck, Plus, RefreshCw, CheckCircle2 } from 'lucide-react';
import { useLanguage } from '../../i18n';
import {
  fetchKeyItems,
  fetchKeyMetadata,
  fetchKeyPolicies,
  fetchKeyStorage,
  saveKeyItem,
  saveKeyPolicy,
  saveKeyStorage,
} from '../../services/keyApi';
import { KeyAccessPolicy, KeyClassification, KeyItem, KeyMetadata, KeyStorageLocation } from '../../types/keys';
import { KeyBadge, keyInputClass, keyPanelClass } from './KeyShared';

interface Props {
  isLightMode: boolean;
}

export const KeyRegistryPage: React.FC<Props> = ({ isLightMode }) => {
  const { isEn } = useLanguage();
  const [tab, setTab] = useState<'keys' | 'storage' | 'policies'>('keys');
  const [meta, setMeta] = useState<KeyMetadata | null>(null);
  const [keys, setKeys] = useState<KeyItem[]>([]);
  const [storage, setStorage] = useState<KeyStorageLocation[]>([]);
  const [policies, setPolicies] = useState<KeyAccessPolicy[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Key form
  const [kName, setKName] = useState('');
  const [kCat, setKCat] = useState('');
  const [kBuilding, setKBuilding] = useState('');
  const [kFloor, setKFloor] = useState('');
  const [kRoom, setKRoom] = useState('');
  const [kStorage, setKStorage] = useState('');
  const [kClass, setKClass] = useState<KeyClassification>('standard');
  const [kMaster, setKMaster] = useState(false);
  const [kNotes, setKNotes] = useState('');

  // Storage form
  const [sName, setSName] = useState('');
  const [sBuilding, setSBuilding] = useState('');
  const [sLocation, setSLocation] = useState('');

  // Policy form
  const [pName, setPName] = useState('');
  const [pCat, setPCat] = useState('');
  const [pDual, setPDual] = useState(false);
  const [pHours, setPHours] = useState('4');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [m, ks, st, po] = await Promise.all([
        fetchKeyMetadata(),
        fetchKeyItems(),
        fetchKeyStorage(),
        fetchKeyPolicies(),
      ]);
      setMeta(m);
      setKeys(ks.keys || []);
      setStorage(st.storageLocations || []);
      setPolicies(po.policies || []);
      if (!kCat && m.categories?.[0]) setKCat(m.categories[0].id);
      if (!pCat && m.categories?.[0]) setPCat(m.categories[0].id);
      if (!kBuilding && m.buildings?.[0]) setKBuilding(m.buildings[0].id);
      if (!sBuilding && m.buildings?.[0]) setSBuilding(m.buildings[0].id);
    } catch (e: any) {
      setErr(e?.message || 'Load failed');
    } finally {
      setLoading(false);
    }
  }, [kCat, pCat, kBuilding, sBuilding]);

  useEffect(() => { load(); }, [load]);

  const handleSaveKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      const b = meta?.buildings.find((x) => x.id === kBuilding);
      await saveKeyItem({
        name: kName,
        categoryId: kCat,
        organizationId: b?.organizationId || meta?.organizations?.[0]?.id || 'org-default',
        buildingId: kBuilding,
        floorZone: kFloor,
        roomArea: kRoom,
        storageLocationId: kStorage || null,
        securityClassification: kMaster ? 'master' : kClass,
        isMasterKey: kMaster,
        notes: kNotes,
      });
      setKName(''); setKFloor(''); setKRoom(''); setKNotes(''); setKMaster(false);
      setMsg(isEn ? 'Key registered.' : 'کلید ثبت شد.');
      load();
    } catch (e: any) { setErr(e?.message || 'Error'); }
  };

  const handleSaveStorage = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      const b = meta?.buildings.find((x) => x.id === sBuilding);
      await saveKeyStorage({
        name: sName,
        organizationId: b?.organizationId || meta?.organizations?.[0]?.id || 'org-default',
        buildingId: sBuilding,
        physicalLocation: sLocation,
      });
      setSName(''); setSLocation('');
      setMsg(isEn ? 'Storage location saved (manual management).' : 'محل نگهداری کلید (مدیریت دستی) ذخیره شد.');
      load();
    } catch (e: any) { setErr(e?.message || 'Error'); }
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      await saveKeyPolicy({
        name: pName,
        categoryId: pCat,
        requiresApproval: true,
        requiresDualAuth: pDual,
        maxCheckoutHours: Number(pHours),
      });
      setPName(''); setPDual(false);
      setMsg(isEn ? 'Key access policy saved.' : 'سیاست دسترسی کلید ذخیره شد.');
      load();
    } catch (e: any) { setErr(e?.message || 'Error'); }
  };

  return (
    <div className="space-y-4 animate-fadeIn">
      <div className={`p-4 rounded-2xl ${keyPanelClass(isLightMode)} flex flex-wrap items-center justify-between gap-3`}>
        <h2 className="text-lg font-extrabold flex items-center gap-2"><KeyRound className="w-5 h-5 text-amber-400" />{isEn ? 'Key Registry & Policies' : 'ثبت کلیدها، کابینت‌ها و سیاست‌ها'}</h2>
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'keys', label: isEn ? 'All Keys' : 'فهرست کلیدها', icon: KeyRound },
            { id: 'storage', label: isEn ? 'Storage Locations' : 'محل نگهداری', icon: Archive },
            { id: 'policies', label: isEn ? 'Access Policies' : 'سیاست‌های دسترسی', icon: ShieldCheck },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button key={t.id} type="button" onClick={() => setTab(t.id as any)} className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${tab === t.id ? 'bg-amber-600 text-white border-amber-500' : 'bg-white/5 border-white/10 opacity-75 hover:opacity-100'}`}>
                <Icon className="w-3.5 h-3.5" />{t.label}
              </button>
            );
          })}
          <button type="button" onClick={load} className="p-2 rounded-xl bg-white/5 border border-white/10 cursor-pointer"><RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /></button>
        </div>
      </div>

      {err && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{err}</div>}
      {msg && <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />{msg}</div>}

      {tab === 'keys' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form onSubmit={handleSaveKey} className={`p-4 rounded-2xl ${keyPanelClass(isLightMode)} space-y-3`}>
            <h3 className="text-sm font-bold flex items-center gap-1.5"><Plus className="w-4 h-4" />{isEn ? 'Register Physical Key' : 'ثبت کلید فیزیکی جدید'}</h3>
            <p className="text-[10px] opacity-65">{isEn ? 'Never store lock combinations or passwords here.' : 'هرگز رمز قفل یا اطلاعات حساس بازگشایی را اینجا ذخیره نکنید.'}</p>
            <input value={kName} onChange={(e) => setKName(e.target.value)} placeholder={isEn ? 'Key name' : 'نام کلید'} className={keyInputClass(isLightMode)} required />
            <select value={kCat} onChange={(e) => setKCat(e.target.value)} className={keyInputClass(isLightMode)} required>
              {(meta?.categories || []).map((c) => <option key={c.id} value={c.id}>{isEn ? c.name : c.nameFa}</option>)}
            </select>
            <select value={kBuilding} onChange={(e) => setKBuilding(e.target.value)} className={keyInputClass(isLightMode)} required>
              {(meta?.buildings || []).map((b) => <option key={b.id} value={b.id}>{b.nameFa || b.name}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input value={kFloor} onChange={(e) => setKFloor(e.target.value)} placeholder={isEn ? 'Floor/Zone' : 'طبقه/زون'} className={keyInputClass(isLightMode)} />
              <input value={kRoom} onChange={(e) => setKRoom(e.target.value)} placeholder={isEn ? 'Room/Area' : 'اتاق/فضا'} className={keyInputClass(isLightMode)} />
            </div>
            <select value={kStorage} onChange={(e) => setKStorage(e.target.value)} className={keyInputClass(isLightMode)}>
              <option value="">{isEn ? 'Storage cabinet (optional)' : 'کابینت/محل نگهداری'}</option>
              {storage.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select value={kClass} onChange={(e) => setKClass(e.target.value as any)} className={keyInputClass(isLightMode)}>
              <option value="standard">Standard</option>
              <option value="restricted">Restricted</option>
              <option value="high_security">High Security</option>
              <option value="master">Master</option>
            </select>
            <label className="flex items-center gap-2 text-xs cursor-pointer"><input type="checkbox" checked={kMaster} onChange={(e) => setKMaster(e.target.checked)} />{isEn ? 'Master Key (strict controls)' : 'کلید مادر (کنترل‌های امنیتی شدید)'}</label>
            <textarea value={kNotes} onChange={(e) => setKNotes(e.target.value)} rows={2} placeholder={isEn ? 'Notes' : 'توضیحات'} className={keyInputClass(isLightMode)} />
            <button type="submit" className="w-full py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer">{isEn ? 'Register Key' : 'ثبت کلید'}</button>
          </form>

          <div className={`lg:col-span-2 p-4 rounded-2xl ${keyPanelClass(isLightMode)} overflow-x-auto`}>
            <table className="w-full text-xs">
              <thead>
                <tr className="opacity-65 border-b border-white/10">
                  <th className="p-2 text-start">{isEn ? 'Ref' : 'کد'}</th>
                  <th className="p-2 text-start">{isEn ? 'Key / Location' : 'کلید / موقعیت'}</th>
                  <th className="p-2 text-start">{isEn ? 'Category' : 'دسته'}</th>
                  <th className="p-2 text-start">{isEn ? 'Class' : 'رده‌بندی'}</th>
                  <th className="p-2 text-start">{isEn ? 'Custodian' : 'تحویل‌گیرنده فعلی'}</th>
                  <th className="p-2 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
                </tr>
              </thead>
              <tbody>
                {keys.length === 0 && <tr><td colSpan={6} className="p-6 text-center opacity-60">{isEn ? 'No keys registered.' : 'کلیدی ثبت نشده.'}</td></tr>}
                {keys.map((k) => (
                  <tr key={k.id} className="border-b border-white/5">
                    <td className="p-2 font-mono font-bold">{k.referenceCode}</td>
                    <td className="p-2"><div className="font-semibold">{k.name}</div><div className="text-[10px] opacity-65">{k.buildingName} {k.floorZone} {k.roomArea}</div></td>
                    <td className="p-2">{isEn ? k.categoryName : k.categoryNameFa}</td>
                    <td className="p-2 uppercase text-[10px] font-bold">{k.isMasterKey ? <span className="text-rose-400">MASTER</span> : k.securityClassification}</td>
                    <td className="p-2">{k.currentCustodianName || '-'}</td>
                    <td className="p-2"><KeyBadge value={k.status} isEn={isEn} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'storage' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form onSubmit={handleSaveStorage} className={`p-4 rounded-2xl ${keyPanelClass(isLightMode)} space-y-3`}>
            <h3 className="text-sm font-bold">{isEn ? 'New Storage Location' : 'محل نگهداری / کابینت جدید'}</h3>
            <input value={sName} onChange={(e) => setSName(e.target.value)} placeholder={isEn ? 'Cabinet / Office name' : 'نام کابینت / اتاق'} className={keyInputClass(isLightMode)} required />
            <select value={sBuilding} onChange={(e) => setSBuilding(e.target.value)} className={keyInputClass(isLightMode)} required>
              {(meta?.buildings || []).map((b) => <option key={b.id} value={b.id}>{b.nameFa || b.name}</option>)}
            </select>
            <input value={sLocation} onChange={(e) => setSLocation(e.target.value)} placeholder={isEn ? 'Physical location' : 'موقعیت فیزیکی'} className={keyInputClass(isLightMode)} />
            <button type="submit" className="w-full py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer">{isEn ? 'Save Location' : 'ذخیره محل'}</button>
          </form>
          <div className={`lg:col-span-2 p-4 rounded-2xl ${keyPanelClass(isLightMode)} overflow-x-auto`}>
            <table className="w-full text-xs">
              <thead><tr className="opacity-65 border-b border-white/10"><th className="p-2 text-start">{isEn ? 'Name' : 'نام'}</th><th className="p-2 text-start">{isEn ? 'Building' : 'ساختمان'}</th><th className="p-2 text-start">{isEn ? 'Location' : 'موقعیت'}</th><th className="p-2 text-start">{isEn ? 'Mode' : 'نوع مدیریت'}</th></tr></thead>
              <tbody>
                {storage.length === 0 && <tr><td colSpan={4} className="p-6 text-center opacity-60">{isEn ? 'No storage locations.' : 'موردی ثبت نشده.'}</td></tr>}
                {storage.map((s) => (
                  <tr key={s.id} className="border-b border-white/5">
                    <td className="p-2 font-semibold">{s.name}</td>
                    <td className="p-2">{s.buildingName}</td>
                    <td className="p-2">{s.physicalLocation || '-'}</td>
                    <td className="p-2 uppercase text-[10px] opacity-75">MANUAL</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'policies' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form onSubmit={handleSavePolicy} className={`p-4 rounded-2xl ${keyPanelClass(isLightMode)} space-y-3`}>
            <h3 className="text-sm font-bold">{isEn ? 'New Key Access Policy' : 'سیاست دسترسی جدید'}</h3>
            <input value={pName} onChange={(e) => setPName(e.target.value)} placeholder={isEn ? 'Policy name' : 'نام سیاست'} className={keyInputClass(isLightMode)} required />
            <select value={pCat} onChange={(e) => setPCat(e.target.value)} className={keyInputClass(isLightMode)} required>
              {(meta?.categories || []).map((c) => <option key={c.id} value={c.id}>{isEn ? c.name : c.nameFa}</option>)}
            </select>
            <input type="number" min="1" value={pHours} onChange={(e) => setPHours(e.target.value)} placeholder={isEn ? 'Max hours' : 'حداکثر ساعت تحویل'} className={keyInputClass(isLightMode)} />
            <label className="flex items-center gap-2 text-xs cursor-pointer"><input type="checkbox" checked={pDual} onChange={(e) => setPDual(e.target.checked)} />{isEn ? 'Require dual authorization (2 distinct approvers)' : 'نیاز به تایید دوگانه (۲ تاییدکننده مجزا)'}</label>
            <button type="submit" className="w-full py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer">{isEn ? 'Save Policy' : 'ذخیره سیاست'}</button>
          </form>
          <div className={`lg:col-span-2 p-4 rounded-2xl ${keyPanelClass(isLightMode)} overflow-x-auto`}>
            <table className="w-full text-xs">
              <thead><tr className="opacity-65 border-b border-white/10"><th className="p-2 text-start">{isEn ? 'Policy' : 'سیاست'}</th><th className="p-2 text-start">{isEn ? 'Category' : 'دسته'}</th><th className="p-2 text-start">{isEn ? 'Dual Auth' : 'تایید دوگانه'}</th><th className="p-2 text-start">{isEn ? 'Max Hours' : 'سقف زمان'}</th></tr></thead>
              <tbody>
                {policies.length === 0 && <tr><td colSpan={4} className="p-6 text-center opacity-60">{isEn ? 'No custom policies yet.' : 'سیاست سفارشی ثبت نشده.'}</td></tr>}
                {policies.map((p) => (
                  <tr key={p.id} className="border-b border-white/5">
                    <td className="p-2 font-semibold">{p.name}</td>
                    <td className="p-2">{p.categoryName}</td>
                    <td className="p-2">{p.requiresDualAuth ? 'YES' : 'NO'}</td>
                    <td className="p-2 font-mono">{p.maxCheckoutHours}h</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
