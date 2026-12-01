import { AnimatePresence, motion } from 'framer-motion';
import { BellRing, CalendarRange, CheckCircle2, Pause, Pencil, Play, Plus, Repeat, SkipForward, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { useData, notifyChanged } from '../hooks/useData';
import { useUI } from '../hooks/useUI';
import { api } from '../lib/api';
import { INCOME_SOURCES, fmtDate, freqLabel, money, relDay } from '../lib/format';

const short = (d) => fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' });
import { Card, CategoryIcon, Empty, PageHeader, Skeleton, StatTile, cn, stagger } from '../components/ui';

const iconFor = (r) => (r.kind === 'income' ? { icon: INCOME_SOURCES[r.source]?.icon || '💼', color: '#22c55e' } : r.category || { icon: '🔁', color: '#8b5cf6' });

export default function Recurring() {
  const { data, loading } = useData('/recurring?days=30');
  const { openForm } = useUI();

  const act = async (path, msg) => { try { await api(path, { method: 'POST' }); toast.success(msg); notifyChanged(); } catch (e) { toast.error(e.message); } };
  const toggle = async (r) => { try { await api(`/recurring/${r._id}`, { method: 'PATCH', body: { active: !r.active } }); toast.success(r.active ? 'Paused' : 'Resumed'); notifyChanged(); } catch (e) { toast.error(e.message); } };

  return (
    <>
      <PageHeader title="Recurring" subtitle="Bills, subscriptions, EMIs and salary that repeat on their own"
        actions={<button onClick={() => openForm('recurring')} className="btn-primary"><Plus size={16} />Add recurring</button>} />
      {loading && !data ? <Skeleton className="h-72" /> : !data.items.length ? (
        <Card><Empty icon="🔁" title="Nothing recurring yet" body="Add rent, Netflix, your phone bill or salary once. Orbit logs each one on its date, even if the app was closed, and shows what's coming up."
          action={<button onClick={() => openForm('recurring')} className="btn-primary"><Repeat size={16} />Add your first</button>} /></Card>
      ) : (
        <motion.div variants={stagger.container} initial="hidden" animate="show" className="space-y-5">
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatTile icon={Zap} label="Fixed costs / month" value={data.monthlyExpenses} format={money} accent="#f43f5e" foot={`${data.items.filter((r) => r.active && r.kind === 'expense').length} active`} />
            <StatTile icon={CheckCircle2} label="Regular income / month" value={data.monthlyIncome} format={money} accent="#22c55e" />
            <StatTile icon={CalendarRange} label="Due in 30 days" value={data.upcoming.filter((u) => u.kind === 'expense').reduce((s, u) => s + u.amount, 0)} format={money} accent="#8b5cf6" foot={`${data.upcoming.length} payments`} />
            <StatTile icon={BellRing} label="Need action" value={data.upcoming.filter((u) => u.overdue).length} format={(v) => Math.round(v).toString()} accent="#f59e0b" foot="reminders past due" />
          </div>

          <div className="grid gap-5 xl:grid-cols-5">
            <Card className="xl:col-span-2">
              <h3 className="font-display font-semibold">Coming up</h3>
              <p className="muted text-xs">Next 30 days</p>
              <ol className="relative mt-4 space-y-4 border-l-2 border-dashed border-slate-200 pl-5 dark:border-white/10">
                {data.upcoming.slice(0, 12).map((u, i) => (
                  <motion.li key={`${u.id}-${i}`} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }} className="relative">
                    <span className={cn('absolute -left-[27px] top-1.5 h-3 w-3 rounded-full ring-4 ring-white dark:ring-ink-900', u.overdue ? 'bg-amber-500' : u.kind === 'income' ? 'bg-emerald-500' : 'bg-brand-500')} />
                    <div className="flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{u.title}</p>
                        <p className={cn('text-xs', u.overdue ? 'text-amber-500' : 'muted')}>{short(u.date)} · {relDay(u.date)}{!u.autoLog ? ' · reminder' : ''}</p>
                      </div>
                      <span className={cn('num font-mono text-sm font-semibold', u.kind === 'income' && 'text-emerald-500')}>{u.kind === 'income' ? '+' : ''}{money(u.amount)}</span>
                    </div>
                    {u.overdue && (
                      <div className="mt-2 flex gap-2">
                        <button onClick={() => act(`/recurring/${u.id}/log`, `Logged ${u.title}`)} className="btn-primary px-3 py-1 text-xs">Mark paid</button>
                        <button onClick={() => act(`/recurring/${u.id}/skip`, 'Skipped this one')} className="btn-ghost px-3 py-1 text-xs"><SkipForward size={13} />Skip</button>
                      </div>
                    )}
                  </motion.li>
                ))}
                {!data.upcoming.length && <p className="muted text-sm">Nothing due in the next 30 days.</p>}
              </ol>
            </Card>

            <Card className="p-0 xl:col-span-3">
              <div className="border-b border-slate-200/60 px-5 py-4 dark:border-white/[0.06]"><h3 className="font-display font-semibold">All schedules</h3></div>
              <ul className="divide-y divide-slate-200/60 dark:divide-white/[0.05]">
                <AnimatePresence initial={false}>
                  {data.items.map((r) => (
                    <motion.li key={r._id} layout initial={{ opacity: 0 }} animate={{ opacity: r.active ? 1 : 0.55 }} exit={{ opacity: 0 }} className="flex items-center gap-3 px-5 py-3.5">
                      <CategoryIcon category={iconFor(r)} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{r.title}</p>
                        <p className="muted truncate text-xs">{freqLabel(r.frequency, r.interval)} · {r.active ? `${new Date(r.nextDate) < new Date(new Date().setHours(0, 0, 0, 0)) ? 'due' : 'next'} ${short(r.nextDate)}` : 'paused'}{r.autoLog ? '' : ' · reminder only'}{r.timesLogged ? ` · logged ${r.timesLogged}×` : ''}</p>
                      </div>
                      <div className="text-right">
                        <p className={cn('num font-mono text-sm font-semibold', r.kind === 'income' && 'text-emerald-500')}>{money(r.amount)}</p>
                        {r.frequency !== 'monthly' && <p className="muted text-[11px]">≈ {money(r.monthly)}/mo</p>}
                      </div>
                      <div className="flex">
                        <button onClick={() => toggle(r)} className="btn-ghost h-8 w-8 p-0" title={r.active ? 'Pause' : 'Resume'}>{r.active ? <Pause size={15} /> : <Play size={15} />}</button>
                        <button onClick={() => openForm('recurring', r)} className="btn-ghost h-8 w-8 p-0" title="Edit"><Pencil size={15} /></button>
                      </div>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            </Card>
          </div>
        </motion.div>
      )}
    </>
  );
}
