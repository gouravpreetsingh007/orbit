import { AnimatePresence, motion } from 'framer-motion';
import { Archive, CalendarClock, Pencil, Plus, Target, Trophy } from 'lucide-react';
import { toast } from 'sonner';
import { useData, notifyChanged } from '../hooks/useData';
import { useUI } from '../hooks/useUI';
import { api } from '../lib/api';
import { fmtDate, money } from '../lib/format';
import { AnimatedNumber, Card, Empty, PageHeader, ProgressRing, Skeleton, cn } from '../components/ui';

export default function Goals() {
  const { data, loading } = useData('/goals');
  const { openForm } = useUI();
  const live = (data?.items || []).filter((g) => !g.archived);
  const archived = (data?.items || []).filter((g) => g.archived);
  const archive = async (g, v = true) => { try { await api(`/goals/${g._id}`, { method: 'PATCH', body: { archived: v } }); notifyChanged(); toast.success(v ? 'Archived' : 'Restored'); } catch (e) { toast.error(e.message); } };

  return (
    <>
      <PageHeader title="Savings goals" subtitle="Put money aside for the things that matter"
        actions={<button onClick={() => openForm('goal')} className="btn-primary"><Plus size={16} />New goal</button>} />
      {loading && !data ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-60" />)}</div> : !live.length && !archived.length ? (
        <Card><Empty icon="🎯" title="No goals yet" body="A trip, a new phone, an emergency fund. Set a target and a date and Orbit tells you how much to save each week." action={<button onClick={() => openForm('goal')} className="btn-primary"><Target size={16} />Create a goal</button>} /></Card>
      ) : (
        <div className="space-y-6">
          {live.length > 0 && (
            <Card className="liquid-border flex flex-wrap items-center gap-6">
              <ProgressRing value={data.target ? (data.saved / data.target) * 100 : 0} size={88} stroke={9}><span className="num font-display text-lg font-bold">{data.target ? Math.round((data.saved / data.target) * 100) : 0}%</span></ProgressRing>
              <div>
                <p className="muted text-xs font-medium uppercase tracking-wider">Saved across {live.length} goal{live.length > 1 ? 's' : ''}</p>
                <p className="mt-1 font-display text-3xl font-bold"><AnimatedNumber value={data.saved} format={money} /></p>
                <p className="muted text-sm">of {money(data.target)}</p>
              </div>
            </Card>
          )}
          <motion.div layout className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <AnimatePresence initial={false}>
              {live.map((g) => <GoalCard key={g._id} goal={g} onAdd={() => openForm('contribution', g)} onEdit={() => openForm('goal', g)} onArchive={() => archive(g)} />)}
            </AnimatePresence>
          </motion.div>
          {archived.length > 0 && (
            <div>
              <h3 className="muted mb-3 text-xs font-semibold uppercase tracking-wider">Archived</h3>
              <div className="flex flex-wrap gap-2">{archived.map((g) => <button key={g._id} onClick={() => archive(g, false)} className="chip border-slate-200 dark:border-white/10" title="Restore">{g.icon} {g.name} · {money(g.saved)}</button>)}</div>
            </div>
          )}
        </div>
      )}
    </>
  );
}

function GoalCard({ goal: g, onAdd, onEdit, onArchive }) {
  const done = Boolean(g.achievedAt);
  return (
    <motion.div layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }} whileHover={{ y: -4 }} transition={{ type: 'spring', stiffness: 360, damping: 28 }}
      className={cn('glass overflow-hidden p-5', done && 'liquid-border')}>
      <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full opacity-25 blur-3xl" style={{ background: g.color }} />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-3xl">{g.icon}</p>
          <p className="mt-2 truncate font-display text-lg font-semibold">{g.name}</p>
          <p className="muted text-xs">{done ? `Reached on ${fmtDate(g.achievedAt)}` : g.deadline ? `By ${fmtDate(g.deadline)}` : 'No deadline'}</p>
        </div>
        <ProgressRing value={g.pct} color={g.color} size={72}>{done ? <Trophy size={22} style={{ color: g.color }} /> : <span className="num text-sm font-bold">{Math.round(g.pct)}%</span>}</ProgressRing>
      </div>
      <div className="relative mt-4">
        <p className="num font-display text-2xl font-bold"><AnimatedNumber value={g.saved} format={money} /><span className="muted ml-1 text-sm font-normal">/ {money(g.target)}</span></p>
        {!done && (
          <p className="muted mt-1 flex items-center gap-1.5 text-xs">
            <CalendarClock size={13} />
            {g.perWeek ? `${money(g.perWeek)}/week (${money(g.perMonth)}/month) to make it` : g.eta ? `At your pace: ${fmtDate(g.eta, { month: 'short', year: 'numeric' })}` : `${money(g.left)} to go`}
          </p>
        )}
      </div>
      <div className="relative mt-4 flex gap-2">
        {!done ? <button onClick={onAdd} className="btn-primary flex-1 py-2" style={{ background: `linear-gradient(135deg, ${g.color}, ${g.color}bb)` }}><Plus size={15} />Add money</button>
          : <button onClick={onArchive} className="btn-outline flex-1 py-2"><Archive size={15} />Archive</button>}
        <button onClick={onEdit} className="btn-outline px-3 py-2" aria-label="Edit"><Pencil size={15} /></button>
      </div>
    </motion.div>
  );
}
