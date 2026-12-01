import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { Bar, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PiggyBank, Plus, Repeat, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { useData } from '../hooks/useData';
import { useUI } from '../hooks/useUI';
import { tz, qs } from '../lib/api';
import { INCOME_SOURCES, compact, fmtDay, money } from '../lib/format';
import { Card, Empty, PageHeader, Progress, Skeleton, StatTile, stagger } from '../components/ui';
import { axisProps } from '../components/charts';

function FlowTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="glass-strong px-3 py-2 text-xs">
      <p className="muted mb-1">{label}</p>
      <p className="flex justify-between gap-6"><span className="text-emerald-500">Income</span><span className="num font-mono font-semibold">{money(p.income)}</span></p>
      <p className="flex justify-between gap-6"><span className="text-rose-500">Spent</span><span className="num font-mono font-semibold">{money(p.expenses)}</span></p>
      <p className="mt-1 flex justify-between gap-6 border-t border-slate-200/60 pt-1 dark:border-white/10"><span>Saved</span><span className="num font-mono font-semibold">{money(p.net)}{p.rate !== null ? ` · ${Math.round(p.rate)}%` : ''}</span></p>
    </div>
  );
}

export default function Income() {
  const { openForm } = useUI();
  const { data: flow } = useData(`/analytics/cashflow${qs({ months: 6, tz })}`);
  const { data, loading } = useData('/income?limit=300');

  const groups = useMemo(() => {
    const m = new Map();
    for (const i of data?.items || []) {
      const d = new Date(i.date); const k = `${d.getFullYear()}-${d.getMonth()}`;
      if (!m.has(k)) m.set(k, { label: d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }), total: 0, items: [] });
      const g = m.get(k); g.items.push(i); g.total += i.amount;
    }
    return [...m.values()];
  }, [data]);

  const t = flow?.thisMonth;
  return (
    <>
      <PageHeader title="Income & savings" subtitle="What came in, what went out, what you kept"
        actions={<>
          <button onClick={() => openForm('recurring', { kind: 'income', title: 'Salary', source: 'salary' })} className="btn-outline"><Repeat size={16} />Recurring salary</button>
          <button onClick={() => openForm('income')} className="btn-primary"><Plus size={16} />Add income</button>
        </>} />
      {(loading && !data) || !flow ? <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[132px]" />)}</div> : (
        <motion.div variants={stagger.container} initial="hidden" animate="show" className="space-y-5">
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatTile icon={Wallet} label="Income this month" value={t.income} format={money} accent="#22c55e" />
            <StatTile icon={TrendingDown} label="Spent this month" value={t.expenses} format={money} accent="#f43f5e" />
            <StatTile icon={PiggyBank} label="Saved" value={t.net} format={money} accent="#8b5cf6" foot={t.income ? `${Math.round(t.rate)}% savings rate` : 'Add income to see your rate'} />
            <StatTile icon={TrendingUp} label="6-month savings" value={flow.totalSaved} format={money} accent="#06b6d4" foot={flow.avgRate !== null ? `avg ${Math.round(flow.avgRate)}% saved per month` : '—'} />
          </div>

          <div className="grid gap-5 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <h3 className="font-display font-semibold">Cash flow</h3>
              <p className="muted text-xs">Income vs spending, with what you kept</p>
              <div className="mt-3 h-72">
                <ResponsiveContainer>
                  <ComposedChart data={flow.months} margin={{ left: -10, right: 4, top: 8 }}>
                    <defs>
                      <linearGradient id="inc" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#22c55e" /><stop offset="100%" stopColor="#22c55e" stopOpacity={0.5} /></linearGradient>
                      <linearGradient id="exp" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f43f5e" /><stop offset="100%" stopColor="#f43f5e" stopOpacity={0.45} /></linearGradient>
                    </defs>
                    <XAxis dataKey="label" {...axisProps} />
                    <YAxis {...axisProps} tickFormatter={compact} width={56} />
                    <Tooltip content={<FlowTooltip />} />
                    <Bar dataKey="income" fill="url(#inc)" radius={[8, 8, 3, 3]} maxBarSize={26} animationDuration={900} />
                    <Bar dataKey="expenses" fill="url(#exp)" radius={[8, 8, 3, 3]} maxBarSize={26} animationDuration={900} />
                    <Line type="monotone" dataKey="net" stroke="#a78bfa" strokeWidth={2.5} dot={{ r: 3, fill: '#a78bfa' }} animationDuration={1200} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card>
              <h3 className="font-display font-semibold">By source</h3>
              <p className="muted text-xs">All time</p>
              <div className="mt-4 space-y-3">
                {(data?.bySource || []).map((s) => {
                  const meta = INCOME_SOURCES[s.source] || INCOME_SOURCES.other;
                  return (
                    <div key={s.source}>
                      <div className="flex items-center gap-2 text-sm"><span>{meta.icon}</span><span className="flex-1">{meta.label}</span><span className="num font-mono text-xs font-semibold">{money(s.total)}</span></div>
                      <Progress value={(s.total / (data.total || 1)) * 100} color={meta.color} height={5} className="mt-1.5" />
                    </div>
                  );
                })}
                {!data?.bySource?.length && <p className="muted text-sm">Nothing yet.</p>}
              </div>
            </Card>
          </div>

          <Card className="p-0">
            {groups.length ? groups.map((g) => (
              <div key={g.label}>
                <div className="sticky top-[65px] z-[1] flex items-center justify-between border-b border-slate-200/60 bg-white/60 px-5 py-2.5 backdrop-blur-xl dark:border-white/[0.05] dark:bg-ink-900/60">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">{g.label}</span>
                  <span className="num font-mono text-xs font-semibold text-emerald-500">+{money(g.total)}</span>
                </div>
                {g.items.map((i) => {
                  const meta = INCOME_SOURCES[i.source] || INCOME_SOURCES.other;
                  return (
                    <button key={i._id} onClick={() => openForm('income', i)} className="flex w-full items-center gap-3 px-5 py-3 text-left transition hover:bg-slate-50/60 dark:hover:bg-white/[0.02]">
                      <div className="grid h-10 w-10 place-items-center rounded-xl text-lg" style={{ background: `${meta.color}1f` }}>{meta.icon}</div>
                      <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{i.title}</p><p className="muted text-xs">{meta.label} · {fmtDay(i.date)}{i.recurring ? ' · recurring' : ''}</p></div>
                      <span className="num font-mono text-sm font-semibold text-emerald-500">+{money(i.amount)}</span>
                    </button>
                  );
                })}
              </div>
            )) : <Empty icon="💼" title="No income yet" body="Add your salary or anything else that came in, or tell the assistant “salary 85000 credited”." action={<button onClick={() => openForm('income')} className="btn-primary"><Plus size={16} />Add income</button>} />}
          </Card>
        </motion.div>
      )}
    </>
  );
}
