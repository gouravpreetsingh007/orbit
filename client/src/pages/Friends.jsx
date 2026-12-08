import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BellRing, Check, ChevronDown, Loader2, Mail, Pencil, Receipt, UserMinus, UserPlus, X } from 'lucide-react';
import { toast } from 'sonner';
import { useData, notifyChanged } from '../hooks/useData';
import { api } from '../lib/api';
import { fmtDate, money, relDay } from '../lib/format';
import { celebrateFrom } from '../lib/effects';
import { Card, Empty, PageHeader, Skeleton, SuggestInput, cn } from '../components/ui';
import { Avatar } from '../components/people';
import { usePeople } from '../components/forms';

export default function Friends() {
  const { data, loading } = useData('/friends');
  const people = usePeople();

  return (
    <>
      <PageHeader title="Friends" subtitle="Add the people you share money with. You both see what's lent and borrowed between you." />
      {loading && !data ? <Skeleton className="h-64" /> : (
        <div className="space-y-5">
          <AddFriend people={people} />

          {data.incoming.length > 0 && (
            <section>
              <h3 className="mb-3 font-display font-semibold">Requests for you</h3>
              <div className="grid gap-3 md:grid-cols-2">{data.incoming.map((f) => <Incoming key={f._id} f={f} people={people} />)}</div>
            </section>
          )}

          {data.friends.length > 0 ? (
            <section>
              <h3 className="mb-3 font-display font-semibold">Your friends</h3>
              <div className="space-y-3">{data.friends.map((f) => <FriendCard key={f._id} f={f} people={people} emailOn={data.email} />)}</div>
            </section>
          ) : !data.incoming.length && (
            <Card><Empty icon="🤝" title="No friends yet" body="Add a friend by their email. Once they accept, you'll both see the loans and split bills between you, and can nudge each other to settle up." /></Card>
          )}

          {data.outgoing.length > 0 && (
            <section>
              <h3 className="muted mb-2 text-xs font-medium uppercase tracking-wider">Waiting for them</h3>
              <ul className="glass divide-y divide-slate-200/60 p-0 dark:divide-white/[0.05]">
                {data.outgoing.map((f) => <Outgoing key={f._id} f={f} />)}
              </ul>
            </section>
          )}
        </div>
      )}
    </>
  );
}

function AddFriend({ people }) {
  const [email, setEmail] = useState('');
  const [alias, setAlias] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const el = e.currentTarget;
    setBusy(true);
    try {
      const r = await api('/friends', { method: 'POST', body: { email, ...(alias.trim() ? { alias } : {}) } });
      if (r.accepted) { celebrateFrom(el); toast.success(`You and ${r.friendship.friend.name} are now friends`); } else toast.success(r.registered ? 'Request sent' : 'Invite saved', { description: r.registered ? 'They will see it next time they open Orbit.' : "They're not on Orbit yet. They can sign up with this email and the request will be waiting." });
      setEmail(''); setAlias(''); notifyChanged();
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };
  return (
    <Card className="liquid-border">
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[1.3fr_1fr_auto] sm:items-end">
        <div><label className="label" htmlFor="fr-email">Friend's email</label><input id="fr-email" type="email" required className="input" placeholder="name@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div><label className="label" htmlFor="fr-alias">Name in your records <span className="muted font-normal">(optional)</span></label><SuggestInput id="fr-alias" value={alias} onChange={setAlias} options={people} placeholder="e.g. Rahul" /></div>
        <button className="btn-primary" disabled={busy || !email}>{busy ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />}Add friend</button>
      </form>
      <p className="muted mt-2 text-xs">Pick the name you already use for them in loans and splits, so those records are shared. Friends only see records that involve them.</p>
    </Card>
  );
}

