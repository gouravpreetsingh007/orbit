import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDownLeft, ArrowUpRight, BellRing, Check, ChevronDown, HandCoins, Pencil, Receipt, Scale, TimerReset, Undo2, UserCheck } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useData, notifyChanged } from '../hooks/useData';
import { useUI } from '../hooks/useUI';
import { api } from '../lib/api';
import { fmtDate, money, relDay } from '../lib/format';
import { celebrateFrom } from '../lib/effects';
import { Card, Empty, PageHeader, Progress, Segmented, Skeleton, StatTile, cn, stagger } from '../components/ui';
import { Avatar } from '../components/people';

export default function Lending() {
  const { data, loading } = useData('/loans');
  const { openForm } = useUI();
  const [tab, setTab] = useState('open');
  const [params] = useSearchParams();
  const [person, setPerson] = useState(() => params.get('person'));
  const [confirm, setConfirm] = useState(null);

  const { data: rem } = useData('/reminders');

  // Loans and split-bill shares together, so everything with a person shows under their name.
  const items = useMemo(() => [...(data?.items || []), ...(data?.splitItems || [])]
    .filter((l) => (tab === 'open' ? l.outstanding > 0 : tab === 'settled' ? l.outstanding <= 0 : true))
    .filter((l) => !person || l.person.toLowerCase() === person.toLowerCase())
    .sort((a, b) => (b.outstanding > 0) - (a.outstanding > 0) || new Date(b.date) - new Date(a.date)), [data, tab, person]);
  const total = (data?.items?.length || 0) + (data?.splitItems?.length || 0);

  const toggleShare = async (e, el) => {
    try {
      await api(`/splits/${e.split}/shares/${e.share}/settle`, { method: 'POST', body: { settled: !e.settled } });
      if (!e.settled) { celebrateFrom(el); toast.success(e.direction === 'lent' ? `${e.person} paid you for ${e.title}` : `You paid ${e.person} for ${e.title}`); }
      notifyChanged();
    } catch (err) { toast.error(err.message); }
  };

  const settlePerson = async (p, el) => {
    if (confirm !== p.name) { setConfirm(p.name); setTimeout(() => setConfirm((c) => (c === p.name ? null : c)), 3000); return; }
    setConfirm(null);
    try {
      await api(`/loans/people/${encodeURIComponent(p.name)}/settle`, { method: 'POST' });
      celebrateFrom(el); toast.success(`All square with ${p.name} 🎉`); notifyChanged();
    } catch (e) { toast.error(e.message); }
  };

  const settle = async (loan, el) => {
    try { await api(`/loans/${loan._id}/settle`, { method: 'POST' }); celebrateFrom(el); toast.success(`Settled with ${loan.person}`); notifyChanged(); } catch (e) { toast.error(e.message); }
  };
  const undoPayment = async (loan, p) => {
    try { await api(`/loans/${loan._id}/payments/${p._id}`, { method: 'DELETE' }); toast.success('Repayment removed'); notifyChanged(); } catch (e) { toast.error(e.message); }
  };

  return (
    <>
      <PageHeader title="Lent & borrowed" subtitle="Who owes you, who you owe, and every rupee paid back"
        actions={<>
          <button onClick={() => openForm('loan', { direction: 'borrowed' })} className="btn-outline"><ArrowDownLeft size={16} />I borrowed</button>
          <button onClick={() => openForm('loan', { direction: 'lent' })} className="btn-primary"><ArrowUpRight size={16} />I lent</button>
        </>} />

      {loading && !data ? <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[132px]" />)}</div> : (
        <motion.div variants={stagger.container} initial="hidden" animate="show" className="space-y-5">
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatTile icon={ArrowUpRight} label="You'll get back" value={data.toReceive} format={money} accent="#22c55e" foot={`${data.people.filter((p) => p.net > 0).length} people owe you`} />
            <StatTile icon={ArrowDownLeft} label="You owe" value={data.toPay} format={money} accent="#f43f5e" foot={`to ${data.people.filter((p) => p.net < 0).length} people`} />
            <StatTile icon={Scale} label="Net position" value={data.toReceive - data.toPay} format={money} accent="#8b5cf6" foot={data.toReceive >= data.toPay ? 'in your favour' : 'you owe more than you are owed'} />
            <StatTile icon={TimerReset} label="Overdue" value={data.overdue} format={(v) => Math.round(v).toString()} accent="#f59e0b" foot="past their due date" />
          </div>

          <Reminders rem={rem} />

          {data.people.length > 0 && (
            <div>
              <h3 className="mb-3 font-display font-semibold">People</h3>
              <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
                {data.people.map((p) => {
                  const active = person?.toLowerCase() === p.name.toLowerCase();
                  return (
                    <motion.div key={p.name} layout whileHover={{ y: -3 }} transition={{ type: 'spring', stiffness: 400, damping: 28 }}
                      className={cn('glass w-56 shrink-0 snap-start cursor-pointer p-4 transition', active && 'ring-2 ring-brand-500')} onClick={() => setPerson(active ? null : p.name)}>
                      <div className="flex items-center gap-3">
                        <Avatar name={p.name} />
                        <div className="min-w-0">
                          <p className="flex items-center gap-1 truncate font-semibold">{p.name}{p.friend && <UserCheck size={13} className="shrink-0 text-brand-500" aria-label="Friend on Orbit" />}</p>
                          <p className="muted text-xs">{[p.openLoans && `${p.openLoans} loan${p.openLoans > 1 ? 's' : ''}`, p.openSplits && `${p.openSplits} split${p.openSplits > 1 ? 's' : ''}`].filter(Boolean).join(' · ') || 'nothing open'}</p>
                        </div>
                      </div>
                      <p className={cn('num mt-3 font-display text-xl font-bold', p.net > 0 ? 'text-emerald-500' : p.net < 0 ? 'text-rose-500' : 'muted')}>{p.net === 0 ? 'Settled' : money(Math.abs(p.net))}</p>
                      <p className="muted text-xs">{p.net > 0 ? 'owes you' : p.net < 0 ? 'you owe' : 'all square'}</p>
                      {p.net !== 0 && (
                        <button onClick={(e) => { e.stopPropagation(); settlePerson(p, e.currentTarget); }} className={cn('btn mt-3 w-full py-2 text-xs', confirm === p.name ? 'bg-emerald-500 text-white' : 'btn-outline')}>
                          <Check size={14} />{confirm === p.name ? 'Tap again to confirm' : 'Settle up'}
                        </button>
                      )}
                    </motion.div>
                  );
                })}
              </div>
            </div>
          )}

          <Card className="p-0">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/60 px-5 py-4 dark:border-white/[0.06]">
              <div className="flex items-center gap-2">
                <h3 className="font-display font-semibold">{person ? `With ${person}` : 'All entries'}</h3>
                {person && <button onClick={() => setPerson(null)} className="chip border-slate-200 text-xs dark:border-white/10">Clear ✕</button>}
              </div>
              <Segmented size="sm" value={tab} onChange={setTab} layoutId="loan-tab" options={[{ id: 'open', label: 'Open' }, { id: 'settled', label: 'Settled' }, { id: 'all', label: 'All' }]} />
            </div>
            {items.length ? (
              <motion.ul layout className="divide-y divide-slate-200/60 dark:divide-white/[0.05]">
                <AnimatePresence initial={false}>
                  {items.map((l) => (l.kind === 'split'
                    ? <SplitRow key={l._id} entry={l} onToggle={toggleShare} />
                    : <LoanRow key={l._id} loan={l} onRepay={() => openForm('repay', l)} onEdit={() => openForm('loan', l)} onSettle={settle} onUndo={undoPayment} />))}
                </AnimatePresence>
              </motion.ul>
            ) : (
              <Empty icon={tab === 'open' ? '🤝' : '📭'} title={tab === 'open' ? 'Nothing open' : 'Nothing here yet'}
                body={total ? 'Everything in this view is settled.' : 'Log money you lend or borrow, or just tell the assistant "lent 500 to Rahul".'}
                action={!total && <button onClick={() => openForm('loan', { direction: 'lent' })} className="btn-primary"><HandCoins size={16} />Log a loan</button>} />
            )}
          </Card>
        </motion.div>
      )}
    </>
  );
}

