import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Pencil, Plus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { useData, notifyChanged } from '../hooks/useData';
import { useUI } from '../hooks/useUI';
import { api } from '../lib/api';
import { fmtDay, money } from '../lib/format';
import { celebrateFrom } from '../lib/effects';
import { Card, CategoryIcon, Empty, PageHeader, Segmented, Skeleton, cn } from '../components/ui';
import { Avatar } from '../components/people';

export default function Splits() {
  const { data, loading } = useData('/splits');
  const { openForm } = useUI();
  const [tab, setTab] = useState('open');
  const items = useMemo(() => (data?.items || []).filter((s) => (tab === 'open' ? s.open : tab === 'settled' ? !s.open : true)), [data, tab]);

  const toggle = async (split, share, el) => {
    try {
      const r = await api(`/splits/${split._id}/shares/${share._id}/settle`, { method: 'POST', body: { settled: !share.settled } });
      if (!share.settled && r.allSettled) { celebrateFrom(el); toast.success(`${split.title} is fully settled 🎉`); }
      notifyChanged();
    } catch (e) { toast.error(e.message); }
  };

  // Split-only balances (loans live on the Lending page, but the people totals include both).
  const owed = (data?.items || []).reduce((acc, s) => {
    for (const sh of s.shares) {
      if (sh.settled) continue;
      if (s.paidBy === 'me' && sh.person !== 'me') acc.in += sh.amount;
      if (s.paidBy !== 'me' && sh.person === 'me') acc.out += sh.amount;
    }
    return acc;
  }, { in: 0, out: 0 });

  return (
    <>
      <PageHeader title="Split bills" subtitle="Shared dinners, trips and rent, without the awkward maths"
        actions={<button onClick={() => openForm('split')} className="btn-primary"><Plus size={16} />Split a bill</button>} />
      {loading && !data ? <Skeleton className="h-64" /> : (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <Card className="liquid-border"><p className="muted text-xs font-medium uppercase tracking-wider">Friends owe you</p><p className="num mt-2 font-display text-2xl font-bold text-emerald-500">{money(owed.in)}</p><p className="muted text-xs">from bills you paid</p></Card>
            <Card><p className="muted text-xs font-medium uppercase tracking-wider">You owe</p><p className="num mt-2 font-display text-2xl font-bold text-rose-500">{money(owed.out)}</p><p className="muted text-xs">for bills others paid</p></Card>
            <Card>
              <p className="muted text-xs font-medium uppercase tracking-wider">Biggest balances</p>
              <div className="mt-2 space-y-1.5">
                {data.people.filter((p) => p.net !== 0).slice(0, 3).map((p) => (
                  <div key={p.name} className="flex items-center gap-2 text-sm"><Avatar name={p.name} size={22} /><span className="flex-1 truncate">{p.name}</span><span className={cn('num font-mono text-xs font-semibold', p.net > 0 ? 'text-emerald-500' : 'text-rose-500')}>{p.net > 0 ? '+' : '−'}{money(Math.abs(p.net))}</span></div>
                ))}
                {!data.people.some((p) => p.net !== 0) && <p className="muted text-sm">Everyone's square ✨</p>}
              </div>
            </Card>
          </div>

          <div className="flex justify-end"><Segmented size="sm" value={tab} onChange={setTab} layoutId="split-tab" options={[{ id: 'open', label: 'Open' }, { id: 'settled', label: 'Settled' }, { id: 'all', label: 'All' }]} /></div>
          {items.length ? (
            <motion.div layout className="grid gap-4 md:grid-cols-2">
              <AnimatePresence initial={false}>
                {items.map((s) => (
                  <motion.div key={s._id} layout initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} transition={{ type: 'spring', stiffness: 380, damping: 30 }} className="glass p-5">
                    <div className="flex items-start gap-3">
                      <CategoryIcon category={s.category || { icon: '🧾', color: '#8b5cf6' }} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{s.title}</p>
                        <p className="muted text-xs">{fmtDay(s.date)} · paid by {s.paidBy === 'me' ? 'you' : s.paidBy}</p>
                      </div>
                      <div className="text-right"><p className="num font-mono font-semibold">{money(s.total)}</p><button onClick={() => openForm('split', s)} className="muted mt-0.5 inline-flex items-center gap-1 text-[11px] hover:text-brand-500"><Pencil size={11} />Edit</button></div>
                    </div>
                    <div className="mt-4 space-y-2">
                      {s.shares.map((sh) => {
                        const isPayer = sh.person === s.paidBy;
                        const relevant = (s.paidBy === 'me' && sh.person !== 'me') || (s.paidBy !== 'me' && sh.person === 'me');
                        return (
                          <div key={sh._id} className="flex items-center gap-3">
                            <Avatar name={sh.person === 'me' ? 'You' : sh.person} size={28} />
                            <span className="flex-1 truncate text-sm">{sh.person === 'me' ? 'You' : sh.person}{isPayer && <span className="muted ml-1 text-xs">paid</span>}</span>
                            <span className={cn('num font-mono text-sm', sh.settled && 'muted line-through')}>{money(sh.amount)}</span>
                            {relevant ? (
                              <motion.button whileTap={{ scale: 0.9 }} onClick={(e) => toggle(s, sh, e.currentTarget)} className={cn('grid h-7 w-7 place-items-center rounded-full border transition', sh.settled ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 text-transparent hover:border-emerald-500 hover:text-emerald-500 dark:border-white/20')} title={sh.settled ? 'Mark unpaid' : 'Mark paid'}>
                                <Check size={14} />
                              </motion.button>
                            ) : <span className="w-7" />}
                          </div>
                        );
                      })}
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </motion.div>
          ) : (
            <Card><Empty icon="🍕" title={tab === 'open' ? 'No open splits' : 'No splits yet'} body="Split a bill and Orbit tracks who has paid you back. Your share counts as an expense automatically." action={<button onClick={() => openForm('split')} className="btn-primary"><Users size={16} />Split a bill</button>} /></Card>
          )}
        </div>
      )}
    </>
  );
}