function Incoming({ f, people }) {
  const [alias, setAlias] = useState('');
  const [busy, setBusy] = useState('');
  const name = f.friend?.name || f.email;
  const accept = async (e) => {
    setBusy('ok'); const el = e.currentTarget;
    try { await api(`/friends/${f._id}/accept`, { method: 'POST', body: alias.trim() ? { alias } : {} }); celebrateFrom(el); toast.success(`You and ${name} are now friends`); notifyChanged(); } catch (err) { toast.error(err.message); setBusy(''); }
  };
  const decline = async () => {
    setBusy('no');
    try { await api(`/friends/${f._id}`, { method: 'DELETE' }); toast('Request declined'); notifyChanged(); } catch (err) { toast.error(err.message); setBusy(''); }
  };
  return (
    <motion.div layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="glass p-4">
      <div className="flex items-center gap-3">
        <Avatar name={name} />
        <div className="min-w-0 flex-1"><p className="truncate font-semibold">{name}</p><p className="muted truncate text-xs">{f.friend?.email} wants to share lent & borrowed with you</p></div>
      </div>
      <div className="mt-3 flex gap-2">
        <div className="flex-1"><SuggestInput value={alias} onChange={setAlias} options={people} placeholder={`Their name in your records (${name.split(' ')[0]})`} /></div>
        <button onClick={accept} disabled={Boolean(busy)} className="btn-primary px-3">{busy === 'ok' ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}Accept</button>
        <button onClick={decline} disabled={Boolean(busy)} className="btn-ghost px-2" aria-label="Decline"><X size={16} /></button>
      </div>
    </motion.div>
  );
}

function Outgoing({ f }) {
  const cancel = async () => {
    try { await api(`/friends/${f._id}`, { method: 'DELETE' }); toast('Request cancelled'); notifyChanged(); } catch (err) { toast.error(err.message); }
  };
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <Mail size={16} className="muted shrink-0" />
      <span className="min-w-0 flex-1 truncate text-sm">{f.friend?.name ? `${f.friend.name} · ` : ''}{f.email}<span className="muted"> · as “{f.alias}”{!f.friend && ' · not on Orbit yet'}</span></span>
      <button onClick={cancel} className="btn-ghost px-2 py-1 text-xs">Cancel</button>
    </li>
  );
}

function Balance({ net, label }) {
  return (
    <div>
      <p className="muted text-[11px] uppercase tracking-wider">{label}</p>
      <p className={cn('num font-display text-lg font-bold', net > 0 ? 'text-emerald-500' : net < 0 ? 'text-rose-500' : 'muted')}>{net === 0 ? 'Square' : money(Math.abs(net))}</p>
      <p className="muted text-[11px]">{net > 0 ? 'they owe you' : net < 0 ? 'you owe them' : 'nothing open'}</p>
    </div>
  );
}