function Reminders({ rem }) {
  if (!rem || (!rem.due.length && !rem.nudges.length && !rem.friendsSay.length)) return null;
  const rows = [
    ...rem.nudges.map((n) => ({ key: `n${n.friendshipId}`, tone: 'text-brand-500', text: `${n.name} sent you a reminder ${relDay(n.at)}`, to: '/friends' })),
    ...rem.due.map((d) => ({ key: d._id, tone: d.overdue ? 'text-rose-500' : 'text-amber-500', text: `${d.direction === 'lent' ? `${d.person} owes you` : `You owe ${d.person}`} ${money(d.outstanding)} · ${d.overdue ? 'overdue' : `due ${relDay(d.dueDate)}`}` })),
    ...rem.friendsSay.map((f) => ({ key: `f${f.friendshipId}`, tone: 'text-rose-500', text: `${f.name}'s records say you owe them ${money(f.youOwe)}`, to: '/friends' })),
  ];
  return (
    <Card className="liquid-border flex items-start gap-3 py-4">
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-amber-500/15 text-amber-500"><BellRing size={17} /></div>
      <ul className="min-w-0 flex-1 space-y-1 text-sm">
        {rows.slice(0, 5).map((r) => <li key={r.key} className="truncate">{r.to ? <Link to={r.to} className={cn('hover:underline', r.tone)}>{r.text}</Link> : <span className={r.tone}>{r.text}</span>}</li>)}
      </ul>
    </Card>
  );
}

