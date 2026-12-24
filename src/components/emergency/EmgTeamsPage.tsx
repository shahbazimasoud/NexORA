import React, { useEffect, useState } from 'react';
import { Users, Plus } from 'lucide-react';
import { emergencyApi, EmgMetadata } from '../../services/emergencyApi';
import { EmgResponseTeam, EmgTeamType } from '../../types/emergency';
import { EMG_TEAM_TYPE_LABELS, emgInputClass, emgPanelClass, EmgBadge } from './EmgShared';

interface Props {
  isEn: boolean;
  isLightMode: boolean;
}

export const EmgTeamsPage: React.FC<Props> = ({ isEn, isLightMode }) => {
  const [meta, setMeta] = useState<EmgMetadata | null>(null);
  const [teams, setTeams] = useState<EmgResponseTeam[]>([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [form, setForm] = useState({
    id: '',
    name: '',
    teamType: 'security_response' as EmgTeamType,
    buildingId: '',
    leaderUserId: '',
    contactInfo: '',
    shiftAssignment: '',
    responsibilities: '',
    memberIds: [] as string[],
  });

  const load = async () => {
    try {
      const [m, t] = await Promise.all([emergencyApi.getMetadata(), emergencyApi.listTeams()]);
      setMeta(m);
      setTeams(t.teams);
    } catch (e: any) {
      setErr(e?.message || 'Load failed');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const canManage = Boolean(meta?.permissions['emergency.manage_response_teams']);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      const leader = meta?.users.find((u) => u.id === form.leaderUserId);
      const members = form.memberIds
        .map((uid) => meta?.users.find((u) => u.id === uid))
        .filter(Boolean)
        .map((u: any) => ({ userId: u.id, userName: u.fullName, roleTitle: u.role, availability: 'available' }));

      await emergencyApi.saveTeam({
        id: form.id || undefined,
        name: form.name,
        teamType: form.teamType,
        buildingId: form.buildingId || undefined,
        leaderUserId: leader?.id,
        leaderName: leader?.fullName,
        contactInfo: form.contactInfo || undefined,
        shiftAssignment: form.shiftAssignment || undefined,
        responsibilities: form.responsibilities || undefined,
        members,
      });
      setMsg(isEn ? 'Response team saved (reusing existing users).' : 'تیم واکنش اضطراری با استفاده از کاربران موجود ثبت شد.');
      setForm({ id: '', name: '', teamType: 'security_response', buildingId: '', leaderUserId: '', contactInfo: '', shiftAssignment: '', responsibilities: '', memberIds: [] });
      await load();
    } catch (e: any) {
      setErr(e?.message || 'Save failed');
    }
  };

  const toggleMember = (uid: string) => {
    setForm((f) => ({
      ...f,
      memberIds: f.memberIds.includes(uid) ? f.memberIds.filter((x) => x !== uid) : [...f.memberIds, uid],
    }));
  };

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-extrabold flex items-center gap-2">
        <Users className="w-5 h-5 text-sky-400" />
        {isEn ? 'Emergency Response Teams' : 'تیم‌های واکنش اضطراری'}
      </h2>

      {msg && <div className="p-2.5 rounded-xl text-xs bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">{msg}</div>}
      {err && <div className="p-2.5 rounded-xl text-xs bg-rose-500/15 border border-rose-500/30 text-rose-300">{err}</div>}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {canManage && (
          <form onSubmit={submit} className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-2.5`}>
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-rose-400" />
              {isEn ? 'Register / Edit Team' : 'ثبت یا ویرایش تیم واکنش'}
            </h3>
            <input required className={emgInputClass(isLightMode)} placeholder={isEn ? 'Team name' : 'نام تیم'} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <select className={emgInputClass(isLightMode)} value={form.teamType} onChange={(e) => setForm({ ...form, teamType: e.target.value as EmgTeamType })}>
              {Object.entries(EMG_TEAM_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{isEn ? v.en : v.fa}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select className={emgInputClass(isLightMode)} value={form.buildingId} onChange={(e) => setForm({ ...form, buildingId: e.target.value })}>
                <option value="">{isEn ? 'All buildings' : 'همه ساختمان‌ها'}</option>
                {meta?.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <select className={emgInputClass(isLightMode)} value={form.leaderUserId} onChange={(e) => setForm({ ...form, leaderUserId: e.target.value })}>
                <option value="">{isEn ? 'Team leader...' : 'سرپرست تیم...'}</option>
                {meta?.users.map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input className={emgInputClass(isLightMode)} placeholder={isEn ? 'Contact info' : 'اطلاعات تماس'} value={form.contactInfo} onChange={(e) => setForm({ ...form, contactInfo: e.target.value })} />
              <input className={emgInputClass(isLightMode)} placeholder={isEn ? 'Shift assignment' : 'شیفت کاری'} value={form.shiftAssignment} onChange={(e) => setForm({ ...form, shiftAssignment: e.target.value })} />
            </div>
            <textarea rows={2} className={emgInputClass(isLightMode)} placeholder={isEn ? 'Responsibilities' : 'مسئولیت‌ها'} value={form.responsibilities} onChange={(e) => setForm({ ...form, responsibilities: e.target.value })} />
            <div className="space-y-1 max-h-36 overflow-y-auto p-2 rounded-xl bg-slate-500/10">
              <div className="text-[11px] font-bold opacity-75">{isEn ? 'Assign Existing Users' : 'انتخاب اعضا از کاربران موجود'}</div>
              {meta?.users.map((u) => (
                <label key={u.id} className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={form.memberIds.includes(u.id)} onChange={() => toggleMember(u.id)} />
                  <span>{u.fullName} <span className="opacity-60">({u.username})</span></span>
                </label>
              ))}
            </div>
            <button type="submit" className="w-full px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold">
              {isEn ? 'Save Team' : 'ذخیره تیم'}
            </button>
          </form>
        )}

        <div className={`${canManage ? 'xl:col-span-2' : 'xl:col-span-3'} grid grid-cols-1 md:grid-cols-2 gap-3`}>
          {teams.length === 0 && (
            <div className={`${emgPanelClass(isLightMode)} rounded-2xl p-6 text-center text-xs opacity-65 md:col-span-2`}>
              {isEn ? 'No emergency response teams configured yet.' : 'هنوز تیم واکنش اضطراری تعریف نشده است.'}
            </div>
          )}
          {teams.map((t) => (
            <div key={t.id} className={`${emgPanelClass(isLightMode)} rounded-2xl p-4 space-y-2`}>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-sm">{t.name}</div>
                  <div className="text-[11px] opacity-70">{t.referenceCode} • {isEn ? EMG_TEAM_TYPE_LABELS[t.teamType]?.en : EMG_TEAM_TYPE_LABELS[t.teamType]?.fa}</div>
                </div>
                <EmgBadge value={t.isActive ? 'active' : 'archived'} isEn={isEn} />
              </div>
              <div className="text-xs opacity-80">
                {t.leaderName ? `${isEn ? 'Leader' : 'سرپرست'}: ${t.leaderName}` : ''}
                {t.buildingName ? ` • ${t.buildingName}` : ''}
                {t.shiftAssignment ? ` • ${t.shiftAssignment}` : ''}
              </div>
              <div className="text-xs opacity-75">
                {t.members.length} {isEn ? 'members' : 'عضو'}: {t.members.map((m) => m.userName).join('، ') || '—'}
              </div>
              {canManage && (
                <button
                  onClick={() => setForm({
                    id: t.id,
                    name: t.name,
                    teamType: t.teamType,
                    buildingId: t.buildingId || '',
                    leaderUserId: t.leaderUserId || '',
                    contactInfo: t.contactInfo || '',
                    shiftAssignment: t.shiftAssignment || '',
                    responsibilities: t.responsibilities || '',
                    memberIds: t.members.map((m) => m.userId),
                  })}
                  className="px-2.5 py-1 rounded-lg text-[11px] bg-slate-500/20 hover:bg-slate-500/30"
                >
                  {isEn ? 'Edit' : 'ویرایش'}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