function FriendCard({ f, people, emailOn }) {
  const { data: l } = useData(`/friends/${f._id}/ledger`);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [alias, setAlias] = useState(f.alias);
  const [confirm, setConfirm] = useState(false);
  const name = f.friend.name;
  const first = name.split(' ')[0];

  const nudge = async (e) => {
    const el = e.currentTarget;
    try { const r = await api(`/friends/${f._id}/nudge`, { method: 'POST' }); celebrateFrom(el); toast.success(`Reminder sent to ${first}`, { description: r.emailed ? 'They got an email too.' : 'They will see it in Orbit.' }); notifyChanged(); } catch (err) { toast.error(err.message); }
  };
  const saveAlias = async (e) => {
    e.preventDefault();
    try { await api(`/friends/${f._id}`, { method: 'PATCH', body: { alias } }); setEditing(false); toast.success('Updated'); notifyChanged(); } catch (err) { toast.error(err.message); }
  };
  const remove = async () => {
    if (!confirm) { setConfirm(true); setTimeout(() => setConfirm(false), 3000); return; }
    try { await api(`/friends/${f._id}`, { method: 'DELETE' }); toast(`Removed ${first}. Your records are untouched.`); notifyChanged(); } catch (err) { toast.error(err.message); }
  };

  const nudgedToday = f.iNudgedAt && Date.now() - new Date(f.iNudgedAt) < 20 * 3600 * 1000;
  return (
    <motion.div layout className="glass p-0">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-4 p-4 text-left">
        <Avatar name={name} size={44} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{name}</p>
          <p className="muted truncate text-xs">“{f.alias}” in your records{f.nudgedMeAt && Date.now() - new Date(f.nudgedMeAt) < 7 * 86400000 && <span className="text-brand-500"> · nudged you {relDay(f.nudgedMeAt)}</span>}</p>
        </div>
        {l ? (
          <div className="hidden gap-6 sm:flex">
            <Balance net={l.myNet} label="Your records" />
            <Balance net={l.theirNet} label={`${first}'s records`} />
          </div>
        ) : <Skeleton className="hidden h-12 w-44 sm:block" />}
        <ChevronDown size={18} className={cn('muted shrink-0 transition', open && 'rotate-180')} />
      </button>
      {l && (
        <div className="flex gap-6 px-4 pb-3 sm:hidden">
          <Balance net={l.myNet} label="Your records" />
          <Balance net={l.theirNet} label={`${first}'s`} />
        </div>
      )}
      {l && !l.agree && (l.mine.length > 0 && l.theirs.length > 0) && <p className="mx-4 mb-3 rounded-lg bg-amber-500/10 px-3 py-1.5 text-xs text-amber-600 dark:text-amber-400">Your records and {first}'s don't match. Compare them below.</p>}
      <AnimatePresence initial={false}>
        {open && l && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-slate-200/60 dark:border-white/[0.06]">
            <div className="grid gap-5 p-4 md:grid-cols-2">
              <Ledger title="Your records" items={l.mine} empty={`Nothing with “${f.alias}” yet.`} />
              <Ledger title={`${first}'s records`} items={l.theirs} empty={`${first} hasn't logged anything with you.`} readOnly />
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/60 px-4 py-3 dark:border-white/[0.06]">
              {l.myNet > 0 && <button onClick={nudge} disabled={nudgedToday} className="btn-outline px-3 py-1.5 text-xs" title={emailOn ? 'Sends them an email too' : 'Shows up in their Orbit'}><BellRing size={14} />{nudgedToday ? 'Nudged today' : `Remind ${first}`}</button>}
              {editing ? (
                <form onSubmit={saveAlias} className="flex items-center gap-2">
                  <div className="w-44"><SuggestInput value={alias} onChange={setAlias} options={people} autoFocus /></div>
                  <button className="btn-primary px-3 py-1.5 text-xs">Save</button>
                  <button type="button" onClick={() => { setEditing(false); setAlias(f.alias); }} className="btn-ghost px-2 py-1.5 text-xs">Cancel</button>
                </form>
              ) : <button onClick={() => setEditing(true)} className="btn-ghost px-3 py-1.5 text-xs"><Pencil size={13} />Change name in your records</button>}
              <button onClick={remove} className={cn('btn-ghost ml-auto px-3 py-1.5 text-xs', confirm ? 'text-rose-500' : 'muted')}><UserMinus size={14} />{confirm ? 'Tap again to remove' : 'Remove friend'}</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function Ledger({ title, items, empty, readOnly }) {
  const open = items.filter((e) => e.outstanding > 0);
  const done = items.length - open.length;
  return (
    <div>
      <p className="muted mb-2 text-xs font-medium uppercase tracking-wider">{title}{readOnly && ' · view only'}</p>
      {open.length ? (
        <ul className="space-y-1.5">
          {open.slice(0, 12).map((e) => (
            <li key={e._id} className="flex items-center gap-3 rounded-xl bg-white/50 px-3 py-2 text-sm dark:bg-white/[0.03]">
              {e.kind === 'split' ? <Receipt size={14} className="muted shrink-0" /> : <span className="w-3.5 shrink-0 text-center text-xs">{e.direction === 'lent' ? '↗' : '↙'}</span>}
              <span className="min-w-0 flex-1 truncate">{e.direction === 'lent' ? 'They owe you' : 'You owe them'}{e.title ? ` · ${e.title}` : ''}<span className="muted text-xs"> · {fmtDate(e.date, { day: 'numeric', month: 'short' })}</span></span>
              <span className={cn('num font-mono text-sm font-semibold', e.direction === 'lent' ? 'text-emerald-500' : 'text-rose-500')}>{money(e.outstanding)}</span>
            </li>
          ))}
        </ul>
      ) : <p className="muted text-sm">{items.length ? 'All settled ✨' : empty}</p>}
      {done > 0 && open.length > 0 && <p className="muted mt-2 text-xs">+ {done} settled</p>}
    </div>
  );
}