function SplitRow({ entry, onToggle }) {
  const lent = entry.direction === 'lent';
  const done = entry.settled;
  return (
    <motion.li layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ type: 'spring', stiffness: 380, damping: 32 }} className="px-5 py-4">
      <div className="flex items-center gap-3">
        <Avatar name={entry.person} size={42} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate font-medium">{lent ? `${entry.person}'s share` : `Your share to ${entry.person}`}</p>
            <span className="chip border-brand-500/30 bg-brand-500/10 px-2 py-0.5 text-[10px] text-brand-600 dark:text-brand-300"><Receipt size={10} />Split</span>
            {done && <span className="chip border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-500">Settled</span>}
          </div>
          <p className="muted truncate text-xs">{entry.title} · {money(entry.total)} bill · {fmtDate(entry.date)}</p>
        </div>
        <div className="text-right">
          <p className={cn('num font-mono font-semibold', done ? 'muted line-through' : lent ? 'text-emerald-500' : 'text-rose-500')}>{money(entry.amount)}</p>
          <p className="muted text-[11px]">{done ? 'paid' : lent ? 'to get back' : 'to pay'}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 pl-[54px]">
        <button onClick={(e) => onToggle(entry, e.currentTarget)} className={cn('btn-ghost px-3 py-1.5 text-xs', !done && 'text-emerald-600 dark:text-emerald-400')}>
          {done ? <><Undo2 size={13} />Mark unpaid</> : <><Check size={14} />{lent ? 'Got paid' : 'I paid'}</>}
        </button>
        <Link to="/splits" className="btn-ghost px-3 py-1.5 text-xs"><Pencil size={13} />Open split</Link>
      </div>
    </motion.li>
  );
}

function LoanRow({ loan, onRepay, onEdit, onSettle, onUndo }) {
  const [open, setOpen] = useState(false);
  const lent = loan.direction === 'lent';
  const done = loan.outstanding <= 0;
  const overdue = !done && loan.dueDate && new Date(loan.dueDate) < new Date();
  const pct = (loan.repaid / loan.amount) * 100;
  return (
    <motion.li layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ type: 'spring', stiffness: 380, damping: 32 }} className="px-5 py-4">
      <div className="flex items-center gap-3">
        <Avatar name={loan.person} size={42} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate font-medium">{lent ? `Lent to ${loan.person}` : `Borrowed from ${loan.person}`}</p>
            {done && <span className="chip border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-500">Settled</span>}
            {overdue && <span className="chip border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-500">Overdue</span>}
          </div>
          <p className="muted truncate text-xs">{loan.reason ? `${loan.reason} · ` : ''}{fmtDate(loan.date)}{loan.dueDate && !done ? ` · due ${relDay(loan.dueDate)}` : ''}</p>
          <Progress value={pct} color={lent ? '#22c55e' : '#f43f5e'} height={5} className="mt-2 max-w-xs" />
        </div>
        <div className="text-right">
          <p className={cn('num font-mono font-semibold', done ? 'muted line-through' : lent ? 'text-emerald-500' : 'text-rose-500')}>{money(done ? loan.amount : loan.outstanding)}</p>
          <p className="muted text-[11px]">{done ? 'paid back' : loan.repaid > 0 ? `of ${money(loan.amount)}` : lent ? 'to get back' : 'to pay'}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 pl-[54px]">
        {!done && <button onClick={onRepay} className="btn-outline px-3 py-1.5 text-xs">{lent ? 'Got money back' : 'Paid some back'}</button>}
        {!done && <button onClick={(e) => onSettle(loan, e.currentTarget)} className="btn-ghost px-3 py-1.5 text-xs text-emerald-600 dark:text-emerald-400"><Check size={14} />Settle</button>}
        <button onClick={onEdit} className="btn-ghost px-3 py-1.5 text-xs"><Pencil size={13} />Edit</button>
        {loan.payments.length > 0 && (
          <button onClick={() => setOpen((o) => !o)} className="btn-ghost ml-auto px-3 py-1.5 text-xs">
            {loan.payments.length} repayment{loan.payments.length > 1 ? 's' : ''}<ChevronDown size={14} className={cn('transition', open && 'rotate-180')} />
          </button>
        )}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden pl-[54px]">
            <ul className="mt-3 space-y-1.5 border-l-2 border-slate-200 pl-4 dark:border-white/10">
              {loan.payments.map((p) => (
                <li key={p._id} className="group flex items-center gap-3 text-sm">
                  <span className="num font-mono font-semibold">{money(p.amount)}</span>
                  <span className="muted text-xs">{fmtDate(p.date)}{p.note ? ` · ${p.note}` : ''}</span>
                  <button onClick={() => onUndo(loan, p)} className="ml-auto text-xs text-slate-400 transition hover:text-rose-500 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100" title="Remove this repayment"><Undo2 size={13} /></button>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  );
}

