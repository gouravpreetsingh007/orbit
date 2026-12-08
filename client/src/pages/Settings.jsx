import { useState } from 'react';
import { BellRing, Loader2, Monitor, Moon, Send, Sun } from 'lucide-react';
import { toast } from 'sonner';
import { Card, PageHeader, Segmented, cn } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { notifyChanged, useData } from '../hooks/useData';
import { api } from '../lib/api';
import { CURRENCIES } from '../lib/format';
import PhoneSetup from '../components/PhoneSetup';

const AVATARS = ['#8b5cf6', '#d946ef', '#f43f5e', '#f97316', '#10b981', '#06b6d4', '#3b82f6', '#64748b'];

export default function Settings() {
  const { user, update, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const [form, setForm] = useState({ name: user.name, currency: user.currency, avatarColor: user.avatarColor });
  const [pw, setPw] = useState({ current: '', next: '' });
  const [busy, setBusy] = useState('');
  const [delPw, setDelPw] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);
  const deleteAccount = async (e) => {
    e.preventDefault(); setBusy('del');
    try { await api('/auth/me', { method: 'DELETE', body: { password: delPw } }); toast.success('Account deleted'); logout(); } catch (err) { toast.error(err.message); setBusy(''); }
  };

  const saveProfile = async (e) => {
    e.preventDefault(); setBusy('profile');
    try { await update(form); notifyChanged(); toast.success('Profile saved'); } catch (err) { toast.error(err.message); } finally { setBusy(''); }
  };
  const savePw = async (e) => {
    e.preventDefault(); setBusy('pw');
    try { await api('/auth/password', { method: 'POST', body: pw }); setPw({ current: '', next: '' }); toast.success('Password changed'); } catch (err) { toast.error(err.message); } finally { setBusy(''); }
  };

  return (
    <>
      <PageHeader title="Settings" subtitle="Make Orbit yours" />
      <div className="grid max-w-4xl gap-5 lg:grid-cols-2">
        <PhoneSetup />
        <ReminderSettings email={user.email} />
        <Card>
          <h3 className="font-display font-semibold">Profile</h3>
          <form onSubmit={saveProfile} className="mt-4 space-y-4">
            <div><label className="label">Name</label><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div><label className="label">Currency</label><select className="input" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></div>
            <div><span className="label">Avatar colour</span><div className="flex gap-2">{AVATARS.map((c) => <button type="button" key={c} onClick={() => setForm({ ...form, avatarColor: c })} className={cn('h-8 w-8 rounded-full transition hover:scale-110', form.avatarColor === c && 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-ink-900')} style={{ background: c, '--tw-ring-color': c }} />)}</div></div>
            <button className="btn-primary" disabled={busy === 'profile'}>{busy === 'profile' && <Loader2 size={16} className="animate-spin" />}Save profile</button>
          </form>
        </Card>
        <div className="space-y-5">
          <Card>
            <h3 className="font-display font-semibold">Appearance</h3>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {[['light', Sun, 'Light'], ['dark', Moon, 'Dark'], ['system', Monitor, 'System']].map(([id, Icon, label]) => (
                <button key={id} onClick={() => setTheme(id)} className={cn('flex flex-col items-center gap-2 rounded-xl border p-4 text-sm transition', theme === id ? 'border-brand-500 bg-brand-500/10 text-brand-600 dark:text-brand-300' : 'border-slate-200 hover:border-slate-300 dark:border-white/10')}><Icon size={20} />{label}</button>
              ))}
            </div>
          </Card>
          <Card>
            <h3 className="font-display font-semibold">Password</h3>
            <form onSubmit={savePw} className="mt-4 space-y-3">
              <input className="input" type="password" placeholder="Current password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" />
              <input className="input" type="password" placeholder="New password (6+ characters)" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" />
              <button className="btn-outline" disabled={!pw.current || pw.next.length < 6 || busy === 'pw'}>{busy === 'pw' && <Loader2 size={16} className="animate-spin" />}Change password</button>
            </form>
          </Card>
          <Card className="border-rose-500/20">
            <h3 className="font-display font-semibold text-rose-500">Delete account</h3>
            <p className="muted mt-1 text-sm">Permanently removes your account, every expense, category and uploaded invoice. This can't be undone.</p>
            {!confirmDel ? (
              <button onClick={() => setConfirmDel(true)} className="btn mt-4 border border-rose-500/40 text-rose-500 hover:bg-rose-500/10">Delete my account</button>
            ) : (
              <form onSubmit={deleteAccount} className="mt-4 space-y-3">
                <input className="input" type="password" placeholder="Enter your password to confirm" value={delPw} onChange={(e) => setDelPw(e.target.value)} autoFocus />
                <div className="flex gap-2">
                  <button className="btn bg-rose-500 text-white hover:bg-rose-600" disabled={!delPw || busy === 'del'}>{busy === 'del' && <Loader2 size={16} className="animate-spin" />}Delete forever</button>
                  <button type="button" onClick={() => { setConfirmDel(false); setDelPw(''); }} className="btn-ghost">Cancel</button>
                </div>
              </form>
            )}
          </Card>
          <Card>
            <h3 className="font-display font-semibold">Keyboard shortcuts</h3>
            <div className="mt-3 space-y-2 text-sm">
              {[['Ctrl K', 'Search & command palette'], ['N', 'New expense'], ['/', 'Open assistant'], ['Esc', 'Close dialogs']].map(([k, d]) => <p key={k} className="flex justify-between"><span className="muted">{d}</span><kbd className="rounded-md border border-slate-200 px-2 font-mono text-xs dark:border-white/10">{k}</kbd></p>)}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

function ReminderSettings({ email }) {
  const { data, setData } = useData('/reminders');
  const [busy, setBusy] = useState(false);
  if (!data) return null;
  const s = data.settings || {};
  const save = async (patch) => {
    setData({ ...data, settings: { ...s, ...patch } });
    try { await api('/reminders/settings', { method: 'PATCH', body: patch }); } catch (err) { toast.error(err.message); }
  };
  const test = async () => {
    setBusy(true);
    try { const r = await api('/reminders/test', { method: 'POST' }); toast.success(`Sent to ${r.to}`, { description: 'Check your inbox (and spam, the first time).' }); } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };
  const Toggle = ({ on, onChange, label, hint }) => (
    <label className="flex cursor-pointer items-start gap-3 text-sm">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 accent-violet-500" />
      <span><span className="font-medium">{label}</span>{hint && <span className="muted block text-xs">{hint}</span>}</span>
    </label>
  );
  return (
    <Card>
      <h3 className="flex items-center gap-2 font-display font-semibold"><BellRing size={17} className="text-brand-500" />Payment reminders</h3>
      <p className="muted mt-1 text-sm">A summary of who owes whom, and loans coming due, sent to {email}.</p>
      {!data.email && <p className="mt-3 rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-400">Email isn't set up on this Orbit yet, so reminders show in the app only.</p>}
      <div className="mt-4 space-y-3">
        <Toggle on={s.email !== false} onChange={(v) => save({ email: v })} label="Email me reminders" />
        <div className={cn('transition', s.email === false && 'pointer-events-none opacity-40')}>
          <Segmented size="sm" value={s.frequency || 'weekly'} onChange={(v) => save({ frequency: v })} layoutId="rem-freq" options={[{ id: 'daily', label: 'Daily' }, { id: 'weekly', label: 'Weekly' }, { id: 'off', label: 'Off' }]} />
          <p className="muted mt-1.5 text-xs">{s.frequency === 'off' ? 'No reminder emails.' : 'Loans due within a day always get an email, whatever you pick.'}</p>
        </div>
        <Toggle on={s.fromFriends !== false} onChange={(v) => save({ fromFriends: v })} label="Let friends email me a nudge" hint="At most once a day per friend. You'll still see nudges in the app." />
        {data.email && <button onClick={test} disabled={busy} className="btn-outline">{busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />}Send me one now</button>}
      </div>
    </Card>
  );
}
